import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, LAST_JUMP, previewCat, STEP, steer, voyage } from '../labs/catboat/boat.mjs';
import { deckGesture, floatGesture, openingWake } from '../labs/catboat/reactions.mjs';
import { drawCat } from '../labs/catboat/cats.mjs';

test('the first nudge reaches the moving sleeper before takeoff and never changes the voyage', () => {
  const g = voyage(42, 0, false, false, true);
  function at(age) {
    while (!g.transfer || g.time - g.transfer.start < age) {
      assert.ok(!g.lost && g.time < 6);
      steer(g, -3.5 * g.angle - .56 * g.omega);
      advance(g, STEP);
    }
    const before = structuredClone(g);
    const scene = openingWake(g);
    for (const cat of g.cats) deckGesture(g, cat, scene, false);
    assert.deepEqual(g, before);
    return scene;
  }
  assert.equal(openingWake(g), undefined);
  const { orange, helper, paw, bubble, asleep } = at(.47);
  assert.ok(asleep && orange.fat && helper.coat === 3 && bubble === 1);
  const dx = helper.x + paw.x * paw.side - (orange.x - 16);
  const dy = paw.y - helper.row + orange.row + 38;
  assert.ok(Math.hypot(dx, dy) < 8);
  const pop = at(.62);
  assert.ok(!pop.asleep && pop.surprise > .9 && pop.burst > 0 && pop.burst < 1);
  const stretch = at(.93);
  assert.ok(stretch.yawn > .9 && !stretch.paw && !stretch.surprise);
  assert.deepEqual(g.cats, [orange]);
  const gather = at(1.18);
  assert.ok(gather.crouch > .9 && !gather.yawn);
  assert.equal(at(LAST_JUMP), undefined);
  assert.ok(!g.cats.length && g.transfer.cats.includes(orange));
});

test('old and offshore crossings have no scripted wake-up, and waves yield to danger', () => {
  const g = voyage(7);
  const cat = g.cats[1];
  g.transfer = { finale: true, start: 0, lastCat: cat };
  assert.equal(openingWake(g), undefined);
  assert.equal(openingWake({ ...g, compact: true, short: true }), undefined);
  assert.equal(openingWake({ ...g, compact: true, transfer: { ...g.transfer, sweep: true } }), undefined);
  g.transfer = null;
  g.time = 2;
  g.lastSave = 1.8;
  for (const c of g.cats) assert.ok(deckGesture(g, c).relief > .9);
  assert.equal(deckGesture(g, cat, null, true).wave, 1);
  g.quick = true;
  g.fat = false;
  g.next = 2.75;
  g.lastSave = -4;
  const arriving = previewCat(g);
  assert.equal(deckGesture(g, g.cats.at(-1)).waveSide, g.side);
  assert.equal(floatGesture(g, arriving, .69).waveSide, -g.side);
  g.angle = .28;
  assert.equal(deckGesture(g, cat, null, true), undefined);
  assert.equal(floatGesture(g, arriving, .69), undefined);
  assert.ok(deckGesture(g, g.cats[0]).brace > 0);
  g.cats[1].row = 50;
  assert.equal(deckGesture(g, g.cats[0]), undefined);
});

test('waving and yawning reuse the same coat sheet and keep the canvas transform balanced', () => {
  const noop = () => {};
  let depth = 0, sheets = 0;
  const c = new Proxy({
    save() { depth++; },
    restore() { assert.ok(depth-- > 0); },
    createLinearGradient: () => ({ addColorStop: noop }),
    drawImage(_, ...coords) { assert.ok(coords.every(Number.isFinite)); },
  }, { get: (target, key) => target[key] ?? noop });
  const art = { canvas() { sheets++; return { getContext: () => c }; } };
  for (const pose of [{}, { wave: 1 }, { wave: .5, waveSide: -1 }, { yawn: 1 }, { surprise: 1 }]) {
    drawCat(c, art, { ...pose, fat: true, time: 1 });
    assert.equal(depth, 0);
  }
  assert.equal(sheets, 1);
});
