import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, floatSide, previewCat, steer, voyage } from '../labs/catboat/boat.mjs';
import { readInvite, scoreFor, shareInfo } from '../labs/catboat/daily.mjs';
import { capture, createRecorder, findRescue, restoreRescue } from '../labs/catboat/rescue.mjs';

const balance = g => steer(g, -3.5*g.angle - .56*g.omega);
const query = result => Object.fromEntries(new URLSearchParams(shareInfo(result).query));

function trace(seed, short, mixed, hz, seconds) {
  const g = voyage(seed, 0, short, false, true, mixed);
  const log = [], forecast = new Map();
  let burst = false, quick = false;
  for (let i=0; i<seconds*hz; i++) {
    if (i % (hz / 10) === 0) balance(g);
    if (!forecast.has(g.count + 2)) {
      const before = structuredClone(g);
      for (let ahead=0; ahead<=2; ahead++) {
        const side = floatSide(g, ahead), id = g.count + ahead;
        if (mixed && forecast.has(id)) assert.equal(side, forecast.get(id));
        forecast.set(id, side);
      }
      assert.deepEqual(g, before);
    }
    const side = g.side;
    advance(g, 1/hz);
    assert.ok(!g.lost);
    for (const e of g.events) {
      if (e.type !== 'board') continue;
      const cat = e.cat;
      assert.equal(side, cat.side);
      if (mixed) assert.equal(forecast.get(cat.id), cat.side);
      log.push({id:cat.id, side, fat:cat.fat, at:cat.landed});
      if (mixed && log.length >= 3)
        assert.ok(log.at(-2).side !== side || log.at(-3).side !== side);
      if (g.surgeUntil) burst = true;
      if (g.quick) assert.ok(!quick && !g.fat);
      quick = g.quick;
      if (g.fat) {
        const wind = g.sea.wind;
        assert.ok(!g.cats.some(c => c.fat && c.side === g.side && c.wake > g.next));
        assert.ok(g.side !== wind.side || g.next <= wind.start-1.2 || g.next >= wind.start+wind.duration);
      }
    }
    g.events.length = 0;
  }
  return { log, burst, clears:g.clears, delivered:g.delivered };
}

test('mixed rails vary from the opening, include pairs on either side and keep the original notices and landing clock', () => {
  const starts = new Set(), pairs = new Set();
  for (let seed=0; seed<24; seed++) {
    const fresh = trace(seed, true, true, 20, 12).log;
    const old = trace(seed, true, false, 20, 12).log;
    starts.add(fresh[0].side);
    for (let i=1; i<fresh.length; i++)
      if (fresh[i].side === fresh[i-1].side) pairs.add(fresh[i].side);
    assert.deepEqual(fresh.map(cat => cat.at), old.map(cat => cat.at));
  }
  assert.deepEqual(starts, new Set([-1,1]));
  assert.deepEqual(pairs, starts);
  for (const seed of [0,42,0xffffffff]) {
    const a = trace(seed, false, true, 60, 44);
    assert.ok(a.burst);
    assert.deepEqual(a.log.slice(0,2).map(c => c.side), [1,-1]);
    assert.deepEqual(trace(seed, false, true, 120, 44), a);
  }
});

test('the original compact gold-boat route still clears on its original controls', () => {
  const old = trace(247, false, false, 20, 37.5);
  assert.equal(old.clears, 1);
  assert.equal(old.delivered, 15);
  assert.deepEqual(old.log.slice(2,5).map(c => c.side), [-1,1,-1]);
});

test('old and new relays resume the correct rails mid-burst without any extra snapshot bytes', () => {
  for (const short of [false,true]) for (const [mixed,chain,version] of [[false,false,4],[true,false,5],[true,true,6],[true,true,7]]) {
    const seed = 42, g = voyage(seed, 2, short, false, true, mixed, chain, version === 7);
    while (g.time < 45 && !g.lost && !(g.surgeUntil && !g.sweep && !g.transfer && g.cats.length >= 3)) {
      balance(g);
      advance(g,.1);
    }
    assert.ok(g.surgeUntil > g.count);
    g.angle = .21;
    g.omega = 0;
    const recorder = createRecorder();
    capture(recorder,g);
    const score = scoreFor(g,seed);
    score.tenths += 21;
    const rescue = findRescue(recorder,score);
    assert.equal(rescue.length, (129 + 27*g.cats.length)*4/3);
    const fields = query({...score, rescue});
    assert.equal(fields.cb, String(version));
    if (mixed) assert.equal(restoreRescue(rescue, readInvite({...fields,cb:chain?'5':'6'})),null);
    if (chain) assert.equal(restoreRescue(rescue, readInvite({...fields,cb:version===6?'7':'6'})),null);
    const invite = readInvite(fields);
    assert.equal(restoreRescue(rescue,readInvite({...fields,cb:mixed?'4':'5'})),null);
    const restored = restoreRescue(rescue, invite);
    assert.ok(restored);
    assert.equal(g.surgeUntil, restored.surgeUntil);
    const relay = createRecorder();
    capture(relay,restored);
    assert.equal(findRescue(relay,invite),rescue);
    for (let i=0; i<100; i++) {
      assert.equal(previewCat(restored).side, previewCat(g).side);
      assert.equal(restored.next, g.next);
      for (const boat of [g,restored]) {
        balance(boat);
        advance(boat,.1);
        assert.ok(!boat.lost);
      }
    }
  }
});
