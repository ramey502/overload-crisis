import test from 'node:test';
import assert from 'node:assert/strict';
import { surf, steer, advance } from '../labs/catboat-surf/motion.mjs';

function hold(g, x, seconds, fps = 60) {
  steer(g, 195 + x);
  for (let i = 0; i < Math.round(seconds * fps); i++) advance(g, 1 / fps);
}

function row(x, fps = 60) {
  const g = surf();
  hold(g, x, .4, fps);
  hold(g, 0, 1.2, fps);
  return g;
}

test('surf starts on either side, with no idle drift, auto-pumping or wait for a wave', () => {
  const g = surf();
  hold(g, 0, 15);
  hold(g, -85, 4);
  assert.ok(g.roll < -.2);
  assert.equal(g.distance, 0);
  assert.equal(g.strokes, 0);
  hold(g, 0, .2);
  assert.ok(g.speed > 2 && g.distance > 0);
  assert.equal(g.wave, null);
  const speed = g.speed, distance = g.distance;
  hold(g, 0, 1);
  assert.ok(g.speed < speed && g.distance > distance);
  assert.equal(g.strokes, 1);
  hold(g, -85, .4);
  hold(g, 0, .3);
  assert.equal(g.strokes, 2);
  hold(g, 0, 20);
  assert.equal(g.speed, 0);
  assert.equal(g.strokes, 2);
  assert.equal(g.jumps, 0);
  assert.equal(row(-85).distance, row(85).distance);
});

test('surf rewards a considered stroke over skimming, burying a rail or frantic sliding', () => {
  const clean = row(85);
  assert.ok(clean.distance > row(35).distance * 2);
  assert.ok(clean.distance > row(140).distance * 2);
  function carve(period, width) {
    const g = surf();
    for (let i = 0; i < 60 * 12; i++) {
      steer(g, 195 + width * Math.sin(2 * Math.PI * i / 60 / period));
      advance(g, 1 / 60);
    }
    return g;
  }
  const onBeat = carve(1.1, 85);
  assert.ok(onBeat.jumps >= 1);
  assert.ok(onBeat.distance > carve(.38, 155).distance * 1.35);
  assert.ok(onBeat.distance > carve(.24, 85).distance * 2);
});

test('surf catches an approaching crest once, even if a second stroke immediately follows', () => {
  const boosted = surf(), calm = surf();
  boosted.wave = { gap:2, passed:null, caught:false };
  for (const g of [boosted, calm]) {
    hold(g, 82, .4);
    hold(g, 0, .25);
    hold(g, -80, .25);
    hold(g, 0, .25);
    assert.equal(g.strokes, 2);
  }
  assert.equal(boosted.jumps, 1);
  assert.equal(calm.jumps, 0);
  assert.ok(boosted.distance > calm.distance + 1);
  const idle = surf();
  idle.wave = { gap:2, passed:null, caught:false };
  hold(idle, 0, 2);
  assert.equal(idle.distance, 0);
  assert.equal(idle.jumps, 0);
  assert.equal(idle.wave, null);
});

test('surf impulses agree at 30, 60 and 120 Hz and duplicate touch events add no energy', () => {
  const ref = row(85);
  for (const fps of [30, 120]) {
    const other = row(85, fps);
    // Only the fractional time left after fixed steps has round-off error.
    assert.ok(Math.abs(other.remainder - ref.remainder) < 1e-12);
    assert.deepEqual({ ...other, remainder:ref.remainder }, ref);
  }
  const g = surf();
  for (let i = 0; i < 96; i++) {
    for (let j = 0; j < 7; j++) steer(g, i < 24 ? 280 : 195);
    advance(g, 1 / 60);
  }
  assert.deepEqual(g, ref);
});
