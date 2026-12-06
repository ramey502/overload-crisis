import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import {
  challengeQuery,
  chinaDate,
  dailyOrder,
  friendOrder,
  friendStanding,
  readChallengeEntry,
  settledHaul,
  startHaul,
} from '../src/hauling-challenges.mjs';
import { createHaulingRecords } from '../src/hauling-records.mjs';

const midnight = Date.UTC(2026, 11, 2, 16);
const day = 86_400_000;
const haul = (score, delivered = 1, lost = 0) => settledHaul({ score, delivered, lost });
const offers = (game) => game.offers.map(({ id }) => id);
function stabilize(game) {
  for (let i = 0; i < 2400 && game.phase !== 'ready' && game.phase !== 'finished'; i++) game.step();
  assert.ok(['ready', 'finished'].includes(game.phase));
}

test('daily identity uses China midnight and has six fixed rounds with distinct objects', () => {
  assert.equal(chinaDate(midnight - 1), '2026-12-02');
  assert.equal(chinaDate(midnight), '2026-12-03');
  const today = dailyOrder(midnight);
  assert.equal(today.seed, 3281905236);
  assert.notEqual(dailyOrder(midnight - 1).seed, today.seed);
  assert.deepEqual(dailyOrder(midnight + day - 1), today);
  const a = startHaul(Matter, today);
  const b = startHaul(Matter, today);
  const expected = [
    ['square', 'stool'],
    ['small', 'hammer'],
    ['sack', 'pot'],
    ['basket', 'spool'],
    ['hex', 'toolbox'],
    ['long', 'ballast'],
  ];
  for (const run of [a, b]) {
    assert.equal(run.game.vehicle.id, 'trolley');
    for (const [i, pair] of expected.entries()) {
      run.game.placed = i;
      assert.deepEqual(offers(run.game), pair);
      assert.deepEqual(
        run.game.nextOffers.map(({ id }) => id),
        expected[i + 1] ?? [],
      );
    }
    run.game.placed = 6;
    run.autoCheckout();
    assert.equal(run.game.phase, 'ready', 'the player picks the route after the last offer');
    run.game.destroy();
  }
});

test('choosing the first two daily pieces can leave a real gap and pay on the short route', () => {
  const run = startHaul(Matter, dailyOrder(midnight));
  try {
    const { game } = run;
    for (const [id, x] of [['square', 120], ['small', 234], ['sack', 180]]) {
      assert.ok(game.drop(id, x, 500));
      stabilize(game);
    }
    assert.equal(game.fitBonus, 18);
    assert.equal(game.score, 56);
    assert.ok(game.checkout('shortcut'));
    while (game.nextBump === 0) game.step();
    assert.ok(game.brake());
    stabilize(game);
    assert.deepEqual(run.finish(), { ...haul(64, 3), routeName: '颠簸近路', brakedBump: 1 });
  } finally {
    run.game.destroy();
  }
});

test('six real placements auto-checkout, the seventh is unavailable, and early and loss settlements work', () => {
  const config = friendOrder(midnight, 0.31);
  const { game, autoCheckout, finish } = startHaul(Matter, config);
  for (const x of [147, 211, 151, 207, 160, 200]) {
    assert.ok(game.drop(game.offers[0].id, x, game.top - 42));
    stabilize(game);
    autoCheckout();
  }
  assert.equal(game.phase, 'closing');
  assert.deepEqual(game.offers, []);
  assert.equal(game.placed, 6);
  assert.equal(finish(), null);
  stabilize(game);
  assert.deepEqual(finish(), haul(80, 5, 1));
  assert.equal(finish(), null);
  game.destroy();

  for (const lose of [false, true]) {
    const run = startHaul(Matter, config);
    const g = run.game;
    for (let i = 0; i < (lose ? 3 : 1); i++) {
      assert.ok(g.drop(g.offers[0].id, lose ? 45 : 180, 320));
      stabilize(g);
      run.autoCheckout();
    }
    if (!lose) {
      assert.equal(run.finish(), null);
      assert.ok(g.checkout());
      stabilize(g);
    } else assert.equal(g.finishReason, 'loss');
    assert.deepEqual(run.finish(), lose ? haul(0, 0, 3) : haul(22));
    g.destroy();
  }
});

test('friend link round-trips on both platforms and rejects malformed, old and impossible data', () => {
  const order = friendOrder(midnight, 0.31);
  const wire = challengeQuery(order, haul(80, 5, 1));
  const params = () => new URLSearchParams(wire);
  assert.equal(params().size, 8);
  const expected = { page: 'invite', order: { ...order, opponent: haul(80, 5, 1) } };
  assert.deepEqual(readChallengeEntry(params(), midnight), expected);
  assert.deepEqual(readChallengeEntry(Object.fromEntries(params()), midnight + 6 * day), expected);
  assert.equal(friendStanding(haul(80, 4), expected.order.opponent), '平手');
  assert.equal(friendStanding(haul(81, 5), expected.order.opponent), '你赢了');
  assert.equal(friendStanding(haul(70, 5), expected.order.opponent), '好友领先');
  for (const time of [midnight - 1, midnight + 7 * day])
    assert.match(readChallengeEntry(params(), time).message, /已失效/);
  for (const [key, value] of [
    ['vehicleId', 'tricycle'],
    ['seed', '4294967296'],
    ['challengeMode', 'other'],
    ['inviterScore', '500'],
    ['inviterDropCount', '2'],
    ['inviterDeliveredCount', '4.2'],
    ['inviterDeliveredCount', ' 5'],
  ]) {
    const query = params();
    query.set(key, value);
    assert.equal(readChallengeEntry(query, midnight).page, 'invalid', key);
  }
  const duplicate = params();
  duplicate.append('seed', '5');
  assert.equal(readChallengeEntry(duplicate, midnight).page, 'invalid');
  const old = params();
  old.set('sequenceVersion', '9');
  assert.match(readChallengeEntry(old, midnight).message, /版本/);
  assert.equal(readChallengeEntry({ from: 'result', score: '12' }, midnight), null);
  const daily = new URLSearchParams(challengeQuery(dailyOrder(midnight), haul(16)));
  assert.deepEqual(readChallengeEntry(daily, midnight + day), { page: 'home' });
});

test('settled local history preserves the best, isolates modes, bounds history and survives save failures', () => {
  let now = midnight;
  let canWrite = true;
  const data = new Map();
  const storage = {
    now: () => now,
    read: (key) => data.get(key),
    write(key, value) {
      if (!canWrite) throw new Error('quota');
      data.set(key, JSON.parse(JSON.stringify(value)));
    },
  };
  const records = createHaulingRecords(storage);
  const secondTab = createHaulingRecords(storage);
  const order = dailyOrder(now);
  assert.equal(records.today(), null);
  const presented = haul(22);
  const outcome = records.finish(order, presented);
  assert.equal(outcome.newBest, true);
  assert.equal(outcome.saved, true);
  Object.assign(presented, outcome);
  assert.doesNotThrow(() => JSON.stringify(presented));
  assert.deepEqual(data.get('one-more-daily-challenges-v4').entries[0].best, haul(22));
  assert.equal(secondTab.finish(order, haul(12)).newBest, false);
  assert.equal(secondTab.today().best.score, 22);
  assert.equal(records.finish(order, haul(22)).newBest, false);
  assert.equal(records.today().best.score, 22);
  assert.equal(records.today().latest.score, 22);
  assert.equal(records.today().count, 3);
  now += day;
  records.finish(order, haul(16));
  assert.equal(records.today(), null);
  assert.equal(records.dailyHistory()[0].count, 4);
  assert.equal(records.dailyHistory()[0].latest.score, 16);
  for (let i = 0; i < 8; i++) {
    now += day;
    records.finish(dailyOrder(now), haul(12));
    records.finish(friendOrder(now), haul(16));
  }
  assert.deepEqual([...data.keys()].sort(), [
    'one-more-daily-challenges-v4',
    'one-more-friend-challenges-v1',
  ]);
  assert.equal(data.get('one-more-daily-challenges-v4').entries.length, 7);
  assert.equal(data.get('one-more-friend-challenges-v1').entries.length, 7);
  assert.equal(createHaulingRecords(storage).today().best.score, 12);
  canWrite = false;
  assert.equal(records.finish(dailyOrder(now), haul(22)).saved, false);
  assert.equal(records.today().best.score, 22);
  assert.equal(createHaulingRecords(storage).today().best.score, 12);
});

test('scores from the old daily stay in history and do not compete with the new freight', () => {
  const order = dailyOrder(midnight);
  const old = { date: order.date, count: 1, best: haul(110, 5), latest: haul(110, 5) };
  const data = new Map([['one-more-daily-challenges-v1', { version: 1, rule: 1, sequence: 1, entries: [old] }]]);
  const storage = { now: () => midnight, read: key => data.get(key), write: (key, value) => data.set(key, value) };
  const records = createHaulingRecords(storage);
  assert.equal(records.today(), null);
  assert.deepEqual(records.dailyHistory(), [old]);
  assert.equal(records.finish(order, haul(36)).newBest, true);
  assert.deepEqual(createHaulingRecords(storage).today().best, haul(36));
  assert.deepEqual(data.get('one-more-daily-challenges-v1').entries, [old]);
});
