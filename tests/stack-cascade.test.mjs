import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { VEHICLES } from '../src/routes.mjs';
import { createStack, stackManifest, PEARL, RELEASE_Y } from '../src/stack.mjs';
import { playStack } from '../src/stack-play.mjs';

function settle(g) {
  for (let i = 0; g.busy && i < 1600; i++) g.step();
  assert.ok(g.ready);
  return g.events.splice(0);
}

test('mixed refills vary the sizes and pairing, without changing the first load or challenges', () => {
  const patterns = new Set();
  for (let seed = 0; seed < 24; seed++) {
    const start = stackManifest(seed);
    assert.equal(start.length, 30);
    assert.ok(start.every(b => !b.partner));
    const challenge = createStack(Matter, VEHICLES[0], seed, false, 0, 'challenge');
    assert.deepEqual(challenge.queue, start);
    challenge.destroy();
    for (const batch of [1, 2, 3]) {
      const stock = stackManifest(seed, 0, batch);
      assert.equal(stock.length, 30);
      assert.deepEqual(stock, stackManifest(seed, 0, batch));
      assert.notDeepEqual(stock, stackManifest(seed, 0, batch + 1));
      for (let i = 0; i < 30; i += 10) {
        const wave = stock.slice(i, i + 10);
        assert.equal(wave.filter(b => b.level === PEARL).length, 1);
        assert.equal(new Set(wave.map(b => b.port + '/' + b.level)).size, 10);
        const pairs = wave.filter(b => b.partner);
        assert.equal(pairs.length, 2);
        for (const b of pairs) {
          assert.ok(b.level >= 0 && b.level <= 2);
          assert.equal(b.partner.level, b.level + 1);
          assert.notEqual(b.partner.port, b.port);
        }
        patterns.add(wave.findIndex(b => b.partner));
      }
    }
  }
  assert.equal(patterns.size, 3);
});

test('the spreader swaps both sides, releases both projected bodies and takes exactly one turn', () => {
  const g = createStack(Matter, VEHICLES[0], 3136, false, 1);
  const left = { port: 2, level: 1 }, right = { port: 0, level: 2 };
  g.queue[0] = { ...left, partner: right };
  g.queue[1] = left;
  assert.ok(g.swap());
  assert.equal(g.cargo, left);
  assert.ok(g.swap());
  assert.ok(g.rotate());
  const pair = { ...right, partner: left };
  assert.deepEqual(g.cargo, pair);
  const p = g.preview(60);
  const initial = g.boxes.length;
  assert.equal(p.partner.x - p.x, (p.w + p.partner.w) / 2 + 3);
  const release = () => {
    assert.ok(g.drop(60));
    assert.equal(g.moves, 1);
    assert.equal(g.boxes.length, initial + 2);
    for (const [i, side] of [p, p.partner].entries()) {
      const b = g.boxes[initial + i];
      assert.deepEqual([b.port, b.level, b.w, b.h], [side.port, side.level, side.w, side.h]);
      assert.deepEqual(b.body.position, {x: side.x, y: RELEASE_Y});
    }
    assert.ok(!g.canRotate && !g.canSwap && !g.canUndo && !g.drop());
    for (let i = 0; g.phase === 'falling' && i < 1600; i++) g.step();
    assert.equal(g.phase, 'landed');
    assert.equal(g.drop(), false);
    return settle(g);
  };
  const events = release();
  assert.equal(events.filter(e => e.type === 'drop').length, 1);
  assert.equal(events.filter(e => e.type === 'ready').length, 1);
  assert.ok(g.undo());
  assert.deepEqual(g.cargo, pair);
  assert.deepEqual(release(), events);
  g.destroy();
});

test('moving a single crate with a double hook waiting preserves the hook, including after undo', () => {
  const g = createStack(Matter, VEHICLES[0], 3136, false, 1);
  const pair = { port: 0, level: 1, partner: { port: 1, level: 2 } };
  g.queue[0] = pair;
  const n = g.boxes.length;
  assert.ok(g.lift(g.boxes[1]));
  assert.equal(g.next, pair);
  assert.equal(g.preview().partner, undefined);
  assert.ok(g.drop(70));
  assert.equal(g.boxes.length, n);
  assert.equal(g.moves, 0);
  settle(g);
  assert.equal(g.cargo, pair);
  assert.ok(g.undo());
  assert.equal(g.cargo, pair);
  const {x, w} = g.preview();
  assert.equal(g.aimX, x + (g.preview().partner.w + 3) / 2);
  assert.ok(x - w / 2 >= 180 - g.vehicle.deckWidth / 2 - 5);
  g.destroy();
});

function player(index, seed, port) {
  const sounds = [];
  const run = playStack({
    Matter, vehicle: VEHICLES[index], seed, port,
    sound: { unlock() {}, play(...args) { sounds.push(args); } },
  });
  let now = 0;
  run.frame(now);
  function hand(x) {
    sounds.length = 0;
    assert.ok(run.drop(x));
    for (let i = 0; run.game.busy && i < 500; i++) run.frame(now += 10);
    assert.ok(run.game.ready);
  }
  return { run, g: run.game, hand, sounds };
}

test('one heart, two consecutive double hooks, five merges and a single recovery on hit three', () => {
  const { run, g, hand, sounds } = player(0, 3136, 1);
  for (const x of [
    238,238,238,178,280,118,118,280,118,208,118,220,112,262,280,220,
    220,220,118,220,118,214,208,124,280,118,136,160,130,100,88,
  ]) hand(x);
  assert.ok(g.cargo.partner && g.next.partner);
  hand(148);
  assert.equal(g.lost, 2);
  assert.equal(g.score, 833);
  assert.equal(g.ring, false);
  const win = () => {
    hand(130);
    assert.equal(g.moves, 33);
    assert.equal(g.chain, 5);
    assert.equal(g.score, 1052);
    assert.equal(g.lost, 1);
    assert.equal(g.ring, false); // The previous ring was already spent.
    assert.deepEqual(sounds.filter(([s]) => s === 'comeback'), [['comeback', 3]]);
    assert.deepEqual(sounds.filter(([s]) => s === 'cascade').map(a => a[1]), [2, 3, 4, 5]);
    const hits = run.effects.filter(e => e.type === 'merge');
    assert.ok(hits.some(e => e.pull));
    assert.equal(hits.at(-1).total, 219);
    assert.deepEqual(hits.filter(e => e.heal).map(e => e.chain), [3]);
  };
  win();
  run.undo();
  assert.equal(g.lost, 2);
  assert.equal(g.score, 833);
  assert.ok(g.cargo.partner);
  win();
  run.destroy();
});

test('two losses on one release show the total number of hearts lost', () => {
  const { g, hand, run } = player(2, 3136, 0);
  for (const x of [250,250,178,178,178,112,262,76,142,76,256,202,70,238,142]) hand(x);
  assert.equal(g.lost, 0);
  hand(244);
  assert.equal(g.lost, 2);
  assert.equal(run.effects.filter(e => e.type === 'lost').at(-1).count, 2);
  run.destroy();
});
