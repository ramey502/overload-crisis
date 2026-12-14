import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import {
  createStack,
  PORTS,
  PEARL,
  fusion,
  cargoName,
  speciesBit,
  freeLift,
} from '../src/stack.mjs';
import { VEHICLES } from '../src/routes.mjs';
import { playStack, portLog, stackRecords } from '../src/stack-play.mjs';
import { createCareer } from '../src/career.mjs';

function drop(g, x) {
  assert.ok(g.drop(x));
  for (let n = 0; n < 1400 && g.busy; n++) g.step();
  assert.ok(!g.busy);
}

function voyage(seed = 3136, vehicle = VEHICLES[0], mode = 'endless') {
  const save = new Map();
  const storage = { read: (k) => save.get(k), write: (k, v) => save.set(k, v) };
  const career = createCareer({
    read: () => save.get('career'),
    write: (v) => save.set('career', v),
  });
  const run = playStack({
    Matter,
    vehicle,
    seed,
    mode,
    sound: { play() {}, unlock() {} },
    career,
    records: stackRecords(storage),
    log: portLog(storage),
  });
  let now = 0;
  function place(x) {
    assert.ok(run.drop(x));
    for (let n = 0; n < 200 && run.game.busy; n++) run.frame((now += 45));
    assert.ok(!run.game.busy);
  }
  return { run, place, storage, career };
}

test('all 18 animals share a run, with mixed openings on every vehicle from every port', () => {
  assert.equal(new Set(PORTS.flatMap((d) => d.types)).size, 18);
  for (const port of [0, 1, 2])
    for (const vehicle of VEHICLES)
      for (let i = 0; i < 32; i++) {
        const g = createStack(Matter, vehicle, 3136 + i, false, port);
        assert.ok(g.preview().match);
        assert.equal(new Set(g.boxes.map((b) => b.port)).size, 3);
        for (const [port, level] of [
          [1, 0],
          [2, 1],
        ])
          assert.ok(g.queue.slice(0, 3).some((b) => b.port === port && b.level === level));
        for (const [i, a] of g.boxes.entries())
          for (const b of g.boxes.slice(i + 1))
            assert.ok((Matter.Collision.collides(a.body, b.body)?.depth ?? 0) < 0.001);
        drop(g, g.aimX);
        assert.ok(g.chain >= 2);
        assert.equal(g.lost, 0);
        g.destroy();
      }
});

test('all three families can cross-merge in either direction and a pearl copies its partner', () => {
  const pearl = { level: PEARL, port: -1 };
  assert.equal(fusion(pearl, pearl), null);
  for (let level = 0; level < 5; level++)
    for (const port of [0, 1, 2]) {
      const a = { level, port },
        b = { level, port: (port + 1) % 3 };
      assert.deepEqual(fusion(a, b), { level: level + 1, port, twins: false });
      assert.deepEqual(fusion(b, a), { level: level + 1, port: b.port, twins: false });
      assert.equal(fusion(a, a).twins, true);
      assert.deepEqual(fusion(a, pearl), fusion(pearl, a));
      assert.deepEqual(fusion(a, pearl), fusion(a, b));
    }
  assert.equal(fusion(pearl, { level: 5, port: 2 }), null);
  assert.equal(fusion({ level: 2, port: 0 }, { level: 3, port: 0 }, false), null);
});

test('a pearl and octopus give accurate forecasts, undo restores the stack and keeps discoveries', () => {
  const g = createStack(Matter, VEHICLES[1], 3137);
  for (const x of [181, 181, 105, 257, 181]) drop(g, x);
  assert.equal(g.current, PEARL);
  assert.ok(g.preview(181).round);
  assert.equal(cargoName(g.preview(181).result), '企鹅');
  drop(g, 181);
  const score = g.score;
  const before = g.boxes.map(cargoName);
  assert.ok(g.preview(257).result.grab);
  assert.equal(cargoName(g.preview(257).target), '章鱼');
  assert.equal(cargoName(g.preview(257).result), '企鹅');
  drop(g, 257);
  assert.equal(g.shipped, 1);
  assert.deepEqual(g.crowns, [0]);
  const total = g.score;
  assert.ok(g.undo());
  assert.equal(g.score, score);
  assert.deepEqual(g.boxes.map(cargoName), before);
  assert.equal(g.shipped, 0);
  assert.deepEqual(g.crowns, []);
  assert.equal(g.stars, 0);
  assert.ok(g.seen & speciesBit(0, 5));
  drop(g, 257);
  assert.equal(g.score, total);
  assert.deepEqual(g.crowns, [0]);
  g.destroy();
});

test('a free flamingo can be picked up, cancelled and moved even with an empty crane', () => {
  const { run, place } = voyage();
  place(180);
  const g = run.game;
  const bird = g.boxes.find(freeLift);
  assert.ok(bird);
  g.lifts = 0;
  run.crane();
  assert.ok(run.picking);
  assert.ok(!run.pick(g.boxes.find((b) => b !== bird)));
  assert.ok(run.pick(bird));
  run.crane();
  assert.equal(g.held, null);
  run.crane();
  assert.ok(run.pick(bird));
  place(180);
  assert.equal(g.moves, 1);
  assert.equal(g.lifts, 0);
  assert.ok(g.boxes.some(freeLift));
  run.destroy();
});

test('a seal dampens the same bend while other fourth-tier animals do not', () => {
  const lean = (port) => {
    const g = createStack(Matter, VEHICLES[1], 3137);
    // Same mass and position for each measurement. Only change the animal.
    g.moves = 4;
    g.queue[4] = { port, level: 3 };
    assert.ok(g.drop(181));
    let peak = 0;
    for (let n = 0; n < 1400 && g.busy; n++) {
      g.step();
      peak = Math.max(peak, Math.abs(g.lean));
    }
    assert.ok(g.ready && peak > 0);
    assert.equal(g.sheltered, port === 1);
    g.destroy();
    return peak;
  };
  assert.ok(Math.abs(2 * lean(1) - lean(2)) < 1e-6);
});

test('duplicate crowns ship for space but do not fill missing stars, surviving 30 hands pays in full', () => {
  const g = createStack(Matter, VEHICLES[0], 3149, false, 1, 'challenge');
  for (const x of [
    119, 215, 267, 271, 75, 143, 223, 75, 219, 155, 283, 75, 99, 95, 107,
    171, 107, 227, 123, 283, 271, 271, 215, 211, 175, 183, 111, 107, 251, 127,
  ])
    drop(g, x);
  assert.equal(g.reason, 'moves');
  assert.equal(g.moves, 30);
  assert.deepEqual(g.crowns, [2, 0]);
  assert.equal(g.shipped, 4);
  assert.equal(g.stars, 2);
  assert.equal(g.earnings, g.score);
  g.destroy();
});

test('a puffer is a round body and the single-use ring restores on undo', () => {
  const g = createStack(Matter, VEHICLES[0], 3136, false, 1);
  assert.equal(g.preview().round, true);
  assert.equal(g.boxes[1].body.circleRadius, 22);
  drop(g, 180);
  assert.equal(g.chain, 3);
  assert.ok(g.ring);
  drop(g, 70);
  assert.equal(g.lost, 0);
  assert.equal(g.usedRing, true);
  assert.equal(g.ring, false);
  assert.equal(g.events.filter((e) => e.type === 'save').length, 1);
  assert.ok(g.undo());
  assert.equal(g.usedRing, false);
  assert.equal(g.ring, true);
  drop(g, 70);
  drop(g, 70);
  assert.equal(g.lost, 1);
  g.destroy();
});

test('a turned otter fits a narrower gap and changes the real cascade for the same x', () => {
  const g = createStack(Matter, VEHICLES[0], 3144, false, 2);
  assert.equal(g.preview(118).w, 64);
  assert.ok(g.rotate());
  assert.equal(g.preview(118).w, 38);
  assert.equal(g.preview(118).h, 64);
  drop(g, 118);
  assert.equal(g.score, 0);
  assert.ok(g.undo());
  assert.ok(g.vertical);
  assert.ok(g.rotate());
  drop(g, 118);
  assert.equal(g.score, 63);
  assert.equal(g.chain, 2);
  assert.ok(!g.canRotate);
  assert.ok(!g.vertical);
  g.destroy();
});

test('leaving the route map does not reset a live stack, confirmed switch remembers the port', () => {
  const { run, place, storage, career } = voyage();
  assert.equal(run.game.port, 1);
  place(180);
  const old = run.game;
  run.routes();
  run.choosePort(2);
  assert.equal(run.menu, 'switch');
  run.back();
  run.back();
  assert.equal(run.game, old);
  assert.equal(run.game.score, 67);
  run.routes();
  run.choosePort(2);
  run.changePort();
  assert.equal(run.game.port, 2);
  assert.equal(run.game.moves, 0);
  const log = portLog(storage).state;
  assert.equal(log.selected, 2);
  assert.equal(log.discovered, old.seen | run.game.seen);
  assert.deepEqual(log.seen, [2, 3, 4]);
  assert.equal(career.snapshot.total, 0);
  run.destroy();
});

test('three crowns pay once, next port carries a lift and keeps previous pay, banking ends the streak', () => {
  const { run, place, storage, career } = voyage(3137, VEHICLES[1], 'challenge');
  run.routes();
  run.choosePort(0);
  for (const x of [
    181, 181, 105, 257, 181, 181, 257, 181, 233, 109, 173, 233, 169, 237, 237, 177, 181, 181, 181,
    245, 101, 105, 177, 177, 177,
  ])
    place(x);
  assert.ok(run.delivered);
  assert.equal(career.snapshot.total, 928);
  assert.equal(career.snapshot.runs, 1);
  run.again();
  assert.equal(run.leg, 2);
  assert.equal(run.freight, 928);
  assert.equal(run.game.lifts, 2);
  assert.equal(run.game.port, 1);
  assert.equal(portLog(storage).state.best, 1);
  assert.equal(portLog(storage).state.seen[0], 6);
  for (let i = 0; i < 5; i++) place(run.game.aimX);
  assert.ok(run.game.canBank);
  run.requestBank();
  run.bank();
  assert.equal(run.delivered, false);
  assert.equal(career.snapshot.total, 928 + run.game.score);
  assert.equal(career.snapshot.runs, 2);
  run.again();
  assert.equal(run.leg, 1);
  assert.equal(run.game.lifts, 1);
  assert.equal(run.freight, 0);
  run.destroy();
});

test('corrupt and temporarily unwritable ports log self-recovers without erasing discoveries', () => {
  let saved = JSON.stringify({ selected: 88, seen: [8, -2, 5], best: '3' }),
    blocked = true;
  const log = portLog({
    read: () => saved,
    write: (_, value) => {
      if (blocked) throw Error();
      saved = value;
    },
  });
  assert.deepEqual(log.state.seen, [0, 0, 5]);
  assert.equal(log.state.selected, 1);
  log.remember({ port: 1, seen: 1 << 10 }, 3);
  assert.equal(log.saved, false);
  blocked = false;
  log.remember({ port: 1, seen: 1 << 8 });
  assert.ok(log.saved);
  assert.deepEqual(JSON.parse(saved), {
    selected: 1,
    discovered: (31 << 12) | (1 << 10) | (1 << 8),
    seen: [0, 2, 5],
    best: 3,
  });
});
