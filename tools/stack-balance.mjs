import Matter from 'matter-js';
import { createStack, PORTS, PEARL, speciesCount } from '../src/stack.mjs';
import { VEHICLES } from '../src/routes.mjs';

// All policies see only the public preview and current position, with no
// rollouts or access to future cargo. None cash out early or undo mistakes.
function choose(game, strategy) {
  if (strategy === 'center') return 180;
  if (strategy === 'lift' && game.lifts) {
    for (const b of game.boxes) {
      if (b.level < 1) continue;
      const other = game.boxes.find((x) => x !== b && x.level === b.level);
      if (!other || !game.lift(b)) continue;
      const x = other.body.position.x;
      if (game.preview(x).match) return x;
      game.cancelLift();
    }
  }
  let value = -Infinity,
    choice;
  const half = game.vehicle.deckWidth / 2;
  for (let x = 180 - half + 7; x <= 180 + half - 6; x += 4) {
    const p = game.preview(x);
    const dx = p.target ? Math.abs(p.target.body.position.x - x) : 0;
    const quality =
      p.y -
      0.23 * Math.abs(180 - x) -
      Math.max(0, dx - 6) * 1.8 +
      (p.match ? 460 - dx * 2 + (game.current === PEARL ? p.result.level * 80 : 0) : 0);
    if (quality > value) {
      choice = x;
      value = quality;
    }
  }
  return choice;
}
const samples = Number(process.argv[2] ?? 32);
if (!Number.isInteger(samples) || samples < 1) throw Error('Pass a positive integer sample count');
const report = [];
for (const [port, dock] of PORTS.entries())
  for (const vehicle of VEHICLES)
    for (const strategy of ['center', 'match', 'lift']) {
      const results = [];
      for (let i = 0; i < samples; i++) {
        const seed = 3136 + 277 * i;
        const g = createStack(Matter, vehicle, seed, false, port, 'challenge');
        let hands = 0;
        while (g.ready) {
          if (!g.drop(choose(g, strategy)) || ++hands > 65) throw Error('Invalid play for ' + seed);
          let frames = 0;
          while (g.busy) {
            g.step();
            if (++frames > 1400) throw Error('Timeout for ' + seed);
          }
        }
        results.push({
          moves: g.moves,
          species: speciesCount(g.seen),
          unique: g.crowns.length,
          shipped: g.shipped,
          earned: g.earnings,
          chain: g.maxChain,
          ring: Number(g.usedRing),
          outcome: g.reason,
        });
        g.destroy();
      }
      const avg = (k) => +(results.reduce((s, r) => s + r[k], 0) / samples).toFixed(2);
      const count = (v) => results.filter((x) => x.outcome === v).length;
      report.push({
        port: dock.name,
        vehicle: vehicle.id,
        saves: results.filter((x) => x.ring).length,
        strategy,
        n: samples,
        meanMoves: avg('moves'),
        meanEarned: avg('earned'),
        meanSpecies: avg('species'),
        meanShipped: avg('shipped'),
        oneOrMore: results.filter((x) => x.unique >= 1).length,
        twoOrMore: results.filter((x) => x.unique >= 2).length,
        meanBestChain: avg('chain'),
        crowns: count('crown'),
        delivered: count('moves'),
        lost: count('lost'),
      });
    }
console.log(JSON.stringify(report, null, 2));
