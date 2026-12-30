import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { scoopPlugin as base } from '../labs/catboat-fling/adapter.mjs';
import { scoopPlugin as groupPlugin } from '../labs/catboat-pack/adapter.mjs';

async function load(plugin) {
  const entry=fileURLToPath(new URL('../labs/catboat/boat.mjs',import.meta.url));
  const result=await build({entryPoints:[entry],plugins:[plugin],bundle:true,write:false,format:'esm'});
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
}
const game=await load(groupPlugin);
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

function until(g, predicate, seconds=15, drive=follow) {
  for(let i=0;i<seconds*120&&!predicate(g)&&!g.lost;i++)tick(g,drive(g));
  assert.ok(predicate(g),'t='+g.time+', count='+g.count);
}
function docked(short=true) {
  const g=start(short);
  g.guest=2;
  until(g,g=>g.transfer?.fling,25);
  return g;
}
function flick(g) {
  game.release(g);
  game.steer(g,-.39*g.transfer.side);
  game.steer(g,.91*g.transfer.side);
  game.release(g);
  tick(g);
  assert.ok(g.transfer.launched);
}

test('第一关每个物理步完全一致，首航只送四只',()=>{
  const g=start(false),b=start(false,old);
  while(b.homeAt==null && b.time<10){
    const x=steady(b);
    tick(g,x);tick(b,x,old);
    assert.deepEqual(g,b);
  }
  assert.ok(g.homeAt);
  assert.equal(g.delivered,4);
});

test('邀请路线不启用成群接猫或甩船，旧物理和事件一致',()=>{
  const g=start(),b=start(true,old);
  delete g.scoopMode;delete b.scoopMode;
  for(let i=0;i<2100&&!g.lost;i++){
    const x=steady(b);
    tick(g,x);tick(b,x,old);
    assert.deepEqual(g,b);
  }
  assert.equal(g.pack,undefined);
  assert.ok(g.count>=8);
});

test('只接一次，立即反向也不会打断同伴，接到才计数',()=>{
  const g=start();
  until(g,g=>g.pack);
  const p=g.pack, startCount=g.count, id=p.friends[0].id;
  assert.equal(startCount,5);
  assert.equal(g.attempts,1);
  tick(g,-p.cat.side*.55);
  assert.equal(g.aim,-p.cat.side*.55);
  until(g,g=>!g.pack,.3,()=>0);
  assert.equal(g.attempts,1);
  assert.equal(g.count,6);
  assert.equal(g.delivered,0);
  assert.equal(g.cats.at(-1).id,id);
  assert.equal(g.events.filter(e=>e.follow).length,1);
});

test('没接到领头猫，整组留在救生圈，新一组不会重复记分',()=>{
  const g=start();
  until(g,g=>g.missed===1,3,()=>0);
  assert.ok(g.drift.pack);
  assert.equal(g.count,4);
  assert.equal(g.pack,undefined);
  assert.ok(!g.events.some(e=>e.type==='board'));
  until(g,g=>g.count===6);
  assert.equal(new Set(g.cats.map(c=>c.id)).size,6);
  assert.equal(g.events.filter(e=>e.type==='board').length,2);
});

test('扒船沿后回拉一次救整组，超时则同伴一起漂走',()=>{
  for(const save of [true,false]){
    const g=start();
    until(g,g=>g.scoop && g.scoop.at-g.time<=1/120,3,()=>0);
    const r=g.scoop,d=r.cat.side;
    g.angle=.022*d;g.omega=0;r.entry=.022;
    tick(g,.27*d);
    assert.ok(r.held!=null);
    if(save) {
      tick(g,-.4*d);
      assert.ok(r.jump!=null);
      until(g,g=>g.count===6,.55);
      assert.equal(g.attempts,1);
    } else {
      until(g,g=>g.missed===1,.7,()=>.27*d);
      assert.equal(g.count,4);
      assert.ok(g.drift.pack);
    }
  }
});

test('最后一组实际落座再靠船，家人身份和送达数量正确',()=>{
  const g=docked(false);
  assert.deepEqual(g.cats.map(c=>c.id),[4,5,6,7,8]);
  assert.equal(g.kitten.id,7);
  assert.equal(g.kitten.guest,2);
  assert.equal(g.transfer.start,g.cats.at(-1).landed);
  assert.equal(g.transfer.side,-g.cats.at(-1).side);
  flick(g);
  until(g,g=>g.delivered===9,1.2);
  assert.equal(g.events.filter(e=>e.reunited===2).length,1);
  assert.equal(g.events.filter(e=>e.type==='deliver').reduce((a,e)=>a+e.count,0),9);
});

test('同一船、同一输入逐帧比对原甩船轨迹、回弹、落座和计分',()=>{
  for(const byTilt of [true,false]){
    const g=docked();
    g.byTilt=byTilt;
    const b=structuredClone(g);
    const d=g.transfer.side;
    for(let i=0;i<146;i++) {
      const x=i<10?-.34*d:i<18?.9*d:steady(g);
      tick(g,x);tick(b,x,old);
      assert.deepEqual(g.transfer,b.transfer);
      for(const key of ['angle','omega','aim','rock','heave','delivered','water','cats','events'])
        assert.deepEqual(g[key],b[key],key);
    }
    assert.equal(g.delivered,7);
  }
});

test('三种帧率连续装满七只，三波内接完且无重复、无空档',()=>{
  for(const fps of [30,60,120]) {
    const g=docked();
    const start=g.time;
    const prev=g.attempts-(g.missed||0);
    flick(g);
    for(let i=0;i<fps*12 && !(g.transfer?.fling&&!g.transfer.launched) && !g.lost;i++){
      tick(g,follow(g),game,1/fps);
      assert.ok(g.cats.length<=12);
      assert.equal(g.count,g.delivered+g.cats.length+(g.transfer?g.transfer.cats.length-g.transfer.landed:0));
    }
    assert.equal(g.cats.length,7);
    assert.equal(g.delivered,7);
    assert.equal(g.attempts-prev-(g.missed||0),3);
    assert.ok(g.time-start<8);
    assert.equal(new Set(g.cats.map(c=>c.id)).size,7);
  }
});
