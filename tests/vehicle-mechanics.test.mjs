import assert from 'node:assert/strict';
import { test } from 'node:test';
import Matter from 'matter-js';
import { freight } from '../src/loading-freight.mjs';
import { DECK_Y } from '../src/physics.mjs';
import { createLoadingGame } from '../src/transport-orders.mjs';

function settle(game) {
  for (let i = 0; i < 1200 && !['ready', 'finished'].includes(game.phase); i++) game.step();
  assert.ok(['ready', 'finished'].includes(game.phase));
}

function drop(game, id, x) {
  game.pairs[game.placed] = [freight(id)];
  assert.ok(game.drop(id, x, 500));
  settle(game);
}

test('a lopsided classic handcart sends a loose reel rolling during loading', () => {
  for (const vehicle of ['trolley', 'flatbed']) {
    const game = createLoadingGame(Matter, 1, { vehicle });
    try {
      drop(game, 'square', 140);
      drop(game, 'spool', 181);
      if (vehicle === 'trolley') {
        assert.ok(game.deckSlope < -0.08);
        assert.equal(game.lost, 1);
      } else {
        assert.equal(game.deckSlope, 0);
        assert.equal(game.lost, 0);
      }
    } finally {
      game.destroy();
    }
  }
});

test('the wide bed stacks a long box across the recess with clearance for a small parcel', () => {
  const game = createLoadingGame(Matter, 1, { vehicle: 'flatbed' });
  try {
    drop(game, 'small', 180);
    drop(game, 'long', 180);
    const [small, long] = game.cargo;
    assert.ok(Math.abs(small.body.bounds.max.y - DECK_Y) < 1);
    assert.ok(Math.abs(long.body.bounds.max.y - (DECK_Y - game.cargoBed.height)) < 1);
    assert.ok(small.body.bounds.min.y > long.body.bounds.max.y);
    assert.equal(game.score, 34);
  } finally {
    game.destroy();
  }
});

test('the tricycle rails catch a real reel at the edge during the same bumpy delivery', () => {
  for (const vehicle of ['tricycle', 'flatbed']) {
    const game = createLoadingGame(Matter, 1, { vehicle });
    try {
      drop(game, 'spool', game.deck.bounds.max.x - 22);
      assert.ok(game.checkout('shortcut'));
      settle(game);
      assert.equal(game.roadLost, vehicle === 'tricycle' ? 0 : 1);
      assert.equal(game.score, vehicle === 'tricycle' ? 28 : 0);
    } finally {
      game.destroy();
    }
  }
});

test('moving the long-bed divider changes the actual support and stops at cargo in its path', () => {
  const game = createLoadingGame(Matter, 1, { vehicle: 'shortbed' });
  try {
    drop(game, 'long', 180);
    assert.ok(Math.abs(game.cargo[0].body.angle) > 0.25);
    assert.ok(game.shiftDivider(270));
    settle(game);
    assert.ok(Math.abs(game.cargo[0].body.angle) < 0.05);
    assert.ok(game.dividerLimit(100) > 255);
    assert.equal(game.placed, 1);
    assert.equal(game.score, 22);
  } finally {
    game.destroy();
  }
});
