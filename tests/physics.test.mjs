import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createGame, DECK_Y, SHAPES } from '../src/physics.mjs';
import { createParcelBody, parcelPose } from '../src/shapes.mjs';
import { freshSeed } from '../src/challenge.mjs';
import { createLoadingGame } from '../src/transport-orders.mjs';
const settle = (game) => {
  for (let i = 0; i < 1200 && !['ready', 'finished'].includes(game.phase); i++) game.step();
  assert.ok(['ready', 'finished'].includes(game.phase), 'cargo should settle in under 20 seconds');
};
test('all cargo settles upright or inverted; rectangular parcels also land on their sides', () => {
  assert.equal(SHAPES.length, 19);
  for (const shape of SHAPES.filter(shape => !shape.soft))
    for (const angle of shape.geometry ? [0, Math.PI] : [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const game = createGame(Matter, 42);
      game.pairs[game.placed] = [shape, SHAPES[0]];
      assert.equal(game.drop(shape.id, 180, 260, angle), true);
      assert.equal(game.score, 0);
      assert.equal(game.checkout(), false, 'cannot cash out a box while it is falling');
      settle(game);
      assert.equal(game.lost, 0);
      assert.equal(game.score, shape.value);
      assert.ok(Math.abs(game.parcels[0].body.bounds.max.y - DECK_Y) < 1);
      assert.equal(game.checkout(), true);
      settle(game);
      assert.equal(game.phase, 'finished');
      game.destroy();
    }
});

test('the lowest guide tracks actual cargo and a gentle release can save a marginal stack', () => {
  for (const gentle of [true, false]) {
    const game = createLoadingGame(Matter, 2, { vehicle: 'trolley' });
    try {
      const box = SHAPES.find(({ id }) => id === 'square');
      game.pairs[0] = [box];
      const deck = game.placement(box, 180, Infinity, 0);
      assert.equal(deck.surface, DECK_Y);
      assert.equal(deck.guide.y, DECK_Y - 3);
      assert.ok(game.drop(box.id, 180, deck.y));
      settle(game);

      const hammer = SHAPES.find(({ id }) => id === 'hammer');
      game.pairs[1] = [hammer];
      const low = game.placement(hammer, 202, 500, 0);
      assert.ok(low.supported && Math.abs(low.surface - game.parcels[0].body.bounds.min.y) < 0.2);
      assert.equal(low.x, 202, 'the guide does not pull the cargo sideways');
      assert.equal(low.guide.y, low.surface - 3);
      assert.equal(low.y, low.landingY - 3);
      const releaseY = gentle ? low.y : low.landingY - 95;
      assert.equal(game.placement(hammer, 202, releaseY, 0).y, releaseY);
      assert.ok(game.drop(hammer.id, 202, releaseY));
      settle(game);
      assert.equal(game.score, gentle ? 36 : 12);
      assert.equal(game.lost, gentle ? 0 : 1);
    } finally {
      game.destroy();
    }
  }
});

test('turning the hammer moves its mass toward the head, and an unbraced reel rolls off a wedge', () => {
  const hammer = SHAPES.find(({ id }) => id === 'hammer');
  const down = createParcelBody(Matter, hammer, 180, 300, Math.PI / 2);
  const up = createParcelBody(Matter, hammer, 180, 300, 3 * Math.PI / 2);
  assert.ok(down.position.y > 320 && up.position.y < 280);

  const game = createGame(Matter, 0, { vehicle: 'trolley' });
  try {
    const wedge = SHAPES.find(({ id }) => id === 'wedge');
    game.pairs[0] = [wedge];
    assert.ok(game.drop(wedge.id, 145, game.placement(wedge, 145, Infinity, 0).landingY - 12));
    settle(game);
    const reel = SHAPES.find(({ id }) => id === 'spool');
    game.pairs[1] = [reel];
    assert.ok(game.drop(reel.id, 149, game.placement(reel, 149, Infinity, 0).landingY - 12));
    settle(game);
    assert.equal(game.parcels.at(-1).lost, true);
    assert.ok(parcelPose(game.parcels.at(-1)).x > 260);
  } finally {
    game.destroy();
  }
});

test('moving existing cargo removes its support and settles the same load without another offer', () => {
  const game = createLoadingGame(Matter, 2, { vehicle: 'flatbed' });
  try {
    game.pairs[0] = [SHAPES.find(({ id }) => id === 'square')];
    game.pairs[1] = [SHAPES.find(({ id }) => id === 'small')];
    assert.ok(game.drop('square', 180, 480));
    settle(game);
    assert.ok(game.drop('small', 180, 480));
    settle(game);
    const [base, top] = game.cargo;
    const oldBody = base.body;
    const originalHeight = top.body.position.y;
    const offers = game.offers;
    assert.equal(game.cargoAt(base.body.position), base);
    assert.equal(game.score, 24);
    assert.ok(game.moveCargo(base, 245, 480, 0));
    assert.equal(game.moveCargo(base, 180, 480, 0), false);
    settle(game);
    assert.equal(game.placed, 2);
    assert.equal(game.offers, offers);
    assert.ok(top.body.position.y > originalHeight + 48);
    assert.equal(game.score, 24);
    assert.ok(!game.engine.world.bodies.includes(oldBody));
    assert.equal(game.drainEvents().at(-1).earned, 0);
  } finally {
    game.destroy();
  }
});
test('previously secured cargo loses its value when knocked off, exactly once', () => {
  const game = createGame(Matter, 8);
  game.pairs[0] = [SHAPES[0], SHAPES[1]];
  game.drop('square', 180, 280);
  settle(game);
  const parcel = game.parcels[0];
  assert.equal(game.score, 12);
  Matter.Sleeping.set(parcel.body, false);
  Matter.Body.setPosition(parcel.body, { x: 340, y: 400 });
  for (let i = 0; i < 180; i++) game.step();
  assert.equal(game.lost, 1);
  assert.equal(game.score, 0);
  for (let i = 0; i < 180; i++) game.step();
  assert.equal(game.lost, 1);
  game.destroy();
});
test('three off-cart drops end the run and reset creates a clean world', () => {
  const game = createGame(Matter, 8);
  for (let i = 0; i < 3; i++) {
    game.pairs[game.placed] = [SHAPES[0], SHAPES[1]];
    assert.equal(game.drop('square', 35, 300), true);
    settle(game);
  }
  assert.equal(game.phase, 'finished');
  assert.equal(game.finishReason, 'loss');
  assert.equal(game.lost, 3);
  assert.equal(game.score, 0);
  assert.equal(game.drop('square', 180, 300), false);
  game.destroy();
  const fresh = createGame(Matter, 9);
  assert.equal(fresh.lost, 0);
  assert.equal(fresh.parcels.length, 0);
  fresh.destroy();
});
test('a deliberately lopsided stack tips under real gravity', () => {
  const game = createGame(Matter, 8);
  game.pairs[game.placed] = [SHAPES[3], SHAPES[0]];
  game.drop('tall', 180, 260);
  settle(game);
  game.pairs[game.placed] = [SHAPES[4], SHAPES[0]];
  game.drop('heavy', 219, 220);
  settle(game);
  assert.ok(game.lost > 0, 'an overhanging heavy parcel must not stick to the stack');
  game.destroy();
});
test('placement cannot insert a parcel through existing cargo', () => {
  const game = createGame(Matter, 1);
  game.pairs[0] = [SHAPES[1], SHAPES[0]];
  game.drop('flat', 180, 260);
  settle(game);
  game.pairs[game.placed] = [SHAPES[1], SHAPES[0]];
  const shape = game.offers[0];
  game.drop(shape.id, 180, 600, Math.PI / 2);
  assert.ok(game.parcels[1].body.bounds.max.y < game.parcels[0].body.bounds.min.y);
  assert.equal(game.drop(shape.id, 180, 260), false, 'one drop per choice');
  game.destroy();
});

test('changing the load changes its opening while preserving the selected vehicle difficulty', () => {
  for (const seed of [0, 1, 2, 3, 4, 5, 42, 8675309, 4294967295]) {
    const a = createGame(Matter, seed),
      b = createGame(Matter, freshSeed(seed));
    assert.deepEqual(a.pool.map((s) => s.id).sort(), b.pool.map((s) => s.id).sort());
    assert.notDeepEqual(
      a.offers.map((s) => s.id),
      b.offers.map((s) => s.id),
    );
    const firstThree = new Set();
    for (let i = 0; i < 3; i++) {
      a.offers.forEach((s) => firstThree.add(s.id));
      a.placed++;
    }
    assert.equal(
      firstThree.size,
      a.pool.length,
      'the basic opening introduces all three permitted shapes',
    );
    a.destroy();
    b.destroy();
  }
});

test('warehouse parcels retain rectangular hulls and the biased load rotates around its contents', () => {
  assert.equal(
    SHAPES.some((s) => ['corner', 'tee', 'bridge'].includes(s.id)),
    false,
  );
  for (const shape of SHAPES.filter((s) => !s.geometry))
    for (let turn = 0; turn < 4; turn++) {
      const angle = (turn * Math.PI) / 2,
        body = createParcelBody(Matter, shape, 180, 250, angle);
      const pose = parcelPose({ body });
      assert.equal(body.parts.length, 1, 'cargo must not become a puzzle-shaped compound');
      assert.ok(Math.abs(pose.x - 180) < 1e-8 && Math.abs(pose.y - 250) < 1e-8);
      assert.equal(Matter.Query.point([body], { x: 180, y: 250 }).length, 1);
      assert.equal(body.mass, shape.mass);
      if (shape.id === 'ballast') {
        const dx = body.position.x - 180,
          dy = body.position.y - 250;
        assert.ok(
          Math.abs(dx * Math.cos(angle) + dy * Math.sin(angle) - 30.42) < 1e-8,
          'the blue reinforced end carries the actual centre of mass through every turn',
        );
      } else assert.ok(Math.hypot(body.position.x - 180, body.position.y - 250) < 1e-8);
    }
});

test('turning the same biased parcel changes a losing placement into a stable load', () => {
  const outcome = (angle) => {
    const game = createGame(Matter, 0),
      square = SHAPES.find((s) => s.id === 'square'),
      ballast = SHAPES.find((s) => s.id === 'ballast');
    game.pairs[0] = [square, ballast];
    assert.equal(game.drop('square', 180, 280), true);
    settle(game);
    game.pairs[1] = [ballast, square];
    assert.equal(game.drop('ballast', 205, game.top - 80, angle), true);
    settle(game);
    for (let i = 0; i < 180; i++) game.step();
    const result = { lost: game.lost, score: game.score, count: game.cargo.length };
    game.destroy();
    return result;
  };
  assert.deepEqual(outcome(0), { lost: 1, score: 12, count: 1 });
  assert.deepEqual(outcome(Math.PI), { lost: 0, score: 44, count: 2 });
});

test('compact tools disturb the same support more than bulky light foam, without artificial forces', () => {
  const find = (id) => SHAPES.find((s) => s.id === id);
  assert.ok(
    find('foam').width * find('foam').height > find('toolbox').width * find('toolbox').height * 3,
  );
  assert.ok(find('toolbox').mass > find('foam').mass * 10);
  const tilt = (id) => {
    const game = createGame(Matter, 0),
      tall = find('tall'),
      cargo = find(id);
    game.pairs[0] = [tall, cargo];
    game.drop('tall', 180, 280);
    settle(game);
    game.pairs[1] = [cargo, tall];
    game.drop(id, 229, game.top - 80);
    let peak = 0;
    for (let i = 0; i < 1200; i++) {
      game.step();
      peak = Math.max(peak, Math.abs(game.parcels[0].body.angle));
    }
    game.destroy();
    return peak;
  };
  assert.ok(
    tilt('toolbox') > tilt('foam') * 10,
    'heavy contents must change the actual motion of the stack',
  );
  const game = createGame(Matter, 0);
  game.pairs[0] = [find('ballast'), find('foam')];
  game.drop('ballast', 180, -200);
  for (let i = 0; i < 10; i++) game.step();
  const body = game.parcels[0].body;
  assert.ok(
    Math.abs(body.angularVelocity) < 1e-10 && Math.abs(body.velocity.x) < 1e-10,
    'uneven contents start turning on contact, not from an invisible shove in midair',
  );
  game.destroy();
});
test('thirty deliveries stay playable until voluntary checkout and still score only settled cargo', () => {
  const game = createGame(Matter, 10);
  for (let i = 0; i < 30; i++) {
    game.pairs[game.placed] = [SHAPES[1], SHAPES[0]];
    assert.equal(game.drop('flat', 180, game.top - 70), true);
    assert.equal(game.checkout(), false);
    assert.equal(game.score, i * 16);
    settle(game);
    assert.equal(game.phase, 'ready');
    assert.equal(game.finishReason, null);
  }
  assert.equal(game.checkout(), true);
  settle(game);
  assert.equal(game.phase, 'finished');
  assert.equal(game.finishReason, 'checkout');
  assert.equal(game.score, 30 * 16);
  game.destroy();
});
test('same choices and placement reproduce the same physical outcome', () => {
  const run = () => {
    const game = createGame(Matter, 77);
    for (const x of [180, 198, 162, 211]) {
      if (game.phase === 'finished') break;
      game.drop(game.offers[0].id, x, game.top - 120);
      settle(game);
    }
    const outcome = {
      score: game.score,
      lost: game.lost,
      positions: game.cargo.map((p) => [p.body.position.x, p.body.position.y, p.body.angle]),
    };
    game.destroy();
    return outcome;
  };
  assert.deepEqual(run(), run());
});

test('wide stacks stay supported when sleeping contacts wake for another delivery', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const game = createGame(Matter, seed);
    for (let i = 0; i < 12; i++) {
      const shape = SHAPES[1 + (i % 2)];
      game.pairs[game.placed] = [shape, SHAPES[0]];
      game.drop(shape.id, 180 + Math.sin(seed + i) * 6, game.top - 100);
      settle(game);
      // Allow old contacts to sleep, as they do while a player considers a choice.
      for (let frame = 0; frame < 90; frame++) game.step();
      assert.equal(game.lost, 0, `balanced delivery ${i + 1} should remain supported`);
    }
    assert.equal(game.phase, 'ready');
    assert.equal(game.score, 228);
    game.destroy();
  }
});

test('the complete seeded choice sequence is repeatable beyond round twelve, even with preview reads', () => {
  const first = createGame(Matter, 8675309),
    retry = createGame(Matter, first.seed);
  assert.equal(first.pairs.length, 1, 'generate rounds lazily');
  const seen = [];
  for (let i = 0; i < 100; i++) {
    const pair = first.offers.map((s) => s.id);
    seen.push(pair);
    assert.deepEqual(
      retry.offers.map((s) => s.id),
      pair,
    );
    assert.notEqual(pair[0], pair[1]);
    if (i % 3 === 0) {
      const next = first.nextOffers;
      assert.equal(first.nextOffers, next, 'reading offers repeatedly must not reroll');
    }
    first.placed++;
    retry.placed++;
  }
  assert.ok(
    new Set(seen.slice(12).map((pair) => pair.join(','))).size > 5,
    'later rounds keep generating new pairs',
  );
  assert.equal(first.offers.length, 2);
  first.destroy();
  retry.destroy();
});

test('free stacking can grow beyond the old height guide without losing cargo', () => {
  const game = createGame(Matter, 12);
  for (let i = 0; i < 6; i++) {
    game.pairs[game.placed] = [SHAPES[0], SHAPES[1]];
    assert.equal(game.drop('square', 180, game.top - 80), true);
    settle(game);
  }
  assert.ok(game.top < 100, 'tower should grow far above the former 260px ceiling');
  assert.equal(game.cargo.length, 6);
  assert.equal(game.lost, 0);
  assert.equal(game.score, 72);
  game.checkout();
  settle(game);
  assert.equal(game.score, 72);
  game.destroy();
});

test('stable overhang is kept and scored instead of being rejected at the cart edge', () => {
  const game = createGame(Matter, 14);
  game.pairs[0] = [SHAPES[2], SHAPES[0]];
  assert.equal(game.drop('long', 230, 280), true);
  settle(game);
  assert.ok(game.cargo[0].body.bounds.max.x > game.deck.bounds.max.x + 25);
  assert.equal(game.lost, 0);
  assert.equal(game.score, 22);
  game.checkout();
  settle(game);
  assert.equal(game.score, 22);
  game.destroy();
});
