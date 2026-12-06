import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { VEHICLES } from '../src/routes.mjs';
import {
  createLoadingGame,
  createOrderRecords,
  HEIGHT_LIMIT,
  orderReceipt,
  transportProgress,
} from '../src/transport-orders.mjs';
import { createGame } from '../src/physics.mjs';
import { freight } from '../src/loading-freight.mjs';
import { describeLoss } from '../src/risk-presentation.mjs';

function untilSettled(game) {
  for (let step = 0; step < 2000 && !['ready', 'finished'].includes(game.phase); step++)
    game.step();
  assert.ok(['ready', 'finished'].includes(game.phase));
}
function drop(game, id, x, y, angle = 0) {
  assert.ok(game.drop(id, x, y, angle), `${id} is offered and its release is valid`);
  untilSettled(game);
}
function checkout(game) {
  assert.ok(game.checkout());
  untilSettled(game);
  assert.equal(game.phase, 'finished');
}

test('free play awards a retained landing bonus, grows a streak, and deducts it if that cargo falls', () => {
  const game = createLoadingGame(Matter, 2, { vehicle: 'trolley', supplyVersion: 2 });
  try {
    for (let i = 0; i < 6; i++) game.pairs[i] = [freight('flat'), freight('square')];
    drop(game, 'flat', 180, 355);
    const first = game.landingOrder;
    assert.equal(first.prize, 12);
    assert.ok(game.drop('flat', (first.left + first.right) / 2, 340));
    assert.equal(game.score, 16);
    assert.equal(game.landingOrder, null);
    untilSettled(game);
    const winningCargo = game.parcels.at(-1);
    assert.equal(game.score, 44);
    assert.equal(game.landingBonus, 12);
    assert.equal(game.drainEvents().at(-1).landing.prize, 12);
    assert.equal(game.landingOrder.side, -first.side);
    assert.equal(game.landingOrder.prize, 28);

    drop(game, 'flat', 180, 290); // Skip the second target by stacking in the middle.
    assert.equal(game.landingOrder, null);
    assert.equal(game.nextLandingSide, first.side);
    drop(game, 'flat', 180, 260);
    assert.equal(game.landingOrder.prize, 12);
    game.lose(winningCargo);
    assert.deepEqual(describeLoss(winningCargo), { deducted: 28, unearned: 0 });
    assert.equal(game.landingBonus, 0);
    checkout(game);
    assert.equal(game.score, game.cargo.length * 16);
  } finally {
    game.destroy();
  }
});

test('a forecast standing order pays for the settled pose and falls back if neither offer can stand', () => {
  for (const [shape, angle, prize] of [['flat', Math.PI / 2, 28], ['flat', 0, 0], ['square', 0, 20]]) {
    const game = createLoadingGame(Matter, 2, { vehicle: 'trolley', supplyVersion: 2 });
    try {
      game.pairs[0] = game.pairs[1] = [freight('flat'), freight('square')];
      game.pairs[2] = [freight(shape), freight('small')];
      drop(game, 'flat', 180, 370);
      const first = game.landingOrder;
      assert.equal(first.nextUpright, shape === 'flat');
      drop(game, 'flat', first.right - 7, 345);
      const order = game.landingOrder;
      assert.equal(order.upright, shape === 'flat');
      const x = order.left + 5;
      const landing = game.placement(freight(shape), x, Infinity, angle);
      drop(game, shape, x, landing.landingY - 12, angle);
      const outcome = game.drainEvents().at(-1);
      assert.equal(outcome.landing?.prize ?? 0, prize);
      assert.equal(outcome.missedLanding, prize === 0 ? 'orientation' : null);
      assert.equal(game.landingBonus, 12 + prize);
    } finally {
      game.destroy();
    }
  }
});

test('transport contracts and versioned activity runs retain their original scoring', () => {
  for (const [options, order] of [[{}, 'wide'], [{ supplyVersion: 1 }, null]]) {
    const game = createLoadingGame(Matter, 2, { vehicle: 'flatbed', ...options }, order);
    try {
      drop(game, 'flat', 180, 340);
      assert.equal(game.landingOrder, null);
      assert.equal(game.score, 16);
    } finally {
      game.destroy();
    }
  }
});

test('v3 supports two distinct polygon combinations and deducts lost fit prizes', () => {
  const layouts = [
    { cargo: 'wedge', x: 180, angle: Math.PI, baseX: 180, kind: 'join', prize: 26 },
    { cargo: 'wedge', x: 180, angle: 0, baseX: 180, kind: undefined, prize: 0 },
    { cargo: 'hex', x: 177, angle: 0, baseX: 145, kind: 'lock', prize: 30 },
  ];
  for (const { cargo, x, angle, baseX, kind, prize } of layouts) {
    const game = createLoadingGame(Matter, 2, { vehicle: 'trolley', supplyVersion: 3 });
    try {
      assert.equal(game.offers[0].id, 'wedge');
      drop(game, 'wedge', baseX, 375);
      assert.deepEqual(game.offers.map(({ id }) => id), ['wedge', 'hex']);
      const landed = game.placement(freight(cargo), x, Infinity, angle);
      if (cargo === 'hex') assert.equal(landed.lockAligned, true);
      assert.ok(game.drop(cargo, x, landed.landingY - 12, angle));
      assert.equal(game.fitBonus, 0);
      untilSettled(game);
      const events = game.drainEvents();
      assert.equal(events.find(event => event.fit)?.fit.kind, kind);
      assert.equal(game.fitBonus, prize);
      if (prize) {
        game.lose(game.parcels.at(-1));
        assert.equal(game.fitBonus, 0);
        assert.deepEqual(describeLoss(game.parcels.at(-1)), { deducted: freight(cargo).value + prize, unearned: 0 });
      }
    } finally {
      game.destroy();
    }
  }
});

test('default loading allows a sack to deform between real cargo and settles income after driving', () => {
  const game = createLoadingGame(Matter, 0, { vehicle: 'trolley' });
  try {
    assert.equal(game.landingOrder, null);
    drop(game, 'square', 120, 373);
    drop(game, 'small', 234, 383);
    assert.ok(game.offers.some(({ id }) => id === 'sack'));
    const position = game.placement(freight('sack'), 180, Infinity, 0);
    drop(game, 'sack', 180, position.landingY - 12);
    const sack = game.parcels.at(-1);
    assert.ok(sack.soft.nodes[5].position.y > position.landingY + 45);
    assert.equal(game.fitBonus, 18);
    assert.equal(game.score, 56);
    assert.equal(game.checkout(), true);
    assert.equal(game.roadProgress, 0);
    untilSettled(game);
    assert.equal(game.phase, 'finished');
    assert.equal(game.roadLost, 0);
    assert.equal(game.score, 56);
    game.lose(sack);
    assert.ok(sack.soft.nodes.every(b => !game.engine.world.bodies.includes(b)));
    assert.ok(sack.soft.constraints.every(c => !game.engine.world.constraints.includes(c)));
  } finally {
    game.destroy();
  }
});

test('the same jolt knocks over tall cargo and retains a low load', () => {
  for (const tall of [false, true]) {
    const game = createLoadingGame(Matter, 0, { vehicle: 'trolley' });
    try {
      for (const [index, id] of (tall ? ['flat', 'long', 'long', 'long'] : ['flat', 'flat', 'flat', 'small']).entries()) {
        const shape = freight(id), angle = tall && index >= 2 ? Math.PI / 2 : 0;
        game.pairs[index] = [shape];
        const position = game.placement(shape, 180, Infinity, angle);
        drop(game, id, 180, position.landingY - 12, angle);
      }
      assert.equal(game.lost, 0);
      const before = game.score;
      assert.equal(game.checkout('shortcut'), true);
      untilSettled(game);
      assert.equal(game.roadLost > 0, tall);
      assert.equal(game.score < before, tall);
      assert.equal(game.roadBonus, Math.floor(game.freightScore * 0.3));
    } finally {
      game.destroy();
    }
  }
});

test('packing early makes the shortcut pay while an unstable stack can lose its extra freight', () => {
  for (const tall of [false, true]) {
    const scores = [];
    for (const route of ['smooth', 'shortcut']) {
      const game = createLoadingGame(Matter, 2, { vehicle: 'trolley' });
      try {
        const plan = tall ? [['flat', 180, 0], ['long', 180, Math.PI / 2], ['square', 165, 0]] :
          [['flat', 180, 0], ['flat', 180, 0], ['small', 180, 0]];
        for (const [id, x, angle] of plan) {
          const shape = freight(id);
          game.pairs[game.placed] = [shape];
          drop(game, id, x, 500, angle);
        }
        assert.equal(!!game.roadWarning, tall);
        assert.equal(game.checkout('invalid'), false);
        assert.equal(game.checkout(route), true);
        assert.equal(game.roadBonus, 0);
        untilSettled(game);
        scores.push(game.score);
        assert.equal(game.roadBonus, route === 'shortcut' ? Math.floor(game.freightScore * 0.3) : 0);
      } finally {
        game.destroy();
      }
    }
    assert.equal(scores[1] > scores[0], !tall);
  }
});

test('braking can protect either bump, costs part of the premium and cannot be repeated', () => {
  for (const [seed, plan, expectedBump] of [
    [2, [['flat', 180, 0], ['long', 180, Math.PI / 2], ['square', 180, 0]], 0],
    [0, [['square', 180, 0], ['small', 180, 0], ['sack', 195, 0]], 1],
  ]) {
    const outcomes = [];
    for (const selected of [-1, 0, 1]) {
      const game = createLoadingGame(Matter, seed, { vehicle: 'trolley' });
      try {
        for (const [id, x, angle] of plan) {
          game.pairs[game.placed] = [freight(id)];
          drop(game, id, x, 475, angle);
        }
        assert.equal(game.brake(), false);
        assert.ok(game.checkout('shortcut'));
        let braked = false;
        for (let i = 0; i < 1600 && game.phase !== 'finished'; i++) {
          if (selected >= 0 && selected === game.nextBump && !braked) {
            assert.ok(game.brake());
            assert.equal(game.brakedBump, selected);
            assert.equal(game.brake(), false);
            braked = true;
          }
          game.step();
        }
        assert.equal(game.phase, 'finished');
        assert.equal(game.brake(), false);
        assert.equal(game.roadBonus, Math.floor(game.freightScore * (selected < 0 ? 0.30 : 0.15)));
        outcomes.push(game.score);
      } finally {
        game.destroy();
      }
    }
    const winner = expectedBump + 1;
    assert.ok(outcomes[winner] > Math.max(...outcomes.filter((_, i) => i !== winner)), JSON.stringify(outcomes));
  }
});

test('v2 expanded supply is repeatable, staged by vehicle, and never pairs two specialist choices', () => {
  const choices = (game, n) =>
    Array.from({ length: n }, (_, i) => {
      game.placed = i;
      return game.offers.map(({ id }) => id);
    });
  const all = new Set();
  for (const { id } of VEHICLES)
    for (const seed of [0, 1, 13, 348902, 0xffffffff]) {
      const a = createLoadingGame(Matter, seed, { vehicle: id, supplyVersion: 2 });
      const b = createLoadingGame(Matter, seed, { vehicle: id, supplyVersion: 2 });
      const legacy = createGame(Matter, seed, { vehicle: id });
      const sequence = choices(a, 40);
      assert.deepEqual(choices(b, 40), sequence);
      assert.deepEqual(sequence.slice(0, 2), choices(legacy, 2));
      const appeared = new Set(sequence.flat());
      for (const item of appeared) all.add(item);
      if (id === 'trolley')
        assert.deepEqual([...appeared].sort(), ['basket', 'flat', 'long', 'pot', 'square']);
      if (id === 'flatbed' || id === 'tricycle')
        assert.ok(appeared.has('stool') && appeared.has('basket'));
      if (id === 'shortbed')
        assert.ok(appeared.has('fridge') && appeared.has('gramophone') && appeared.has('ballast'));
      for (const pair of sequence) {
        assert.equal(new Set(pair).size, 2);
        assert.ok(
          pair.some((name) => ['square', 'long', 'flat', 'small', 'tall', 'foam'].includes(name)),
        );
      }
      a.destroy();
      b.destroy();
      legacy.destroy();
    }
  assert.equal(all.size, 14);
});

test('long-deck specialty offers are phased and every long-run pair has an ordinary fallback', () => {
  const rare = new Set(['fridge', 'gramophone']);
  const fallback = new Set(['square', 'flat', 'long', 'small', 'foam', 'tall']);
  const specialist = new Set([...rare, 'heavy', 'toolbox', 'ballast']);
  for (const seed of [0, 1, 2, 5, 13, 42]) {
    const game = createLoadingGame(Matter, seed, { vehicle: 'shortbed', supplyVersion: 2 });
    let advanced = 0;
    for (let i = 0; i < 24; i++) {
      game.placed = i;
      const offers = game.offers.map(({ id }) => id);
      assert.ok(offers.some((id) => fallback.has(id)));
      if (i < 4) assert.ok(offers.every((id) => !specialist.has(id)));
      if (i >= 10 && offers.some((id) => specialist.has(id))) advanced++;
    }
    assert.ok(advanced >= 5);
    game.destroy();
  }
});

test('wide order needs two distinct, separated real deck contacts at checkout', () => {
  const plan = [
    ['square', 116, 340],
    ['square', 244, 340],
  ];
  const game = createLoadingGame(Matter, 13, { vehicle: 'flatbed' }, 'wide');
  for (const move of plan) drop(game, ...move);
  checkout(game);
  assert.equal(transportProgress(game, Matter).completed, true);
  assert.equal(game.score, 24);
  game.destroy();

  const tower = createLoadingGame(Matter, 13, { vehicle: 'flatbed' }, 'wide');
  drop(tower, 'square', 180, 330);
  drop(tower, 'square', 180, 280);
  assert.equal(transportProgress(tower, Matter).count, 1);
  checkout(tower);
  assert.equal(transportProgress(tower, Matter).completed, false);
  assert.equal(tower.score, 24, 'receipt freight is the same regardless of the badge');
  tower.destroy();
});

test('mixed, high-value and height contracts complete using live retained cargo', () => {
  for (const [order, vehicle, total, moves] of [
    [
      'mixed',
      'tricycle',
      64,
      [
        ['flat', 138, 340],
        ['stool', 235, 340],
        ['basket', 235, 268],
      ],
    ],
    [
      'valuable',
      'shortbed',
      104,
      [
        ['flat', 108, 340],
        ['gramophone', 232, 310],
      ],
    ],
    [
      'valuable',
      'trolley',
      62,
      [
        ['flat', 180, 345],
        ['fridge', 180, 280],
      ],
    ],
    [
      'low',
      'trolley',
      48,
      [
        ['flat', 180, 365],
        ['flat', 180, 335],
        ['flat', 180, 300],
      ],
    ],
  ]) {
    const game = createLoadingGame(Matter, 13, { vehicle }, order);
    for (const move of moves) drop(game, ...move);
    checkout(game);
    assert.equal(transportProgress(game, Matter).completed, true, order);
    assert.equal(game.score, total);
    game.destroy();
  }
  const high = createLoadingGame(Matter, 13, { vehicle: 'trolley' }, 'low');
  drop(high, 'square', 180, 340);
  drop(high, 'flat', 180, 300);
  drop(high, 'flat', 180, 270);
  assert.ok(high.top < HEIGHT_LIMIT);
  assert.equal(transportProgress(high, Matter).completed, false);
  high.destroy();

  const mixed = createLoadingGame(Matter, 13, { vehicle: 'tricycle' }, 'mixed');
  drop(mixed, 'flat', 120, 345);
  drop(mixed, 'stool', 230, 340);
  mixed.pairs[2] = [freight('stool'), freight('flat')];
  drop(mixed, 'stool', 230, 265);
  assert.equal(transportProgress(mixed, Matter).count, 1);
  mixed.destroy();
});

test('order badges preserve counts separately and report a failed save', () => {
  let saved;
  const storage = {
    read: () => saved,
    write: (value) => {
      saved = value;
    },
  };
  const records = createOrderRecords(storage);
  const order = { id: 'wide', title: '横向铺装' };
  assert.equal(orderReceipt({ order, completed: false }, records).completed, false);
  assert.equal(saved, undefined);
  assert.equal(orderReceipt({ order, completed: true }, records).completed, true);
  assert.equal(createOrderRecords(storage).get('wide'), 1);
  const unavailable = createOrderRecords({
    ...storage,
    write() {
      throw new Error('unavailable');
    },
  });
  assert.match(orderReceipt({ order, completed: true }, unavailable).text, /徽章暂未保存/);
  assert.equal(unavailable.get('wide'), 2);
  assert.equal(createOrderRecords(storage).get('wide'), 1);
});

test('classic free supply v2 preserves the opening and pins order continuations to v1', () => {
  const sequence = game => {
    const pairs = Array.from({ length: 18 }, (_, i) => {
      game.placed = i;
      return game.offers.map(item => item.id);
    });
    game.destroy();
    return pairs;
  };
  for (const seed of [0, 13, 27, 43, 81]) {
    const options = { vehicle: 'trolley' };
    const legacy = sequence(createLoadingGame(Matter, seed, { ...options, supplyVersion: 1 }));
    const current = sequence(createLoadingGame(Matter, seed, { ...options, supplyVersion: 2 }));
    assert.deepEqual(current.slice(0, 4), legacy.slice(0, 4));
    const mix = pairs => pairs.slice(4, 10).filter(pair => pair.some(id => ['basket', 'pot'].includes(id)));
    assert.equal(mix(legacy).length, 1);
    assert.equal(mix(current).length, 3);
    const order = createLoadingGame(Matter, seed, options, 'mixed');
    assert.equal(order.supplyVersion, 1);
    const frozen = createGame(Matter, seed, {
      ...options, expandedFreight: true, supplyVersion: 1,
      orderOffers: [['square','flat'],['stool','small'],['basket','flat'],['pot','small']].map(pair => pair.map(freight)),
    });
    assert.deepEqual(sequence(order), sequence(frozen));
  }
});
