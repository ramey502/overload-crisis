import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createLoadingGame } from '../src/transport-orders.mjs';
import { setupOptions, VEHICLES } from '../src/routes.mjs';
import { createBundleStars } from '../src/bundle-stars.mjs';
import { previewDrop, confirmDrop, restockChoices, bundleReceipt } from '../src/bundles.mjs';
import { shopOffers, quoteShop, shopSwap, canCloseShop } from '../src/shops.mjs';
import { describeCheckout } from '../src/risk-presentation.mjs';
import { freight } from '../src/loading-freight.mjs';

function setup(t, shop, seed = 6147002) {
  const g = createLoadingGame(Matter, seed, { vehicle: 'trolley', bundleRun: true, shop });
  t.after(() => g.destroy());
  return g;
}

function settle(g) {
  for (let i = 0; i < 600 && g.phase !== 'finished' && g.phase !== 'ready'; i++) g.step();
  assert.ok(g.phase === 'ready' || g.phase === 'finished');
}

function play(g, moves) {
  for (const step of moves) {
    assert.equal(g.phase, 'ready');
    if (step === '+') {
      const { group, prize } = quoteShop(g);
      const before = g.score;
      const placed = g.placed;
      const cargo = g.cargo.length;
      assert.ok(g.sell());
      assert.equal(g.sell(), false);
      assert.equal(g.placed, placed);
      assert.equal(g.score, before + prize);
      assert.equal(g.cargo.length, cargo - group.length);
      for (const p of group) {
        assert.ok(p.shipped && p.secured);
        assert.ok(!Matter.Composite.allBodies(g.engine.world).includes(p.body));
      }
    } else {
      const selection = { shape: g.offers[step], angle: 0 };
      previewDrop(g, selection);
      assert.ok(confirmDrop(g, selection));
    }
    settle(g);
    assert.equal(g.delivered + g.lost, g.placed);
  }
}

test('the two shop routes share a shelf with at least one valid basket of either kind in each group of four', () => {
  for (const { id } of VEHICLES)
    for (let i = 0; i < 64; i++) {
      const seed = (i * 2654435761) >>> 0;
      const pairs = shopOffers(seed, id);
      assert.deepEqual(pairs, shopOffers(seed, id));
      assert.equal(pairs.length, 12);
      assert.ok(pairs.every(([a, b]) => a && b && a !== b));
      for (let start = 0; start < 12; start += 4) {
        const choices = pairs.slice(start, start + 4);
        const profiles = new Set();
        for (let mask = 0; mask < 16; mask++) {
          const counts = new Map();
          for (const [j, pair] of choices.entries()) {
            const item = pair[(mask >> j) & 1];
            counts.set(item, (counts.get(item) ?? 0) + 1);
          }
          profiles.add([...counts.values()].sort().join(','));
        }
        assert.ok(profiles.has('1,1,1,1') && profiles.has('2,2'));
      }
    }
});

test('holding a market order keeps the same candidates and leaves duplicate cargo behind', (t) => {
  const g = setup(t, 'market');
  assert.equal(g.sell(), false);
  play(g, [0, 0, 0]);
  assert.equal(quoteShop(g).prize, 18);
  const oldPot = g.cargo.find((p) => p.shape.id === 'pot');
  play(g, [0, 1]);
  const quote = quoteShop(g);
  assert.equal(quote.units, 4);
  assert.equal(quote.prize, 52);
  assert.equal(quote.group.includes(oldPot), false);
  const pair = g.offers;
  play(g, ['+']);
  assert.equal(g.offers, pair);
  assert.equal(g.cargo.length, 1);
  assert.ok(g.cargo.includes(oldPot));
  assert.equal(g.bundles.sent, 4);
  assert.equal(g.bundles.count, 1);
  assert.equal(g.sell(), false);
  assert.deepEqual(restockChoices(g), []);
  assert.ok(describeCheckout(g).disabled);
  assert.ok(canCloseShop(g));
});

test('bulk can hold three identical boxes without an automatic shipment and cash two pairs of the same kind', (t) => {
  const g = setup(t, 'bulk');
  const box = freight('small');
  for (let i = 0; i < 4; i++) g.pairs[i] = [box, freight('flat')];
  play(g, [0, 0, 0]);
  assert.equal(g.bundles.sent, 0);
  assert.equal(quoteShop(g).units, 1);
  assert.equal(g.sell(), false);
  assert.equal(g.restock(box), false);
  play(g, [0, '+']);
  assert.equal(g.bundles.sent, 4);
  assert.equal(g.bundles.bonus, 34);
});

test('changing customer replays the identical shipment sequence and independently persists both sets of stars', (t) => {
  const market = setup(t, 'market');
  const store = new Map();
  const stars = createBundleStars({ read: (k) => store.get(k), write: (k, v) => store.set(k, v) });
  play(market, [0, 0, 0, 0, 1, '+', 0, 0, 1, '+', 0, 1, 0, 1, '+']);
  assert.equal(market.score, 412);
  assert.equal(market.bundles.sent, 12);
  assert.equal(market.bundles.bonus, 204);
  assert.deepEqual(market.offers, []);
  assert.equal(market.sell(), false);
  assert.equal(market.checkout(), true);
  settle(market);
  assert.equal(stars.finish(market).gained, 3);
  assert.equal(bundleReceipt(market).title, '百货铺全清！');
  assert.equal(bundleReceipt(market).swapLabel, '换到批发站');
  let bulk;
  const swap = shopSwap(market, (seed, options) => {
    bulk = createLoadingGame(Matter, seed, options);
  });
  assert.equal(swap.name, '批发站');
  swap.run();
  t.after(() => bulk.destroy());
  assert.equal(setupOptions(bulk).shop, 'bulk');
  assert.equal(bulk.seed, market.seed);
  assert.equal(bulk.bundles.sent, 0);
  play(bulk, [0, 1, 0, 1, '+', 0, 0, 1, 1, '+', 1, 1, 1, 1, '+']);
  assert.deepEqual(market.pairs, bulk.pairs);
  assert.ok(bulk.checkout());
  settle(bulk);
  assert.equal(bulk.score, 326);
  assert.equal(bundleReceipt(bulk).title, '双店全清！');
  assert.equal(bundleReceipt(bulk).swapLabel, undefined);
  assert.equal(bundleReceipt(bulk).subtitle, '百货铺 12 件 · 批发站 12 件 · 两车 ¥738');
  assert.deepEqual(setupOptions(bulk).firstStop, { name: '百货铺', sent: 12, score: 412 });
  assert.equal(bulk.delivered, 12);
  assert.equal(stars.finish(bulk).gained, 2);
  assert.equal(stars.get('trolley', market.bundles.shop).count, 3);
  assert.equal(stars.get('trolley', bulk.bundles.shop).next, '一次交 3 对');
  assert.equal(stars.get('trolley').count, 0);
  assert.equal(stars.get('flatbed', bulk.bundles.shop).count, 0);
});

test('only shop deliveries count toward the target and the road never multiplies their proceeds', (t) => {
  const g = setup(t, 'market');
  play(g, [0, 0, 0, '+', 0]);
  const secured = g.bundles.banked;
  assert.ok(g.checkout('shortcut'));
  assert.equal(g.sell(), false);
  settle(g);
  assert.equal(g.score, secured + g.freightScore + Math.floor(g.freightScore * 0.3));
  assert.equal(g.bundles.sent, 3);
  assert.equal(bundleReceipt(g).completed, false);
  assert.equal(quoteShop(g), null);
  assert.equal(g.sell(), false);
});

test('legacy play ignores the customer parameter', (t) => {
  for (const [options, order] of [
    [{}, null],
    [{ bundleRun: true }, 'wide'],
    [{ bundleRun: true, supplyVersion: 1 }, null],
  ]) {
    const g = createLoadingGame(
      Matter,
      12,
      { vehicle: 'trolley', shop: 'bulk', ...options },
      order,
    );
    t.after(() => g.destroy());
    assert.equal(g.bundles, null);
    assert.equal(g.sell(), false);
    assert.equal(shopSwap(g), null);
  }
});
