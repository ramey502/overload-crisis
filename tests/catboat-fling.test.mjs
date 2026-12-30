import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { scoopPlugin as base } from '../labs/catboat-catch/adapter.mjs';
import { scoopPlugin as fling } from '../labs/catboat-fling/adapter.mjs';

async function load(plugin) {
  const entry=fileURLToPath(new URL('../labs/catboat/boat.mjs',import.meta.url));
  const result=await build({entryPoints:[entry],plugins:[plugin],bundle:true,write:false,format:'esm'});
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
}
const game=await load(fling);
const old=await load(base);
function start(short=true,api=game) {
  const g=api.voyage(49,0,short,false,true,true);
  g.scoopMode=true;
  g.teachBalance=!short;
  return g;
}
const steady=g=>-3*g.angle-.6*g.omega;
function tick(g,x,api=game,dt=1/120){
  if(x!=null)api.steer(g,x);
  api.advance(g,dt);
}
function follow(g) {
  const r=g.scoop, d=r?.cat.side;
  let x=steady(g);
  if(r && r.jump==null && g.time>r.launch-.06)
    x=r.held!=null ? -.72*d : 3.8*(r.reach*1.25*d-g.angle)-.5*g.omega+d*.14;
  return Math.max(g.aim-.08,Math.min(g.aim+.08,x));
}
function ready() {
  const g=start();
  g.guest=3;
  g.kitten=g.cats[3];
  g.kitten.guest=3;
  for(let i=0;i<15*120&&!g.transfer&&!g.lost;i++)tick(g,follow(g));
  assert.equal(g.transfer?.fling,true);
  assert.equal(g.cats.length,7);
  return g;
}

test('首关逐步比对，平衡条、最后一跳和送达帧均不变',()=>{
  const g=start(false), b=start(false,old);
  for(let i=0;i<1100 && b.homeAt==null;i++){
    const x=steady(b);
    tick(g,x);tick(b,x,old);
    assert.deepEqual(g,b);
  }
  assert.equal(g.delivered,4);
  assert.ok(g.homeAt);
});

test('好友路线保持原规则，个人外海接猫的操控响应不变',()=>{
  for(const shared of [true,false]){
    const g=start(), b=start(true,old);
    if(shared){delete g.scoopMode;delete b.scoopMode}
    for(let i=0;i<2000&&!g.lost&&!g.transfer?.fling;i++){
      const x=follow(b);
      tick(g,x);tick(b,x,old);
      if(shared)assert.deepEqual(g,b);
      else for(const key of ['angle','omega','water','rock','aim','count','scooped','scoop'])
        assert.deepEqual(g[key],b[key],key);
    }
    if(shared)assert.ok(g.count>=8);
    else assert.ok(g.transfer?.fling);
  }
});

test('慢滑、换指、松手回中、反向甩均不触发，保持平衡不自动送走',()=>{
  const g=ready(), d=g.transfer.side;
  game.release(g);
  for(let i=0;i<80;i++) tick(g,d*(-.45+i*.011));
  game.release(g);
  tick(g,d*.98);
  tick(g,-d*.94);
  game.release(g);
  for(let i=0;i<120;i++)tick(g);
  assert.equal(g.transfer.launched,false);
  assert.equal(g.delivered,0);
  assert.equal(g.cats.length,7);
});

test('两侧都能当帧甩出，触控收尾后仍起跳，逐只落座计数，保留团聚',()=>{
  for(const d of [-1,1]){
    const g=ready(),p=g.transfer;
    p.side=d;
    game.release(g);
    game.steer(g,-.38*d);
    game.steer(g,.72*d);
    game.release(g);
    tick(g);
    assert.equal(p.jumps.length,1);
    assert.equal(g.delivered,0);
    let low=0, high=0;
    for(let i=0;i<150;i++){
      tick(g,steady(g));
      high=Math.max(g.rock,high);low=Math.min(g.rock,low);
      assert.equal(g.count,g.cats.length+p.cats.length);
      assert.equal(g.delivered,p.jumps.filter(j=>j.landing<=g.time-p.start).length);
    }
    assert.ok(high-low>18);
    assert.equal(g.cats.length,0);
    assert.equal(g.delivered,7);
    assert.equal(g.events.filter(e=>e.type==='fling').length,1);
    assert.equal(g.events.filter(e=>e.type==='spring').length,1);
    assert.equal(g.events.filter(e=>e.reunited===3).length,1);
    assert.equal(new Set(p.cats.map(c=>c.id)).size,7);
    assert.equal(g.clears,0);
    assert.ok(g.scoop?.empty);
    assert.ok(!g.lost);
  }
});

test('重力的平滑输入可触发，甩船期间下一帧仍可反向控制',()=>{
  const g=ready(),d=g.transfer.side;
  g.byTilt=true;
  game.release(g);
  tick(g,0);
  for(let i=1;i<=9;i++)tick(g,.055*i*d);
  assert.equal(g.transfer.launched,true);
  tick(g,-d*.3);
  assert.equal(g.aim,-d*.3);
});

test('擦边回拉优先，不把一次救援当成整船甩出',()=>{
  const g=ready(),p=g.transfer;
  const side=p.side;
  g.scoop={held:g.time,jump:null,cat:{side:-side},launch:g.time-.4,at:g.time,lastAim:0};
  game.steer(g,-.5*side);
  game.steer(g,.6*side);
  assert.equal(p.pending,undefined);
  assert.ok(g.scoop.stroke>=g.time);
});

test('30、60、120 帧连续接两船，空船第一只落地立即跟手，无重复送达',()=>{
  for(const fps of [30,60,120]){
    const g=ready();
    const ids=new Set();
    for(let i=0;i<fps*34&&!g.lost && g.delivered<14;i++){
      const p=g.transfer;
      let x=follow(g);
      if(p?.fling&&!p.launched){
        const age=g.time-p.start;
        if(age>.18)x=age>.31 ? p.side*.92 : -p.side*.32;
      }
      tick(g,x,game,1/fps);
      for(const e of g.events) {
        if(e.type==='board' && g.hauls && g.cats.length===1)assert.ok(e.cat.wake<=g.time && g.time-e.cat.wake<=1/fps);
        if(e.type==='deliver') {
          const id=g.transfer.cats[g.transfer.landed-1]?.id;
          assert.ok(id!=null&&!ids.has(id));
          ids.add(id);
        }
      }
      g.events.length=0;
    }
    assert.equal(g.hauls,2);
    assert.equal(g.delivered,14);
    assert.equal(ids.size,14);
    assert.ok(!g.lost);
  }
});
