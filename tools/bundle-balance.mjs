// Deterministic comparisons, with identical vehicle, seed, drop helper and route.
// The planning policy sees only the current shelf, the next pair and the load.
import Matter from 'matter-js';
import { createLoadingGame } from '../src/transport-orders.mjs';
import { confirmDrop, previewDrop, restockChoices } from '../src/bundles.mjs';
import { VEHICLES } from '../src/routes.mjs';

function settle(game) {
  let frames = 0;
  while (game.phase !== 'ready' && game.phase !== 'finished') {
    if (++frames > 600) throw Error('Did not settle: ' + game.seed);
    game.step();
  }
  return frames;
}
function play(vehicle, seed, strategy) {
  const g = createLoadingGame(Matter, seed, { vehicle, bundleRun: true });
  let longest = 0;
  const trace = [];
  const count = (shape) => g.cargo.filter((p) => p.shape === shape).length;
  const points = (shape) =>
    shape.value +
    (strategy === 'price' ? 0 : 110 * count(shape) + (g.nextOffers.includes(shape) ? 45 : 0));
  while (g.offers.length && g.phase === 'ready') {
    const chosen =
      strategy === 'left' ? g.offers[0] : [...g.offers].sort((a, b) => points(b) - points(a))[0];
    const replenishment = restockChoices(g).find((shape) => !g.nextOffers.includes(shape));
    if (
      strategy === 'reserve' &&
      replenishment &&
      count(chosen) < 2 &&
      (g.bundles.lastTurn === g.placed || g.placed >= 9 || g.cargo.length >= 4)
    ) {
      if (!g.restock(replenishment)) throw Error('Restock failed ' + seed);
      trace.push('+' + replenishment.id);
    } else {
      const selection = { shape: chosen, angle: 0 };
      previewDrop(g, selection);
      if (!confirmDrop(g, selection)) throw Error('Tap failed ' + seed);
      trace.push(chosen.id);
    }
    longest = Math.max(longest, settle(g));
  }
  if (g.phase === 'ready') {
    g.checkout('smooth');
    settle(g);
  }
  const run = {
    score: g.score,
    orders: g.bundles.count,
    chain: g.bundles.bestChain,
    restock: g.bundles.restocked,
    lost: g.lost,
    longest,
    trace,
  };
  g.destroy();
  return run;
}
const n = Number(process.argv[2] ?? 50);
if (!Number.isInteger(n) || n <= 0) throw Error('Expected positive run count');
const results = [];
for (const { id } of VEHICLES)
  for (const strategy of ['left', 'price', 'match', 'reserve']) {
    const row = {
      vehicle: id,
      strategy,
      runs: n,
      points: 0,
      metGoal: 0,
      perfect: 0,
      chained: 0,
      restocked: 0,
      lost: 0,
      longestFrames: 0,
    };
    for (let i = 0; i < n; i++) {
      const seed = (i * 2693669 + 759664) >>> 0;
      const run = play(id, seed, strategy);
      row.points += run.score;
      row.metGoal += Number(run.orders >= 3);
      row.perfect += Number(run.orders === 4);
      row.chained += Number(run.chain > 1);
      row.restocked += Number(run.restock);
      row.lost += run.lost;
      row.longestFrames = Math.max(row.longestFrames, run.longest);
      if (
        process.env.TRACE &&
        id === 'trolley' &&
        strategy === 'reserve' &&
        run.restock &&
        run.orders === 4
      )
        console.error(seed, JSON.stringify(run));
    }
    results.push(row);
  }
console.log(JSON.stringify(results, null, 2));
