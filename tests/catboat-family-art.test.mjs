import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, dressCrew, steer, voyage } from '../labs/catboat/boat.mjs';
import { startFamily } from '../labs/catboat/family.mjs';
import { familyGesture } from '../labs/catboat/family-art.mjs';
import { drawAccessory } from '../labs/catboat/guests.mjs';
import { drawTender, drawTransfers } from '../labs/catboat/tender.mjs';

const view = { water:361, horizon:220, scale:.86 };

// Identify family members by the actual accessory sprites painted on the
// canvas. Render the airborne and seated passes separately to catch doubles.
function monitor() {
  const noop = () => {};
  const stamps = [];
  let rings = 0;
  const c = new Proxy({
    globalAlpha: 1,
    createLinearGradient: () => ({ addColorStop:noop }),
    drawImage(image, x, y) { stamps.push({ image, x, y }); },
    arc(...args) { assert.ok(args.every(Number.isFinite)); rings++; },
    translate(x,y) { assert.ok(Number.isFinite(x) && Number.isFinite(y)); },
    scale(x,y) { assert.ok(Number.isFinite(x) && Number.isFinite(y)); },
  }, { get:(target,key) => target[key] ?? noop });
  const art = { canvas:() => ({ getContext:() => c }) };
  const samples = [1,2].map(guest => {
    drawAccessory(c,guest,0,art);
    return stamps.at(-1);
  });
  return (g, flight = false) => {
    const before = structuredClone(g);
    stamps.length = rings = 0;
    if (flight) drawTransfers(c,art,view,g,g.angle,view.water-56);
    else drawTender(c,art,view,g,true);
    assert.deepEqual(g,before);
    const [pilot, ribbons] = samples.map(({image,x,y}) =>
      stamps.filter(s => image === s.image && x === s.x && y === s.y).length);
    return { pilot, ribbons, rings };
  };
}

function crossing(pilot, family = true) {
  const g = voyage(171572214, 1, true, false, true, true, true, family);
  dressCrew(g,2,0);
  startFamily(g,pilot);
  return g;
}

function sailTo(g,t) {
  while (!g.lost && g.time < t - 1e-7) {
    steer(g,-3.5*g.angle - .56*g.omega);
    advance(g,.05);
    g.events.length = 0;
  }
  assert.ok(!g.lost);
}

test('the mother greets her kitten, then holds it exactly once on touchdown, beside the returning pilot', () => {
  const draw = monitor();
  for (const pilot of [undefined,1]) {
    const g = crossing(pilot);
    const helm = pilot ?? 0;
    sailTo(g,9.4);
    assert.ok(familyGesture(g,g.kitten).wave > 0);
    assert.deepEqual(draw(g), { pilot:helm, ribbons:1, rings:0 });
    sailTo(g,12.2);
    assert.deepEqual(draw(g), { pilot:helm, ribbons:1, rings:1 });
    sailTo(g,12.6);
    assert.deepEqual(draw(g), { pilot:helm, ribbons:1, rings:0 });
    assert.equal(draw(g,true).ribbons,1);
    sailTo(g,13.1);
    assert.deepEqual(draw(g), { pilot:helm, ribbons:2, rings:0 });
    assert.equal(draw(g,true).ribbons,0);
  }
});

test('old skiffs keep the original light and an uncollected kitten never appears beside its mother', () => {
  const draw = monitor();
  const old = crossing(undefined,false);
  sailTo(old,10.4);
  assert.deepEqual(draw(old), { pilot:0, ribbons:0, rings:0 });
  const g = crossing();
  sailTo(g,12.2);
  while (!g.transfer.closed) {
    g.angle = .2;
    g.omega = 0;
    advance(g,.01);
  }
  assert.ok(g.cats.includes(g.kitten));
  assert.deepEqual(draw(g), { pilot:0, ribbons:1, rings:0 });
  assert.equal(familyGesture(g,g.kitten), undefined);
});

test('hesitation affects only the next passenger and gives way to danger', () => {
  const g = crossing();
  sailTo(g,10.3);
  const trip = g.transfer;
  trip.shy = trip.riders[0];
  trip.charge = trip.beats[0] / 3;
  const before = structuredClone(g);
  assert.ok(familyGesture(g,trip.shy).surprise > .5);
  assert.equal(familyGesture(g,trip.riders[1]), undefined);
  assert.deepEqual(g,before);
  g.water = .1;
  assert.equal(familyGesture(g,trip.shy), undefined);
  assert.equal(familyGesture(g,g.kitten), undefined);
});
