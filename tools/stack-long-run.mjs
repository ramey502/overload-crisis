// node tools/stack-long-run.mjs [seeds per port and vehicle] [move cap] [--trace] [--classic]
// --trace includes world coordinates and lift indices for deterministic replays.
// STACK_MODEL can point to a saved copy of stack.mjs when comparing revisions.
import Matter from 'matter-js';
import { pathToFileURL } from 'node:url';
import { VEHICLES } from '../src/routes.mjs';

const { createStack, PORTS, PEARL, CEILING } = await import(
  process.env.STACK_MODEL ? pathToFileURL(process.env.STACK_MODEL) : '../src/stack.mjs'
);
const mode = process.argv.includes('--classic') ? 'endless' : 'dynamic';
const args = process.argv.slice(2).filter((v) => v !== '--trace' && v !== '--classic');
const samples = Number(args[0] ?? 3);
const cap = Number(args[1] ?? 90);
if (![samples, cap].every((v) => Number.isSafeInteger(v) && v > 0))
  throw Error('Expected positive integers for seed count and move cap');
const trace = process.argv.includes('--trace');

// Only use the visible load, current and next hook, and first-contact guides.
// No trial drops or hidden stock. Preserve a lift if a normal match is open.
function pick(g, strategy, allowLift) {
  if (strategy === 'center') return { x: 180 };
  const plan = strategy === 'plan';
  const half = g.vehicle.deckWidth / 2;
  let best;
  for (let swap = 0; swap < (plan ? 2 : 1); swap++) {
    for (let rotate = 0; rotate <= 1; rotate++) {
      if (rotate && (!plan || !g.rotate())) break;
      for (let x = 180 - half + 8; x <= 180 + half - 8; x += 6) {
        const first = g.preview(x);
        let value = 0;
        let matches = 0;
        for (const p of first.partner ? [first, first.partner] : [first]) {
          const dx = p.target ? Math.abs(p.x - p.target.body.position.x) : 0;
          value += p.y - Math.abs(p.x - 180) * 0.2 - dx * 1.6;
          if (p.match) {
            matches++;
            value += 475;
            if (plan) {
              const r = p.result;
              if (r.level === g.next.level) value += 85;
              if (r.level === 5 && !g.crowns.includes(r.port)) value += 110;
              if (p.level === PEARL) value += r.level * 65;
              if (r.twins) value += 40;
              if (g.streak % 3 === 2) value += r.level * 30;
            }
          } else if (plan) {
            if (g.next.level === p.level) value += 100;
            if (p.y - p.h / 2 < CEILING) value -= 700;
          }
        }
        if (plan && g.bendIn === 1) value -= (x - 180) * g.direction * 0.3;
        value -= swap * 30 + rotate * 10;
        if (!best || value > best.value)
          best = { x, swap: !!swap, rotate: !!rotate, value, matches };
      }
      if (rotate) g.rotate();
    }
    if (!plan || !g.swap()) break;
  }
  if (plan && allowLift && !best.matches) {
    let lift;
    for (const [i, b] of g.boxes.entries()) {
      if (!g.lift(b)) continue;
      for (const other of g.boxes) {
        if (b === other) continue;
        const x = other.body.position.x;
        const p = g.preview(x);
        if (!p.match) continue;
        const value = p.result.level * 35 - b.body.position.y - Math.abs(x - 180) * 0.2;
        if (!lift || value > lift.value) lift = { value, x, index: i };
      }
      g.cancelLift();
    }
    if (lift) return { x: lift.x, lift: lift.index };
  }
  return { x: best.x, swap: best.swap, rotate: best.rotate };
}

function segment() {
  return {
    hands: 0,
    lifts: 0,
    liftChains: 0,
    pairs: 0,
    cascades: 0,
    longest: 0,
    danger: 0,
    recovered: 0,
    fallen: 0,
    peak: 0,
    heightSum: 0,
    points: 0,
    dual: 0,
    dualCascades: 0,
    dualLosses: 0,
    dualBends: 0,
    dualBendLosses: 0,
  };
}

function play(vehicle, port, seed, strategy) {
  const g = createStack(Matter, vehicle, seed, false, port, mode);
  const row = {
    seed, vehicle: vehicle.id, port, strategy,
    tripleByTen: false, clearedTen: false, early: segment(), late: segment(),
  };
  if (trace) row.run = [];
  let danger;
  let lifted = false;
  while (g.ready && g.moves < cap) {
    const phase = g.moves < 30 ? row.early : row.late;
    const action = pick(g, strategy, !lifted);
    const { x, lift, swap, rotate } = action;
    lifted = lift != null;
    if (lifted && !g.lift(g.boxes[lift])) throw Error('Lift failed');
    if (swap && !g.swap()) throw Error('Swap failed');
    if (rotate && !g.rotate()) throw Error('Rotation failed');
    const dual = !!g.cargo.partner;
    const before = g.score;
    const wasLost = g.lost;
    const bend = g.bendIn === 1;
    if (!g.drop(x)) throw Error('Drop failed');
    let ticks = 0;
    while (g.busy && ticks < 1400) {
      g.step();
      ticks++;
    }
    // None of the baseline strategies spend an undo.
    if (g.canRescue) g.acceptLoss();
    const { moves, chain, score, lost, sets, shipped } = g;
    if (moves <= 10 && chain >= 3) row.tripleByTen = true;
    if (moves === 10 && g.ready) row.clearedTen = true;
    if (trace) row.run.push({ ...action, moves, chain, score, lost, sets, shipped, dual, ticks });
    if (g.busy) break;
    if (lifted) {
      phase.lifts++;
      if (chain >= 2) phase.liftChains++;
    } else {
      phase.hands++;
      if (dual) {
        phase.dual++;
        if (chain >= 3) phase.dualCascades++;
        if (lost > wasLost) phase.dualLosses++;
        if (bend) phase.dualBends++;
        if (bend && lost > wasLost) phase.dualBendLosses++;
      }
      if (chain === 2) phase.pairs++;
      if (chain >= 3) phase.cascades++;
      const height = Math.max(0, ...g.boxes.map((b) => -b.body.bounds.min.y));
      phase.heightSum += height;
      phase.peak = Math.max(phase.peak, height);
    }
    phase.longest = Math.max(phase.longest, chain);
    phase.points += score - before;
    // Count each visit to one heart once, credited to the phase it began in.
    if (!danger && g.ready && lost === 2) {
      danger = phase;
      phase.danger++;
    } else if (danger && (lost < 2 || g.done)) {
      if (lost < 2) danger.recovered++;
      else danger.fallen++;
      danger = undefined;
    }
    g.events.length = 0;
  }
  Object.assign(row, {
    moves: g.moves,
    score: g.score,
    sets: g.sets,
    alive: g.ready,
    timeout: g.busy,
  });
  g.destroy();
  return row;
}

const runs = [];
const summary = {};
const round = (x) => +x.toFixed(2);
for (const strategy of ['center', 'match', 'plan']) {
  const group = [];
  for (let s = 0; s < samples; s++)
    for (const vehicle of VEHICLES)
      for (const port of PORTS.keys()) group.push(play(vehicle, port, 3136 + 277 * s, strategy));
  runs.push(...group);
  const count = (key) => group.reduce((sum, r) => sum + Number(r[key]), 0);
  const stats = (phase) => {
    const a = group.map((r) => r[phase]);
    const sum = (key) => a.reduce((n, p) => n + p[key], 0);
    const hands = sum('hands');
    const perHand = (n) => (hands ? round(n / hands) : null);
    return {
      runs: a.filter((p) => p.hands).length,
      hands,
      dual: sum('dual'),
      dualCascades: sum('dualCascades'),
      dualLosses: sum('dualLosses'),
      dualBends: sum('dualBends'),
      dualBendLosses: sum('dualBendLosses'),
      lifts: sum('lifts'),
      liftChains: sum('liftChains'),
      // A lift doesn't advance the cargo queue. Count lift chains separately.
      doublesPer100: perHand(sum('pairs') * 100),
      triplesPlusPer100: perHand(sum('cascades') * 100),
      bestChain: Math.max(...a.map((p) => p.longest)),
      oneHeart: sum('danger'),
      recovered: sum('recovered'),
      fellAtOneHeart: sum('fallen'),
      avgHeight: perHand(sum('heightSum')),
      peak: round(Math.max(...a.map((p) => p.peak))),
      pointsPerMove: perHand(sum('points')),
    };
  };
  summary[strategy] = {
    n: group.length,
    tripleByTen: count('tripleByTen'),
    clearedTen: count('clearedTen'),
    meanMoves: round(count('moves') / group.length),
    aliveAtCap: count('alive'),
    sets: count('sets'),
    timeouts: count('timeout'),
    early: stats('early'),
    late: stats('late'),
  };
}
console.log(
  JSON.stringify({ mode, samples, cap, summary, runs: trace ? runs : undefined }, null, trace ? 0 : 2),
);
if (runs.some((r) => r.timeout)) process.exitCode = 1;
