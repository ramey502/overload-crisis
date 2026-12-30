import { guestNumber, harborLoad } from './daily.mjs';
import { dressKitten, prepareFamilyTrip, tryTurnBack } from './family.mjs';
import { openSea, swellAt, updateWind } from './route.mjs';

// Positive x and roll lower the starboard (right) rail. Distances are deck pixels.
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const STEP = 1 / 120;
export const WARN = 0.205;
// Water reaches the rail at roughly 20 degrees. Keep room for a quick reversal.
export const WET = 0.35;
const COATS = [3, 1, 0, 4, 2];
const LEAN_RATE = 1 - Math.exp(-21 * STEP);

function kitten(id, side, fat, time, x) {
  return {
    id, side, fat, coat: fat ? 0 : COATS[id % 5], x, v: 0,
    mass: fat ? 3.6 : 1, landed: time, wake: time, row: 0, drop: 0, spring: 0,
  };
}

// Older challenges keep their original crew and timetable. The new route
// teaches one crossing, then starts repeat voyages directly in open water.
export function voyage(seed = Date.now(), condition = 0, short = false, legacy = false, compact = false,
                       mixed = false, chain = mixed, family = chain) {
  const coats = compact ? (short ? [3, 1, 0, 2] : [4, 3]) : COATS;
  const cats = coats.map((coat, i) => {
    const cat = kitten(i, 0, false, -2, (i - (coats.length - 1) / 2) * 57);
    cat.coat = coat;
    return cat;
  });
  const g = {
    seed: seed >>> 0, sea: openSea(seed, condition), condition, time: 0, clock: 0, remainder: 0, started: false, lost: false,
    cats, count: cats.length, angle: 0, omega: 0, aim: 0, lean: 0, drag: false, releasedAt: 0, helped: false,
    next: 1.25, side: 1, fat: true, streak: 1, quick: false, water: 0, rock: 0, heave: 0,
    saves: 0, warning: false, events: [], lastSave: -4,
    draft: 0, delivered: 0, nextPickup: short ? 7 : 9, transfer: null,
    short, legacy, compact, railSeed: compact && mixed ? seed >>> 0 : null,
    harborSize: harborLoad(short, compact), homeAt: null,
    sweep: null, surgeUntil: 0, clearAt: null, clears: 0,
  };
  if (compact) g.nextPickup = short ? nextOffshorePickup(g) : g.harborSize;
  if (chain && g.railSeed != null && !legacy) g.chain = true;
  if (family && g.chain) g.family = true;
  if (short && g.railSeed != null) g.side = railRoll(g.railSeed, 0) < 0x80000000 ? 1 : -1;
  return g;
}

// Yesterday's guest sails in the middle on the next day. Swap only the coats,
// keeping the original five weights, positions, and movement in the opening.
export function dressCrew(g, today, mask) {
  g.guest = today;
  if (g.family) return;
  const yesterday = (today + 6) % 7;
  const back = !!(mask & (1 << yesterday));
  const slot = (guestNumber - 1) % COATS.length;
  if (g.compact) {
    if (g.short) {
      g.cats[2].guest = back ? yesterday : undefined;
      g.cats[2].coat = back ? COATS[slot] : 0;
      g.cats[3].coat = back ? 0 : 2;
    }
    return;
  }
  g.cats[2].guest = back ? yesterday : undefined;
  g.cats[2].coat = COATS[back ? slot : 2];
  g.cats[slot].coat = COATS[back ? 2 : slot];
}

function rand(g) {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0;
  return g.seed / 4294967296;
}

// An arrival's roll depends only on the original voyage and the cat's id.
// Looking ahead from the horizon never consumes a timing or weather draw.
function railRoll(seed, id) {
  let x = seed + Math.imul(id, 0x9e3779b9);
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  return (x ^ (x >>> 15)) >>> 0;
}

// g.side already belongs to the next ring. Only a local maximum repeats
// that rail. Two neighbours can't both win, so a third cat must switch.
// Older invitations previewed only strictly alternating waves.
export function floatSide(g, ahead) {
  if (g.railSeed == null) return ahead % 2 ? -g.side : g.side;
  let side = g.side;
  for (let step = 1; step <= ahead; step++) {
    const id = g.count + step;
    const roll = railRoll(g.railSeed, id);
    const repeat = id >= 4 && roll > railRoll(g.railSeed, id - 1) && roll > railRoll(g.railSeed, id + 1);
    if (!repeat) side = -side;
  }
  return side;
}

export function steer(g, x) {
  if (g.lost) return;
  g.started = g.drag = true;
  g.aim = clamp(x, -1, 1);
}
export function release(g) {
  // Keep momentum across short re-grips before easing the light back to centre.
  g.releasedAt = g.time;
  g.drag = false;
}

export function previewCat(g) {
  const cat = kitten(g.count, g.side, g.fat, g.next, g.side * (g.fat ? 106 : 121));
  if (g.compact && !g.short && g.count === 3) cat.coat = 1;
  if (g.family) dressKitten(g, cat);
  else if (g.count + 1 === guestNumber) cat.guest = g.guest;
  return cat;
}

// One strip of deck at the front is kept for arrivals. The other cats
// move in behind it. Height is purely visual and never changes the roll.
const paws = (cat, size) => size * (cat.fat ? 1.26 : 1);
function contact(dx, span) {
  const t = clamp((span - Math.abs(dx)) / (span * .62), 0, 1);
  return t * t * (3 - 2 * t);
}

// Each tier can lean against any lower tier, but never against itself.
// A neighbour sliding away removes the support, even during a turn.
function settle(g, dt, size) {
  const cats = g.cats;
  const until = g.next - g.time;
  const clear = clamp(1 - until / .135, 0, 1);
  const edge = g.side * (g.fat ? 106 : 121);
  for (let level = -1; level * 5 < cats.length; level++) {
    for (let i = 0; i < cats.length; i++) {
      const cat = cats[i];
      if (cat.tier !== level) continue;
      const active = level >= 0;
      const spread = active ? cat.stagger : 0;
      // A paw resting on bare planks may only go as far as the back rail.
      let floor = spread;
      const scale = paws(cat, size);
      if (active && clear > 0) {
        floor = Math.max(floor, clear * 30 * size * contact(edge - cat.x, size * 58));
      }
      for (let k = 0; k < cats.length; k++) {
        const base = cats[k];
        if (base.tier >= level && !(level === -1 && base.tier === -1 && k > i)) continue;
        const under = paws(base, size);
        const overlap = contact(base.x - cat.x, 26 * (under + scale));
        if (!overlap) continue;
        const gap = under * (base.tier === -1 ? 29 : 36);
        floor = Math.max(floor, overlap * (base.row + gap + spread * .44));
      }
      floor = Math.min(148, floor);
      // Cushion an upward squeeze. Free paws accelerate down to the next
      // back or plank, never hovering at an old assigned row height.
      if (cat.row > floor) {
        cat.drop += 5100 * dt;
        cat.row -= cat.drop * dt;
        if (cat.row <= floor) {
          if (cat.drop > 190) cat.spring = .13;
          cat.row = floor;
          cat.drop = 0;
        }
      } else {
        cat.row += (floor - cat.row) * (1 - Math.exp(-24 * dt));
        cat.drop = 0;
      }
      cat.spring = Math.max(0, cat.spring - dt);
    }
  }
}

// Each stretch has two convoys. The second and eighth skiffs are followed
// by a last boat with a gold flag. Its timing never depends on a score.
const crossings = [
  [0, 4, 11, 19, 21, 23, 25, 28, 32],
  [0, 5, 13, 20, 22, 24, 26, 28, 31],
  [0, 3, 11, 18, 21, 24, 26, 28, 33],
];

function crossing(g) {
  const first = g.harborSize + (g.sea.period < .5 ? 8 : 9);
  const lap = Math.max(0, Math.floor((g.count - first) / 36));
  const base = first + lap * 36;
  const stops = crossings[(Math.floor(g.sea.period * 100) + lap) % crossings.length];
  return { base, stops };
}

export function nextOffshorePickup(g) {
  const { base, stops } = crossing(g);
  return base + (stops.find(offset => base + offset > g.count) ?? 36);
}

export const APPROACH_TIME = 2;
export const LAST_JUMP = 1.26;
export const FINAL_LANDING = 2.18;
const FLIGHT_TIME = .46;
const oldIntervals = [.13, .38, .275, .195, .14];
const jumpIntervals = [.41, .67, .60, .51, .44];
const tightIntervals = [.36, .49, .42, .36, .31];

// Give the first four kittens separate flights. Leave enough room for the
// next skiff even if every intervening float arrives at the fastest rate.
const MIN_FLOAT_GAP = 1.23;
function prepareJumps(g, trip) {
  Object.assign(trip, { jumps: [], charge: 0, landed: 0 });
  if (!g.family) return;
  const gap = g.nextPickup - g.count;
  const tight = g.sweep || gap <= 2;
  const earliest = g.next - g.time + (gap - 1) * MIN_FLOAT_GAP;
  trip.exit = tight ? 3.05 : Math.min(4.14, earliest - .05);
  trip.until = tight ? 2.28 : Math.min(3.26, trip.exit - .88);
  trip.beats = tight ? tightIntervals : jumpIntervals;
  prepareFamilyTrip(g, trip);
}

export function departureTime(trip) {
  if (trip.finale) return FINAL_LANDING + (trip.lesson?.delay ?? 0);
  if (!trip.jumps) return 1.85;
  const last = trip.jumps.length === trip.riders.length ? trip.jumps[trip.jumps.length - 1].at : trip.until ?? 2.1;
  return Math.max(1.85, last + FLIGHT_TIME + .1);
}
export function exitTime(trip) {
  if (!trip.jumps) return departureTime(trip) + 1.2;
  return trip.beats ? Math.min(trip.exit, departureTime(trip) + .78) : 3.05;
}

// The boat visible on the horizon is the actual next pickup. Its side
// and approach time are known as soon as the next float is scheduled.
export function approachingTender(g) {
  if (!g.started || g.lost || g.legacy) return null;
  if (g.sweep) {
    const until = g.sweep.start - g.time;
    if (until > 0 && until <= APPROACH_TIME)
      return { side: g.sweep.side, until, duration: APPROACH_TIME, sweep: true };
    return null;
  }
  if (g.count + 1 !== g.nextPickup) return null;
  const until = g.next - g.time;
  const duration = Math.min(2, g.next - (g.cats[g.cats.length - 1]?.landed ?? g.time));
  if (until <= 0 || until > duration) return null;
  return { side: -g.side, until, duration };
}

function board(g) {
  const cat = previewCat(g);
  if (g.family && cat.guest != null) g.kitten = cat;
  const plannedSide = g.railSeed == null ? null : floatSide(g, 1);
  const arriving = !g.legacy && ((g.count >= g.harborSize && g.count < g.harborSize + 3) ||
    (g.count < g.surgeUntil && g.cats.length < 3));
  cat.wake = arriving ? g.time : g.time + (cat.fat ? 3.1 : 1.15);
  g.cats.push(cat);
  g.count++;
  if (g.count >= g.surgeUntil) g.surgeUntil = 0;
  // Angular impulse from the landing. The passenger keeps exerting
  // torque until it wakes up and joins the chase.
  const hard = clamp(g.time / 60, 0, 1);
  g.omega += cat.side * (cat.fat ? .65 : .30) * (1 + hard * .6);
  g.heave += cat.fat ? 155 : 78;
  g.events.push({ type: 'board', cat });
  const introOrange = g.compact && !g.short && g.count === 3;
  // Keep the original quick-pair cadence and random draws for all versions.
  // Only older voyages also use this beat to choose the next rail.
  let reverse = introOrange || g.count === 6 || g.streak >= 2 || rand(g) < .57;
  g.streak = reverse ? 1 : g.streak + 1;
  g.fat = g.count === 7 || (g.count > 8 && rand(g) < .28 + hard * .24 + (g.condition === 1 ? .18 : 0));
  let gap = 2.46 - hard * 1.22 + .29 * rand(g);
  // Occasionally a light passenger follows in quick succession. Keep the
  // whole approach visible, never chain bursts or speed up a heavy landing.
  g.quick = g.time >= 8 && !g.quick && reverse && !g.fat && gap > 1.75 && rand(g) < (g.condition === 3 ? .88 : .46);
  if (g.quick) gap = 1.36 + .24 * rand(g);
  if (introOrange) {
    gap = 3.1;
    g.fat = g.quick = false;
  } else if (!g.legacy) {
    if (g.count === g.harborSize) {
      // The first offshore ring is already in sight as the skiff departs.
      gap = 3.7;
      g.fat = g.quick = false;
    } else if (g.count < g.harborSize) {
      if (!g.short && g.count === 11) {
        gap = 3.2;
        g.quick = false;
      }
      if (g.count >= (g.short ? 8 : 9)) g.fat = false;
    } else {
      const across = g.count - g.harborSize;
      if (across < 3 || g.surgeUntil) {
        g.fat = false;
        reverse = true;
        g.streak = 1;
        gap = g.surgeUntil ? 1.24 + .05 * (g.surgeUntil - g.count) : 1.32 + .1 * across;
        g.quick = false;
      } else if (!g.quick) {
        // Clusters of floats alternate with gaps. Keep a complete visible
        // approach even in fast water and keep neighboring skiffs separate.
        const tide = Math.sin(across * .52 + g.sea.phase);
        gap = clamp(gap + .32 * tide, MIN_FLOAT_GAP, 2.55);
      }
    }
    if (g.transfer && g.count + 1 === g.nextPickup) {
      gap = Math.max(gap, g.transfer.start + 3.18 - g.time);
      if (gap > 1.61) g.quick = false;
    }
  }
  g.side = plannedSide ?? (reverse ? -cat.side : cat.side);
  g.next = g.time + gap;
  // Decide the next passenger before the float comes into view. Two sleeping
  // orange cats on one rail, or a heavy landing into a gust, leave little room.
  const wind = g.sea.wind;
  const downwind = g.side === wind.side && g.next > wind.start - 1.2 && g.next < wind.start + wind.duration;
  if (g.count === g.nextPickup) {
    if (g.legacy) callLegacyTender(g);
    else callTender(g, -cat.side);
  }
  // Allow for every seat still within reach. Once the skiff closes, any
  // passengers left behind continue to weigh down the deck.
  const trip = g.transfer;
  const leaving = trip && !trip.closed && (trip.jumps || !trip.cats.length)
    ? trip.riders.length - trip.cats.length : 0;
  const aboard = g.cats.length - leaving;
  const untilPickup = g.nextPickup - g.count;
  const deck = untilPickup <= 2 ? Math.min(aboard, aboard + untilPickup - 4) : aboard;
  const light = !g.legacy && g.count > g.harborSize && deck <= 6;
  if (g.fat && (downwind || (light && deck < 6) ||
      g.cats.some(c => c.fat && (light || c.side === g.side) && c.wake > g.next))) {
    g.fat = false;
  }
}

const PICKUP_DELAY = .7;

function callTender(g, side) {
  const finale = g.count === g.harborSize;
  const coastal = g.count <= g.harborSize;
  g.nextPickup = coastal && !finale
    ? (g.short || g.count === 11 ? g.harborSize : 11)
    : nextOffshorePickup(g);
  // Keep the opening orange cat aboard for the last jump. It is a real
  // passenger, with its own weight, wake time and landing position.
  const orange = coastal && g.cats.find(cat => cat.id === (g.compact ? 2 : 5));
  let riders;
  if (finale) {
    riders = g.cats.filter(cat => cat !== orange);
    for (const cat of riders) cat.wake = Math.min(cat.wake, g.time + .55);
  } else if (coastal) {
    riders = g.cats.filter(cat => cat !== orange && cat.id !== guestNumber - 1).slice(0, 4);
  } else {
    const { base, stops } = crossing(g);
    const index = stops.indexOf(g.count - base);
    const convoy = index === 1 || index === 7;
    const ready = g.cats.filter(cat => cat.wake <= g.time + PICKUP_DELAY);
    const capacity = convoy || (g.chain && g.cats.length >= 10) ? 5 : index === 2 ? 1 : 4;
    const seats = Math.min(capacity, ready.length - 2, g.cats.length - (convoy ? 2 : 4));
    if (seats < 1) return;
    riders = ready.slice(0, seats);
    if (convoy && g.cats.length - seats <= 5) {
      // The first boat is still in view when the gold flag appears. The
      // next float only comes around the headland after the last jump.
      g.sweep = { start: g.time + 3.1, side: -side, progress: 0, won: false, resolved: false };
      g.next = g.sweep.start + 2.48;
      g.fat = g.quick = false;
    }
  }
  g.transfer = {
    start: g.time, side, riders, cats: [], arrived: false, finale,
    lastCat: finale ? orange : null,
  };
  if (!coastal && g.chain) prepareJumps(g, g.transfer);
  if (finale && g.teachBalance) {
    g.transfer.lesson = { progress: 0, delay: 0 };
    delete g.teachBalance;
  }
}

export const sweepSteady = g => Math.abs(g.angle) <= .043 && !g.water;

// The first skiff is already alongside while the other three cats jump.
// A small wobble still earns time. Flooding never erases a good correction.
export function lessonRate(g) {
  const tilt = Math.abs(g.angle);
  if (g.water || tilt >= .32) return 0;
  return tilt <= .16 ? 1 : .65;
}

// Earn the final seat by balancing during the actual approach. The same
// integrator runs for sliding, tilting, and friends taking over a voyage.
function guideLastBoat(g) {
  const s = g.sweep;
  const age = g.time - s.start;
  if (age < -APPROACH_TIME || s.resolved) return;
  // Time already earned stays earned. Near-level sailing makes slower
  // progress, rolling past the warning line makes none.
  const rate = sweepSteady(g) ? 1 : Math.abs(g.angle) < WARN && !g.water ? .18 : 0;
  s.progress = Math.min(1, s.progress + STEP * rate / 3.06);
  if (age >= 0 && !g.transfer) {
    const lastCat = g.cats[g.cats.length - 1];
    g.transfer = { start: s.start, side: s.side, sweep: true, finale: true, lastCat,
      riders: g.cats.slice(0, -1), cats: [], arrived: false };
  }
  if (age >= LAST_JUMP) {
    s.resolved = true;
    s.won = s.progress >= 1;
    if (s.won) g.next = s.start + FINAL_LANDING + 1.65;
    g.surgeUntil = g.count + 5;
  }
}

// A v1 rescue already has a crowded deck and a different timetable.
function callLegacyTender(g) {
  const late = g.count >= 21;
  // Advance from the saved pickup, including when inheriting an older route.
  // Three arrivals still leave time for the skiff to sail out of view.
  g.nextPickup += late ? 3 : 4;

  // No new cat can land before takeoff. Reserve two awake cats for steering
  // and at least three on deck. Do not summon a skiff for a single passenger.
  const ready = g.cats.filter(cat => cat.wake <= g.time + PICKUP_DELAY);
  const seats = Math.min(late ? 4 : 2, g.cats.length - 3, ready.length - 2);
  if (seats < 2) return;
  // Light cats leave first on the return run. The heavier cats that stay
  // can counter a sleeping orange arrival even when the deck is nearly empty.
  const riders = late
    ? ready.sort((a, b) => a.mass - b.mass || a.id - b.id)
    : ready.filter(cat => cat.id !== guestNumber - 1);
  if (riders.length < 2) return;
  g.transfer = {
    start: g.time, side: -g.side, riders: riders.slice(0, seats), cats: [], arrived: false,
  };
}

// Boardings and completed deliveries have separate counters. Moving to
// the skiff never delays a landing or interrupts steering.
function deliver(g, completed) {
  const trip = g.transfer;
  if (!trip?.cats.length || trip.arrived) return;
  // At a spill, finish only the passengers already in flight. Nobody
  // still queuing on the main deck can be counted by a later animation.
  if (trip.jumps) {
    const count = (completed ?? trip.cats.length) - trip.landed;
    if (count <= 0) return;
    const kitten = trip.kitten ? trip.cats.indexOf(trip.kitten, trip.landed) : -1;
    trip.landed += count;
    g.delivered += count;
    const event = { type: 'deliver', count, home: false, clear: false, at: g.time, total: g.delivered };
    if (kitten >= 0 && kitten < trip.landed) event.reunited = trip.kitten.guest;
    g.events.push(event);
    return;
  }
  trip.arrived = true;
  g.delivered += trip.cats.length;
  const home = !!trip.finale && !trip.sweep && g.delivered === g.harborSize;
  if (home) g.homeAt = g.time;
  const clear = !!trip.sweep && !!trip.lastPose && g.delivered === g.count;
  if (clear) {
    g.clearAt = g.time;
    g.clears++;
  }
  // Use the simulation tick, even if the display frame ends in another sea.
  const event = { type: 'deliver', count: trip.cats.length, home, clear, at: g.time };
  if (trip.sweep && g.kitten && trip.cats.includes(g.kitten)) event.reunited = g.kitten.guest;
  g.events.push(event);
}

function launchPose(g) {
  return { angle: g.angle, rock: g.rock + 9 * g.water + g.draft, clock: g.clock, size: sizeOf(g) };
}

// A good correction resumes the next jump with its partial credit intact.
// The boat keeps moving, including while the next passenger waits.
export function jumpRate(g) {
  const tilt = Math.abs(g.angle);
  if (g.water > 0 || tilt >= .16) return 0;
  if (g.family) return 1 - .57 * clamp((tilt - .05) / .11, 0, 1);
  return 1 - .62 * clamp((tilt - .045) / .115, 0, 1);
}

function chainFerry(g, trip, t) {
  const i = trip.jumps.length;
  if (g.family && !trip.closed && t > trip.until) tryTurnBack(g, trip, t);
  const until = trip.until ?? 2.1;
  if (t >= (g.family ? .16 : .36) && t <= until && i < trip.riders.length) {
    const cat = trip.riders[i];
    const rate = jumpRate(g);
    trip.waiting = !rate;
    if (rate && cat.wake <= g.time) {
      trip.charge += STEP * rate;
      const beat = (trip.beats ?? oldIntervals)[i];
      if (trip.charge >= beat) {
        trip.charge -= beat;
        trip.launched = true;
        trip.jumps.push({ ...launchPose(g), at: t, landing: t + FLIGHT_TIME });
        trip.cats.push(cat);
        g.cats.splice(g.cats.indexOf(cat), 1);
        g.heave -= 32;
        g.events.push({ type: 'jump', count: i + 1 });
      }
    }
  }
  if (t > until || trip.cats.length === trip.riders.length) {
    trip.closed = true;
    trip.waiting = false;
  }
  const next = trip.jumps[trip.landed];
  if (next && t >= next.landing) deliver(g, trip.landed + 1);
  if (t >= departureTime(trip)) trip.arrived = true;
  if (t >= exitTime(trip)) g.transfer = null;
}

function ferry(g) {
  const trip = g.transfer;
  const t = g.time - trip.start;
  if (trip.jumps) return chainFerry(g, trip, t);
  if (t >= PICKUP_DELAY && !trip.launched) {
    trip.launched = true;
    if (trip.sweep && g.sweep.progress < .46 && trip.riders.length > 1) {
      // The last pair wait together if the rail is too unsteady.
      trip.riders.pop();
    }
    Object.assign(trip, launchPose(g));
    trip.cats = trip.riders.slice();
    g.cats = g.cats.filter(cat => !trip.cats.includes(cat));
    g.heave -= 32 * trip.cats.length;
    if (trip.lastCat && !trip.sweep) trip.lastCat.wake = trip.start + 1.08;
  }
  const lesson = trip.lesson;
  if (lesson && lesson.progress < 1) {
    lesson.progress = Math.min(1, lesson.progress + STEP * lessonRate(g) / .9);
    if (t >= LAST_JUMP && lesson.progress < 1) {
      // Keep sailing alongside until the player rights the boat. Only the
      // last jump and the following ring move, never the cats in flight.
      lesson.delay += STEP;
      g.next += STEP;
      return;
    }
  }
  if (trip.finale && t >= LAST_JUMP && !trip.lastPose && (!trip.sweep || g.sweep.won)) {
    trip.lastPose = launchPose(g);
    trip.cats.push(trip.lastCat);
    g.cats.length = 0;
    g.heave -= trip.lastCat.fat ? 95 : 55;
  }
  const departure = departureTime(trip);
  if (t >= departure) deliver(g);
  if (t >= departure + 1.2) {
    if (trip.sweep) g.sweep = null;
    g.transfer = null;
  }
}

export function sizeOf(g) {
  return Math.max(.75, 1 - Math.max(0, g.cats.length - 6) * .015);
}

function moveCats(g, dt, chase = g.aim) {
  const size = sizeOf(g);
  let moment = 0, load = 0;
  // Stagger rows of paws, leaving room for each face when the deck fills up.
  let awake = 0;
  for (const cat of g.cats) if (cat.wake <= g.time) awake++;
  let rank = 0;
  const drift = Math.sin(g.angle) * .48 * (1 - .4 * Math.abs(g.aim));
  const pack = clamp(chase + drift, -1, 1);
  const gap = 25;
  const spacing = 55 * size - (55 * size - gap) * Math.abs(pack);
  for (const cat of g.cats) {
    const waiting = cat.wake > g.time;
    const row = waiting ? Math.ceil(awake / 5) : Math.floor(rank / 5);
    const slot = rank % 5;
    cat.tier = waiting ? -1 : row;
    cat.stagger = (slot % 2) * Math.abs(pack) * 21 * size;
    if (!waiting) {
      const inRow = Math.min(5, awake - row * 5);
      const fan = (slot - (inRow - 1) * .5) * spacing;
      const reach = 126 - (inRow - 1) * .5 * gap;
      const twitch = Math.sin(g.clock * 3.9 + cat.id * 2.41) * 2.4;
      const target = clamp(fan + pack * reach + twitch + (row % 2) * 3, -126, 126);
      rank++;
      const speed = ((cat.fat ? 9.4 : 14.6) + cat.id % 4) * 1.19;
      cat.v += ((target - cat.x) * speed * speed - 1.52 * speed * cat.v) * dt;
      cat.v = clamp(cat.v, -920, 920);
      cat.x += cat.v * dt;
    }
    // Only two kittens can counter the sleeping orange in the first lesson.
    // Keep its landing impulse, but give the pair enough leverage to right it.
    const mass = g.compact && !g.short && cat.id === 2 ? cat.mass * .5 : cat.mass;
    moment += mass * cat.x;
    load += mass;
  }
  settle(g, dt, size);
  // Buoyancy settles to a new waterline. Weight alone never floods the boat.
  const draft = clamp(.55 * (g.cats.length - 5) + .24 * (load - g.cats.length), 0, 14);
  g.draft += (draft - g.draft) * (6 * dt);
  return load ? moment / (126 * load) : 0;
}

export function waterFlow(g) {
  const tilt = Math.abs(g.angle);
  if (tilt <= WET) return -1.68;
  const outward = g.omega * Math.sign(g.angle);
  if (outward < 0) return Math.max(-1.24, 2.8 * outward);
  return .53 + 7 * (tilt - WET);
}

// The lighter hull rolls more freely. Draft settles continuously after
// transfers, so the swell changes without a step at the pickup itself.
export function waveExposure(g) {
  if (g.legacy || g.count < g.harborSize) return 1;
  if (g.count === g.harborSize) return .45;
  const offshore = clamp((g.count - g.harborSize) / 6, 0, 1);
  return .45 + offshore * (.76 - .52 * clamp(g.draft / 8, 0, 1));
}

function tick(g, previewAim) {
  g.clock += STEP;
  if (g.lost) return;
  if (!g.started) {
    g.aim = previewAim ?? Math.sin(g.clock * 2.5) * .42;
    g.angle = Math.sin(g.clock * 2.5 - .7) * .091;
    moveCats(g, STEP);
    return;
  }
  g.time += STEP;
  updateWind(g.sea, g.time);
  if (!g.drag && g.time - g.releasedAt > .09) g.aim *= Math.exp(-5.2 * STEP);
  if (g.aim * g.angle < -.012 && (g.drag || g.time - g.releasedAt < .2)) g.helped = true;
  if (Math.abs(g.angle) < .065) g.helped = false;
  if (g.time >= g.next) board(g);
  if (g.sweep) guideLastBoat(g);
  if (g.transfer) ferry(g);
  // A landing pushes the hull down, then buoyancy brings it back up.
  g.rock += g.heave * STEP;
  g.heave -= (180 * g.rock + 13 * g.heave) * STEP;
  // Keep the light exactly under the finger. A small move draws the pack
  // further, but a full sweep still ends at the same edge of the deck.
  const chase = g.aim * (1 + .55 * (1 - Math.abs(g.aim)));
  const offset = moveCats(g, STEP, chase);
  // The cats lean into a turn before their paws reach the target. Apply
  // only the change in lean, once per physics step, so a held finger or
  // extra touch events cannot keep adding momentum.
  const shift = (chase - g.lean) * LEAN_RATE;
  g.lean += shift;
  const response = 1.08 - .27 * clamp(Math.abs(g.angle) / WET, 0, 1);
  const difficulty = clamp((g.time - 3) / 58, 0, 1);
  const wave = swellAt(g.time, g.sea) * waveExposure(g);
  // A heavy arrival pushes an accompanying swell against that side.
  const newest = g.cats[g.cats.length - 1];
  const surge = newest?.fat && g.count > 6
    ? newest.side * 1.35 * Math.sin(Math.PI * clamp((g.time - newest.landed) / 2.25, 0, 1))
    : 0;
  const righting = (6.25 - 1.25 * difficulty) * Math.sin(g.angle);
  // Give the first sweep room to reverse before the first big cat lands.
  const control = 2.8 + 3.1 * clamp((g.time - .7) / 2.3, 0, 1);
  // A counter-swipe brings the high rail down promptly even while a heavy cat sleeps.
  const leverage = clamp(-g.aim * g.angle * 5, 0, 1);
  const torque = !newest ? wave - 12 * Math.sin(g.angle) + .8 * g.aim
    : (control + difficulty * 1.7) * offset + wave + surge - righting
    + 1.21 * leverage * g.aim;
  g.omega += (torque - 4.15 * g.omega) * STEP + response * shift;
  g.angle += g.omega * STEP;
  const tilt = Math.abs(g.angle);
  // A dipped rail can be pulled back up. No warning popup or input lock.
  g.water = clamp(g.water + STEP * (newest ? waterFlow(g) : -1.68), 0, 1);
  if (!g.warning && tilt > WARN) {
    g.warning = true;
    g.events.push({ type: 'warn' });
  }
  if (g.warning && tilt < .089) {
    g.warning = false;
    if (g.helped) {
      g.lastSave = g.time;
      g.saves++;
      g.events.push({ type: 'save' });
    }
    g.helped = false;
  }
  if (newest && (g.water >= 1 || tilt >= .635)) {
    // Anyone already airborne finishes the short hop during the spill.
    deliver(g);
    g.lost = true;
    g.drag = false;
    g.ended = g.clock;
    g.events.push({ type: 'end' });
  }
}

export function advance(g, seconds, previewAim) {
  // Timestamp jitter, 120 Hz phones and long frames all use the same integrator.
  g.remainder += clamp(seconds, 0, .1);
  while (g.remainder + 1e-10 >= STEP) {
    tick(g, previewAim);
    g.remainder -= STEP;
  }
}
