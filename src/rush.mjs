// World distances are metres along the pier. The full deck spans x=-1..1.
// Steering and contacts run at the same fixed rate on 30 and 60 Hz screens.
export const RUSH_DT = 1 / 120;
export const FULL = 7;
export const BURST = 2.35;
const LANE = .64;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const cruise = d => 13.5 + 13 * (1 - Math.exp(-d / 520));

export function createRush(seed = Date.now() >>> 0) {
  let n = seed >>> 0;
  const random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
  const sign = seed & 1 ? 1 : -1;
  let end = 30, lane = sign, wave = 0;
  const items = [], events = [];
  const place = (kind, x, at) => items.push({ kind, x, at });
  // The first handful of fish makes a readable turning line into open space.
  const intro = [0, 0, 0, .16, .39, .59, .64, .64];
  intro.forEach((x, i) => place('fish', sign * x, 4.6 + 3.25 * i));
  place('block', -sign * LANE, 11.6);
  // Following the opening fish line clips this box with the dash halo.
  // Missing a fish still leaves the outside lane completely clear.
  place('block', sign * .18, end);
  items.sort((a, b) => a.at - b.at);

  // Each bend has a free exit. The attractors are laid out on that route,
  // never through a crate. Keep a longer run-up for full-width crossings.
  function extend() {
    while (end < g.distance + 84) {
      wave++;
      const difficulty = Math.min(1, end / 520);
      const from = lane;
      const fork = wave > 2 && random() < .22;
      if (fork) lane = from === 0 ? (random() < .5 ? -1 : 1) : -from;
      else if (wave === 1) lane = 0;
      else if (wave === 2) lane = -sign;
      else if (from === 0) lane = random() < .5 ? -1 : 1;
      else if (random() < .34) lane = -from;
      else lane = 0;
      const wide = Math.abs(from - lane) === 2;
      const gap = 19.5 - 6 * difficulty + (random() - .5) * 3.2 + (wide ? 5 : 0);
      const count = wave <= 2 ? 3 : 3 + Math.floor(random() * 2);
      const double = !fork && (wave === 1 || wave === 2 || random() < .32 + difficulty * .48);
      for (let i = 0; i < count; i++) {
        const f = (i + 1) / (count + .55);
        const u = Math.min(1, f * 1.48);
        const v = u * u * (3 - 2 * u);
        const x = from + (lane - from) * v;
        const at = end + gap * f;
        place('fish', x * LANE, at);
        if (fork && i >= count - 2) place('fish', -lane * LANE, at);
      }
      end += gap;
      if (fork) place('block', 0, end);
      else {
        place('block', from * LANE, end);
        if (double) place('block', (-from - lane) * LANE, end);
      }
    }
  }

  const g = {
    seed, items, events, distance: 0, speed: 0, time: 0, x: 0, target: 0, vx: 0,
    started: false, done: false, lives: 3, fish: 0, charge: 0, boost: 0, smashes: 0,
    shield: 0, streak: 0, bestStreak: 0, bursts: 0, bump: 0,
    get theme() { return Math.floor(g.distance / 315) % 3; },
    start() {
      if (g.started) return;
      g.started = true;
      g.speed = cruise(0);
    },
    steer(x) {
      if (!g.done && Number.isFinite(x)) g.target = clamp(x, -.74, .74);
    },
    step,
  };
  extend();
  function collect(b) {
    g.fish++;
    events.push({ type: 'fish', x: b.x, count: g.fish });
    if (!g.boost && ++g.charge === FULL) {
      g.charge = 0;
      g.boost = BURST;
      g.bursts++;
      g.streak = 0;
      events.push({ type: 'boost', x: g.x });
    }
  }
  function block(b) {
    const dx = Math.abs(b.x - g.x);
    if (g.boost > 0) {
      if (dx > .59) return;
      g.smashes++;
      g.bestStreak = Math.max(g.bestStreak, ++g.streak);
      g.boost = Math.min(BURST, g.boost + .16);
      events.push({ type: 'smash', x: b.x, count: g.streak });
    } else {
      if (dx >= .35 || g.shield > 0) return;
      g.lives--;
      g.shield = 1.45;
      g.bump = .42;
      events.push({ type: 'hit', x: b.x });
      if (!g.lives) {
        g.done = true;
        events.push({ type: 'finish', x: g.x });
      }
    }
    b.taken = true;
  }
  function step() {
    if (!g.started || g.done) return;
    const dt = RUSH_DT;
    g.time += dt;
    const wasBoost = g.boost > 0;
    g.boost = Math.max(0, g.boost - dt);
    g.shield = Math.max(0, g.shield - dt);
    if (wasBoost && !g.boost) {
      // Don't lose a heart to the same box as the last frame of a dash.
      g.shield = Math.max(g.shield, .35);
      events.push({ type: 'coast', x: g.x });
    }
    g.bump = Math.max(0, g.bump - dt);
    const target = cruise(g.distance) + (g.boost ? 7 : 0) - g.bump * 10;
    g.speed += (target - g.speed) * dt * 12;
    g.distance += g.speed * dt;
    // Critically damped steering lets a thumb reverse without overshooting.
    const k = 36;
    g.vx = clamp(g.vx + (k * k * (g.target - g.x) - 2 * k * g.vx) * dt, -6, 6);
    g.x += g.vx * dt;
    for (const b of items) {
      const ahead = b.at - g.distance;
      if (ahead > 1.35) break;
      if (b.checked || b.taken) continue;
      if (b.kind === 'fish') {
        if (ahead >= -.55 && Math.abs(b.x - g.x) < (g.boost ? .49 : .285)) {
          b.taken = true;
          collect(b);
        }
      } else if (ahead <= .65) {
        b.checked = true;
        block(b);
        if (g.done) break;
      }
    }
    while (items.length && items[0].at < g.distance - 4.2) items.shift();
    extend();
  }
  return g;
}
