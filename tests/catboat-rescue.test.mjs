import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, dressCrew, nextOffshorePickup, release, steer, voyage, WARN } from '../labs/catboat/boat.mjs';
import { scoreFor, shareInfo, readInvite } from '../labs/catboat/daily.mjs';
import { capture, createRecorder, findRescue, restoreRescue } from '../labs/catboat/rescue.mjs';

// Keep an independent copy of the actual frames to check the handoff against.
function crossing(seed, condition = 0, steerUntil = 0, hz = 10, {short = false, legacy = false} = {}) {
  const g = voyage(seed, condition, short, legacy), recorder = createRecorder();
  dressCrew(g, 3, 127);
  const frames = new Map();
  for (let i = 0; i < hz * 125 && !g.lost; i++) {
    steer(g, g.time < steerUntil ? -3.5 * g.angle - .56 * g.omega : 0);
    advance(g, 1 / hz);
    capture(recorder, g);
    g.events.length = 0;
    if (g.time >= steerUntil - 5 && Math.abs(g.angle) > .09)
      frames.set(g.time, structuredClone(g));
  }
  assert.ok(g.lost);
  const score = scoreFor(g, seed);
  const token = findRescue(recorder, score);
  assert.match(token, /^[a-zA-Z0-9_-]+$/);
  const { query } = shareInfo({ ...score, rescue: token });
  assert.ok(query.length < 1024);
  const invite = readInvite(Object.fromEntries(new URLSearchParams(query)));
  const resumed = restoreRescue(invite.rescue, invite);
  assert.ok(resumed?.started && !resumed.lost && !resumed.transfer);
  return { token, score, resumed, actual: frames.get(resumed.time), end: g };
}

function checkFrame(resumed, actual) {
  assert.ok(actual && !actual.lost && !actual.transfer && !actual.sweep);
  assert.deepEqual(resumed.events, []);
  for (const field of [
    'time', 'clock', 'remainder', 'next', 'releasedAt', 'lastSave', 'angle', 'omega',
    'aim', 'lean', 'water', 'rock', 'heave', 'draft', 'condition', 'seed', 'sea', 'guest',
    'count', 'delivered', 'nextPickup', 'side', 'fat', 'quick', 'streak', 'saves',
    'warning', 'drag', 'helped', 'legacy', 'short', 'harborSize', 'surgeUntil',
  ]) assert.deepEqual(resumed[field], actual[field], field);
  assert.equal(resumed.cats.length, actual.cats.length);
  for (const [i, cat] of resumed.cats.entries()) {
    const live = actual.cats[i];
    for (const field of ['id', 'side', 'fat', 'coat', 'guest', 'mass', 'wake'])
      assert.equal(cat[field], live[field], field);
    for (const field of ['x', 'v', 'landed']) assert.ok(Math.abs(cat[field] - live[field]) < .0001);
    assert.ok(Math.abs(cat.row - live.row) < .002);
    assert.ok(Math.abs(cat.drop - live.drop) <= 4);
    assert.ok(Math.abs(cat.spring - live.spring) < .001);
  }
}

function saveBoat(g, end) {
  // A player sees the tilt, points at the high side and readjusts at 5 Hz.
  while (!g.lost && g.time < end.time + .6) {
    steer(g, Math.round(-14 * g.angle) / 4);
    advance(g, .1);
    advance(g, .1);
  }
  assert.ok(!g.lost && g.count >= end.count && g.time >= end.time + .6);
}

test('a handoff is the original moving, tilted boat and can outlast the actual spill', () => {
  for (const hz of [30, 60, 120]) {
    const { token, score, resumed, actual, end } = crossing(126, 0, 0, hz);
    assert.ok(end.time - resumed.time >= 2 && end.time - resumed.time <= 4);
    assert.ok(Math.abs(resumed.angle) > WARN);
    checkFrame(resumed, actual);
    saveBoat(resumed, end);
    // With the original neutral input the same boat still capsizes.
    const idle = restoreRescue(token, score);
    while (!idle.lost && idle.time <= end.time) advance(idle, 1 / hz);
    assert.ok(idle.lost);
    assert.equal(idle.time, end.time);
    assert.equal(idle.count, end.count);
    assert.equal(idle.seed, end.seed);
  }
});

test('the title clock, partial physics step and a lifted finger round-trip independently', () => {
  const g = voyage(0, 3), recorder = createRecorder();
  for (let i = 0; i < 31; i++) advance(g, 1 / 57);
  steer(g, 0);
  for (let i = 0; i < 700 && !g.lost; i++) {
    if (i === 17) release(g);
    advance(g, 1 / 57);
    capture(recorder, g);
  }
  assert.ok(g.lost);
  const score = scoreFor(g, 0);
  const r = restoreRescue(findRescue(recorder, score), score);
  assert.ok(!r.drag && r.releasedAt > 0 && r.clock > r.time && r.remainder > .001);
  while (!r.lost && r.time <= g.time) advance(r, 1 / 57);
  for (const field of ['time', 'clock', 'remainder', 'releasedAt', 'seed', 'count', 'ended'])
    assert.equal(r[field], g[field], field);
});

test('the saved opening determines how many skiffs it takes to clear the deck', () => {
  for (const short of [false, true]) {
    const g = voyage(42, 2, short), recorder = createRecorder();
    for (let i = 0; i < 40 && !g.lost; i++) {
      steer(g, .54);
      advance(g, .1);
      capture(recorder, g);
    }
    assert.ok(g.lost);
    const score = scoreFor(g, 42);
    const token = findRescue(recorder, score);
    // The snapshot owns the route even if the separate challenge flag changes.
    const r = restoreRescue(token, { ...score, short: !short });
    assert.equal(r.short, short);
    assert.equal(r.legacy, false);
    assert.equal(r.nextPickup, short ? 7 : 9);
    const deliveries = [];
    while (!r.lost && !r.homeAt && r.time < 30) {
      steer(r, -3.5 * r.angle - .56 * r.omega);
      advance(r, .1);
      for (const e of r.events) if (e.type === 'deliver') deliveries.push([e.count, e.home]);
      r.events.length = 0;
    }
    assert.deepEqual(deliveries, short ? [[4, false], [5, true]] : [[4, false], [4, false], [4, true]]);
    assert.equal(r.delivered, r.harborSize);
    assert.equal(r.cats.length, 0);
    assert.equal(r.nextPickup, nextOffshorePickup(r));
  }
});

test('after a pickup the invitation retains the crew, guest, forecasts and upcoming ferry', () => {
  const { resumed, actual, end, score } = crossing(42, 2, 10);
  checkFrame(resumed, actual);
  assert.ok(resumed.delivered > 0 && resumed.cats[0].id !== 0);
  assert.equal(resumed.cats.find(c => c.id === 8).guest, 3);
  assert.equal(resumed.sea.condition, 2);
  assert.ok(resumed.sea.wind.start + resumed.sea.wind.duration > resumed.time);
  // Keep the crew size, ordering and arrival count valid but swap in a
  // previously delivered cat in place of a required final passenger.
  const replace = id => [{ ...actual.cats[0], id: 3 }, ...actual.cats.filter(c => c.id !== id)];
  for (const cats of [replace(5), replace(8), actual.cats.map(c => c.id === 5 ? { ...c, fat: false } : c)]) {
    const recorder = createRecorder();
    capture(recorder, { ...actual, cats });
    assert.equal(findRescue(recorder, score), null);
  }
  const next = resumed.nextPickup;
  saveBoat(resumed, end);
  assert.ok(resumed.nextPickup > next);
});

test('after the empty crossing only the third new arrival can be handed off', () => {
  for (const short of [false, true]) {
    const g = voyage(42, 2, short);
    for (let size = 0; size <= 3; size++) {
      while (!g.lost && g.time < 32 && (g.transfer || g.delivered < g.harborSize || g.cats.length < size)) {
        steer(g, -3.5 * g.angle - .56 * g.omega);
        advance(g, .1);
      }
      assert.equal(g.cats.length, size);
      assert.equal(g.delivered, g.harborSize);
      // Hold danger constant so a calm deck cannot mask a bad crew limit.
      const frame = { ...g, angle: .21, omega: 0 };
      const score = { ...scoreFor(g, 42), tenths: Math.round(g.time * 10) + 19 };
      const recorder = createRecorder();
      capture(recorder, frame);
      const token = findRescue(recorder, score);
      if (size < 3) assert.equal(recorder.frames.length, 0);
      else checkFrame(restoreRescue(token, score), frame);
    }
  }
});

test('offshore rescue keeps the cleared deck history and the next variable stop', () => {
  for (const short of [false, true]) {
    const { resumed, actual, end, score } = crossing(short ? 126 : 42, 2, 45, 10, { short });
    checkFrame(resumed, actual);
    assert.ok(resumed.delivered > resumed.harborSize);
    assert.ok(resumed.cats.every(c => c.id >= resumed.harborSize));
    const next = nextOffshorePickup(resumed);
    assert.equal(resumed.nextPickup, next);
    for (const invalid of [
      { nextPickup: next + 1 },
      { surgeUntil: actual.count + 6 },
      { surgeUntil: actual.count + .5 },
      { cats: [{ ...actual.cats[0], id: 5 }, ...actual.cats.slice(1)] },
    ]) {
      const recorder = createRecorder();
      capture(recorder, { ...actual, ...invalid });
      assert.equal(findRescue(recorder, score), null);
    }
    saveBoat(resumed, end);
    for (let i = 0; i < 220 && !resumed.lost && resumed.count < next; i++) {
      steer(resumed, -3.5 * resumed.angle - .56 * resumed.omega);
      advance(resumed, .1);
    }
    assert.ok(!resumed.lost && resumed.nextPickup > next);
    assert.equal(resumed.nextPickup, nextOffshorePickup(resumed));
  }
});

test('after a won or missed sweep a relay keeps the fast arrivals but no personal honours', () => {
  for (const [seed, condition, until, won] of [[506960, 0, 50, true], [42, 2, 46.5, false]]) {
    const { token, score, resumed, actual, end } = crossing(seed, condition, until);
    checkFrame(resumed, actual);
    assert.equal(actual.clears, Number(won));
    assert.equal(actual.clearAt !== null, won);
    assert.ok(actual.surgeUntil > actual.count);
    assert.equal(resumed.sweep, null);
    assert.equal(resumed.clears, 0);
    assert.equal(resumed.clearAt, null);

    const recorder = createRecorder();
    capture(recorder, resumed);
    assert.equal(findRescue(recorder, score), token);
    const idle = restoreRescue(token, score);
    while (!idle.lost && idle.time <= end.time) {
      steer(idle, 0);
      advance(idle, .1);
    }
    for (const field of ['time', 'count', 'next', 'nextPickup', 'surgeUntil', 'seed'])
      assert.equal(idle[field], end[field], field);
    saveBoat(resumed, end);
    assert.equal(resumed.surgeUntil, 0);
  }
});

test('a v2 invitation from before offshore sweeps keeps its opening and next stop', () => {
  const token =
    '19DiMAICA5AGAAwAAPM4_DxALv______eUAu______95PPNcAAAAAABAMfmZmZmZVwAAAAAAAAAAwBAAAAAAAAA_yuFHrhR64Q' +
    'AAAAAAAAAAv7Ub1dWt2aS_v6xghKQF_gAAAAAAAAAAQAoupofAlb4_uwJOHPmowDyaoZpjT8fVAAnpAAAAAMJRFr3DJAYzQEIi' +
    'IkAo8zMzMzMNAArsAiEAAL84mQ7DNFJDP81wpEArzMzMzMx5AAvlAAAAAEKFO97EF14RPaPXCkAu2ZmZmZkV';
  const score = { seed: 42, count: 12, tenths: 174, condition: 2, short: true };
  const g = restoreRescue(token, score);
  assert.equal(g.short, true);
  assert.equal(g.legacy, false);
  assert.equal(g.delivered, 9);
  assert.equal(g.nextPickup, 18);
  assert.equal(g.surgeUntil, 0);
  const recorder = createRecorder();
  capture(recorder, g);
  assert.equal(findRescue(recorder, score), token);
  saveBoat(g, { count: score.count, time: score.tenths / 10 });
});

test('legacy handoffs keep the old ferry sequence and safely support three cats on deck', () => {
  const { resumed, actual, end, score } = crossing(0xffffffff, 2, 95, 10, { legacy: true });
  checkFrame(resumed, actual);
  assert.equal(resumed.nextPickup, 63);
  assert.equal(resumed.cats.length, 5);
  assert.equal(resumed.count, resumed.delivered + resumed.cats.length);
  saveBoat(resumed, end);
  assert.equal(resumed.nextPickup, 66);

  // The three-cat minimum usually occurs in transit. Isolate the codec
  // boundary without letting an unfinished transfer into the recording.
  for (const size of [2, 3, 4]) {
    const recorder = createRecorder();
    const frame = { ...actual, cats: actual.cats.slice(-size), delivered: actual.count - size };
    capture(recorder, frame);
    const token = findRescue(recorder, score);
    if (size < 3) {
      assert.equal(token, null);
      continue;
    }
    const replay = restoreRescue(token, score);
    checkFrame(replay, frame);
    saveBoat(replay, end);
  }
});

test('a legacy 20-cat invitation can be rescued and relayed off the new route', () => {
  // Captured before the ferry cadence changed, with the original 65th pickup.
  const token =
    'GT9Z9gECAxABAEAABFmWVkBAWMAAAAAG1UBYwAAAAAbVPR7vAAAAAABAWQzJ1S_CiQAAAAAAAAAAQFW4AAAABC4_w4yijy' +
    'PoRz_av0UEPC8uAAAAAAAAAAA4N-BLye8W-wAAAAAAAAAAQAMypC_ztjXAN5wTlcDm8kAmTZDADUPjACzoFSUAAMKdLVRB' +
    'y8flQdllF0BSPu7u7u_TAC3sAQ4AAMIhLapBgSj3Qc27XEBSnEREREV6AC7lAAAAAEChuOpBwbAmQcO8L0BS67u7u703AC' +
    '_iAQ4AAEI_JSi_ioRcQbh180BTwzMzMzT9ADDxHi0rAEKuFwRAsFoAQayXCEBTpVVVVVdzADHpMZUAAMKXBZJB8PIKQaCa' +
    'ckBUBMzMzM8-ADLsHdgAAMIRcdNBUrZ7QZUJr0BUYZmZmZxcADPjHHEAAEDIsCBBry7oQYlKlUBVPEREREdYADThJT0AAE' +
    'JOmcNAUQ4DQXsI0UBVHd3d3eFFADXwQEgVAEKzv0w_6D2RQWat4kBVbu7u7vKdADboTgYAAMKd_LdCB55RQU5JUkBV0IiI' +
    'iIyMADfjOpkAAMIZ8gRBJgBAQTiiYkBWpEREREiTADjlQEYAAEAiX2VBqTbyQSMmSUBWfVVVVVnwADngQf8AAEJEW11BAm' +
    'MyQQu530BW2zMzMzggADrxXckFAEKujYK_1M_wQOz33EBXMAAAAAU3ADvoXNgAAMG1vxjDHQ-sQMS3WEBXgIiIiI4GADzs' +
    'U5AAAEG0KPLDHp1qQJQM9UBX4ZmZmZ9sAD3jZXgAAEK3N83Dln_VQEqae0BYvEREREpoAD7iAAAAAMLUAAAAAAAAP9cTSU' +
    'BZGzMzMzmqAD_xAAAAAELyAAAAAAAAPhThmUBZAIiIiI9W';
  const score = { seed: 0xffffffff, count: 65, tenths: 1008, condition: 2, rescue: token };
  const { query } = shareInfo(score);
  assert.ok(query.length < 1024);
  const invite = readInvite(Object.fromEntries(new URLSearchParams(query)));
  const g = restoreRescue(invite.rescue, invite);
  assert.equal(g.legacy, true);
  assert.equal(g.cats.length, 20);
  assert.equal(g.delivered, 44);
  assert.equal(g.nextPickup, 65);
  const recorder = createRecorder();
  capture(recorder, g);
  assert.equal(findRescue(recorder, score), token);
  saveBoat(g, { time: score.tenths / 10, count: score.count });
  assert.equal(g.nextPickup, 68);
  while (!g.lost && g.time < 110) {
    steer(g, g.time < 105 ? -3.5 * g.angle - .56 * g.omega : 0);
    advance(g, .1);
    capture(recorder, g);
  }
  assert.ok(g.lost);
  const reply = scoreFor(g, score.seed);
  const replay = restoreRescue(findRescue(recorder, reply), reply);
  assert.equal(replay.nextPickup, 68);
  assert.equal(replay.delivered, 48);
  saveBoat(replay, g);
  assert.equal(replay.nextPickup, 71);
});

test('unusable, truncated and mismatched invitations safely fall back', () => {
  const { token, score } = crossing(42);
  for (const broken of [null, undefined, 123, {}, [], '', 'X'.repeat(100000), token + 'a',
    token.slice(1), token.slice(36), token + token.slice(-36), token.slice(0, -1) + '='])
    assert.equal(restoreRescue(broken, score), null);
  for (let i = 0; i < token.length; i++) {
    const broken = token.slice(0, i) + (token[i] === 'A' ? 'B' : 'A') + token.slice(i + 1);
    assert.equal(restoreRescue(broken, score), null);
  }
  for (const changed of [
    { seed: 43 }, { seed: -1 }, { seed: 2 ** 32 }, { count: score.count + 1 },
    { count: 0 }, { tenths: score.tenths + 1 }, { tenths: NaN }, { condition: 1 },
    { condition: 4 }, { condition: '0' }, { condition: null },
  ]) assert.equal(restoreRescue(token, { ...score, ...changed }), null);
  assert.equal(restoreRescue(token, null), null);
});

test('opening, calm, transfer, expired and already unsalvageable snapshots are skipped', () => {
  const { score, actual } = crossing(42);
  function attempt(changes, target = score) {
    const recorder = createRecorder();
    capture(recorder, { ...actual, ...changes });
    return findRescue(recorder, target);
  }
  assert.ok(attempt({}));
  assert.equal(attempt({ started: false }), null);
  assert.equal(attempt({ lost: true }), null);
  assert.equal(attempt({ angle: 0, water: 0 }), null);
  assert.equal(attempt({ transfer: { arrived: true } }), null);
  assert.equal(attempt({ sweep: { start: actual.time } }), null);
  assert.equal(attempt({ surgeUntil: actual.count + 1 }), null);
  assert.equal(attempt({}, { ...score, tenths: score.tenths + 20 }), null);
  assert.equal(attempt({ angle: .61, omega: 2, water: .999 }), null);
  assert.equal(attempt({ omega: Infinity }), null);
  assert.equal(attempt({ next: NaN }), null);
  assert.equal(attempt({ nextPickup: actual.nextPickup - 1 }), null);
  assert.equal(attempt({ nextPickup: actual.count + 5 }), null);
  assert.equal(attempt({ cats: actual.cats.map(c => ({ ...c, v: NaN })) }), null);
});
