import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { scoopPlugin as previous } from '../labs/catboat-surprise/adapter.mjs';
import { scoopPlugin as lift } from '../labs/catboat-lift/adapter.mjs';
import { rideWave, liftHull } from '../labs/catboat-lift/lift.mjs';
import { dailyRoute, dayNumber } from '../labs/catboat/daily.mjs';

async function load(plugin) {
  const entry=fileURLToPath(new URL('../labs/catboat/boat.mjs',import.meta.url));
  const result=await build({entryPoints:[entry],plugins:[plugin],bundle:true,write:false,format:'esm'});
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
}
const api=await load(lift), old=await load(previous);
function start(seed,short=true,condition=0) {
  const g=api.voyage(seed,condition,short,false,true,true);
  g.scoopMode=true;
  g.teachBalance=!short;
  return g;
}
function drive(g,skill=true) {
  const r=g.scoop,d=r?.cat.side,p=g.transfer;
  let x=-3*g.angle-.6*g.omega;
  if(r && r.jump==null) {
    if(r.held!=null)x=-.72*d;
    else if(skill && g.time>r.launch-.06)x=3.8*(r.reach*1.25*d-g.angle)-.5*g.omega+d*.14;
    else if(!skill && g.time>r.launch+.08)x=d*(r.cat.fat?.54:.4);
  }
  if(p?.fling&&!p.launched){
    const age=g.time-p.start;
    if(age>=.27 && age<.47)x=-.39*p.side;
    if(age>=.47)x=.94*p.side;
  }else if(p?.fling && g.time-p.fired<.068)x=p.side*.87;
  return Math.max(g.aim-.16,Math.min(g.aim+.16,x));
}
function step(g,x,engine=api,dt=1/60) {
  engine.steer(g,x);
  engine.advance(g,dt);
}

test('乘浪版首航、好友邀请、普通船和大橘一家与惊喜版同输入同结果',()=>{
  for(const kind of ['harbour','invite','family']){
    const g=start(49,kind!=='harbour');
    if(kind==='invite')delete g.scoopMode;
    const b=structuredClone(g);
    for(let i=0;i<1050 && !g.lost;i++){
      const x=drive(g);
      step(g,x);step(b,x,old);
      assert.deepEqual(g,b);
      if(kind==='harbour'&&g.homeAt!=null || kind==='family'&&g.hauls>=2)break;
    }
    if(kind==='harbour')assert.equal(g.delivered,4);
    if(kind==='invite')assert.equal(g.bonus,undefined);
    if(kind==='family')assert.ok(g.hauls>=2 && g.events.some(e=>e.type==='litter'));
  }
});

test('回浪两只落向高舷，倾角左右对称，已经回正时不加力',()=>{
  for(const side of [-1,1])for(const origin of [-1,1]){
    const g={time:0,angle:.24*side,omega:.45*side};
    const b={at:0,times:[.94,1.105],cats:[{x:-18*origin},{x:45*origin}],side:origin,landed:0};
    for(let i=0;i<140 && b.landed<2;i++){
      g.time=i/120;
      const before=g.omega;
      rideWave(g,b);
      if(g.time<b.times[b.landed])assert.equal(before,g.omega);
      else {
        assert.ok(b.cats[b.landed++].x*side<0);
        assert.ok(g.omega*side<before*side);
      }
    }
    assert.equal(b.landed,2);
    b.landed=1;
    g.omega=-side;
    rideWave(g,b);
    assert.equal(g.omega,-side);
  }
});

test('两只回浪猫沿用原来的落船时刻，帧率不改变结果',()=>{
  const g=start(62);
  while(g.time<12 && !g.events.some(e=>e.type==='wave'))step(g,drive(g));
  assert.equal(g.bonus?.kind,'wave');
  const count=g.count;
  let baseline;
  for(const fps of [30,60,120]){
    const copy=structuredClone(g), b=structuredClone(g);
    for(let i=0;i<1.2*fps;i++) {
      step(copy,0,api,1/fps);step(b,0,old,1/fps);
      assert.equal(copy.count,b.count);
      assert.equal(copy.next,b.next);
    }
    assert.equal(copy.count,count+2);
    assert.deepEqual(copy.cats.map(c=>c.landed),b.cats.map(c=>c.landed));
    const {remainder,...state}=copy;
    assert.ok(Math.abs(remainder)<1e-12);
    if(baseline)assert.deepEqual(state,baseline);
    baseline=state;
  }
});

test('海豚只托主动漏接且正在急倾的载猫船，七次甩船内不连救',()=>{
  const base={angle:.48,omega:1.28,aim:.5,hauls:8,cats:[{},{}],nextPickup:22,heave:0};
  const r={steered:true,cat:{side:1}};
  for(const diff of [{angle:.04},{omega:-.5},{angle:-.4},{hauls:0},{cats:[]},{lastHelp:2},{nextPickup:Infinity}]){
    const g={...base,...diff};
    assert.equal(liftHull(g,r,2),false);
    assert.deepEqual(g,{...base,...diff});
  }
  assert.equal(liftHull({...base},{...r,steered:false},2),false);
  assert.equal(liftHull({...base},r,1),false);
  for(const side of [-1,1]){
    const g={...base,angle:.48*side,omega:1.28*side,lastHelp:1};
    assert.ok(liftHull(g,{...r,cat:{side}},2));
    assert.ok(g.omega*side<0);
    assert.equal(g.angle,.48*side);
    assert.equal(g.aim,.5);
  }
});

test('实跑急倾时托船，原猫落座一次，途中能继续反向操作',()=>{
  const day=dayNumber(Date.parse('2026-12-30T11:00:00+08:00'));
  const {seed,condition}=dailyRoute(day+1);
  const g=start(seed,true,condition);
  let rescue, reversed=false;
  for(let i=0;i<60*39 && !g.lost;i++){
    const x=drive(g,false);
    step(g,x);
    assert.equal(g.aim,Math.max(-1,Math.min(1,x)));
    if(g.events.some(e=>e.type==='dolphin')){
      assert.ok(g.angle*g.omega<0);
      rescue={count:g.count,id:g.drift.cat.id,coat:g.drift.cat.coat,side:g.drift.cat.side};
    }
    if(rescue && g.aim*rescue.side<0)reversed=true;
    const flying=g.transfer?g.transfer.cats.length-g.transfer.landed:0;
    assert.equal(g.count,g.cats.length+flying+g.delivered);
    g.events.length=0;
    if(rescue && g.count>rescue.count)break;
  }
  assert.ok(rescue && reversed && !g.lost);
  assert.equal(g.count,rescue.count+1);
  assert.equal(g.cats.filter(c=>c.id===rescue.id && c.coat===rescue.coat).length,1);
  assert.ok(!g.bonus&&!g.drift);
});
