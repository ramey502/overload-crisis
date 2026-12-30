import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPrepareStars, compareScores, dailyLog, dayNumber, guestFor, hasRainbow,
  readInvite, dailyRoute, rememberBest, scoreFor, shareInfo, nextLandmark,
} from '../labs/catboat/daily.mjs';
import { advance, dressCrew, steer, voyage } from '../labs/catboat/boat.mjs';

test('Beijing midnight rotates guests but keeps the collection, including across a year boundary', () => {
  const before = dayNumber(Date.parse('2026-12-31T15:59:59.999Z'));
  const after = dayNumber(Date.parse('2026-12-31T16:00:00Z'));
  assert.equal(after, before + 1);
  assert.equal(guestFor(dayNumber(Date.parse('2026-12-27T16:00:00Z'))), 0);
  assert.equal(new Set(Array.from({length: 7}, (_, i) => guestFor(after + i))).size, 7);
  assert.equal(guestFor(before), guestFor(before + 7));
  const log = { ...dailyLog(null, before), mask: 22, rounds: 5, best: 19, bestSeed: 0,
    stars: true, tried: true, sailedToday: true };
  assert.deepEqual(dailyLog(log, before), log);
  assert.deepEqual(dailyLog(log, after), {
    ...dailyLog(null, after), mask: 22, previous: { day: before, count: 19, seed: 0 },
  });
  assert.deepEqual(dailyLog({ day: after, mask: -1, rounds: 1.1, best: '42', stars: '1' }, after), dailyLog(null, after));
});

test('a missed day preserves the last active day, and a lower best sets a reachable next goal', () => {
  const first = dailyLog(null, 42);
  assert.equal(rememberBest(first, 24, 0), true);
  assert.equal(rememberBest(first, 24, 98), false);
  assert.equal(rememberBest(first, 22, 77), false);
  assert.equal(hasRainbow(first), false);
  const next = dailyLog(dailyLog(first, 43), 49);
  assert.equal(next.previous.seed, 0);
  assert.equal(next.previous.count, 24);
  rememberBest(next, 8, 112);
  assert.equal(hasRainbow(next), false);
  const later = dailyLog(next, 50);
  assert.equal(later.previous.seed, 112);
  rememberBest(later, 8, 14);
  assert.equal(hasRainbow(later), false);
  rememberBest(later, 9, 15);
  assert.equal(hasRainbow(later), true);
  assert.equal(later.previous.seed, 112);
  assert.equal(dailyLog(later, 51).previous.seed, 15);
  assert.equal(hasRainbow(dailyLog(later, 51)), false);
});

test('legacy records get a goal without inventing a replay, malformed and future scores are ignored', () => {
  const old = { day: 32, mask: 7, rounds: 2, best: 9, tried: true, stars: true };
  const migrated = dailyLog(old, 33);
  assert.equal(migrated.mask, 7);
  assert.deepEqual(migrated.previous, { day: 32, count: 9, seed: null });
  assert.equal(migrated.sailedToday, false);
  rememberBest(migrated, 10, 42);
  assert.ok(hasRainbow(migrated));
  for (const best of [5, 3.5, '15', -1, Infinity])
    assert.equal(dailyLog({ ...old, best }, 33).previous, null);
  assert.equal(dailyLog(old, 31).previous, null);
  assert.equal(dailyLog({ ...old, bestSeed: 0x100000000 }, 33).previous.seed, null);
});

test('only eligible players preload a trial, completing the set removes the ad', () => {
  const log = dailyLog(null, 1);
  assert.equal(canPrepareStars({ ...log, rounds: 1 }), false);
  assert.equal(canPrepareStars({ ...log, rounds: 2 }), true);
  assert.equal(canPrepareStars({ ...log, rounds: 5, mask: 127 }), false);
  assert.equal(canPrepareStars({ ...log, rounds: 5, tried: true }), false);
  assert.equal(canPrepareStars({ ...log, rounds: 5, stars: true }), false);
});

test('the collected guest returns in the middle next morning with the same coat', () => {
  const g = voyage(42);
  dressCrew(g, 6, 0);
  for (let k = 0; k < 100; k++) {
    steer(g, -g.angle * 3.5 - g.omega * .56);
    advance(g, .1);
  }
  const captain = g.cats.find(cat => cat.id === 8);
  const next = voyage(43);
  dressCrew(next, 0, 1 << captain.guest);
  assert.equal(next.cats[2].coat, captain.coat);
  assert.equal(next.cats[2].guest, 6);
  assert.equal(new Set(next.cats.map(c => c.coat)).size, 5);
  dressCrew(next, 0, 0);
  assert.equal(next.cats[2].guest, undefined);
});

test('the island survives a missed day, damaged saves cannot invent a population, and daily seas turn over', () => {
  for (const island of [-1, Number.MAX_SAFE_INTEGER + 1, NaN, '12', 3.25])
    assert.equal(dailyLog({ island }, 53).island, 0);
  assert.equal(dailyLog({ day: 42, replayed: true }, 42).sailedToday, true);
  const second = dailyLog({ day: 42, island: 49, sailedToday: true }, 53);
  assert.equal(second.island, 49);
  assert.equal(second.sailedToday, false);
  assert.deepEqual([0,1,10,50,100,300,1000].map(n => nextLandmark(n)?.[0]), [1,10,50,100,300,1000,undefined]);
  const trips = [42,43,44].map(dailyRoute);
  assert.equal(new Set(trips.map(t => t.seed)).size, 3);
  assert.equal(new Set(trips.map(t => t.condition)).size, 3);
  for (const trip of trips) {
    const score = { ...trip, count: 14, tenths: 179 };
    assert.deepEqual(readInvite(Object.fromEntries(new URLSearchParams(shareInfo(score).query))), score);
  }
});

test('challenge round trips unsigned seeds, scores and tenths, rejecting corrupt fields', () => {
  for (const seed of [0, 126, 4294967295]) {
    const score = scoreFor({count: 11, time: 13.189}, seed);
    assert.equal(score.tenths, 132);
    const query = Object.fromEntries(new URLSearchParams(shareInfo(score).query));
    assert.deepEqual(readInvite(query), score);
    for (const invalid of [{cb:'2'}, {s:'-1'}, {n:'12.7'}, {n:'1'}, {n:'Infinity'}, {t:'0'}, {s:'4294967296'}, {t:null}, {n:[]}, {n:'0x10'}])
      assert.equal(readInvite({...query,...invalid}), null);
    assert.equal(compareScores(score, score), 0);
    assert.ok(compareScores(score, {...score, tenths: 131}) > 0);
    assert.ok(compareScores(score, {...score, count: 12, tenths: 101}) < 0);
  }
  assert.equal(readInvite(undefined), null);
  assert.equal(shareInfo().query, undefined);
});

test('a same-seed challenge repeats all arrivals, headwear never alters control or roll', () => {
  for (let i = 0; i < 7; i++) {
    const standard = voyage(i * 123457);
    const guest = voyage(standard.seed);
    guest.guest = i;
    const orders = [[], []], visitors = [];
    for (let k = 0; k < 250 && !standard.lost; k++) {
      const aim = -standard.angle * 3.5 - standard.omega * .56;
      for (const [index, g] of [standard, guest].entries()) {
        steer(g, aim);
        advance(g, .1);
        for (const e of g.events) if (e.type === 'board') {
          orders[index].push([e.cat.id, e.cat.side, e.cat.fat, e.cat.landed]);
          if (index && e.cat.guest != null) visitors.push([e.cat.id, e.cat.guest, e.cat.fat]);
        }
        g.events.length = 0;
      }
      assert.equal(standard.angle, guest.angle);
      assert.equal(standard.omega, guest.omega);
      assert.equal(standard.lost, guest.lost);
    }
    assert.deepEqual(orders[0], orders[1]);
    assert.deepEqual(visitors, [[8,i,false]]);
    assert.ok(guest.homeAt && guest.cats.every(c => c.guest == null));
  }
});

test('daily sea changes affect actual encounters without changing the opening or permitting an idle delivery', () => {
  const log = condition => {
    const g = voyage(126, condition), order = [];
    const initialWind = g.sea.wind;
    for (let i = 0; i < 570; i++) {
      steer(g, -g.angle * 3.5 - g.omega * .56);
      advance(g, .1);
      for (const e of g.events) {
        if (e.type === 'board') order.push([e.cat.id, e.cat.fat, e.cat.side, e.cat.landed]);
      }
      g.events.length = 0;
    }
    return { order, initialWind };
  };
  const normal = log(0), orange = log(1), gusts = log(2), light = log(3);
  for (const trip of [orange, gusts, light])
    assert.deepEqual(trip.order.slice(0, 3), normal.order.slice(0, 3));
  assert.notDeepEqual(orange.order, normal.order);
  assert.ok(gusts.initialWind.start < normal.initialWind.start);
  assert.notDeepEqual(light.order, normal.order);
  for (let day = 20814; day < 20844; day++) {
    const route = dailyRoute(day);
    const g = voyage(route.seed, route.condition);
    steer(g, 0);
    for (let i = 0; !g.lost && i < 160; i++) advance(g, .1);
    assert.ok(g.lost && g.delivered === 0);
  }
});
