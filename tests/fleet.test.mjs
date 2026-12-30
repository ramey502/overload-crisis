import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { CAREER_KEY, createCareer, canUseVehicle } from '../src/career.mjs';
import { openRescueBook } from '../src/rescue-play.mjs';
import { SAVE_KEY } from '../src/rescue.mjs';
import { testDrive, trialScores } from '../src/fleet.mjs';
import { createLocalStationServices } from '../src/station-services.mjs';
import { createStation } from '../src/station.mjs';
import { VEHICLES } from '../src/routes.mjs';

const sound = { unlock() {}, play() {} };
function setup(data = {}) {
  const storage = {
    read: (key) => data[key],
    write: (key, value) => {
      data[key] = value;
    },
  };
  const book = openRescueBook(storage);
  const career = createCareer(
    {
      read: () => data[CAREER_KEY],
      write: (value) => {
        data[CAREER_KEY] = value;
      },
    },
    book,
  );
  const services = createLocalStationServices({
    storage,
    career,
    records: { best: () => 0 },
    haulingRecords: { today: () => undefined },
    p3: { flags: {} },
  });
  const started = [];
  const station = createStation({
    services,
    Matter,
    sound,
    start: (config) => started.push(config),
  });
  return { book, career, data, station, started };
}

test('stars unlock each vehicle independently of income and the selected vehicle survives reload', () => {
  const { book, career, data } = setup();
  for (let i = 0; i < 8; i++) {
    const unlocked = () =>
      VEHICLES.filter((v) => canUseVehicle(career.snapshot, v.id)).map((v) => v.id);
    book.record(i, 2);
    if (i === 1 || i === 7) assert.equal(unlocked().length, i === 1 ? 2 : 3);
    book.record(i, 3);
    assert.equal(unlocked().length, i === 0 ? 2 : i < 7 ? 3 : 4);
    if (i === 1 || i === 7) {
      const id = unlocked().at(-1);
      career.prefer({ vehicle: id });
      assert.equal(setup(data).career.snapshot.preferred.vehicle, id);
    }
  }
  assert.equal(career.snapshot.total, 0);
  assert.equal(career.snapshot.runs, 0);
  assert.ok(!('rescueStars' in data[CAREER_KEY]));
  assert.deepEqual(career.credit('after-unlocks', 1200).newVehicles, []);
  assert.equal(setup(data).book.total, 24);
});

test('legacy freight preferences are retained and malformed or noncontiguous star data cannot unlock vehicles', () => {
  const copy = { version: 1, total: 1200, preferred: { vehicle: 'shortbed' } };
  const { career } = setup({ [CAREER_KEY]: copy });
  assert.equal(career.snapshot.preferred.vehicle, 'shortbed');
  const broken = setup({
    [CAREER_KEY]: { ...copy, total: 0, rescueStars: 45 },
    [SAVE_KEY]: '[3,6,3,3,3,3,3,3,3,3]',
  });
  assert.equal(broken.book.total, 3);
  assert.equal(broken.career.snapshot.preferred.vehicle, 'trolley');
  assert.ok(!canUseVehicle(broken.career.snapshot, 'tricycle'));
  assert.equal(broken.career.credit('one', 300).newVehicle.id, 'tricycle');
  assert.equal(broken.career.credit('two', 900).newVehicle.id, 'shortbed');
});

test('browsing and driving a locked vehicle preserve the puzzle world, undo stack, freight and preference', async () => {
  const { station, career, data, started } = setup();
  station.openRescue();
  const run = station.rescue;
  const game = run.game;
  const initial = game.snapshot();
  run.choose(game.pieces.find((p) => p.id === 5));
  for (let i = 0; i < 180 && game.mode === 'moving'; i++) run.frame(i * 17);
  assert.ok(game.canTap);
  const state = game.snapshot();
  run.garage();
  const garage = station.garage;
  garage.shift(-1);
  assert.equal(garage.vehicle.id, 'shortbed');
  garage.equip();
  assert.equal(station.page, 'garage');
  garage.startTrial();
  garage.browse(0);
  assert.equal(garage.vehicle.id, 'shortbed');
  play(garage.trial, '120');
  assert.equal(garage.best, 1);
  garage.back();
  assert.equal(station.page, 'garage');
  garage.startTrial();
  assert.equal(garage.trial.stage, 1);
  garage.back();
  assert.deepEqual(Object.keys(data), ['overload-trial-v1-shortbed']);
  assert.equal(career.snapshot.total, 0);
  garage.browse(1);
  garage.equip();
  assert.equal(run.vehicle.id, 'flatbed');
  assert.equal(station.rescue.game, game);
  assert.deepEqual(game.snapshot(), state);
  run.undo();
  assert.deepEqual(game.snapshot(), initial);
  station.back();
  const home = station.model();
  assert.equal(home.hero.id, 'flatbed');
  await home.homeActions[0].run();
  assert.equal(station.page, 'rush');
  assert.equal(station.rush.vehicle.id, 'flatbed');
  station.rush.leave();
  station.tab('more');
  await station.model().list.find(row => row.label === '开始搬运').run();
  assert.equal(station.page, 'stack');
  assert.equal(station.stackGame.game.vehicle.id, 'flatbed');
  station.stackGame.leave();
  station.tab('more');
  await station.model().list.find(row => row.label === '同款拼单').run();
  assert.equal(started[0].vehicle, 'flatbed');
});

test('the 6th rescue star opens the newly unlocked vehicle without auto-equipping it', () => {
  const { station, career } = setup({ [SAVE_KEY]: '[3]' });
  station.openRescue();
  const run = station.rescue;
  let tick = 0;
  for (const id of [3, 1]) {
    run.choose(run.game.pieces.find((p) => p.id === id));
    for (let j = 0; j < 360 && run.game.mode === 'moving'; j++) run.frame(17 * tick++);
  }
  assert.equal(run.book.total, 6);
  assert.equal(run.unlockedCar.id, 'tricycle');
  run.garage();
  assert.equal(station.garage.vehicle.id, 'tricycle');
  assert.equal(career.snapshot.preferred.vehicle, 'trolley');
  station.garage.equip();
  assert.equal(run.vehicle.id, 'tricycle');
  assert.equal(run.game.mode, 'won');
  assert.equal(run.unlockedCar, null);
  station.back();
});

function play(t, sequence, brake = -1) {
  function settle() {
    for (let i = 0; i < 400 && !t.done && t.game.phase !== 'ready'; i++) t.frame(0.05);
    assert.ok(t.done || t.game.phase === 'ready');
  }
  for (const move of sequence) {
    const n = t.game.placed;
    assert.ok(t.preview(+move));
    assert.equal(t.game.placed, n);
    t.place(+move);
    t.place(+move);
    assert.equal(t.game.placed, n + 1);
    settle();
  }
  if (t.stage === 2) {
    t.depart(0);
    assert.equal(t.game.phase, 'ready');
  }
  t.depart(brake);
  settle();
  assert.ok(t.done);
  return t.passed;
}

test('all twelve manifests have complete deliveries and only a full load advances a trial', () => {
  const ways = [
    ['012', '020', '021'],
    ['102', '120', '012'],
    ['012', '012', '102'],
    ['120', '012', '012'],
  ];
  const scores = trialScores({ read() {}, write() {} });
  for (const [i, v] of VEHICLES.entries()) {
    const lost = testDrive(Matter, v, sound, scores);
    assert.ok(!play(lost, '111'));
    assert.equal(scores.best(v.id), 0);
    lost.game.destroy();
    for (const [stage, moves] of ways[i].entries()) {
      const t = testDrive(Matter, v, sound, scores, stage);
      assert.ok(play(t, moves), v.id + ' ' + stage);
      assert.equal(scores.best(v.id), stage + 1);
      t.game.destroy();
    }
  }
});
test('the same load can be saved with a well-chosen brake', () => {
  const scores = trialScores({ read() {}, write() {} });
  for (const bump of [-1, 0, 1]) {
    const t = testDrive(Matter, VEHICLES[0], sound, scores);
    assert.equal(play(t, '111', bump), bump === 0);
    assert.equal(t.game.brakedBump, bump);
    t.game.destroy();
  }
  assert.equal(scores.best('trolley'), 1);
});

test('an unavailable storage backend retains trial progress and retries on the next success', () => {
  let fail = true;
  const records = {};
  const scores = trialScores({
    read() {
      throw Error('unavailable');
    },
    write(k, v) {
      if (fail) throw Error('unavailable');
      records[k] = v;
    },
  });
  assert.equal(scores.record('flatbed', 2), false);
  assert.equal(scores.best('flatbed'), 2);
  fail = false;
  assert.equal(scores.record('flatbed', 1), true);
  assert.equal(records['overload-trial-v1-flatbed'], '2');
});

function bankFirstDrop(run) {
  const g = run.game;
  assert.ok(g.dynamic);
  assert.ok(run.drop(g.boxes[1].body.position.x));
  for (let i = 0; i < 160 && g.busy; i++) run.frame(i * 40);
  assert.ok(g.canBank && g.score > 0);
  run.requestBank();
  run.pushCart('start', 80);
  run.pushCart('end', 200);
  assert.equal(g.reason, 'bank');
  assert.ok(run.receipt.saved);
  return g.earnings;
}

function openingLoad(g) {
  return {
    vehicle: g.vehicle.id,
    seed: g.seed,
    port: g.port,
    queue: structuredClone(g.queue),
    boxes: g.boxes.map(({ port, level, body }) => [port, level, body.position.x, body.position.y]),
  };
}

test('home rematches restore each vehicle’s last load after reload without paying the old receipt', async () => {
  const legacy = { best: 800, chain: 4, stars: 2 };
  const { station, career, data } = setup({ 'overload-stack-v1-trolley': JSON.stringify(legacy) });
  const home = station.model();
  assert.equal(home.rematch, undefined);
  assert.equal(home.stars.count, legacy.stars);
  await home.homeActions.find(a => a.label === '更多').run();
  await station.model().list.find(a => a.label === '开始搬运').run();
  const first = station.stackGame;
  assert.ok(first.game.dynamic);
  assert.deepEqual(first.best, legacy);
  first.routes();
  first.choosePort(1);
  const load = openingLoad(first.game);
  assert.equal(load.port, 1);
  const paid = bankFirstDrop(first);
  first.leave();
  station.model().rematch();
  const retry = station.stackGame;
  const previous = { seed: load.seed, port: 1, moves: 1, earnings: paid, lost: false };
  assert.deepEqual(retry.previous, previous);
  assert.deepEqual(openingLoad(retry.game), load);
  assert.equal(retry.game.moves, 0);
  assert.equal(retry.game.score, 0);
  assert.equal(retry.receipt, null);
  retry.requestBank();
  retry.bank();
  retry.leave();
  assert.equal(career.snapshot.total, paid);
  assert.equal(career.snapshot.runs, 1);

  career.prefer({ vehicle: 'flatbed' });
  assert.equal(station.model().rematch, undefined);
  station.openStack();
  const other = station.stackGame;
  other.routes();
  other.choosePort(2);
  const otherLoad = openingLoad(other.game);
  const otherPaid = bankFirstDrop(other);
  other.leave();
  const refreshed = setup(data);
  refreshed.station.model().rematch();
  assert.deepEqual(openingLoad(refreshed.station.stackGame.game), otherLoad);
  refreshed.station.stackGame.leave();
  refreshed.career.prefer({ vehicle: 'trolley' });
  refreshed.station.model().rematch();
  const restored = refreshed.station.stackGame;
  assert.ok(restored.game.dynamic);
  assert.deepEqual(restored.previous, previous);
  assert.deepEqual(openingLoad(restored.game), load);
  assert.equal(refreshed.career.snapshot.total, paid + otherPaid);
  assert.equal(refreshed.career.snapshot.runs, 2);
  const earned = bankFirstDrop(restored);
  restored.bank();
  restored.leave();
  assert.equal(refreshed.career.snapshot.total, paid + otherPaid + earned);
  assert.equal(refreshed.career.snapshot.runs, 3);
});

test('driving a newly unlocked vehicle starts one fresh run and settles the old run only once', () => {
  const { station, career, data } = setup({ [CAREER_KEY]: { version: 1, total: 299 } });
  assert.ok(!canUseVehicle(career.snapshot, 'tricycle'));
  station.openStack();
  const old = station.stackGame;
  const paid = bankFirstDrop(old);
  assert.equal(old.receipt.newVehicle.id, 'tricycle');
  old.driveReward();
  const next = station.stackGame;
  assert.notEqual(next, old);
  assert.ok(next.game.dynamic);
  assert.equal(next.game.vehicle.id, 'tricycle');
  assert.equal(next.game.moves, 0);
  assert.equal(next.game.score, 0);
  assert.equal(next.receipt, null);
  old.driveReward();
  old.bank();
  assert.equal(station.stackGame, next);
  assert.equal(career.snapshot.total, 299 + paid);
  assert.equal(career.snapshot.runs, 1);
  next.leave();
  const refreshed = setup(data);
  assert.equal(refreshed.station.model().hero.id, 'tricycle');
  assert.equal(refreshed.station.model().rematch, undefined);
  assert.equal(refreshed.career.snapshot.total, 299 + paid);
  assert.equal(refreshed.career.snapshot.runs, 1);
});
