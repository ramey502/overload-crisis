import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, steer, voyage } from '../labs/catboat/boat.mjs';
import { captainTitle, openSea, passage, swellAt, swellScale, updateWind } from '../labs/catboat/route.mjs';
import { shareInfo } from '../labs/catboat/daily.mjs';
import { APPROACH } from '../labs/catboat/boarding.mjs';
import { drawSea, drawSeaCard } from '../labs/catboat/sea.mjs';

const route = ['harbor', 'blue', 'sunset', 'moon', 'rain', 'dawn'];

test('the captain title uses elapsed sailing time at each crossing and never drops on subsequent circuits', () => {
  const names = ['见习水手', '海豚领航员', '落日船长', '月光船长', '风暴船长', '传奇船长'];
  for (const [i, time] of [0, 7, 15, 24, 34, 44].entries()) {
    assert.equal(captainTitle(time), names[i]);
    if (i) assert.equal(captainTitle(time - .001), names[i - 1]);
  }
  for (const time of [55, 72, 96, 183, 3000]) assert.equal(captainTitle(time), '传奇船长');
  const card = shareInfo({ seed: 0, count: 25, tenths: 440, sailed: 43.98 });
  assert.match(card.title, /风暴船长/);
  assert.equal(card.query, 'cb=1&s=0&n=25&t=440');
});

test('the forecast is read-only, starts after a common opening and points with the peak push', () => {
  const kinds = new Set();
  for (const seed of [0, 1, 126, 0xffffffff]) {
    const sea = openSea(seed);
    for (let i = 0; i <= 70; i++) assert.equal(swellAt(i / 10, sea), swellAt(i / 10));
    for (let i = 0; i < 15; i++) {
      const { start, duration, side, squall } = sea.wind;
      const before = structuredClone(sea);
      kinds.add(side + ':' + squall);
      assert.ok(start >= 9.8 && duration > 1);
      assert.ok(side * swellAt(start + duration / 2, sea) > 0);
      for (const at of [start, start + duration]) {
        assert.ok(Math.abs(swellAt(at - 1e-5, sea) - swellAt(at + 1e-5, sea)) < .001);
      }
      assert.deepEqual(sea, before);
      updateWind(sea, start + duration);
      assert.ok(sea.wind.start - 1.1 > start + duration);
    }
  }
  assert.equal(kinds.size, 4);
  assert.notEqual(swellAt(18, openSea(1)), swellAt(18, openSea(2)));
});

test('quick followers give full notice and replay across different draw rates without stacking heavy cats', () => {
  function sail(hz) {
    const g = voyage(126), log = [];
    let quickCount = 0, previousQuick = false;
    for (let i = 0; i < 75 * hz; i++) {
      if (i % (hz / 20) === 0) steer(g, -3.5 * g.angle - .56 * g.omega);
      advance(g, 1 / hz);
      const forecast = swellAt(g.time + .52, g.sea);
      assert.ok(Number.isFinite(forecast));
      for (const e of g.events) {
        if (e.type !== 'board') continue;
        const { cat } = e;
        const gap = g.next - cat.landed;
        assert.ok(gap >= APPROACH);
        if (g.quick) {
          assert.ok(!previousQuick && !g.fat && gap <= 1.61);
          assert.equal(g.side, -cat.side);
          quickCount++;
        }
        if (g.fat) {
          assert.ok(!g.cats.some(c => c.fat && c.side === g.side && c.wake > g.next));
          const w = g.sea.wind;
          assert.ok(g.side !== w.side || g.next <= w.start - 1.2 || g.next >= w.start + w.duration);
        }
        previousQuick = g.quick;
        log.push([cat.side, cat.fat, cat.landed, g.sea.wind.start, g.sea.wind.side]);
      }
      g.events.length = 0;
    }
    assert.ok(!g.lost && quickCount > 0);
    return [log, g.angle, g.omega];
  }
  assert.deepEqual(sail(60), sail(120));
});

test('dawn stretches across the cycle boundary, then the open seas repeat without the port', () => {
  const crossings = [0, 7, 15, 24, 34, 44, 55, 63, 72, 82, 92, 103];
  const areas = [...route, ...route.slice(1), 'blue'];
  for (const [i, at] of crossings.entries()) {
    const p = passage(at);
    assert.equal(p.area.id, areas[i]);
    assert.equal(p.elapsed, 0);
    if (i < crossings.length - 1) {
      assert.equal(p.next.id, areas[i + 1]);
      assert.equal(p.until, crossings[i + 1] - at);
    }
    if (i > 0) {
      assert.equal(p.from.id, areas[i - 1]);
      assert.equal(p.to.id, areas[i]);
      assert.equal(p.mix, .5);
    }
  }
  assert.equal(passage(48).elapsed, 4);
  assert.equal(passage(48).until, 7);
});

test('the visible weights of all six backdrops are continuous throughout two crossings', () => {
  // Outside a blend, both endpoints become the same area and mix resets to zero.
  function weights(t) {
    const { from, to, mix } = passage(t);
    assert.ok(mix >= 0 && mix <= 1);
    return route.map(id => (from.id === id ? 1 - mix : 0) + (to.id === id ? mix : 0));
  }
  let previous = weights(0);
  for (let frame = 1; frame <= 105 * 60; frame++) {
    const current = weights(frame / 60);
    assert.ok(current.every((value, i) => Math.abs(value - previous[i]) < .006),
      'visible jump on frame ' + frame);
    previous = current;
  }
});

test('swells preserve the opening, ease off between sets and stay smooth through dawn', () => {
  let previous = 1;
  for (let frame = 0; frame <= 105 * 60; frame++) {
    const t = frame / 60;
    const strength = swellScale(t);
    if (t <= 11) assert.equal(strength, 1);
    assert.ok(strength > 0 && strength <= 1);
    assert.ok(Math.abs(strength - previous) < .01, 'sudden swell at ' + t);
    previous = strength;
  }
  for (const t of [14, 23, 31, 38, 44, 48]) assert.ok(swellScale(t) < .8);
  for (const t of [18, 27, 35, 40, 55]) assert.equal(swellScale(t), 1);
});

test('idle and sinking animations keep playing without visiting another sea', () => {
  const g = voyage(42);
  for (let i = 0; i < 100; i++) advance(g, .1);
  assert.ok(g.clock > 9);
  assert.equal(g.time, 0);
  assert.equal(passage(g.time).area.id, 'harbor');
  steer(g, 1);
  for (let i = 0; i < 100 && !g.lost; i++) advance(g, .1);
  assert.ok(g.lost);
  const time = g.time, clock = g.clock;
  for (let i = 0; i < 100; i++) advance(g, .1);
  assert.ok(g.clock > clock + 9);
  assert.equal(g.time, time);
});

test('one uninterrupted voyage can reach dawn and return to dolphin bay', () => {
  const g = voyage(126);
  const visited = [];
  for (let i = 0; i < 580; i++) {
    steer(g, -g.angle * 3.5 - g.omega * .56);
    advance(g, .1);
    const { area } = passage(g.time);
    if (area.id !== visited.at(-1)) visited.push(area.id);
  }
  assert.ok(!g.lost);
  assert.deepEqual(visited, [...route, 'blue']);
  assert.equal(passage(voyage(126).time).area.id, 'harbor');
});

test('a long voyage, a landscape score card and an instant restart reuse three background surfaces', () => {
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const context = new Proxy({
    globalAlpha: 1, createLinearGradient: gradient, createRadialGradient: gradient,
  }, { get: (target, key) => target[key] ?? noop });
  let surfaces = 0;
  const art = {
    harbor: {}, sunset: {}, moon: {},
    canvas() {
      surfaces++;
      return { getContext: () => context };
    },
  };
  const portrait = seconds => drawSea(context, art, {
    h: 844, horizon: 320, water: 525, time: seconds, seconds, rainbowAge: 0,
  });
  for (let t = 0; t <= 120; t++) portrait(t);
  assert.equal(surfaces, 3);
  drawSeaCard(context, art, 26, false);
  portrait(0);
  assert.equal(surfaces, 3);
});
