import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, departureTime, exitTime, jumpRate, STEP, steer, voyage } from '../labs/catboat/boat.mjs';

const aim = g => -3.5 * g.angle - .56 * g.omega;
function alongside(family = true) {
  const g = voyage(277, 0, true, false, true, true, true, family);
  for (let i = 0; !g.transfer && i < 300; i++) {
    steer(g, aim(g));
    advance(g, .05);
  }
  assert.equal(g.transfer.riders.length, 4);
  assert.deepEqual(g.transfer.jumps, []);
  g.events.length = 0;
  return g;
}

// Isolate the inclination at each 120 Hz decision from the changing passenger load.
function hold(g, until, angle, water = 0) {
  const trip = g.transfer;
  while (g.time < trip.start + until && !g.lost) {
    Object.assign(g, { angle, water, omega:0 });
    advance(g, STEP);
  }
  assert.ok(!g.lost);
}

test('the steadier the hull, the faster the queue accelerates, with a separate flight and credit per cat', () => {
  const g = alongside(), trip = g.transfer;
  const initial = g.cats.slice();
  hold(g, .6, 0);
  assert.deepEqual(trip.cats, [initial[0]]);
  assert.deepEqual(g.cats, initial.slice(1));
  assert.equal(g.delivered, 0);
  hold(g, 3, 0);
  assert.deepEqual(trip.cats, trip.riders);
  assert.ok(trip.arrived && trip.closed);
  const times = trip.jumps.map(j => j.at);
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  assert.ok(gaps[0] > gaps[1] && gaps[1] > gaps[2]);
  for (const [i, ideal] of [.57,1.24,1.84,2.35].entries()) {
    assert.ok(Math.abs(times[i] - ideal) <= STEP);
    if (i) assert.ok(times[i] > trip.jumps[i-1].landing);
  }
  const sent = g.events.filter(e => e.type === 'deliver');
  assert.deepEqual(sent.map(e => e.total), [1,2,3,4]);
  assert.deepEqual(g.events.filter(e => e.type === 'jump').map(e => e.count), [1,2,3,4]);
  sent.forEach((e,i) => {
    assert.equal(e.count, 1);
    assert.ok(Math.abs(e.at - trip.start - trip.jumps[i].landing) <= STEP);
  });
  const partial = alongside();
  hold(partial, 3.9, -.15);
  assert.equal(partial.delivered, 2);
  assert.ok(partial.transfer.jumps[0].at > times[0]);
  assert.equal(partial.cats.length, partial.count - 2);
  assert.ok(exitTime(partial.transfer) > exitTime(trip));
  assert.ok(departureTime(partial.transfer) > departureTime(trip));
});

test('tipping and taking water freeze the next jump, never a cat already in flight', () => {
  const g = alongside(), trip = g.transfer;
  hold(g, .82, 0);
  const earned = trip.charge, pose = { ...trip.jumps[0] };
  assert.ok(earned > .2 && trip.cats.length === 1);
  hold(g, 1.07, .22);
  hold(g, 1.2, 0, .1);
  assert.ok(trip.waiting);
  assert.equal(trip.charge, earned);
  assert.equal(g.delivered, 1);
  assert.deepEqual(trip.jumps[0], pose);
  assert.ok(g.cats.includes(trip.riders[1]));
  hold(g, 1.68, 0);
  assert.equal(trip.cats.length, 2);
  assert.ok(!trip.waiting);
  hold(g, 3.32, 0);
  assert.equal(g.delivered, 4);
  assert.equal(g.cats.length, g.count - 4);
});

test('missed seats stay on deck and can board the following skiff', () => {
  const g = alongside(), trip = g.transfer;
  hold(g, 3.32, -.2);
  assert.ok(trip.closed && !trip.waiting && !trip.cats.length);
  hold(g, 3.87, 0);
  assert.equal(g.delivered, 0);
  assert.ok(trip.riders.every(cat => g.cats.includes(cat)));
  let next;
  for (let i=0; i<350 && !g.lost && !next?.arrived; i++) {
    steer(g, aim(g));
    advance(g,.05);
    if (g.transfer && g.transfer !== trip) next = g.transfer;
  }
  assert.ok(next?.arrived && !g.lost);
  assert.equal(next.cats.length, 5);
  assert.ok(trip.riders.every(cat => next.cats.includes(cat)));
  assert.equal(g.delivered, 5);
});

test('a spill finishes only launched passengers once, including overlapping v6 flights', () => {
  for (const [time, launched, family] of [[.4,0],[.65,1],[1.31,2],[1.94,3],[2.42,4],[.92,2,false]]) {
    const g = alongside(family);
    hold(g, time, 0);
    g.angle = .7;
    advance(g, .1);
    assert.ok(g.lost);
    for (let i=0;i<30;i++) advance(g,.1);
    assert.equal(g.delivered, launched);
    assert.equal(g.cats.length + g.delivered, g.count);
    assert.equal(g.events.filter(e=>e.type==='deliver').reduce((sum,e)=>sum+e.count,0), launched);
    assert.equal(g.events.filter(e=>e.type==='end').length, 1);
  }
});

test('60 and 120 Hz give the same launch times, even after a mid-chain steering correction', () => {
  const runs = [60, 120].map(hz => {
    const g = alongside(), trip = g.transfer;
    let moved = 0, stalled = false;
    for (let i=0; i<3.7*hz; i++) {
      if (i % (hz/20) === 0) steer(g, trip.jumps.length && moved++ < 7 ? 1 : aim(g));
      advance(g, 1/hz);
      stalled ||= trip.waiting;
    }
    assert.ok(stalled && trip.arrived && g.delivered === 4 && !g.lost);
    return [trip.jumps, g.angle, g.omega, g.events];
  });
  assert.deepEqual(runs[0], runs[1]);
  for (const angle of [-.16,.16,.22]) assert.equal(jumpRate({ angle, water:0 }), 0);
  assert.equal(jumpRate({ angle:0, water:.01 }), 0);
});

test('v6 keeps its original faster rhythm, shorter correction window and unmodified exit', () => {
  const g = alongside(false), trip = g.transfer;
  assert.ok(g.chain && !g.family);
  hold(g, 2.7, 0);
  for (const [i, ideal] of [.49,.87,1.145,1.34].entries())
    assert.ok(Math.abs(trip.jumps[i].at - ideal) <= STEP);
  assert.equal(g.delivered, 4);
  assert.equal(exitTime(trip), 3.05);
  const late = alongside(false);
  hold(late, 2.12, .20);
  hold(late, 3, 0);
  assert.ok(late.transfer.closed && !late.transfer.jumps.length);
  assert.equal(late.delivered, 0);
});

test('a closely following gold skiff keeps its timetable, even when seats are missed', () => {
  const g = alongside();
  for (let i=0; i<300 && !g.sweep && !g.lost; i++) {
    steer(g, aim(g));
    advance(g, .05);
  }
  assert.ok(g.sweep && g.transfer.jumps);
  const first = g.transfer, gold = g.sweep;
  assert.ok(Math.abs(gold.start - first.start - 3.1) < 1e-9);
  assert.equal(exitTime(first), 3.05);
  hold(g, 2.4, -.2);
  assert.ok(first.closed && first.jumps.length === 0);
  hold(g, 3.14, 0);
  assert.equal(g.transfer.start, gold.start);
  assert.ok(g.transfer.sweep && !g.transfer.jumps);
});
