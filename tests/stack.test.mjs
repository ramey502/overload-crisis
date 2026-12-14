import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { VEHICLES } from '../src/routes.mjs';
import { createStack, stackManifest, STACK_LIMIT, PEARL, cargoName } from '../src/stack.mjs';
import { playStack, stackRecords } from '../src/stack-play.mjs';
import { createCareer } from '../src/career.mjs';

function play(g, x) {
  assert.equal(g.drop(x), true);
  assert.equal(g.drop(x), false);
  let t = 0;
  while (g.busy && t++ < 1400) g.step();
  assert.ok(!g.busy);
  assert.ok(g.boxes.every((b) => b.body.position.y <= 0));
}
const shape = (g) =>
  g.boxes.map(({ level, port, body }) => [
    level,
    port,
    body.position.x,
    body.position.y,
    body.angle,
  ]);

test('all four openings are stable and a full mixed load has 15 distinct animals and 3 pearls', () => {
  for (const v of VEHICLES)
    for (const seed of [3136, 3144, 3152, 3154, 3160, 3161]) {
      const g = createStack(Matter, v, seed, false, 0, 'challenge');
      assert.deepEqual(stackManifest(seed), g.queue);
      assert.equal(g.remaining, STACK_LIMIT);
      assert.equal(g.remaining, 30);
      assert.equal(new Set(g.queue.filter((b) => b.level !== PEARL).map(cargoName)).size, 15);
      for (const [i, max] of [2, 3, 4].entries()) {
        const bag = g.queue.slice(i * 10, i * 10 + 10);
        assert.equal(bag[5].level, PEARL);
        assert.equal(new Set(bag.map(cargoName)).size, 10);
        for (const p of [0, 1, 2])
          assert.deepEqual(
            bag
              .filter((b) => b.port === p)
              .map((b) => b.level)
              .sort(),
            [0, i === 2 ? 2 : 1, max],
          );
      }
      assert.ok(g.preview().match);
      for (const [i, a] of g.boxes.entries())
        for (const b of g.boxes.slice(i + 1)) {
          assert.ok((Matter.Collision.collides(a.body, b.body)?.depth ?? 0) < 0.001);
        }
      assert.equal(g.drop(NaN), false);
      play(g, g.aimX);
      assert.ok(g.chain >= 2, v.id + ' ' + seed);
      assert.equal(g.lost, 0);
      g.destroy();
    }
  assert.equal(VEHICLES[0].deckWidth, 156);
});

test('same puffer can miss, make one pair or cascade three times, only on contact', () => {
  for (const [x, chain, score] of [
    [120, 0, 0],
    [240, 1, 4],
    [180, 3, 67],
  ]) {
    const g = createStack(Matter, VEHICLES[0], 3136, false, 1);
    assert.equal(g.preview(x).match, chain > 0);
    assert.ok(g.drop(x));
    g.step();
    assert.equal(g.score, 0);
    assert.equal(g.merges, 0);
    assert.equal(g.lift(g.boxes[0]), false);
    while (g.busy) g.step();
    assert.equal(g.score, score);
    assert.equal(g.chain, chain);
    assert.equal(g.lifts, chain >= 2 ? 2 : 1);
    if (chain === 3) {
      const merges = g.events.filter((e) => e.type === 'merge');
      assert.deepEqual(
        merges.map((e) => e.level),
        [1, 2, 3],
      );
      assert.equal(merges.at(-1).total, 67);
      assert.deepEqual(
        merges.map((e) => e.double),
        [true, true, false],
      );
      assert.deepEqual(merges.map(cargoName), ['螃蟹', '海龟', '火烈鸟']);
    }
    g.destroy();
  }
});

test('the full flatbed is one level and the two edges accept real drops', () => {
  for (const side of [-1, 1]) {
    const g = createStack(Matter, VEHICLES[1], 3136, false, 2);
    assert.equal(g.vehicle.deckWidth, 252);
    assert.equal(g.vehicle.cargoBed.type, 'platform');
    for (const i of [0, 2, 3]) {
      const b = g.boxes[i];
      assert.equal(b.body.position.y + b.h / 2, 0);
    }
    // Move the edge animal off the deck, then aim at the uncovered plank.
    const edge = g.boxes.find(b => side * (b.body.position.x - 180) > 70);
    assert.ok(g.lift(edge));
    const x = 180 + 84 * side;
    const p = g.preview(x);
    assert.equal(p.target, null);
    assert.equal(p.y + p.h / 2, 0);
    play(g, x);
    const b = g.boxes.at(-1);
    assert.ok(Math.abs(b.body.position.y + b.h / 2) < 0.6);
    assert.equal(g.lost, 0);
    g.destroy();
  }
});

test('the landing guide distinguishes different numbers, matching numbers and matching animals', () => {
  const g = createStack(Matter, VEHICLES[1], 3136, false, 2);
  assert.equal(cargoName(g.cargo), '鹦鹉');
  assert.equal(g.preview(102).target.level, 2);
  assert.equal(g.preview(102).match, false);
  assert.equal(g.preview(180).result.twins, true);
  const pair = g.preview(258);
  assert.equal(cargoName(pair.target), '河豚');
  assert.deepEqual(pair.result, { level: 1, port: 2, twins: false });
  play(g, 258);
  const hit = g.events.find(e => e.type === 'merge');
  assert.equal(cargoName(hit), '海獭');
  assert.equal(hit.prize, 4);
  g.destroy();
});

test('a fresh crown on the flat platform restores one lost heart', () => {
  const g = createStack(Matter, VEHICLES[1], 3136);
  for (const x of [49, 233, 261, 209, 149, 217, 81, 145, 145, 289, 285, 213, 285]) play(g, x);
  assert.equal(g.lost, 1);
  play(g, 293);
  assert.ok(g.events.some(e => e.firstCrown && e.heal));
  assert.equal(g.lost, 0);
  g.destroy();
});

test('after each drop, chain and bend the load rests before the next hook can be used', () => {
  // The tenth move used to leave this tall load rocking indefinitely.
  const g = createStack(Matter, VEHICLES[0], 6183, false, 0, 'challenge');
  for (let move = 1; move <= 10; move++) {
    const next = g.next;
    assert.ok(g.drop(180));
    let held = 0, pose;
    for (let i = 0; g.busy && i < 680; i++) {
      assert.equal(g.drop(120), false);
      assert.equal(g.preview(), null);
      assert.equal(g.canSwap || g.canBank || g.canUndo, false);
      if (g.phase === 'landed') {
        held++;
        pose ??= shape(g);
        assert.deepEqual(shape(g), pose);
        for (const b of g.boxes) {
          assert.equal(b.body.speed, 0);
          assert.equal(b.body.angularVelocity, 0);
        }
      }
      g.step();
    }
    assert.ok(held >= 15 && g.ready);
    assert.deepEqual(shape(g), pose);
    assert.deepEqual(g.cargo, next);
    assert.equal(g.moves, move);
    assert.equal(g.events.filter(e => e.type === 'ready').length, 1);
    assert.equal(g.events.some(e => e.type === 'bend'), move % 5 === 0);
    g.events.length = 0;
  }
  g.destroy();
});

test('swap, cancel, repositioning and one undo preserve the supply and previous physics state', () => {
  const g = createStack(Matter, VEHICLES[0], 3136);
  assert.ok(g.swap());
  assert.equal(g.current, 1);
  assert.equal(g.canRotate, true);
  assert.equal(g.cargo.port, 2);
  assert.ok(g.swap());
  assert.equal(g.current, 0);
  const initial = shape(g);
  const q = [...g.queue];
  assert.ok(g.lift(g.boxes[0]));
  assert.equal(g.canSwap, false);
  g.cancelLift();
  assert.equal(g.lifts, 1);
  assert.deepEqual(shape(g), initial);
  assert.ok(g.lift(g.boxes[0]));
  play(g, 240);
  assert.equal(g.lifts, 0);
  assert.equal(g.moves, 0);
  assert.deepEqual(g.queue, q);
  assert.notDeepEqual(shape(g), initial);
  assert.ok(g.undo());
  assert.deepEqual(shape(g), initial);
  assert.equal(g.lifts, 1);
  play(g, 180);
  assert.equal(g.score, 31);
  assert.equal(g.undo(), false);
  g.destroy();
});

test('bend preview predicts impulse, and repositioning between turns does not repeat the bend', () => {
  const g = createStack(Matter, VEHICLES[0], 3136, false, 1);
  assert.ok(!g.bank());
  for (let i = 0; i < 4; i++) play(g, 180);
  assert.equal(g.bendIn, 1);
  const dir = g.direction;
  play(g, 180);
  assert.equal(g.direction, -dir);
  assert.ok(g.canBank);
  assert.ok(g.lift(g.boxes.at(-1)));
  assert.ok(!g.bank());
  play(g, 180);
  assert.equal(g.moves, 5);
  assert.deepEqual(
    g.events.filter((e) => e.type === 'bend').map((e) => e.direction),
    [dir],
  );
  g.destroy();
});

test('a real flatbed load ships three different crowns with time bonus, losing three boxes halves earnings', () => {
  const g = createStack(Matter, VEHICLES[1], 3137, false, 0, 'challenge');
  for (const x of [
    181, 181, 105, 257, 181, 181, 257, 181, 233, 109, 173, 233, 169, 237, 237, 177, 181, 181, 181,
    245, 101, 105, 177, 177, 177,
  ]) {
    play(g, x);
    if (g.moves === 7 || g.moves === 16) {
      assert.equal(g.crowns.length, g.moves === 7 ? 1 : 2);
      assert.ok(g.ready && g.boxes.every((b) => b.level < 5));
    }
    if (g.moves === 24) assert.equal(g.lost, 0);
  }
  assert.equal(g.lost, 0);
  assert.deepEqual(g.crowns, [0, 1, 2]);
  assert.equal(g.seen, (1 << 18) - 1);
  assert.equal(g.reason, 'crown');
  assert.equal(g.stars, 3);
  assert.equal(g.earnings, 928);
  assert.equal(g.earnings, g.score + 4 * g.remaining);
  assert.equal(g.undo(), false);
  g.destroy();
  const loss = createStack(Matter, VEHICLES[0], 3136);
  play(loss, 180);
  for (let i = 0; i < 19 && loss.ready; i++) play(loss, 70);
  assert.equal(loss.reason, 'lost');
  assert.equal(loss.lost, 3);
  assert.equal(loss.earnings, Math.floor(loss.score / 2));
  loss.destroy();
});

test('pause freezes the simulation, confirmed earnings post once, retry and a new load are distinct', () => {
  const saved = new Map();
  const storage = { read: (k) => saved.get(k), write: (k, v) => saved.set(k, v) };
  const career = createCareer({
    read: () => saved.get('career'),
    write: (v) => saved.set('career', v),
  });
  const run = playStack({
    Matter,
    vehicle: VEHICLES[0],
    seed: 3136,
    port: 1,
    sound: { unlock() {}, play() {} },
    career,
    records: stackRecords(storage),
  });
  const initial = shape(run.game);
  let now = 10;
  run.frame(now);
  for (let i = 0; i < 5; i++) {
    run.drop(180);
    const before = shape(run.game);
    run.back();
    run.frame((now += 2000));
    assert.deepEqual(shape(run.game), before);
    run.back();
    for (let j = 0; j < 100 && run.game.busy; j++) run.frame((now += 65));
  }
  assert.equal(run.game.moves, 5);
  assert.equal(career.snapshot.runs, 0);
  run.requestBank();
  run.back();
  assert.equal(career.snapshot.runs, 0);
  run.requestBank();
  run.bank();
  run.bank();
  run.frame((now += 100));
  assert.equal(career.snapshot.runs, 1);
  assert.equal(run.game.earnings, 67);
  assert.equal(career.snapshot.total, 67);
  assert.deepEqual(stackRecords(storage).get('trolley'), { best: 67, chain: 3, stars: 0 });
  assert.equal(stackRecords(storage).get('flatbed').best, 0);
  run.replay();
  assert.deepEqual(shape(run.game), initial);
  assert.equal(run.game.seed, 3136);
  assert.equal(run.receipt, null);
  const layouts = new Set();
  for (let i = 0; i < 4; i++) {
    layouts.add([run.game.current, run.game.aimX === 180].join());
    run.again();
  }
  assert.equal(layouts.size, 4);
  run.destroy();
});

test('last hook puzzle rewards lifting the support, preserves a retry and never writes career progress', () => {
  const run = playStack({
    Matter,
    vehicle: VEHICLES[0],
    sound: { unlock() {}, play() {} },
    lastHook: true,
    career: {
      credit() {
        assert.fail('practice credited earnings');
      },
    },
    records: {
      finish() {
        assert.fail('practice changed the record');
      },
    },
  });
  let now = 0;
  const drop = (i, x) => {
    run.crane();
    assert.ok(run.pick(run.game.boxes[i]));
    assert.ok(run.drop(x));
    for (let j = 0; j < 200 && run.game.busy; j++) run.frame((now += 44));
  };
  const start = shape(run.game);
  assert.equal(run.game.remaining, 4);
  assert.equal(run.game.lost, 2);
  assert.equal(run.game.lifts, 1);
  drop(4, 118);
  assert.equal(run.game.merges, 13);
  assert.ok(!run.receipt);
  run.undo();
  assert.deepEqual(shape(run.game), start);
  drop(3, 234);
  assert.equal(run.game.reason, 'crown');
  assert.equal(run.game.chain, 3);
  assert.equal(run.game.earnings, 386);
  assert.ok(run.receipt);
  run.replay();
  assert.deepEqual(shape(run.game), start);
  run.requestBank();
  run.bank();
  assert.equal(run.game.earnings, 204);
  run.destroy();
});
