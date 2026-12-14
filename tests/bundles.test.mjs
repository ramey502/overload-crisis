import test from 'node:test';
import { createBundleStars } from '../src/bundle-stars.mjs';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createLoadingGame } from '../src/transport-orders.mjs';
import { freight } from '../src/loading-freight.mjs';
import { setupOptions, VEHICLES } from '../src/routes.mjs';
import { describeCheckout, summarizeFreight } from '../src/risk-presentation.mjs';
import {
  bundleOffers,
  bundleHint,
  bundleReceipt,
  bundleTrait,
  confirmDrop,
  previewDrop,
  restockChoices,
  nextPrize,
} from '../src/bundles.mjs';

function start(t, seed = 257, vehicle = 'trolley') {
  const game = createLoadingGame(Matter, seed, { vehicle, bundleRun: true });
  t.after(() => game.destroy());
  return game;
}
function settle(game) {
  for (let i = 0; i < 480 && !['finished', 'ready'].includes(game.phase); i++) game.step();
  assert.ok(['finished', 'ready'].includes(game.phase));
}
function load(game, id, x = 180) {
  game.pairs[game.placed] = [freight(id)];
  assert.ok(game.drop(id, x, 450));
  settle(game);
  assert.equal(game.lost, 0);
}
function pick(game, shape) {
  const selection = { shape, angle: 0 };
  previewDrop(game, selection);
  assert.ok(Number.isFinite(selection.x));
  assert.ok(confirmDrop(game, selection));
  assert.equal(confirmDrop(game, selection), false);
  settle(game);
}

test('the forecast is repeatable on every vehicle and a manifest always contains four complete orders', () => {
  function canClear(rows, at, counts) {
    if (at === rows.length) return Object.values(counts).every((n) => n % 3 === 0);
    if (Object.values(counts).reduce((sum, n) => sum + ((3 - (n % 3)) % 3), 0) > rows.length - at)
      return false;
    return rows[at].some(({ id }) =>
      canClear(rows, at + 1, { ...counts, [id]: (counts[id] ?? 0) + 1 }),
    );
  }
  for (const vehicle of VEHICLES)
    for (let i = 0; i < 48; i++) {
      const seed = (i * 2654435761) >>> 0;
      const rows = bundleOffers(seed, vehicle.id);
      assert.deepEqual(rows, bundleOffers(seed, vehicle.id));
      assert.equal(rows.length, 12);
      assert.ok(rows.every(([a, b]) => a && b && a !== b));
      assert.ok(canClear(rows, 0, {}));
    }
});

test('tap placement clears the first group without requiring a timed drag, retry repeats the sequence', (t) => {
  for (const { id } of VEHICLES) {
    const game = start(t, 2876401, id);
    const rows = bundleOffers(game.seed, id);
    assert.deepEqual(setupOptions(game), { vehicle: id, scene: 'warehouse', bundleRun: true });
    const first = game.offers.find((s) => game.nextOffers.includes(s));
    for (let i = 0; i < 3; i++) {
      assert.deepEqual(game.offers, rows[i]);
      assert.deepEqual(game.nextOffers, rows[i + 1]);
      assert.ok(bundleHint(game)[1].includes(rows[i + 1][0].name));
      if (i === 2 && !game.offers.includes(first)) {
        assert.ok(game.restock(first));
        settle(game);
      } else {
        if (i === 2) assert.equal(bundleTrait(game, first), '凑齐发货');
        pick(game, first);
      }
    }
    assert.equal(game.bundles.count, 1);
    assert.equal(game.cargo.length, 0);
    assert.equal(game.delivered, 3);
    assert.equal(game.lost, 0);
    assert.equal(game.score, 3 * first.value + 18);
    assert.equal(describeCheckout(game).label, '收工');
  }
});

test('removing two supports wakes the rest of the stack, and consecutive shipments pay once', (t) => {
  const g = start(t);
  for (const id of ['square', 'square', 'small', 'small']) load(g, id);
  const before = g.cargo[2].body.position.y;
  const first = g.cargo[0];
  load(g, 'square');
  assert.ok(g.cargo[0].body.position.y > before + 80);
  assert.equal(g.delivered, 5);
  assert.equal(g.bundles.banked, 54);
  g.lose(first);
  assert.equal(g.lost, 0);
  assert.equal(g.moveCargo(first, 0, 0, 0), false);
  assert.equal(nextPrize(g), 42);
  load(g, 'small');
  assert.equal(g.bundles.bestChain, 2);
  assert.equal(g.bundles.bonus, 60);
  assert.equal(g.score, 132);
  assert.equal(g.events.filter((e) => e.type === 'shipment').length, 2);
  assert.equal(g.checkout(), true);
  settle(g);
  assert.equal(g.score, 132);
  assert.equal(g.driving, false);
  assert.equal(g.delivered, 6);
  assert.equal(g.checkout(), false);
});

test('a single restock replaces the current pair, costs one turn and can make a chain', (t) => {
  const g = start(t);
  const box = freight('square');
  assert.equal(g.restock(box), false);
  load(g, 'square');
  load(g, 'square');
  g.pairs[2] = [box, freight('small')];
  assert.deepEqual(restockChoices(g), []);
  assert.equal(g.restock(box), false);
  load(g, 'small');
  load(g, 'small');
  load(g, 'small');
  g.pairs[5] = [freight('flat'), freight('long')];
  const next = g.nextOffers;
  assert.deepEqual(restockChoices(g), [box]);
  assert.equal(g.restock(freight('flat')), false);
  assert.equal(g.restock(box), true);
  assert.equal(g.placed, 6);
  assert.equal(g.restock(box), false);
  settle(g);
  assert.equal(g.bundles.bestChain, 2);
  assert.deepEqual(g.offers, next);
  load(g, 'square');
  load(g, 'square');
  g.pairs[8] = [freight('flat'), freight('long')];
  assert.deepEqual(restockChoices(g), []);
  assert.equal(g.restock(box), false);
});

test('a full truck pays the four-order bonus only once and never offers a thirteenth turn', (t) => {
  const g = start(t);
  for (let i = 0; i < 12; i++) load(g, 'square');
  assert.deepEqual(g.offers, []);
  assert.deepEqual(g.nextOffers, []);
  assert.equal(g.drop('square', 180, 380), false);
  assert.equal(g.bundles.bonus, 120);
  assert.equal(g.bundles.bestChain, 1);
  assert.equal(g.score, 264);
  assert.equal(bundleReceipt(g).title, '四单全清！');
  assert.equal(g.checkout(), true);
  settle(g);
  assert.equal(g.delivered, 12);
  assert.equal(g.score, 264);
});

test('a road premium or a loss applies only to freight still aboard', (t) => {
  for (const loss of [true, false]) {
    const g = start(t);
    for (const id of ['square', 'square', 'square', 'flat']) load(g, id);
    assert.equal(g.freightScore, 16);
    assert.equal(g.score, 70);
    assert.equal(g.checkout('shortcut'), true);
    if (loss) g.lose(g.cargo[0]);
    settle(g);
    assert.equal(g.score, loss ? 54 : 74);
    assert.equal(g.delivered, loss ? 3 : 4);
    assert.equal(summarizeFreight(g).deducted, loss ? 16 : 0);
  }
});

test('original free play, order contracts and legacy manifests remain outside bundle rules', () => {
  for (const [options, order] of [
    [{}, null],
    [{ bundleRun: true }, 'wide'],
    [{ bundleRun: true, supplyVersion: 1 }, null],
  ]) {
    const g = createLoadingGame(Matter, 6655, { vehicle: 'trolley', ...options }, order);
    assert.equal(g.bundles, null);
    assert.equal(bundleReceipt(g), null);
    assert.equal(g.restock(freight('square')), false);
    assert.equal(confirmDrop(g, { shape: g.offers[0], angle: 0, x: 180 }), false);
    assert.ok(!('bundleRun' in setupOptions(g)));
    g.destroy();
  }
});

test('thinking time does not change the pile or the next turn', (t) => {
  const g = start(t);
  load(g, 'square');
  load(g, 'small');
  const pose = () => g.cargo.map(({ body }) => [body.position.x, body.position.y, body.angle]);
  const before = pose();
  const offers = g.offers;
  const elapsed = g.elapsed;
  for (let i = 0; i < 3600; i++) g.step();
  assert.deepEqual(pose(), before);
  assert.equal(g.elapsed, elapsed);
  assert.equal(g.offers, offers);
  load(g, 'flat');
  assert.ok(g.elapsed > elapsed);
});

test('the same successful manifest earns distinct vehicle stars, including one for saving the restock', (t) => {
  const store = new Map();
  const storage = { read: (k) => store.get(k), write: (k, v) => store.set(k, v) };
  const stars = createBundleStars(storage);
  const game = start(t);
  assert.equal(stars.finish(game), null);
  assert.equal(stars.get('trolley').count, 0);
  for (const id of [
    'square',
    'square',
    'small',
    'small',
    'square',
    'small',
    'flat',
    'flat',
    'flat',
    'square',
    'square',
    'square',
  ])
    load(game, id);
  game.checkout();
  settle(game);
  assert.equal(stars.finish(game).gained, 3);
  assert.equal(stars.finish(game).gained, 0);
  assert.equal(createBundleStars(storage).get('trolley').count, 3);
  assert.equal(stars.get('flatbed').count, 0);
  const failed = createBundleStars({
    read: () => '-1',
    write: () => {
      throw Error('storage full');
    },
  });
  assert.equal(failed.get('trolley').count, 0);
  assert.equal(failed.finish(game).saved, false);
  assert.equal(failed.get('trolley').count, 3);
});

test('a complete no-drag route from the real shelf can use the restock to reach four shipments', (t) => {
  const g = start(t, 27696354);
  for (const index of [1, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1]) pick(g, g.offers[index]);
  assert.equal(g.bundles.count, 3);
  assert.equal(g.bundles.bestChain, 2);
  assert.ok(g.restock(freight('long')));
  settle(g);
  g.checkout();
  settle(g);
  assert.equal(g.delivered, 12);
  assert.equal(g.score, 372);
  assert.equal(
    g.bundles.shipments.reduce((total, s) => total + s.amount, 0),
    g.score,
  );
  const stars = createBundleStars({ read: () => null, write: () => {} });
  assert.equal(stars.finish(g).gained, 2);
  assert.equal(stars.get('trolley').next, '不用补单，四单全清');
});
