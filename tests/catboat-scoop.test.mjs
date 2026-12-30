import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import * as original from '../labs/catboat/boat.mjs';
import { scoopPlugin } from '../labs/catboat-scoop/adapter.mjs';

// Exercise the same in-memory integration used by both clients.
const entry = fileURLToPath(new URL('../labs/catboat/boat.mjs', import.meta.url));
const bundle = await build({entryPoints:[entry],bundle:true,write:false,format:'esm',plugins:[scoopPlugin]});
const game = await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const {advance, steer, release} = game;
function start(short=true, seed=49) {
  const g = game.voyage(seed,0,short,false,true,true);
  g.scoopMode = true;
  g.teachBalance = !short;
  return g;
}
const balance = g => -3*g.angle-.6*g.omega;
function drive(g, stop, aim, fps=60, limit=5) {
  for(let i=0;i<limit*fps && !stop(g) && !g.lost;i++) {
    if (aim) steer(g,aim(g));
    advance(g,1/fps);
  }
  assert.ok(stop(g),'未达到预期状态 '+g.time);
}

test('首航含金旗船和最后一只猫的进度逐帧保持原样',()=>{
  const a = start(false);
  const b = original.voyage(49,0,false,false,true,true);
  b.teachBalance = true;
  for(let i=0;i<600 && a.homeAt==null;i++){
    const aim = balance(a);
    original.steer(b,aim);
    steer(a,aim);
    original.advance(b,1/60);
    advance(a,1/60);
    const {scoopMode,...state} = a;
    assert.deepEqual(state,b);
  }
  assert.equal(a.delivered,4);
  assert.equal(a.scoop,undefined);
  drive(a,g=>!!g.scoop,balance);
  assert.equal(a.cats.length,0);
  drive(a,g=>g.scoop.held!==null,g=>g.side*.68);
  drive(a,g=>g.scooped===1,g=>g.scoop.jump===null?-g.side*.65:balance(g));
  assert.equal(a.cats.length,1);
  assert.equal(a.delivered,4);
});

test('外海不操作、只压低或松手自动回正都不会自动捞猫',()=>{
  const g=start();
  drive(g,g=>g.time>=2,()=>0);
  assert.equal(g.count,4);
  assert.equal(g.scoop.held,null);
  drive(g,g=>g.scoop.held!==null,g=>g.side*.7);
  const held=g.scoop.held;
  release(g);
  drive(g,g=>g.time>held+.8,null);
  assert.equal(g.count,4);
  assert.equal(g.scoop.jump,null);
  assert.equal(g.events.filter(e=>e.type==='grip').length,1);
  drive(g,g=>g.count===5,g=>g.scoop.jump===null?-g.side*.5:balance(g));
  assert.equal(g.delivered,0);
  assert.equal(g.events.filter(e=>e.type==='board').length,1);
});

test('手指回拉后同帧松开，沿途不丢输入，落到甲板才计入船上猫数',()=>{
  for(const fps of [30,60,120]){
    for(const side of [-1,1]){
      const g=start();
      g.side=side;
      drive(g,g=>g.scoop?.held!=null,()=>side*.71,fps);
      steer(g,-side*.75);
      release(g);
      drive(g,g=>g.scoop.jump!=null,null,fps);
      assert.equal(g.count,4);
      drive(g,g=>g.count===5,null,fps);
      assert.equal(g.scooped,1);
      assert.equal(g.cats.at(-1).side,side);
      assert.equal(g.events.filter(e=>e.type==='grip').length,1);
      assert.equal(g.events.filter(e=>e.type==='board').length,1);
    }
  }
});

test('扒住船沿时继续压船仍会进水翻船，未上船的猫不记成绩',()=>{
  const g=start();
  drive(g,g=>g.lost,g=>g.side);
  assert.ok(g.water>0);
  assert.equal(g.count,4);
  assert.equal(g.delivered,0);
  assert.equal(g.events.at(-1).type,'end');
});

test('连续不断触捞猫，普通接驳和金旗接驳保留乘客守恒',()=>{
  let pickup=false, gold=false;
  for(const seed of [2,5,104,778]){
    const g=start(true,seed);
    for(let i=0;i<1500 && !g.lost;i++){
      const r=g.scoop;
      let x=balance(g);
      if(r && r.jump===null) {
        const d=r.cat.side;
        if(r.held===null || g.time-r.held<.105) x=.68*d;
        else if(!r.pulled || g.angle*d>.035) x=-.7*d;
      }
      steer(g,x);
      advance(g,1/30);
      const trip=g.transfer;
      const flying=trip?.jumps ? trip.cats.length-trip.landed
        : trip && !trip.arrived ? trip.cats.length : 0;
      assert.equal(g.count,g.cats.length+g.delivered+(g.lost?0:flying));
      assert.equal(g.count,4+(g.scooped||0));
      if(trip?.jumps&&g.delivered>0) pickup=true;
      if(trip?.sweep) gold=true;
    }
  }
  assert.ok(pickup);
  assert.ok(gold);
});
