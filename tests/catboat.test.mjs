import test from 'node:test';
import assert from 'node:assert/strict';
import { approach, FLIGHT } from '../labs/catboat/boarding.mjs';
import { voyage, steer, advance, release, STEP, WARN, WET, clamp, previewCat } from '../labs/catboat/boat.mjs';

function run(g, seconds, hz = 60) {
  for (let frame = 0; frame < Math.round(seconds * hz); frame++) advance(g, 1 / hz);
}

test('a short thumb sweep moves the hull before release, on either side', () => {
  for (const side of [-1, 1]) {
    const g = voyage(4);
    const still = voyage(4);
    steer(still, 0);
    // 56 logical pixels in eight frames, then a short hold and lift.
    for (let frame = 1; frame <= 12; frame++) {
      steer(g, side * .4 * Math.min(1, frame / 8));
      advance(g, 1/60);
      advance(still, 1/60);
    }
    assert.ok(side * (g.angle - still.angle) > 2 * Math.PI / 180);
    assert.equal(g.aim, side * .4);
    release(g);
    run(g, .4);
    assert.ok(side * g.angle > .075);
    assert.ok(Math.abs(g.angle) < WET);
    assert.equal(g.water, 0);
  }
});

test('a reversal brakes the hull within 50 ms and carries the crew through level', () => {
  for (const side of [-1, 1]) {
    const g = voyage(1);
    steer(g, side * .65);
    run(g, .42);
    const before = side * g.angle;
    assert.ok(before > .14 && side * g.omega > 0);
    steer(g, -side * .65);
    run(g, .05);
    assert.ok(side * g.omega < 0);
    assert.ok(side * g.angle < before + .01);
    run(g, .35);
    assert.ok(side * g.angle < 0);
    assert.equal(g.water, 0);
  }
});

test('a held edge gives time to reverse, duplicate touch events never pump the roll', () => {
  const a = voyage(42), b = voyage(42);
  steer(a, 1);
  for (let frame = 0; frame < 75; frame++) {
    for (let repeat = 0; repeat < 4; repeat++) steer(b, 1);
    advance(a, 1/60);
    advance(b, 1/60);
    assert.equal(a.angle, b.angle);
    assert.equal(a.omega, b.omega);
    assert.equal(a.water, 0);
  }
  steer(a, -1);
  run(a, .95);
  assert.equal(a.lost, false);
  assert.ok(Math.abs(a.angle) < .1);
});

test('the first landing dips the hull over several frames and makes a single soft rebound', () => {
  const g = voyage(42);
  steer(g, 0);
  while (g.count === 5) advance(g, STEP);
  assert.ok(g.rock > 0 && g.rock < 2);
  run(g, .08);
  assert.ok(g.rock > 5 && g.rock < 9);
  run(g, .24);
  assert.ok(g.rock < 0 && g.rock > -2);
  run(g, .5);
  assert.ok(Math.abs(g.rock) < .1);
});

test('the animated opening is safe until the first gesture', () => {
  const g = voyage(1);
  run(g, 20);
  assert.equal(g.time, 0);
  assert.equal(g.lost, false);
  assert.equal(g.count, 5);
  steer(g, .8);
  assert.equal(g.aim, .8);
  const x = g.cats[2].x;
  advance(g, STEP);
  assert.ok(g.cats[2].x > x);
});

test('swipes reverse immediately, including on arrival frames, with a short re-grip window', () => {
  const g = voyage(42);
  steer(g, 0);
  run(g, 1.2);
  steer(g, 1);
  run(g, .1);
  assert.equal(g.count, 6);
  assert.ok(g.cats[2].v > 0);
  steer(g, -1);
  run(g, 1/30);
  assert.equal(g.aim, -1);
  assert.ok(g.cats[2].v < 0);
  release(g);
  run(g, .05);
  assert.equal(g.aim, -1);
  run(g, .5);
  assert.ok(Math.abs(g.aim) < .1);
  steer(g, .72);
  assert.equal(g.aim, .72);
});

test('30, 60 and 120 Hz give the same roll and crew for identical gestures', () => {
  const results = [30, 60, 120].map(hz => {
    const g = voyage(4);
    steer(g, 0);
    run(g, 2, hz);
    steer(g, -.9);
    run(g, .5, hz);
    release(g);
    run(g, 1, hz);
    return [g.angle, g.omega, g.count, g.aim, ...g.cats.map(c => c.x)];
  });
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual(results[0], results[2]);
});

test('a player can right a dipping rail, yet idling earns no saves', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const idle = voyage(seed);
    steer(idle, 0);
    run(idle, 13);
    assert.equal(idle.saves, 0);
    assert.equal(idle.lost, true);
    assert.ok(idle.time >= 6);
    assert.equal(idle.events.filter(e => e.type === 'end').length, 1);
    const g = voyage(seed);
    steer(g, 0);
    run(g, 2.6);
    assert.ok(g.angle > WARN);
    steer(g, -1);
    run(g, .9);
    assert.equal(g.saves, 1);
    assert.ok(Math.abs(g.angle) < .1);
    assert.equal(g.lost, false);
  }
});

test('long play keeps the active deck bounded while counting all arrivals', () => {
  const g = voyage(126);
  for (let i = 0; i < 900; i++) {
    steer(g, clamp(-g.angle * 3.5 - g.omega * .56, -1, 1));
    advance(g, .1);
    g.events.length = 0;
    assert.ok(!g.lost);
    if (g.count < g.harborSize || g.count > g.harborSize + 2) {
      if (g.sweep || g.surgeUntil) assert.ok(g.cats.length || g.sweep?.won || g.clears);
      else assert.ok(g.cats.length >= 3);
    }
    assert.ok(g.cats.length <= 18);
    assert.ok(g.cats.every(c => Number.isFinite(c.row + c.x)));
  }
  assert.ok(g.count > 40);
});

test('launch is on the ring and the last airborne pose meets the moving deck', () => {
  for (const h of [580, 844, 940]) {
    const v = {water: h * .622, scale: Math.min(1.035, h / 673)};
    for (const side of [-1, 1]) for (const fat of [true, false]) {
      const cat = previewCat({count: 8, side, fat, next: 3});
      for (const tilt of [-.48, 0, .48]) {
        const deck = v.water - 52 * v.scale;
        const start = approach(v, cat, FLIGHT, 3 - FLIGHT, tilt, deck);
        assert.equal(start.x, start.ringX);
        assert.equal(start.y, start.ringY - 6);
        const end = approach(v, cat, 0, 3, tilt, deck);
        const x = 195 + (Math.cos(tilt) * cat.x + Math.sin(tilt) * 6) * v.scale;
        const y = deck + (Math.sin(tilt) * cat.x - Math.cos(tilt) * 6) * v.scale;
        assert.ok(Math.abs(end.x - x) < 1e-6);
        assert.ok(Math.abs(end.y - y) < 1e-6);
        assert.equal(end.tilt, tilt);
      }
    }
  }
});

test('the sleeping orange cat rests on the deck when the others run away', () => {
  const g = voyage(13);
  steer(g, 0);
  run(g, 1.5);
  const big = g.cats[5];
  assert.equal(big.row, 0);
  const behind = g.cats[4];
  assert.ok(behind.row > 22);
  steer(g, -1);
  run(g, .55);
  assert.ok(behind.x < 10);
  assert.ok(behind.row <= 1);
  assert.equal(big.row, 0);
  assert.ok(big.wake > g.time);
});

test('crowded passengers do not remain suspended after losing support', () => {
  const g = voyage(37);
  const unsupported = new Map();
  let peak = 0;
  for (let i = 0; i < 4200; i++) {
    if (i % 6 === 0) steer(g, -3.1 * g.angle - g.omega * .48 + Math.sin(i / 6.7) * .18);
    advance(g, 1/60);
    peak = Math.max(peak, g.cats.length);
    for (const cat of g.cats) {
      const contact = cat.row <= 24 || g.cats.some(other =>
        other.row < cat.row && Math.abs(cat.x - other.x) < 49 && cat.row - other.row < 56);
      const frames = contact ? 0 : 1 + (unsupported.get(cat.id) || 0);
      unsupported.set(cat.id, frames);
      assert.ok(frames < 10);
    }
  }
  assert.equal(peak, 15);
  assert.ok(g.cats.length >= 3 && g.cats.length < peak);
  assert.equal(g.cats.length + g.delivered + (g.transfer?.arrived ? 0 : g.transfer?.cats.length || 0), g.count);
  assert.ok(g.count > 24);
});

test('a rising rail immediately sheds water and level crowded boats never sink by weight', () => {
  for (const side of [-1, 1]) {
    const g = voyage(1);
    Object.assign(g, { angle: side * .47, omega: -side * .48, water: .998 });
    steer(g, -side * .85);
    advance(g, .1);
    assert.ok(Math.abs(g.angle) > WET && g.water < .998 && !g.lost);
    for (let i = 0; i < 16; i++) {
      steer(g, -g.angle * 3.5 - g.omega * .56);
      advance(g, .1);
    }
    assert.ok(g.water === 0 && !g.lost);
    const dipping = voyage(1);
    Object.assign(dipping, { angle: side * .47, omega: side * .48, water: .998 });
    steer(dipping, side);
    advance(dipping, STEP);
    assert.ok(dipping.lost && dipping.water === 1);
    const extreme = voyage(1);
    Object.assign(extreme, { angle: side * .634, omega: side * .48 });
    steer(extreme, side);
    advance(extreme, STEP);
    assert.ok(extreme.lost && extreme.water < .1);
  }
});

test('legacy rescue - tenders remove real passengers, keep the score, and never interrupt steering or arrivals', () => {
  for (const condition of [0,1,2,3]) {
    const g = voyage(126, condition, false, true);
    const landed = new Set(g.cats), home = new Set();
    let peak = 0, minimum = Infinity, rebound = false;
    const stops = [], crew = [];
    for (let i = 0; i < 1300; i++) {
      const trip = g.transfer;
      const draft = g.draft;
      const before = g.time;
      const count = g.count;
      const wasFull = !!trip?.cats.length;
      steer(g, -3.5*g.angle - .56*g.omega);
      advance(g, .1);
      assert.ok(!g.lost && Math.abs(g.time - before - .1) < 1e-8);
      assert.ok(g.count >= count && g.cats.length >= 3 && g.cats.length <= 15);
      peak = Math.max(peak, g.cats.length);
      minimum = Math.min(minimum, g.cats.length);
      if (trip && !wasFull && trip.cats.length) {
        stops.push(count);
        crew.push(g.cats.length);
        if (stops.length === 1) assert.ok(g.time > 8 && g.time < 11);
        const awake = g.cats.filter(cat => cat.wake <= trip.start + .7);
        assert.ok(awake.length >= 2);
        if (count < 21) {
          assert.equal(trip.cats.length, 2);
          assert.ok(g.cats.some(cat => cat.id === 8));
        } else {
          assert.ok(trip.cats.length >= 2 && trip.cats.length <= 4);
          if (trip.cats.some(cat => cat.fat)) assert.ok(awake.every(cat => cat.fat));
        }
        assert.ok(g.cats.every((cat, i) => !i || cat.id > g.cats[i - 1].id));
        rebound ||= g.draft < draft && g.rock < 0;
        for (const cat of trip.cats) {
          assert.ok(landed.has(cat) && !g.cats.includes(cat) && !home.has(cat));
          assert.ok(cat.wake <= g.time);
        }
      }
      for (const event of g.events) {
        if (event.type === 'board') landed.add(event.cat);
        if (event.type === 'deliver') {
          assert.equal(g.transfer.cats.length, event.count);
          for (const cat of g.transfer.cats) home.add(cat);
        }
      }
      g.events.length = 0;
      const airborne = g.transfer && !g.transfer.arrived ? g.transfer.cats.length : 0;
      assert.equal(g.count, landed.size);
      assert.equal(g.delivered, home.size);
      assert.equal(g.count, g.cats.length + airborne + home.size);
    }
    assert.equal(peak, 15);
    assert.equal(minimum, 3);
    assert.deepEqual(stops.slice(0, 4), [9, 13, 17, 21]);
    assert.ok(stops.slice(4).every((count, i) => count === 24 + 3 * i));
    assert.deepEqual(crew.slice(0, 8), [7, 9, 11, 11, 10, 9, 8, 7]);
    assert.ok(stops.length > 20 && rebound && home.size >= 80);
  }
});

test('legacy rescue - a sparse or sleepy deck skips a tender and resumes on the next scheduled pickup', () => {
  for (const size of [3, 5]) {
    const g = voyage(126, 0, false, true);
    g.cats = g.cats.slice(0, size);
    if (size === 5) g.cats.slice(2).forEach(cat => { cat.wake = 2; });
    Object.assign(g, { count: 23, delivered: 23 - size, nextPickup: 24, next: STEP });
    steer(g, 0);
    advance(g, STEP);
    assert.equal(g.count, 24);
    assert.equal(g.transfer, null);
    assert.equal(g.nextPickup, 27);
    for (let i = 0; i < 100 && !g.transfer; i++) {
      steer(g, -3.5 * g.angle - .56 * g.omega);
      advance(g, .1);
    }
    assert.equal(g.count, 27);
    assert.ok(g.transfer);
    assert.equal(g.nextPickup, 30);
  }
});

test('legacy rescue - an inherited pickup off the new cadence keeps its stop before switching to three arrivals', () => {
  const g = voyage(126, 0, false, true);
  const stops = [];
  for (let i = 0; i < 650; i++) {
    steer(g, -3.5 * g.angle - .56 * g.omega);
    advance(g, .1);
    if (g.count === 23 && !g.transfer) g.nextPickup = 25;
    if (g.transfer && !g.transfer.cats.length && g.count !== stops.at(-1)) stops.push(g.count);
  }
  assert.deepEqual(stops.slice(0, 7), [9, 13, 17, 21, 25, 28, 31]);
});
