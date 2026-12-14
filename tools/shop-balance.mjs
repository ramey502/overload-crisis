// Compare policies against the same manifests, using tap placement and the smooth route.
import Matter from 'matter-js';
import { createLoadingGame } from '../src/transport-orders.mjs';
import { confirmDrop, previewDrop } from '../src/bundles.mjs';
import { quoteShop, SHOPS } from '../src/shops.mjs';
import { VEHICLES } from '../src/routes.mjs';
function settle(game) {
  let frames = 0;
  while (!['finished', 'ready'].includes(game.phase)) {
    if (++frames > 600) throw Error('stall ' + game.seed);
    game.step();
  }
}

function play(seed, vehicle, shop, strategy, hold) {
  const game = createLoadingGame(Matter, seed, { vehicle, bundleRun: true, shop });
  const seq = [];
  while (game.phase === 'ready') {
    const { ready, shop: customer, units, byShape } = quoteShop(game);
    if (
      ready &&
      (!hold || units > customer.minimum || !game.offers.length || game.cargo.length > 5)
    ) {
      if (!game.sell()) throw Error('sale');
      seq.push('+' + units);
      settle(game);
      continue;
    }
    if (!game.offers.length) break;
    const points = (s) => {
      const n = byShape.get(s)?.length ?? 0;
      const soon = game.nextOffers.includes(s);
      if (strategy === 'market') return (!n ? 100 : 0) + (!soon ? 20 : 0) + s.value;
      if (strategy === 'bulk') return (n % 2 ? 100 : 0) + (soon ? 50 : 0) + s.value;
      return n * 110 + (soon ? 45 : 0) + s.value;
    };
    const shape = [...game.offers].sort((a, b) => points(b) - points(a))[0];
    const selection = { shape, angle: 0 };
    previewDrop(game, selection);
    if (!confirmDrop(game, selection)) throw Error('placement ' + seed);
    seq.push(shape.id);
    settle(game);
  }
  if (game.phase === 'ready') {
    game.checkout('smooth');
    settle(game);
  }
  const { sent, bonus } = game.bundles;
  const row = {
    sent,
    bonus,
    met: sent >= SHOPS[shop].target,
    perfect: sent === 12,
    lost: game.lost,
    score: game.score,
    seq,
  };
  if (game.delivered + game.lost !== game.placed) throw Error('count');
  game.destroy();
  return row;
}
const n = Number(process.argv[2] ?? 32);
if (!Number.isInteger(n) || n <= 0) throw Error('invalid sample size');
const results = [];
for (const shop of Object.keys(SHOPS)) {
  for (const [strategy, hold] of [
    ['classic', false],
    ['market', false],
    ['bulk', false],
    [shop, true],
  ]) {
    const stats = {
      shop,
      strategy,
      hold,
      runs: 0,
      sent: 0,
      met: 0,
      perfect: 0,
      lost: 0,
      points: 0,
    };
    for (const { id } of VEHICLES)
      for (let i = 0; i < n; i++) {
        const seed = (i * 2693669 + 759664) >>> 0;
        const r = play(seed, id, shop, strategy, hold);
        if (process.env.TRACE && id === 'trolley' && strategy === shop && i < 6)
          console.error(shop, hold, seed, JSON.stringify(r));
        stats.runs++;
        stats.points += r.score;
        for (const key of ['sent', 'met', 'perfect', 'lost']) stats[key] += Number(r[key]);
      }
    results.push(stats);
  }
}
console.log(JSON.stringify(results, null, 2));
