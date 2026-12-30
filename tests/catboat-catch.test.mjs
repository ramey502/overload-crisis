import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { scoopPlugin as oldPlugin } from '../labs/catboat-grip/adapter.mjs';
import { scoopPlugin } from '../labs/catboat-catch/adapter.mjs';
import { grade, LAND, FALL } from '../labs/catboat-catch/catch.mjs';

async function load(plugin) {
  const entry=fileURLToPath(new URL('../labs/catboat/boat.mjs',import.meta.url));
  const result=await build({entryPoints:[entry],plugins:[plugin],bundle:true,write:false,format:'esm'});
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
}
const game=await load(scoopPlugin);
const old=await load(oldPlugin);
function start(short=true,api=game) {
  const g=api.voyage(49,0,short,false,true,true);
  g.scoopMode=true;g.teachBalance=!short;
  return g;
}
const steady=g=>-3*g.angle-.6*g.omega;
const tick=g=>game.advance(g,1/120);
function until(g,stop,seconds=2) {
  for(let i=0;i<seconds*120&&!stop()&&!g.lost;i++)tick(g);
  assert.ok(stop(),'time '+g.time);
}

test('第一船与捞猫旧版同帧过关，接驳完成前逐步一致',()=>{
  const g=start(false),base=start(false,old);
  for(let i=0;i<900&&base.homeAt==null;i++) {
    const x=steady(base);
    old.steer(base,x);game.steer(g,x);
    old.advance(base,1/120);tick(g);
    assert.deepEqual(g,base);
  }
  assert.equal(g.delivered,4);
  tick(g);
  assert.ok(g.scoop.empty);
});

test('两侧接猫都取决于船舷高度和速度，大橘跳得更低',()=>{
  for(const side of [-1,1]) {
    const cat={side,fat:false},light={cat,reach:.104};
    const heavy={cat:{side,fat:true},reach:.168};
    assert.equal(grade(light,.07*side,0),'clean');
    assert.equal(grade(heavy,.07*side,0),'edge');
    assert.equal(grade(heavy,.18*side,0),'clean');
    assert.equal(grade(light,-.18*side,0),'miss');
    assert.equal(grade(light,.18*side,1.1*side),'miss');
  }
});

function atRail(side,angle) {
  const g=start();g.side=side;
  game.steer(g,0);tick(g);
  until(g,()=>g.scoop.at-g.time<=1/120);
  game.steer(g,.42*side);
  g.angle=angle*side;g.omega=0;g.scoop.entry=angle;
  until(g,()=>g.attempts===1);
  return g;
}

test('接准自动落座，途中改向不影响本次结果，只计一次登船',()=>{
  for(const side of [-1,1]){
    const g=atRail(side,.16);
    const at=g.time;
    assert.equal(g.scoop.kind,'clean');
    assert.equal(g.count,4);
    game.steer(g,-side*.72);
    until(g,()=>g.count===5);
    assert.ok(g.time-at<=LAND+.01);
    assert.equal(g.clean,1);
    assert.equal(g.events.filter(e=>e.type==='board').length,1);
    assert.ok(!g.events.some(e=>e.type==='grip'));
    assert.equal(g.delivered,0);
  }
});

test('擦边回拉在首个模拟步生效，同帧松手不丢失，超时则不能再救旧猫',()=>{
  for(const side of [-1,1]){
    const g=atRail(side,.06);
    assert.equal(g.scoop.kind,'edge');
    game.steer(g,-side*.54);
    game.release(g);tick(g);
    assert.equal(g.scoop.jump,g.time);
    until(g,()=>g.count===5);
    assert.equal(g.scooped,1);
    assert.equal(g.clean,undefined);
    const late=atRail(side,.06);
    const t=late.time;
    until(late,()=>!!late.drift);
    assert.ok(late.time-t<.60);
    game.steer(late,-side*.74);
    tick(late);
    assert.equal(late.count,4);
    assert.ok(late.scoop.start<late.drift.at+FALL+.35);
    assert.equal(late.missed,1);
  }
});

test('漏接不占座，猫回圈漂走的同时下一只已经进场',()=>{
  const g=atRail(1,-.17);
  assert.equal(g.missed,1);
  assert.ok(!g.events.some(e=>e.type==='grip'));
  tick(g);
  assert.equal(g.drift.cat.side,1);
  assert.equal(g.scoop.cat.side,-1);
  until(g,()=>g.time>=g.scoop.start);
  assert.ok(g.drift);
  assert.equal(g.count,4);
  assert.equal(g.delivered,0);
});

for(const fps of [30,60,120])test('连续迎猫、接驳和金旗船人数守恒 '+fps+'Hz',()=>{
  const g=start();
  let gold=false;
  for(let i=0;i<80*fps&&!g.lost;i++){
    const r=g.scoop;
    let x=steady(g);
    if(r&&r.jump===null&&g.time>r.launch-.06){
      const d=r.cat.side;
      x=r.held!=null ? -.72*d : 3.8*(r.reach*1.25*d-g.angle)-.5*g.omega+d*.14;
    }
    game.steer(g,x);game.advance(g,1/fps);
    const tr=g.transfer;
    if(tr?.sweep)gold=true;
    const flying=tr?.jumps?tr.cats.length-tr.landed:tr&&!tr.arrived?tr.cats.length:0;
    assert.equal(g.count,g.cats.length+g.delivered+(g.lost?0:flying));
    assert.equal(g.count,4+(g.scooped||0));
    assert.equal(g.attempts||0,(g.scooped||0)+(g.missed||0)+Number(!!r&&r===g.scoop&&r.kind!=='approach'));
    g.events.length=0;
  }
  assert.ok(g.clean>g.scooped*.6 && g.delivered>8 && gold);
});
