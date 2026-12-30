import test from 'node:test';
import assert from 'node:assert/strict';
import { voyage, ridge, projectStroke, ideal, cancel, steer, advance } from '../labs/catboat-crest/motion.mjs';

function run(g,seconds,fps=60) {
  for(let i=0;i<Math.round(fps*seconds);i++) advance(g,1/fps);
}

function jump(g,pull) {
  steer(g,195+pull);
  steer(g,195);
}

test('crest: a parked or held boat cannot score, a single return launches immediately', () => {
  const g=voyage();
  run(g,5);
  steer(g,270);
  run(g,2);
  assert.equal(g.z,0);
  assert.equal(g.attempts,0);
  steer(g,195);
  assert.ok(g.flight?.hit);
  run(g,1);
  assert.equal(g.hits,1);
  assert.equal(g.streak,1);
  assert.ok(g.z>4);
  assert.equal(g.flight,null);
});

test('crest: crossing the centre between samples pre-aims the next jump, even if both are to the left', () => {
  const g=voyage();
  steer(g,270);
  steer(g,74);
  assert.equal(g.pull,-121);
  assert.equal(g.flight.pull,75);
  steer(g,195);
  assert.ok(g.queued.hit);
  // Only one buffered launch. No idle frame between the landing and takeoff.
  jump(g,122);
  while (!g.hits) advance(g,1/120);
  assert.equal(g.flight.at,g.last.at);
  assert.equal(g.flight.pull,-121);
  assert.ok(g.flight.boost);
  assert.deepEqual(g.events,['lift','ride','lift']);
  jump(g,ideal(g));
  assert.ok(g.queued.pull<0);
  run(g,2);
  assert.equal(g.streak,3);
  assert.equal(g.hits,3);
  assert.equal(g.attempts,3);
});

test('crest: can pull back to refine a shot, or cancel a held or queued shot', () => {
  const g=voyage();
  steer(g,350);
  run(g,.3);
  assert.equal(projectStroke(g,g.pull).hit,false);
  steer(g,270);
  run(g,.15);
  assert.equal(projectStroke(g,g.pull).hit,true);
  cancel(g);
  assert.equal(g.flight,null);
  jump(g,ideal(g));
  jump(g,ideal(g));
  assert.ok(g.queued);
  cancel(g);
  run(g,2);
  assert.equal(g.hits,1);
  assert.equal(g.queued,null);
});

test('crest: short, overshot and wrong-side landings break the run but immediately allow recovery', () => {
  for(const [power,reason] of [[24,'short'],[155,'long'],[-74,'side']]) {
    const g=voyage();
    jump(g,power);
    run(g,.8);
    assert.equal(g.last.miss,reason);
    assert.equal(g.streak,0);
    const z=g.z;
    jump(g,ideal(g));
    assert.ok(g.flight.hit);
    run(g,.8);
    assert.equal(g.streak,1);
    assert.ok(g.z>z);
  }
});

test('crest: every landing still leaves a reachable wave, even after a long series of misses', () => {
  const g=voyage();
  let seed=2617;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<1500;i++) {
    const pull=ideal(g);
    assert.ok(Math.abs(pull)<=156 && Math.abs(pull)>=24);
    assert.ok(projectStroke(g,pull).hit);
    const before=g.z;
    jump(g,i%5 ? (rand()<.5?1:-1)*(24+132*rand()) : pull);
    run(g,.8);
    assert.ok(g.z>before && g.origin.z<ridge(g).z);
    assert.equal(g.waves.length,10);
    assert.equal(g.flight,null);
    g.events.length=0;
  }
});

test('crest: no fixed-rhythm auto-hit, identical outcome at 30/60/120 Hz', () => {
  for(const fps of [30,60,120]) {
    const g=voyage();
    for(let i=0;i<30*fps;i++){
      steer(g,195+85*Math.sin(i/fps*2*Math.PI));
      advance(g,1/fps);
    }
    assert.ok(g.attempts>42);
    assert.ok(g.hits<g.attempts*.42);
    const accurate=voyage();
    for(let i=0;i<24;i++){
      jump(accurate,ideal(accurate));
      run(accurate,.7,fps);
    }
    assert.equal(accurate.streak,24);
  }
});
