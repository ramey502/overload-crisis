import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, cancel, ideal, steer, voyage } from '../labs/catboat-crest/motion.mjs';
import { guidance, landing, posture } from '../labs/catboat-crest-feel/response.mjs';
import { draw, layout } from '../labs/catboat-crest-feel/view.mjs';

function frames(g,n) {
  for (let i=0;i<n;i++) advance(g,1/60);
}

function jump(g,pull) {
  steer(g,195+pull);
  steer(g,195);
}

// Record actual UI ink, including the release cue on the bottom rail.
function screen(g) {
  const noop = () => {};
  const texts = new Set(), ink = [];
  const c = new Proxy({
    createLinearGradient: () => ({addColorStop:noop}),
    stroke(){ink.push(this.strokeStyle);},
    fill(){ink.push(this.fillStyle);},
    fillText(s){texts.add(s);},
  }, { get:(t,key) => key in t ? t[key] : noop });
  draw(c,{},layout(844,86,34),g,true);
  return {
    hint:texts.has('松手，冲！'), ring:ink.includes('#14596f'),
    gold:ink.includes('#fff16a'), thumb:ink.includes('#ffbd1f'),
    rail:ink.includes('#ffe586'), dots:ink.filter(color=>color==='#fffefa').length,
  };
}

const plain = { hint:false,ring:false,gold:false,thumb:false,rail:false,dots:0 };

test('first jump teaches, next aim only has three white dots, then no release signal',()=>{
  const g=voyage();
  steer(g,195+ideal(g));
  assert.deepEqual(screen(g),{hint:true,ring:true,gold:true,thumb:true,rail:true,dots:0});
  cancel(g);
  assert.equal(guidance(g),'full');
  jump(g,ideal(g));
  for(const x of [-35,ideal(g),-154]){
    steer(g,195+x);
    frames(g,6);
    assert.deepEqual(screen(g),{...plain,dots:3});
  }
  steer(g,195+ideal(g));
  frames(g,6);
  steer(g,195);
  assert.ok(g.queued?.hit);
  assert.deepEqual(screen(g),{...plain,dots:3});
  while(!g.attempts)advance(g,1/120);
  // Jump two launched on contact. Jump three is already free of guidance.
  assert.equal(g.flight.at,g.last.at);
  for(const x of [-35,ideal(g),-148]){
    steer(g,195+x);
    frames(g,5);
    assert.deepEqual(screen(g),plain);
  }
});

test('guidance fades on attempts, even if the very first two landings fail',()=>{
  const g=voyage();
  jump(g,-80);
  frames(g,55);
  assert.equal(landing(g.last),'side');
  const pull=-Math.sign(ideal(g))*80;
  steer(g,195+pull);
  assert.deepEqual(screen(g),{...plain,dots:3});
  steer(g,195);
  frames(g,55);
  assert.equal(g.hits,0);
  steer(g,195+ideal(g));
  assert.deepEqual(screen(g),plain);
});

test('force is visible in the boat and cats, without consulting the landing test',()=>{
  const samples=[38,85,148].map(pull=>{
    const g=voyage();
    steer(g,195+pull);
    frames(g,20);
    const pose=posture(g);
    g.waves[g.target].z+=2.2;
    assert.deepEqual(posture(g),pose);
    return pose;
  });
  for(const k of ['load','tuck','pitch']) {
    assert.ok(samples[0][k]<samples[1][k] && samples[1][k]<samples[2][k]);
  }
});

test('long diagonal misses show a bow plunge, not a sideways skid',()=>{
  const g=voyage();
  for(const [pull,result] of [[91,'clean'],[-118,'long'],[-64,'long']]){
    jump(g,pull);
    frames(g,54);
    assert.equal(landing(g.last),result);
  }
  const short=voyage();
  jump(short,25);frames(short,40);
  assert.equal(landing(short.last),'short');
});

test('a catch on the lip wobbles but still chains with no lost frames',()=>{
  const g=voyage();
  jump(g,45);
  jump(g,ideal(g));
  while(!g.attempts) advance(g,1/120);
  assert.equal(landing(g.last),'edge');
  assert.equal(g.streak,1);
  assert.equal(g.flight.at,g.last.at);
  frames(g,6);
  assert.ok(posture(g).jolt>0);
  frames(g,48);
  assert.equal(g.streak,2);
});
