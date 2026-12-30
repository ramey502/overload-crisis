import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyLog } from '../labs/catboat/daily.mjs';
import { homeScene, rememberDelivery, souvenirLine } from '../labs/catboat/harbour.mjs';
import { dockLayout, dockPresence, layout } from '../labs/catboat/view.mjs';
import { advance, steer, voyage } from '../labs/catboat/boat.mjs';

test('only successful deliveries collect souvenirs, on the real sea even in the second lap', () => {
  const log = dailyLog({ island: 12 }, 1);
  for (const [at, bits] of [[6.55,0], [14.999,0], [15,1], [15.8,1], [44,1], [72,3], [82,7]]) {
    rememberDelivery(log, { at, clear: false });
    assert.equal(log.keepsakes, bits);
  }
  const before = homeScene(log, 1);
  assert.equal(before.fresh, 6);
  assert.match(souvenirLine(before.fresh), /风暴海/);
  assert.equal(before.flag, false);
  rememberDelivery(log, { at: 120, clear: true });
  log.bestClears = 1;
  const next = dailyLog(log, 2);
  assert.equal(next.keepsakes, 15);
  assert.equal(homeScene(next).fresh, 0);
  assert.ok(homeScene(next).flag);
  assert.equal(souvenirLine(homeScene(next).fresh), undefined);
});

test('a restored personal star raises the flag without inventing prior destinations', () => {
  assert.equal(dailyLog({ island: 33, bestClears: 1 }, 100).keepsakes, 8);
  for (const keepsakes of [8, 16, -1, '7', 1.3, Infinity, undefined])
    assert.equal(dailyLog({ island: 33, keepsakes }, 100).keepsakes, 0);
  assert.equal(dailyLog({ island: 0, bestClears: 4, keepsakes: 7 }, 100).keepsakes, 0);
});

test('the same beach changes its routine across days and lights up at night without consuming progress', () => {
  const log = dailyLog({ island: 33, keepsakes: 3 }, 12);
  const original = structuredClone(log);
  for (const [hour, night] of [[5,true],[6,false],[17,false],[18,true]]) {
    const time = Date.parse('2026-12-29T00:00:00+08:00') + hour*3600000;
    const home = homeScene(log, 3, time);
    assert.equal(home.night, night);
    assert.deepEqual(home, homeScene(log, 3, time));
  }
  const routines = [12,13,14].map(day => homeScene(dailyLog(log, day)).routine);
  assert.equal(new Set(routines).size, 3);
  assert.deepEqual(original, log);
});

test('the camera fits both early flags and late docks between title and deck', () => {
  for (const h of [580,667,736,844,960]) {
    const v = layout(h, 53, 34);
    for (const [island, bestClears] of [[0,0],[4,0],[18,1],[50,0],[1000,1]]) {
      for (const lost of [false,true]) {
        const g = { lost, cats: Array(lost ? 16 : 4) };
        const { y, z, mid, centre, scale } = dockLayout(v, g, { island, bestClears });
        const right = island >= 50 ? 223 : bestClears ? 203 : 185;
        assert.ok(195 + (right-centre)*scale <= 390);
        assert.ok(195 - (centre+24)*scale >= 0);
        assert.ok(y - 85*scale >= mid + (lost ? 72 : 50)*z);
        assert.ok(y + 14*scale < v.water - (lost ? 45 : 120*v.scale));
      }
    }
  }
});

test('restarting skips the arrival and departure shots, with an independent return on every spill', () => {
  const run = { g: voyage(101,0,true,false,true) };
  assert.equal(dockPresence(run), 1);
  steer(run.g, .4);
  advance(run.g, .08);
  assert.ok(dockPresence(run) < 1);
  for (let i=0;i<3;i++) {
    steer(run.g, 1);
    for(let j=0;j<100 && !run.g.lost;j++) advance(run.g, .05);
    assert.ok(run.g.lost);
    for(let j=0;j<4;j++) advance(run.g, .1);
    assert.ok(dockPresence(run) > 0 && dockPresence(run) < 1);
    assert.equal(dockPresence({ ...run, rescue: {} }), 0);
    run.retry = true;
    run.g = voyage(i,0,true,false,true);
    steer(run.g, -.5);
    advance(run.g, 1/60);
    assert.equal(dockPresence(run), 0);
    assert.equal(run.g.aim, -.5);
  }
});
