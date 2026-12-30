import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, departureTime, FINAL_LANDING, LAST_JUMP, lessonRate, steer, STEP, sweepSteady, voyage,
} from '../labs/catboat/boat.mjs';

const aim = g => -3.5 * g.angle - .56 * g.omega;
const first = seed => Object.assign(voyage(seed, 0, false, false, true, true), { teachBalance:true });

test('only the first crossing gives full credit for small rolls, partial credit for a wobble and none in water', () => {
  const g = first(1);
  while (!g.transfer && !g.lost && g.time < 5) {
    steer(g, aim(g));
    advance(g, STEP);
  }
  const lesson = g.transfer.lesson;
  for (const [angle, water, rate] of [[.15,0,1],[-.15,0,1],[.23,0,.65],[-.33,0,0],[0,.1,0]]) {
    Object.assign(g, { angle, water });
    assert.equal(lessonRate(g), rate);
    assert.equal(sweepSteady(g), false);
    const before = lesson.progress;
    advance(g, STEP);
    assert.ok(Math.abs(lesson.progress - before - STEP * rate / .9) < 1e-10);
  }
});

test('a late correction saves the orange cat with a complete jump and only one delivery', () => {
  const g = first(1);
  let trip, partial, atJump;
  for (let i = 0; i < 100 && !g.lost; i++) {
    steer(g, i >= 45 && i < 53 ? 1 : aim(g));
    advance(g, .1);
    trip ||= g.transfer;
    if (trip?.lesson.delay > 0 && !trip.lastPose) {
      partial = trip.lesson.progress;
      assert.ok(partial > 0 && partial < 1);
      assert.deepEqual(g.cats, [trip.lastCat]);
      assert.equal(trip.cats.length, 3);
      assert.equal(g.delivered, 0);
    }
    if (trip?.lastPose && !atJump) {
      assert.ok(partial && trip.lesson.progress === 1);
      assert.equal(g.cats.length, 0);
      assert.equal(trip.cats.at(-1), trip.lastCat);
      atJump = trip.lastPose.clock;
    }
  }
  assert.ok(!g.lost && atJump && g.homeAt && g.count > 4);
  assert.ok(Math.abs(atJump - trip.start - trip.lesson.delay - LAST_JUMP) <= STEP);
  assert.ok(Math.abs(g.homeAt - atJump - (FINAL_LANDING - LAST_JUMP)) <= STEP);
  assert.ok(Math.abs(g.homeAt - trip.start - departureTime(trip)) <= STEP);
  assert.deepEqual(g.events.filter(e => e.type === 'deliver'),
    [{type:'deliver', count:4, home:true, clear:false, at:g.homeAt}]);
});

test('a steady first crossing rejoins the same offshore jumps and gold boat at both refresh rates', () => {
  for (const hz of [60, 120]) {
    const g = first(462);
    const direct = voyage(462, 0, false, false, true, true);
    let gold = false;
    for (let i = 0; i < 37 * hz && !g.lost; i++) {
      if (i % (hz / 10) === 0) {
        steer(g, aim(g));
        steer(direct, aim(direct));
      }
      advance(g, 1 / hz);
      advance(direct, 1 / hz);
      if (g.sweep) gold = true;
      if (g.transfer?.lesson) assert.equal(g.transfer.lesson.delay, 0);
      if (i >= 8 * hz && i % hz === 0) assert.deepEqual(g, direct);
    }
    assert.ok(gold && g.homeAt && !g.lost);
    assert.equal(g.clears, 1);
    assert.deepEqual(g, direct);
  }
});
