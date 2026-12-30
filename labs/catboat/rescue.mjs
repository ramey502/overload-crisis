import { advance, nextOffshorePickup, steer, voyage, STEP, WARN, WET } from './boat.mjs';
import { guestNumber } from './daily.mjs';
import { updateWind } from './route.mjs';
import { startFamily } from './family.mjs';

// All versions use whole groups of three bytes. A 20-cat handoff fits in
// 892 chars, including the short opening flag and the post-sweep arrivals.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const hull = [
  'time', 'clock', 'remainder', 'next', 'releasedAt', 'lastSave', 'angle',
  'omega', 'aim', 'lean', 'water', 'rock', 'heave', 'draft',
];
const HEADER = 17 + 8 * hull.length, CAT = 27, MIN_CATS = 3, MAX_CATS = 20;
const HZ = 5, HISTORY = 5;
const MAX_SURGE = 5;
const between = (x, low, high) => x >= low && x <= high;
const integer = (x, low, high) => Number.isInteger(x) && between(x, low, high);

// Only a compact first departure starts with a pair. A low deck after
// a sweep still needs a third passenger before handing over the boat.
const openingPair = g => g.compact && !g.short && g.count === 2;

function validScore(score) {
  const first = score?.compact ? (score.short ? 4 : 2) : 5;
  return integer(score?.seed, 0, 0xffffffff) && integer(score.count, first, 9999) &&
    integer(score.tenths, 1, 300000) && (score.condition === undefined || integer(score.condition, 0, 3));
}

function validLegacyPickup(count, next, crew) {
  const gap = next - count;
  // Opening and original v1 invitations have stops at 9, 13, 17, 21, 25, ...
  if (crew >= 5 && between(gap, 1, 4) && (next - 9) % 4 === 0) return true;
  // A relay may inherit an old stop. After 21, 25 or 29 the first new stop
  // is 24, 28 or 32 respectively, then every third arrival in that sequence.
  return between(gap, 1, 3) && next >= [24, 28, 32][next % 3];
}

function validPickup(g, crew) {
  const { count, delivered, nextPickup, short, harborSize } = g;
  if (g.legacy) return (count >= 9 || delivered === 0) && validLegacyPickup(count, nextPickup, crew);
  // Only completed transfers are recorded. At each harbour stop we know
  // both how many have arrived on the island and when the next boat comes.
  if (count < harborSize) {
    if (g.compact) return delivered === 0 && nextPickup === harborSize;
    const first = short ? 7 : 9;
    if (count < first) return delivered === 0 && nextPickup === first;
    if (count < first + 2) return delivered === 4 && nextPickup === first + 2;
    return delivered === 8 && nextPickup === harborSize;
  }
  if (delivered < harborSize || nextPickup !== nextOffshorePickup(g)) return false;
  // Additional deliveries require at least one offshore stop.
  return delivered === harborSize || count >= nextOffshorePickup({ ...g, count: harborSize });
}

// Bind the snapshot to its invitation and catch truncation and copying errors.
// This is a checksum. Received scores still cannot be trusted as local records.
function checksum(data, score) {
  let h = Math.imul(Math.imul(score.seed, 16777619) ^ score.count, 16777619) ^ score.tenths;
  for (let i = 4; i < data.byteLength; i++) h = Math.imul(h ^ data.getUint8(i), 16777619);
  return h >>> 0;
}

function encode(data, score) {
  data.setUint32(0, checksum(data, score));
  let text = '';
  for (let i = 0; i < data.byteLength; i += 3) {
    const word = (data.getUint16(i) << 8) | data.getUint8(i + 2);
    text += alphabet[word >> 18] + alphabet[(word >> 12) & 63] +
      alphabet[(word >> 6) & 63] + alphabet[word & 63];
  }
  return text;
}

function decode(text, score) {
  if (typeof text !== 'string' || text.length % 4) return null;
  const size = text.length / 4 * 3;
  if (!integer((size - HEADER) / CAT, score.compact && !score.short ? 2 : MIN_CATS, MAX_CATS)) return null;
  const data = new DataView(new ArrayBuffer(size));
  for (let i = 0, pos = 0; i < text.length; i += 4, pos += 3) {
    let word = 0;
    for (let j = i; j < i + 4; j++) {
      const digit = alphabet.indexOf(text[j]);
      if (digit < 0) return null;
      word = (word << 6) | digit;
    }
    data.setUint16(pos, word >> 8);
    data.setUint8(pos + 2, word);
  }
  return data.getUint32(0) === checksum(data, score) ? data : null;
}

function danger(g) {
  const tilt = Math.abs(g.angle);
  const tipping = tilt + .24 * g.omega * Math.sign(g.angle);
  return tilt >= WARN || g.water > 0 || (tilt > .095 && tipping > WARN * .81);
}

export function createRecorder() {
  return { tick: -1, frames: [] };
}

// Never retain a mutable cat or record the tender halfway through its trip.
// Reuse the ring's buffers. Only the end screen needs a string or a simulation.
export function capture(recorder, g) {
  if (!g.started || g.lost || g.transfer || g.sweep) return;
  const tick = Math.floor(g.time * HZ + 1e-7);
  if (tick === recorder.tick) return;
  recorder.tick = tick;
  if (!danger(g) || !between(g.cats.length, openingPair(g) ? 2 : MIN_CATS, MAX_CATS) ||
      g.delivered !== g.count - g.cats.length) return;
  // Only the remaining arrivals affect steering. A friend's clean sweeps
  // and their celebration time are personal and never travel with the boat.
  const surge = g.surgeUntil ? g.surgeUntil - g.count : 0;
  const gap = g.nextPickup - g.count;
  if (!integer(gap, 1, 31) || !integer(surge, 0, MAX_SURGE) ||
      (surge && (g.legacy || g.delivered <= g.harborSize))) return;
  const index = tick % (HZ * HISTORY + 1);
  const frame = recorder.frames[index] || (recorder.frames[index] = {
    data: new DataView(new ArrayBuffer(HEADER + MAX_CATS * CAT)),
  });
  frame.time = g.time;
  frame.tilt = Math.abs(g.angle);
  frame.size = HEADER + g.cats.length * CAT;
  const data = frame.data;
  data.setUint8(4, g.family ? 7 : g.chain ? 6 : g.railSeed != null ? 5 : g.compact ? 4 : g.legacy ? 1 : surge ? 3 : 2);
  data.setUint8(5, g.condition);
  // One v7 byte holds the guest, the returning pilot, and whether the
  // turn was used before this frame. A handoff never restores local rewards.
  const pilot = g.family ? ((g.pilot?.guest ?? 7) << 3) | (g.turnUsed << 6) : 0;
  data.setUint8(6, (g.guest ?? 7) | pilot);
  data.setUint8(7, (g.side > 0 ? 1 : 0) | (g.fat << 1) | ((g.streak - 1) << 2) |
    (g.quick << 3) | (g.drag << 4) | (g.helped << 5) | (g.warning << 6) | (g.short << 7));
  // From v3 the high three bits are the number of fast arrivals still due.
  data.setUint8(8, gap | (surge << 5));
  data.setUint16(9, g.count);
  data.setUint16(11, Math.min(g.saves, 65535));
  data.setUint32(13, g.seed);
  for (let i = 0; i < hull.length; i++) data.setFloat64(17 + i * 8, g[hull[i]]);

  // Preserve wake deadlines in double precision. Rounding one across a
  // physics tick changes both the pack and the next landing's weight check.
  let p = HEADER;
  for (const cat of g.cats) {
    data.setUint16(p, cat.id);
    data.setUint8(p + 2, (cat.side > 0 ? 1 : 0) | (cat.fat << 1) | (cat.coat << 2) | ((cat.guest ?? 7) << 5));
    data.setUint16(p + 3, Math.round(cat.row * 256));
    data.setUint8(p + 5, Math.round(cat.drop / 8));
    data.setUint8(p + 6, Math.round(cat.spring * 1000));
    data.setFloat32(p + 7, cat.x);
    data.setFloat32(p + 11, cat.v);
    data.setFloat32(p + 15, g.time - cat.landed);
    data.setFloat64(p + 19, cat.wake);
    p += CAT;
  }
}

export function restoreRescue(token, score) {
  if (!validScore(score)) return null;
  const data = decode(token, score);
  if (!data || data.getUint8(5) !== (score.condition ?? 0)) return null;
  const version = data.getUint8(4);
  const crewStyle = data.getUint8(6), flags = data.getUint8(7);
  const family = version === 7, chain = family || version === 6, mixed = chain || version === 5;
  const guest = family ? crewStyle & 7 : crewStyle;
  const pilot = (crewStyle >> 3) & 7;
  const compact = mixed || version === 4, short = !!(flags & 128);
  if (guest > 7 || !between(version, 1, 7) || (version === 1 && short)) return null;
  if (family !== (score.family ?? false)) return null;
  if (family && (crewStyle >= 128 || pilot !== (score.pilot ?? 7) || (pilot === 7 && crewStyle & 64))) return null;
  // Older links relied on the snapshot alone for the length of the harbour.
  if (compact !== (score.compact ?? false) || (compact && short !== (score.short ?? false))) return null;
  if (mixed !== (score.mixed ?? false) || chain !== (score.chain ?? false)) return null;
  const g = voyage(score.seed, data.getUint8(5), short, version === 1, compact, mixed, chain, family);
  const initial = g.cats.length;
  if (guest < 7) g.guest = guest;
  g.side = flags & 1 ? 1 : -1;
  g.fat = !!(flags & 2);
  g.streak = flags & 4 ? 2 : 1;
  g.quick = !!(flags & 8);
  g.drag = !!(flags & 16);
  g.helped = !!(flags & 32);
  g.warning = !!(flags & 64);
  g.count = data.getUint16(9);
  const stops = data.getUint8(8);
  g.nextPickup = g.count + (version >= 3 ? stops & 31 : stops);
  const crew = (data.byteLength - HEADER) / CAT;
  if (crew < MIN_CATS && !openingPair(g)) return null;
  g.delivered = g.count - crew;
  const surge = stops >> 5;
  if (version === 3 || (compact && surge)) {
    if (!between(surge, 1, MAX_SURGE) || g.delivered <= g.harborSize) return null;
    g.surgeUntil = g.count + surge;
  }
  g.saves = data.getUint16(11);
  g.seed = data.getUint32(13);
  for (let i = 0; i < hull.length; i++) g[hull[i]] = data.getFloat64(17 + i * 8);
  const lastApproach = !g.legacy && !g.short && g.count === g.harborSize - 1;
  if (!between(score.tenths / 10 - g.time, 1.6, HISTORY) || g.time <= 0 ||
      !between(g.clock, g.time, 1e7) || !between(g.remainder, -1e-9, STEP) ||
      !between(g.releasedAt, 0, g.time) || !between(g.lastSave, -4, g.time) ||
      !(g.next > g.time && g.next <= g.time + (lastApproach ? 3.35 : 2.76)) ||
      !between(g.time, (g.count - initial) * 1.2, (g.count - initial + 1) * 2.8) ||
      !between(g.count, Math.max(initial, score.count - 5), score.count) || g.delivered < 0 ||
      !validPickup(g, crew) ||
      !(Math.abs(g.angle) < .635 && g.water >= 0 && g.water < 1) || !between(g.omega, -8, 8) ||
      !between(g.aim, -1, 1) || !between(g.lean, -1, 1) || !between(g.draft, 0, 16) ||
      !between(g.rock, -20, 20) || !between(g.heave, -200, 200) || !danger(g)) return null;

  g.cats = [];
  // No cat from the first batch can be on the deck again in open water.
  let previous = !g.legacy && g.delivered >= g.harborSize ? g.harborSize - 1 : -1;
  for (let p = HEADER; p < data.byteLength; p += CAT) {
    const id = data.getUint16(p), style = data.getUint8(p + 2);
    const fat = !!(style & 2), coat = (style >> 2) & 7, guest = style >> 5;
    const side = id < initial ? 0 : style & 1 ? 1 : -1;
    const row = data.getUint16(p + 3) / 256, drop = data.getUint8(p + 5) * 8;
    const spring = data.getUint8(p + 6) / 1000;
    const x = data.getFloat32(p + 7), v = data.getFloat32(p + 11);
    const age = data.getFloat32(p + 15);
    const wake = data.getFloat64(p + 19);
    let landed = id < initial ? -2 : g.time - age;
    // An immediate wake has a double-precision deadline, but age is a float.
    // Clamp a rounded landing only if both ages encode to the exact same bits.
    if (compact && wake < landed && Math.fround(g.time - wake) === age) landed = wake;
    if (id <= previous || id >= g.count || coat > 4 || (fat && (coat || id < initial)) ||
        row > 148 || drop > 1300 || spring > .13 || !between(x, -160, 160) ||
        !between(v, -920, 920) || !between(age, 0, g.time + 2.01) ||
        (id < initial ? wake !== -2 : landed < 1.24 || !between(wake, landed, g.time + 3.1))) return null;
    const cat = { id, side, fat, coat, x, v, mass: fat ? 3.6 : 1, landed, wake, row, drop, spring };
    if (guest < 7) cat.guest = guest;
    g.cats.push(cat);
    previous = id;
  }
  if (previous !== g.count - 1) return null;
  if (family) {
    startFamily(g, pilot);
    if (crewStyle & 64) g.turnUsed = true;
  }
  if (!g.legacy && g.count < g.harborSize) {
    // The last trip needs the original orange cat for its solo jump.
    // Both it and the day's guest stay aboard through the earlier pickups.
    if (g.count === initial ? !g.fat : !g.cats.some(cat => cat.id === initial && cat.fat)) return null;
    if (compact && g.count > initial && g.fat) return null;
    if (g.count >= guestNumber && !g.cats.some(cat => cat.id === guestNumber - 1)) return null;
  }
  while (g.time >= g.sea.wind.start + g.sea.wind.duration) updateWind(g.sea, g.time);
  g.started = true;
  return g;
}

// Step a real decoded copy. Move towards the high rail in quarter-width
// increments five times per second, using only the visible tilt. The extra
// tenth covers rounding of the original end time.
function recoverable(g, score) {
  while (!g.lost && g.time < score.tenths / 10 + .7) {
    steer(g, Math.round(-14 * g.angle) / 4);
    advance(g, .1);
    advance(g, .1);
  }
  return !g.lost && g.count >= score.count && Math.abs(g.angle) < WET && g.water < .5;
}

export function findRescue(recorder, score) {
  return findRescueClip(recorder, score)?.token ?? null;
}

export function findRescueClip(recorder, score) {
  if (!validScore(score)) return null;
  const age = frame => score.tenths / 10 - frame.time;
  // Allow the outer second when the tender occupied the ideal 2–4 s window.
  const priority = frame => (between(age(frame), 2.05, 3.95) ? 1 : 0) + frame.tilt;
  const candidates = recorder.frames.filter(frame => between(age(frame), 1.6, HISTORY));
  candidates.sort((a, b) => priority(b) - priority(a));
  for (const frame of candidates) {
    const token = encode(new DataView(frame.data.buffer, 0, frame.size), score);
    const g = restoreRescue(token, score);
    if (!g) continue;
    // recoverable advances this boat. Freeze the opening pose for the
    // sender's illustration before trying to steer out of danger.
    const handoff = { side: Math.sign(g.angle), count: g.cats.length,
      sleeping: g.cats.some(cat => cat.fat && cat.wake > g.time) };
    if (recoverable(g, score)) return { token, tenths: Math.round(age(frame) * 10), handoff };
  }
  return null;
}
