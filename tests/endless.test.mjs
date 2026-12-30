import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { VEHICLES } from '../src/routes.mjs';
import { createStack, stackManifest, SET_BONUS } from '../src/stack.mjs';
import { playStack, portLog, stackRecords } from '../src/stack-play.mjs';
import { createSound } from '../src/sound.mjs';

function drop(game, x) {
  assert.ok(game.drop(x));
  for (let i = 0; game.busy && i < 1600; i++) game.step();
  assert.ok(!game.busy);
  return game.events.splice(0);
}

// Reproducible 100-hand tricycle run, crossing three stock boundaries and
// completing two sets of crowns without banking or restoring hearts by hand.
const path = [
  181, 181, 245, 109, 289, 113, 185, 185, 249, 249, 245, 245, 245, 273, 273, 117, 265, 197,
  117, 265, 185, 253, 181, 181, 245, 113, 113, 177, 129, 109,
  // From the first refill, x is the centre of the hook even when it carries two crates.
  114, 99, 144, 169, 239, 174, 144, 104, 234, 179, 119, 209, 214, 214, 99, 84, 234, 154,
  124, 229, 229, 179, 214, 249, 149, 249, 74, 79, 144, 169, 124, 164, 159, 234, 239, 89,
  184, 224, 119, 214, 184, 139, 274, 259, 194, 119, 179, 164, 149, 179, 224, 249, 249,
  104, 179, 109, 134, 159, 119, 129, 129, 244, 244, 124, 124, 189, 124, 104, 244, 184,
];

test('endless: the next preview is always accurate, three crowns pay and leave the same stack live', () => {
  const g = createStack(Matter, VEHICLES[2], 3170);
  assert.ok(g.endless);
  const reference = [0, 1, 2, 3].flatMap((batch) => stackManifest(3170, 0, batch));
  assert.notDeepEqual(reference.slice(0, 30), reference.slice(30, 60));
  for (const [i, x] of path.entries()) {
    assert.deepEqual(g.cargo, reference[i]);
    assert.deepEqual(g.next, reference[i + 1]);
    const preview = g.preview(x);
    assert.equal(preview.partner?.port, reference[i].partner?.port);
    assert.equal(preview.partner?.level, reference[i].partner?.level);
    const before = g.score;
    const events = drop(g, x);
    assert.ok(g.ready);
    assert.equal(g.moves, i + 1);
    assert.ok(g.queue.length <= 31);
    assert.ok(!events.some((e) => e.type === 'done'));
    if ([27, 74].includes(g.moves)) {
      assert.ok(events.some((e) => e.complete && e.prize >= SET_BONUS));
      assert.ok(g.score >= before + SET_BONUS);
      assert.equal(g.crowns.length, 0);
      assert.ok(g.boxes.length);
      assert.equal(g.stars, 3);
    }
  }
  assert.equal(g.moves, 100);
  assert.equal(g.sets, 2);
  assert.ok(g.bank());
  assert.equal(g.earnings, g.score);
  assert.equal(g.bank(), false);
  g.destroy();
});

test('three consecutive scoring drops double only the third hand and undo restores progress', () => {
  const g = createStack(Matter, VEHICLES[0], 3136, false, 1);
  drop(g, 238);
  drop(g, 238);
  assert.equal(g.streak, 2);
  assert.equal(g.score, 13);
  const earn = () => {
    const events = drop(g, 238);
    assert.equal(events.filter(e => e.boosted).length, 1);
    assert.equal(g.streak, 3);
    assert.equal(g.streakBonus, 18);
    assert.equal(g.score, 49);
  };
  earn();
  assert.ok(g.undo());
  assert.equal(g.score, 13);
  assert.equal(g.streak, 2);
  assert.equal(g.streakBonus, 0);
  earn();
  drop(g, 178);
  assert.equal(g.chain, 3);
  assert.equal(g.streak, 4);
  assert.equal(g.streakBonus, 18);
  for (const x of [214, 118]) {
    assert.ok(g.swap());
    drop(g, x);
  }
  assert.equal(g.streak, 6);
  assert.equal(g.streakBonus, 54);
  drop(g, 178);
  assert.equal(g.streak, 0);
  assert.equal(g.streakBonus, 54);
  assert.ok(g.bank());
  assert.equal(g.earnings, 295);
  g.destroy();
});

test('lifts leave a streak alone and challenge fares keep the original rules', () => {
  for (const mode of ['endless', 'challenge']) {
    const g = createStack(Matter, VEHICLES[0], 3136, false, 1, mode);
    drop(g, 238);
    drop(g, 238);
    const streak = mode === 'endless' ? 2 : 0;
    assert.equal(g.streak, streak);
    const pair = g.boxes.filter(b => b.level === 2);
    assert.equal(pair.length, 2);
    assert.ok(g.lift(pair[1]));
    const events = drop(g, pair[0].body.position.x);
    assert.ok(events.some(e => e.type === 'merge'));
    assert.ok(!events.some(e => e.boosted));
    assert.equal(g.streak, streak);
    assert.equal(g.moves, 2);
    assert.ok(g.undo());
    drop(g, 238);
    assert.equal(g.score, mode === 'endless' ? 49 : 31);
    g.destroy();
  }
});

test('a refill can be undone and repeated, and the next batch can be swapped into the current hand', () => {
  const g = createStack(Matter, VEHICLES[2], 3170);
  for (const x of path.slice(0, 58)) drop(g, x);
  assert.equal(g.sets, 1);
  const before = [g.cargo, g.next];
  assert.ok(g.cargo.partner);
  drop(g, path[58]);
  const after = [g.cargo, g.next];
  assert.ok(g.next.partner);
  assert.ok(g.undo());
  assert.deepEqual([g.cargo, g.next], before);
  drop(g, path[58]);
  assert.deepEqual([g.cargo, g.next], after);
  assert.ok(g.swap());
  assert.deepEqual([g.cargo, g.next], [after[1], after[0]]);
  drop(g, path[59]);
  assert.equal(g.moves, 60);
  assert.deepEqual(g.cargo, after[0]);
  assert.deepEqual(g.next, stackManifest(3170, 0, 2)[1]);
  g.destroy();
});

test('the new set restores one undo, including when the previous undo has already been spent', () => {
  const g = createStack(Matter, VEHICLES[1], 3137);
  drop(g, 181);
  assert.ok(g.undo());
  for (const x of [
    181, 181, 105, 257, 181, 181, 257, 181, 233, 109, 173, 233, 169, 237, 237, 177, 181, 181, 181,
    245, 101, 105, 177, 177,
  ])
    drop(g, x);
  assert.ok(!g.canUndo);
  const score = g.score;
  drop(g, 177);
  const after = g.score;
  assert.equal(g.sets, 1);
  assert.ok(g.undo());
  assert.equal(g.sets, 0);
  assert.equal(g.crowns.length, 2);
  assert.equal(g.score, score);
  assert.ok(!g.canUndo);
  drop(g, 177);
  assert.equal(g.score, after);
  assert.equal(g.sets, 1);
  g.destroy();
});

test('drop speed changes only the time to first impact, remembers the choice, and credits one bank', () => {
  const saved = new Map();
  const storage = { read: (k) => saved.get(k), write: (k, v) => saved.set(k, v) };
  const results = [];
  for (const index of [1, 0, 2]) {
    let now = 0,
      credits = 0;
    const sounds = [];
    const log = portLog(storage);
    const run = playStack({
      Matter,
      vehicle: VEHICLES[0],
      seed: 3136,
      log,
      records: stackRecords(storage),
      career: {
        credit(id, n) {
          credits++;
          assert.equal(n, 67);
          return { saved: true };
        },
      },
      sound: {
        unlock() {},
        play(name) {
          sounds.push([name, now]);
        },
      },
    });
    run.setSpeed(index);
    sounds.length = 0;
    assert.equal(portLog(storage).speed, index);
    run.frame(0);
    run.drop(180);
    while (run.game.busy && now < 5000) run.frame((now += 5));
    const impact = sounds.find(([name]) => name === 'land')[1];
    assert.equal(sounds[0][0], 'lower');
    assert.equal(sounds.filter(([name]) => name === 'land').length, 1);
    results.push({
      impact,
      settle: now - impact,
      shape: run.game.boxes.map((b) => [b.port, b.level, b.body.position.x, b.body.position.y]),
    });
    assert.equal(run.game.score, 67);
    run.requestBank();
    run.bank();
    run.bank();
    assert.equal(credits, 1);
    assert.equal(run.delivered, false);
    run.destroy();
  }
  const [normal, slow, fast] = results;
  assert.ok(normal.impact >= 475 && normal.impact <= 495);
  assert.ok(slow.impact > normal.impact && fast.impact < normal.impact);
  for (const r of [slow, fast]) {
    assert.ok(Math.abs(r.settle - normal.settle) <= 5);
    assert.deepEqual(r.shape, normal.shape);
  }
});

test('native audio with no context state can play the stacking and dispatch cues and mute them', () => {
  let voices = 0;
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const sound = createSound(() => ({
    currentTime: 0,
    destination: {},
    createOscillator() {
      voices++;
      return { frequency: param, connect() {}, disconnect() {}, start() {}, stop() {} };
    },
    createGain() {
      return { gain: param, connect() {}, disconnect() {} };
    },
  }));
  sound.unlock();
  for (const cue of ['hook', 'hoist', 'lower', 'land', 'cascade', 'comeback', 'jackpot', 'dispatch']) {
    const before = voices;
    sound.play(cue);
    assert.ok(voices > before);
  }
  sound.toggle();
  const n = voices;
  sound.play('land', 1, true);
  sound.play('cascade', 4, true);
  sound.play('comeback', 3);
  sound.play('dispatch');
  assert.equal(voices, n);
});
