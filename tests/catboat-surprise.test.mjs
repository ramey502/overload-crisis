import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { scoopPlugin as base } from '../labs/catboat-pack/adapter.mjs';
import { scoopPlugin as surprisePlugin } from '../labs/catboat-surprise/adapter.mjs';

async function load(plugin) {
  const entry=fileURLToPath(new URL('../labs/catboat/boat.mjs',import.meta.url));
  const result=await build({entryPoints:[entry],plugins:[plugin],bundle:true,write:false,format:'esm'});
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
}
const game=await load(surprisePlugin);
const old=await load(base);
function start(short=true,api=game,seed=49) {
  const g=api.voyage(seed,0,short,false,true,true);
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
function docked(short=true,seed=49) {
  const g=start(short,game,seed);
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

import {surprise} from '../labs/catboat-surprise/bonus.mjs';
import {dailyRoute,dayNumber} from '../labs/catboat/daily.mjs';

test('惊喜分散在不同船次，不改天气随机序列',()=>{
  for(let railSeed=0;railSeed<100;railSeed++){
    const events=Array.from({length:20},(_,i)=>surprise({railSeed,hauls:i+1}));
    assert.equal(events.filter(e=>e==='litter').length,4);
    assert.equal(events.filter(e=>e==='wave').length,3);
    assert.ok(events.slice(0,4).includes('wave') && events.slice(0,4).includes('litter'));
    assert.ok(events.every((e,i)=>!e || !events[i-1]));
  }
});

test('普通船同手势对比旧版，船身、接驳、出发及后续装载不变',()=>{
  const g=docked(true,50), b=structuredClone(g);
  for(let i=0;i<950;i++){
    const side=b.transfer?.side||1;
    const x=i<10?-.39*side:i<18?.94*side:follow(b);
    tick(g,x);tick(b,x,old);
    for(const key of ['aim','angle','omega','water','rock','heave','transfer','count','delivered','cats','events','scoop','sea'])
      assert.deepEqual(g[key],b[key],key);
  }
  assert.equal(g.delivered,7);
});

test('大橘落稳后才带出四只小猫，转向不打断，末只落座就可以甩',()=>{
  const g=docked();
  flick(g);
  until(g,g=>g.scoop?.litter);
  assert.ok(g.scoop.cat.fat);
  assert.ok(!g.scoop.pack && !g.bonus);
  until(g,g=>g.bonus?.kind==='litter');
  const base=g.count, attempts=g.attempts;
  assert.equal(g.cats.at(-1).fat,true);
  const b=g.bonus;
  for(let i=0;i<4;i++) {
    until(g,()=>b.landed>i,.5,steady);
    assert.equal(g.count,base+i+1);
    assert.equal(g.cats.at(-1).id,base+i);
    assert.equal(g.attempts,attempts);
    if(i<3)assert.ok(!g.transfer);
  }
  assert.equal(g.transfer.start,g.time);
  assert.equal(g.transfer.side,-b.side);
  assert.equal(g.delivered,7);
  const total=g.count;
  flick(g);
  until(g,g=>g.delivered===total,1.35,steady);
  assert.equal(g.events.filter(e=>e.type==='litter').length,1);
});

test('大橘漏接不能凭空救到小猫，随后恢复普通接猫',()=>{
  const g=docked();
  flick(g);
  until(g,g=>g.scoop?.litter);
  const count=g.count;
  until(g,g=>g.treat==='spent',3,()=>0);
  assert.ok(!g.bonus);
  assert.equal(g.count,count);
  assert.ok(!g.events.some(e=>e.type==='litter'));
  until(g,g=>g.transfer?.fling);
  assert.equal(g.count,14);
});

test('最后一只猫真正落座才起浪，回程两只归下一船，30/60/120 帧结果一致',()=>{
  for(const fps of [30,60,120]){
    const g=docked(true,62);
    const count=g.count;
    flick(g);
    const b=g.bonus;
    assert.equal(b.kind,'wave');
    while(b.at===Infinity) {
      assert.ok(g.delivered<count);
      tick(g,steady(g),game,1/fps);
      assert.ok(g.time-g.transfer.fired<1.2);
    }
    assert.equal(g.delivered,count);
    assert.equal(g.cats.length,0);
    assert.equal(g.events.filter(e=>e.type==='wave').length,1);
    const attempts=g.attempts;
    for(let i=0;i<fps*1.3 && g.bonus;i++)tick(g,steady(g),game,1/fps);
    assert.equal(g.attempts,attempts);
    assert.equal(g.delivered,count);
    assert.deepEqual(g.cats.map(c=>c.id),[count,count+1]);
    assert.equal(g.count,count+2);
    until(g,g=>g.transfer?.fling&&!g.transfer.launched);
    assert.equal(g.cats.length,7);
    assert.ok(g.transfer.start-b.started<10);
  }
});

test('已有来猫时晚甩，优先保留当前救生圈',()=>{
  const g=docked(true,62);
  until(g,g=>g.scoop,3,steady);
  const r=g.scoop;
  flick(g);
  assert.equal(g.scoop,r);
  assert.ok(!g.bonus);
  until(g,g=>g.count===8);
  assert.ok(!g.events.some(e=>e.type==='wave'));
});

test('连续漏接后海豚托回原猫，空船及危险状态免打扰，全程数量守恒',()=>{
  const day=dayNumber(Date.parse('2026-12-30T11:00:00+08:00'));
  const {seed,condition}=dailyRoute(day+23);
  const g=game.voyage(seed,condition,true,false,true,true);
  g.scoopMode=true;
  let x=0, rescued, count, encounters=0;
  for(let i=0;i<60*28&&!g.lost;i++){
    const r=g.scoop,d=r?.cat.side,p=g.transfer;
    let target=steady(g);
    if(r && r.jump==null){
      if(r.held!=null)target=-.72*d;
      else if(g.time-r.launch>.08)target=d*(r.cat.fat?.54:.4);
    }
    if(p?.fling&&!p.launched){
      const age=g.time-p.start;
      if(age>=.27 && age<.47)target=-.39*p.side;
      if(age>=.47)target=.94*p.side;
    }else if(p?.fling && g.time-p.fired<.068)target=p.side*.87;
    x=Math.max(x-.16,Math.min(x+.16,target));
    tick(g,x,game,1/60);
    if(g.events.some(e=>e.type==='dolphin')){
      encounters++;
      assert.ok(g.stumbles>=2 && g.cats.length>=2 && !g.water);
      rescued=g.drift.cat;
      count=g.count;
    }
    if(rescued && g.count>count) {
      assert.equal(g.cats.at(-1).id,rescued.id);
      assert.equal(g.cats.at(-1).coat,rescued.coat);
      rescued=null;
    }
    const flying=g.transfer?g.transfer.cats.length-g.transfer.landed:0;
    assert.equal(g.count,g.cats.length+flying+g.delivered);
    assert.equal(new Set(g.cats.map(c=>c.id)).size,g.cats.length);
    g.events.length=0;
  }
  assert.equal(encounters,1);
  assert.equal(rescued,null);
});
