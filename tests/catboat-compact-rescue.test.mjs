import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, dressCrew, nextOffshorePickup, steer, voyage } from '../labs/catboat/boat.mjs';
import { readInvite, scoreFor, shareInfo } from '../labs/catboat/daily.mjs';
import { capture, createRecorder, findRescue, restoreRescue } from '../labs/catboat/rescue.mjs';

const seed = 42;
const balance = g => -3.5 * g.angle - .56 * g.omega;

function handoff(short, aim, steerUntil = 0) {
  const g = voyage(seed, 2, short, false, true), recorder = createRecorder();
  dressCrew(g, 3, 127);
  while (!g.lost && g.time < 65) {
    steer(g, g.time < steerUntil ? balance(g) : aim);
    advance(g, .1);
    capture(recorder, g);
  }
  assert.ok(g.lost);
  const score = { ...scoreFor(g, seed), delivered: g.delivered };
  const token = findRescue(recorder, score);
  assert.ok(token && token.length <= 892);
  const { query } = shareInfo({ ...score, rescue: token });
  assert.ok(query.length < 1024);
  const invite = readInvite(Object.fromEntries(new URLSearchParams(query)));
  const r = restoreRescue(invite.rescue, invite);
  assert.ok(r?.compact && !r.legacy && r.short === short);
  assert.equal(restoreRescue(token, { ...invite, compact: false }), null);
  assert.equal(restoreRescue(token, { ...invite, short: !short }), null);
  const relay = createRecorder();
  capture(relay, r);
  assert.equal(findRescue(relay, invite), token);
  return r;
}

test('a first rescue can start on the opening pair or with the orange cat asleep on deck', () => {
  for (const [aim, size] of [[.2, 2], [0, 3]]) {
    const r = handoff(false, aim);
    assert.equal(r.cats.length, size);
    assert.equal(r.nextPickup, 4);
    assert.equal(r.fat, size === 2);
    if (size === 3) {
      const orange = r.cats[2];
      assert.ok(orange.fat && orange.side === 1 && orange.landed > 0 && orange.wake > r.time);
    }
    while (!r.lost && !r.homeAt && r.time < 10) {
      steer(r, balance(r));
      advance(r, .1);
    }
    assert.equal(r.delivered, 4);
    assert.equal(r.cats.length, 0);
    assert.equal(r.nextPickup, nextOffshorePickup(r));
  }
});

test('a repeat voyage has four original passengers and a newly landed fifth cat', () => {
  const r = handoff(true, .2);
  assert.equal(r.harborSize, 0);
  assert.equal(r.nextPickup, nextOffshorePickup(r));
  assert.equal(r.cats[2].guest, 2);
  assert.equal(r.cats.length, 5);
  assert.ok(r.cats.slice(0, 4).every(cat => cat.side === 0 && cat.wake === -2));
  const arrival = r.cats[4];
  assert.ok(arrival.fat && arrival.side === 1 && arrival.landed > 0 && arrival.wake > r.time);
});

test('a relay after the first crossing needs three arrivals and tolerates rounded landing ages', () => {
  const g = voyage(seed, 2, false, false, true);
  const skipped = new Set();
  while (!g.lost && g.time < 20) {
    steer(g, balance(g));
    advance(g, .1);
    if (g.delivered !== 4 || g.transfer) continue;
    if (g.cats.length >= 3) {
      // Find a frame where rounding the age would put the landing after the wake.
      const first = g.cats[0];
      if (g.time - Math.fround(g.time - first.landed) > first.wake) break;
      continue;
    }
    const recorder = createRecorder();
    capture(recorder, { ...g, angle: .21, omega: 0 });
    assert.equal(recorder.frames.length, 0);
    skipped.add(g.cats.length);
  }
  assert.ok(skipped.has(1) && skipped.has(2));
  assert.deepEqual(g.cats.map(cat => cat.id), [4, 5, 6]);
  const recorder = createRecorder();
  capture(recorder, { ...g, angle: .21, omega: 0 });
  const score = { ...scoreFor(g, seed), tenths: Math.round(g.time * 10) + 19 };
  const r = restoreRescue(findRescue(recorder, score), score);
  assert.equal(r.delivered, 4);
  assert.ok(r.cats.every(cat => cat.side && cat.landed > 0 && cat.landed <= cat.wake));
});

test('a compact offshore relay retains the fast arrivals but no personal sweep credit', () => {
  for (const [short, until] of [[false, 37], [true, 23]]) {
    const r = handoff(short, 0, until);
    assert.ok(r.delivered > r.harborSize && r.surgeUntil > r.count);
    assert.equal(r.nextPickup, nextOffshorePickup(r));
    assert.equal(r.clears, 0);
    assert.equal(r.clearAt, null);
  }
});
