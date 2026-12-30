import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { VEHICLES } from '../src/routes.mjs';
import { createStack, stackManifest, PORTS, PEARL } from '../src/stack.mjs';
import { playStack } from '../src/stack-play.mjs';

const voyage = (seed = 3136, car = VEHICLES[0], port = 1) =>
  createStack(Matter, car, seed, false, port, 'dynamic');
function pose(g) {
  return g.boxes.map(({ level, port, body: b }) =>
    [level, port, b.position.x, b.position.y, b.angle, b.velocity.x, b.velocity.y]);
}
function drop(g, x) {
  assert.ok(g.drop(x));
  for (let i = 0; i < 1400 && g.busy; i++) g.step();
  assert.ok(!g.busy);
  return g.events.splice(0);
}

test('each vehicle and port starts with two distinct legal openings, one immediate cascade', () => {
  for (const car of VEHICLES) for (const port of PORTS.keys()) {
    for (const seed of [0, 1, 8, 9, 16, 17, 24, 25]) {
      const g = voyage(seed, car, port);
      const targets = g.boxes.filter(b => {
        const p = g.preview(b.body.position.x);
        return p.match && p.target === b;
      });
      assert.equal(targets.length, 2);
      assert.ok(g.preview().match);
      const xs = targets.map(b => b.body.position.x);
      const chains = [];
      for (const x of xs) {
        if (chains.length) assert.ok(g.undo());
        drop(g, x);
        assert.ok(g.ready);
        assert.equal(g.lost, 0);
        chains.push(g.chain);
      }
      assert.deepEqual(chains.sort(), [1, 2]);
      g.destroy();
    }
  }
});

test('early pairs preserve primary cargo, pearl spacing and the original challenge', () => {
  const first = new Set();
  for (let seed = 0; seed < 32; seed++) for (const port of PORTS.keys()) {
    const q = stackManifest(seed, port, 0, true);
    first.add(q.findIndex(b => b.partner));
    assert.deepEqual(q.map(({ level, port }) => ({ level, port })), stackManifest(seed, port));
    assert.deepEqual(q.filter(b => b.level === PEARL), [5, 15, 25].map(() => ({ level: PEARL, port: -1 })));
    for (const start of [0, 10, 20]) {
      const pairs = q.slice(start, start + 10).filter(b => b.partner);
      assert.equal(pairs.length, start ? 3 : 2);
      assert.ok(pairs.every(b => b.port !== b.partner.port && Math.abs(b.level - b.partner.level) === 1));
    }
  }
  assert.deepEqual([...first].sort(), [2, 3]);
});

// Same load, same three releases. Flip before dropping, or recover from
// the mismatch by extracting the crab between the whale and the turtle.
test('switching the two sides before release and pulling a support afterwards produce different cascades', () => {
  const g = voyage();
  drop(g, 112);
  drop(g, 180);
  assert.equal(g.score, 17);
  const pair = g.cargo;
  assert.ok(pair.partner);
  assert.ok(!g.preview(150).match && !g.preview(150).partner.match);
  drop(g, 150);
  assert.equal(g.score, 17);
  const held = g.boxes[3];
  const before = pose(g), cargo = g.cargo;
  assert.ok(g.lift(held));
  const paths = g.unsupported();
  assert.equal(paths.length, 1);
  assert.equal(paths[0].box.level, 2);
  assert.ok(paths[0].y > paths[0].box.body.position.y + 6);
  assert.deepEqual(pose(g), before);
  drop(g, 180);
  assert.equal(g.moves, 3);
  assert.equal(g.chain, 4);
  assert.equal(g.score, 189);
  assert.equal(g.cargo, cargo);
  assert.ok(g.undo());
  assert.deepEqual(pose(g), before);
  assert.equal(g.score, 17);
  assert.equal(g.lifts, 1);
  g.destroy();

  const flipped = voyage();
  drop(flipped, 112);
  drop(flipped, 180);
  assert.ok(flipped.rotate());
  const p = flipped.preview(150);
  assert.ok(p.match && p.partner.match);
  const events = drop(flipped, 150);
  assert.ok(events.every(e => !e.boosted));
  assert.equal(flipped.chain, 4);
  assert.equal(flipped.score, 211);
  assert.equal(flipped.moves, 3);
  assert.deepEqual(flipped.cargo, cargo);
  assert.equal(flipped.streakBonus, 0);
  assert.ok(flipped.undo());
  assert.deepEqual(flipped.cargo.partner, { level: pair.level, port: pair.port });
  drop(flipped, 150);
  assert.equal(flipped.score, 211);
  flipped.destroy();
});

test('turn warning agrees with the physical impulse across the first refill and a rewind', () => {
  const g = voyage(3413);
  const xs = [250,178,178,118,112,220,178,274,214,226,154,154,160,154,112,112,256,142,
    136,160,94,190,166,202,100,112,112,142,94,94,202,178,244,166,100];
  const stock = [0, 1].flatMap(batch => stackManifest(3413, 1, batch, true));
  for (const [i, x] of xs.entries()) {
    assert.deepEqual(g.cargo, stock[i]);
    assert.deepEqual(g.next, stock[i + 1]);
    const direction = g.direction;
    const events = drop(g, x);
    assert.ok(g.ready);
    const turns = events.filter(e => e.type === 'bend');
    assert.equal(turns.length, Number((i + 1) % 5 === 0));
    if (turns.length) {
      assert.equal(turns[0].direction, direction);
      assert.equal(g.direction, -direction);
    }
    if (i === 28) {
      const after = pose(g);
      assert.ok(g.undo());
      assert.deepEqual(g.cargo, stock[i]);
      drop(g, x);
      assert.deepEqual(pose(g), after);
    }
  }
  assert.equal(g.moves, 35);
  assert.ok(g.sets >= 1);
  g.destroy();
});

test('last-heart rewind, acceptance and exhausted undo settle the run exactly once', () => {
  for (const scenario of ['accept', 'recover', 'lose again']) {
    const credited = [], results = [];
    const r = playStack({
      Matter, vehicle: VEHICLES[0], mode: 'dynamic', seed: 3136, port: 1,
      sound: { play() {}, unlock() {} },
      career: { credit(_, amount) { credited.push(amount); return { saved: true }; } },
      records: { finish(g) { results.push(g.moves); return { saved: true }; } },
    });
    let now = 0;
    function play(x) {
      assert.ok(r.drop(x));
      for (let i = 0; r.game.busy && i < 600; i++) r.frame(now += 16);
      assert.ok(!r.game.busy);
    }
    for (let i = 0; i < 3; i++) play(55);
    const before = pose(r.game);
    play(55);
    assert.equal(r.menu, 'rescue');
    assert.equal(r.receipt, null);
    assert.ok(!r.drop(180));
    r.back();
    assert.equal(r.menu, 'rescue');
    assert.deepEqual(credited, []);
    assert.deepEqual(results, []);
    if (scenario === 'accept') r.acceptLoss();
    else {
      r.undo();
      assert.deepEqual(pose(r.game), before);
      assert.ok(r.game.ready && !r.game.canUndo);
      assert.equal(r.game.lost, 2);
      assert.equal(r.game.moves, 3);
      if (scenario === 'recover') {
        r.swap();
        play(180);
        assert.ok(r.game.ready);
        assert.equal(r.game.score, 102);
        assert.deepEqual(credited, []);
        r.requestBank();
        r.bank();
      } else play(55);
    }
    assert.ok(r.receipt);
    r.acceptLoss();
    r.undo();
    r.bank();
    assert.deepEqual(credited, [scenario === 'recover' ? 102 : 18]);
    assert.deepEqual(results, [4]);
    r.replay();
    assert.equal(r.previous.moves, 4);
    assert.equal(r.previous.lost, scenario !== 'recover');
    assert.equal(r.game.seed, 3136);
    assert.equal(r.game.lost, 0);
    r.again();
    assert.notEqual(r.game.seed, 3136);
    assert.equal(r.previous, undefined);
    r.destroy();
  }
});
