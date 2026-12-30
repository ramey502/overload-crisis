import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { scoopPlugin as oldPlugin } from '../labs/catboat-scoop/adapter.mjs';
import { scoopPlugin } from '../labs/catboat-grip/adapter.mjs';
import { contact,response } from '../labs/catboat-grip/scoop.mjs';

async function load(plugin) {
  const path = fileURLToPath(new URL('../labs/catboat/boat.mjs', import.meta.url));
  const result = await build({entryPoints:[path],plugins:[plugin],bundle:true,write:false,format:'esm'});
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
}
const old = await load(oldPlugin), current = await load(scoopPlugin);

function start(game,short,seed=49) {
  const g=game.voyage(seed,0,short,false,true,true);
  g.scoopMode=true;
  g.teachBalance=!short;
  return g;
}

const steady=g=>-3*g.angle-.6*g.omega;
for (const fps of [30,60,120]) {
  test('与旧捞猫版逐帧对比首航、重开、外海连拉和接驳 '+fps+'Hz',()=>{
    for (const short of [false,true]) {
      const a=start(old,short),b=start(current,short);
      let grips=0;
      for(let i=0;i<fps*34 && !a.lost;i++){
        const r=a.scoop;
        let x=steady(a);
        if(r && r.jump===null && a.time-r.start>.17) {
          const d=r.cat.side;
          if(r.held===null || a.time-r.held<.12) x=d*.68;
          else if(!r.pulled || d*a.angle>.025) x=-d*.74;
        }
        old.steer(a,x);current.steer(b,x);
        old.advance(a,1/fps);current.advance(b,1/fps);
        if(!short && !a.homeAt) {
          assert.deepEqual(b,a);
          assert.equal(contact(b),0);
        }
        assert.deepEqual(a.events,b.events);
        for (const k of ['time','angle','omega','rock','aim','water','count','delivered','next','lost','scoopedAt']) {
          assert.equal(a[k],b[k],k);
        }
        assert.deepEqual(a.cats,b.cats);
        for(const k of ['held','jump','pulled']) assert.equal(a.scoop?.[k],b.scoop?.[k]);
        if(a.events.some(e=>e.type==='grip'))grips++;
        a.events.length=b.events.length=0;
      }
      assert.ok(grips>8);
      assert.ok(a.delivered>(short?0:4));
    }
  });
}

function catchOne(side,quick) {
  const g=start(current,true);
  g.side=side;
  for(let n=0;n<240 && g.scoop?.held==null;n++){
    current.steer(g,side*.67);
    current.advance(g,1/120);
  }
  const r=g.scoop;
  assert.ok(r.held!=null);
  assert.equal(g.events.filter(e=>e.type==='grip').length,1);
  for(let i=1;i<180 && r.jump===null;i++){
    current.steer(g,side*(quick?-.72:Math.max(-.55,.67-i*.025)));
    if(quick && i===1) current.release(g);
    current.advance(g,1/120);
    if(i===1)assert.ok(response(g).lift>0);
  }
  assert.ok(r.jump!=null);
  const power=r.flick;
  for(let i=0;i<50 && !g.touchdown;i++)current.advance(g,1/120);
  assert.equal(g.touchdown.fast,power);
  assert.equal(g.scooped,1);
  assert.equal(g.events.filter(e=>e.type==='board').length,1);
  return power;
}

test('左右回拉首个模拟步立即提身，快划松手与慢拉产生不同姿势',()=>{
  for(const side of [-1,1]){
    assert.ok(catchOne(side,true)>.57);
    assert.ok(catchOne(side,false)<.57);
  }
});

test('单爪只在向猫一侧压过进水线时触发，前两次及冷却期间不触发',()=>{
  for(const [n,lastSlip,angle,eligible] of [[0,null,.4,false],[1,null,.4,false],[2,null,.34,false],
      [2,null,.37,true],[7,2,.37,false],[8,2,.37,true],[8,2,-.37,false]]) {
    const g=start(current,true);
    g.scooped=n;
    if(lastSlip!=null)g.lastSlip=lastSlip;
    current.steer(g,g.side*.72);
    for(let i=0;i<120 && g.scoop?.held==null;i++) current.advance(g,1/120);
    g.angle=angle*g.side;
    g.omega=.45*g.side;
    current.advance(g,1/120);
    assert.equal(g.scoop.slip!=null,eligible);
    if(!eligible)continue;
    const time=g.scoop.slip;
    current.steer(g,-g.side*.88);
    current.advance(g,.075);
    assert.ok(response(g).slip>.9);
    assert.equal(g.scoop.slip,time);
    for(let i=0;i<150 && !g.touchdown;i++){
      current.steer(g,g.angle*g.side>.045 ? -g.side*.78 : steady(g));
      current.advance(g,1/120);
    }
    assert.equal(g.scooped,n+1);
    assert.equal(g.lost,false);
  }
});
