import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, approachingTender, dressCrew, steer, STEP, voyage, waveExposure } from '../labs/catboat/boat.mjs';
import { dailyLog, menuTitle, readInvite, scoreFor, shareInfo } from '../labs/catboat/daily.mjs';

const balance = (g, dt = .05) => {
  steer(g, -3.5 * g.angle - .56 * g.omega);
  advance(g, dt);
};

test('real skiffs take the whole first family once, with the orange cat last and no reset', () => {
  for (const short of [false, true]) for (const weather of [0, 1, 2, 3]) {
    const g = voyage(126, weather, short);
    dressCrew(g, 4, 0);
    const stops = [], home = new Set(), landed = new Set(g.cats);
    let loneOrange = false, empty = false, crossings = 0, firstReturn = false, preview;
    for (let i = 0; i < 540 && !firstReturn; i++) {
      const before = g.time;
      balance(g);
      assert.ok(g.started && g.drag && !g.lost && Math.abs(g.time - before - .05) < 1e-8);
      const trip = g.transfer;
      const coming = approachingTender(g);
      if (coming && !preview) preview = coming;
      for (const e of g.events) {
        if (e.type === 'board') {
          assert.equal(e.cat.id, landed.size);
          landed.add(e.cat);
          if (trip?.start > before) {
            assert.ok(preview && preview.until > 1.1);
            assert.equal(trip.side, preview.side);
            preview = null;
            stops.push(g.count);
          }
          if (g.homeAt != null) {
            assert.ok(!e.cat.fat && e.cat.wake <= g.time);
            assert.ok(g.time - g.homeAt < 1.6 && g.time - g.homeAt > 1.4);
            firstReturn = true;
          }
        }
        if (e.type === 'deliver') {
          for (const c of trip.cats) {
            assert.ok(landed.has(c) && !home.has(c));
            home.add(c);
          }
          assert.equal(e.count, trip.cats.length);
          if (e.home) {
            crossings++;
            assert.ok(loneOrange && empty);
            assert.equal(trip.cats.at(-1).id, 5);
            assert.ok(trip.cats.some(c => c.guest === 4));
            assert.equal(g.cats.length, 0);
            assert.equal(g.delivered, g.harborSize);
            assert.match(menuTitle(g), /全到家/);
          }
        }
      }
      g.events.length = 0;
      if (trip?.finale && trip.cats.length && !trip.lastPose) {
        assert.equal(g.cats.length, 1);
        assert.ok(g.cats[0].fat && g.cats[0] === trip.lastCat);
        loneOrange = true;
      }
      if (trip?.lastPose && !trip.arrived) {
        assert.ok(!g.cats.length && g.homeAt == null);
        assert.equal(g.delivered, g.harborSize - trip.cats.length);
        empty = true;
      }
      const flying = trip && !trip.arrived ? trip.cats : [];
      const accounted = [...g.cats, ...flying, ...home];
      assert.equal(accounted.length, g.count);
      assert.equal(new Set(accounted).size, landed.size);
      assert.equal(g.delivered, home.size);
    }
    assert.deepEqual(stops, short ? [7, 9] : [9, 11, 12]);
    assert.ok(firstReturn && crossings === 1);
    assert.ok(short ? g.homeAt > 9 && g.homeAt < 13 : g.homeAt > 15 && g.homeAt < 22);
  }
});

test('a spill just before the last jump never credits the orange cat or claims a full rescue', () => {
  for (const short of [true, false]) {
    const g = voyage(42, 0, short);
    for (let i = 0; i < 450 && g.cats.length !== 1; i++) balance(g);
    assert.equal(g.cats.length, 1);
    g.angle = .65;
    g.omega = .2;
    advance(g, STEP);
    assert.ok(g.lost && g.homeAt === null);
    assert.equal(g.delivered, g.harborSize - 1);
    const share = shareInfo({ ...scoreFor(g, 42), delivered: g.delivered });
    assert.match(share.title, /大橘/);
    const invite = readInvite(Object.fromEntries(new URLSearchParams(share.query)));
    assert.equal(invite.delivered, g.delivered);
    assert.equal(!!invite.short, short);
  }
});

test('neither opening can clear itself and older daily saves start with the full trip', () => {
  assert.equal(dailyLog({ day: 12, best: 88, island: 300 }, 12).harborCleared, false);
  assert.equal(dailyLog({ day: 12, harborCleared: true }, 13).harborCleared, false);
  for (const short of [false, true]) {
    const g = voyage(126, 0, short);
    steer(g, 0);
    for (let i = 0; i < 240 && !g.lost; i++) advance(g, .1);
    assert.ok(g.lost && g.homeAt == null && g.delivered < g.harborSize);
  }
});

test('offshore groups of skiffs lighten a crowded deck repeatedly and change the roll with draft', () => {
  const g = voyage(126);
  let peaks = 0, dips = 0, atPeak = false, crew = Infinity, swell, joined = 0;
  const intervals = new Set();
  let prior;
  for (let i = 0; i < 1600; i++) {
    balance(g, .1);
    assert.ok(!g.lost && Number.isFinite(g.angle + g.omega + g.rock + g.draft));
    const trip = g.transfer;
    if (trip && trip.start > g.homeAt && g.homeAt && trip.start !== prior?.start) {
      if (prior) {
        intervals.add(g.count - prior.count);
        assert.ok(trip.start - prior.start >= 3.05);
      }
      prior = { start: trip.start, count: g.count };
    }
    for (const e of g.events) if (e.home) joined++;
    g.events.length = 0;
    if (g.count < g.harborSize + 8) continue;
    assert.ok(g.cats.length >= 1 && g.cats.length <= 18);
    if (g.cats.length <= 2) assert.ok(g.sweep || g.surgeUntil);
    assert.equal(g.count, g.delivered + g.cats.length + (trip && !trip.arrived ? trip.cats.length : 0));
    if (!atPeak && g.cats.length >= 15) {
      swell = waveExposure(g);
      peaks++;
      atPeak = true;
    }
    if (atPeak && g.cats.length <= 5 && waveExposure(g) > swell + .2) {
      dips++;
      atPeak = false;
    }
    crew = Math.min(crew, g.cats.length);
  }
  assert.equal(joined, 1);
  assert.ok(peaks >= 2 && dips >= 2 && crew === 1);
  assert.ok(intervals.has(0)); // The gold boat can dock before a single new kitten arrives.
  assert.ok(intervals.has(2) && Math.max(...intervals) >= 7);
});

test('on the same sea a steady crossing earns a real last jump, a miss leaves a passenger and the next wave', () => {
  for (const precise of [false, true]) {
    const g = voyage(506960);
    let offered, preview, last, decision, land, next, clearEvents = 0;
    for (let i = 0; i < 560; i++) {
      if (!precise && g.sweep && !g.sweep.resolved) steer(g, -.8 * g.angle + .06);
      else steer(g, -3.5*g.angle - .56*g.omega);
      advance(g, .1);
      assert.ok(!g.lost && g.started && g.drag);
      if (g.sweep && !offered) offered = g.sweep;
      if (approachingTender(g)?.sweep) {
        preview = approachingTender(g);
        assert.ok(g.next - g.time > 2.4);
      }
      if (g.transfer?.sweep && !last) {
        last = g.transfer.lastCat;
        assert.equal(g.transfer.side, preview.side);
        assert.ok(g.cats.includes(last));
      }
      if (offered?.resolved && !decision) {
        decision = g.time;
        assert.equal(offered.won, precise);
        assert.equal(g.clears, 0);
        assert.equal(g.clearAt, null);
        assert.equal(g.cats.length === 0, precise);
        assert.equal(g.cats.includes(last), !precise);
        assert.equal(g.transfer.cats.includes(last), precise);
        if (precise) assert.match(menuTitle(g), /最后一只跳上金旗船/);
        else assert.doesNotMatch(menuTitle(g), /金旗船|最后|全到家/);
      }
      for (const e of g.events) {
        if (e.clear) {
          assert.ok(!e.home && g.delivered === g.count);
          assert.equal(g.transfer.cats.at(-1), last);
          assert.equal(g.clears, ++clearEvents);
          land = g.clearAt;
        } else if (decision && e.type === 'board' && !next) next = e.cat.landed;
      }
      g.events.length = 0;
      assert.equal(g.count, g.delivered + g.cats.length + (g.transfer && !g.transfer.arrived ? g.transfer.cats.length : 0));
    }
    assert.ok(next && g.sweep === null && g.count >= 30);
    if (precise) {
      assert.ok(land - decision > .8 && next - land >= 1.64);
      assert.equal(clearEvents, 1);
      assert.equal(g.clears, 1);
    } else {
      assert.ok(next - decision < 1.3);
      assert.equal(g.clears, 0);
    }
  }
});
