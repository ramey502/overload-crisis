import { clamp, LAST_JUMP, WARN } from './boat.mjs';
import { FLIGHT } from './boarding.mjs';

const unit = x => clamp(x, 0, 1);
const pulse = (t, from, to) => t <= from || t >= to ? 0 : Math.sin(Math.PI * (t - from) / (to - from));

// The orange cat starts sliding before its first pickup. Keep the nap on
// its face until the nudge and let the simulation own all four paw lines.
export function openingWake(g) {
  const trip = g.transfer;
  if (!g.compact || g.short || !trip?.finale || trip.sweep || !trip.lastCat || trip.lastPose) return;
  const t = g.time - trip.start;
  const orange = trip.lastCat;
  const helper = g.cats.find(cat => cat.id === 1);
  const hit = .49;
  const lift = unit((t - .14) / .19) * unit((.66 - t) / .14);
  const scene = {
    orange, helper, asleep: t < hit,
    bubble: unit(t / .32), burst: unit((t - hit) / .24),
    surprise: pulse(t, hit, .78), yawn: pulse(t, .76, 1.11),
    crouch: pulse(t, 1.11, LAST_JUMP),
  };
  if (helper && lift) {
    const dx = orange.x - helper.x - 16;
    const dy = helper.row - orange.row - 38;
    const arc = pulse(t, .14, hit);
    scene.paw = {
      side: dx < -12 ? -1 : 1,
      x: 13 + (clamp(Math.abs(dx), 13, 32) - 13) * lift,
      y: -9 + (clamp(dy, -34, -16) + 9) * lift - 5 * arc,
      turn: -.65 + 1.05 * arc,
      lift,
    };
  }
  return scene;
}

const pair = g => g.quick || (g.homeAt != null && g.count === g.harborSize + 1);

// A single gesture wins each frame. A real warning always takes priority
// over greetings, and an already crowded deck only gets the shared sigh.
export function deckGesture(g, cat, wake, captain) {
  if (wake?.helper === cat && wake.paw) {
    const { side, lift } = wake.paw;
    return { patSide: side, lean: side * lift * .12, look: side, speed: 0, scared: false };
  }
  if (cat.wake > g.time) return;
  const roll = Math.abs(g.angle);
  if (cat.coat === 3 && g.cats.length <= 6 && !wake && roll > .12) {
    const side = Math.sign(g.angle);
    const other = g.cats.find(c => {
      const gap = (c.x - cat.x) * side;
      return gap > 20 && gap < 60 && Math.abs(c.row - cat.row) < 28;
    });
    if (other) {
      const brace = unit((roll - .12) * 8) * unit((60 - Math.abs(other.x - cat.x)) / 12);
      return { waveSide: side, brace, lean: side * .19 * brace, look: side };
    }
  }
  if (roll > WARN) return;
  if (captain) return { wave: 1, waveSide: cat.id ? 1 : -1 };
  if (wake) return;
  const relief = pulse(g.time - g.lastSave, 0, .43);
  if (relief) return { relief };
  if (g.cats.length > 7) return;
  const trip = g.transfer;
  if (cat.coat === 2 && trip && !trip.launched && trip.riders.includes(cat)) {
    const hesitate = pulse(g.time - trip.start, .18, .68);
    if (hesitate) return { look: trip.side, lean: -trip.side * .22 * hesitate, wave: .51 * hesitate, waveSide: trip.side };
  }
  if (pair(g) && cat === g.cats[g.cats.length - 1]) {
    const wave = pulse(g.next - g.time, .54, 1.11);
    if (wave) return { look: g.side, wave, waveSide: g.side };
  }
}

export function floatGesture(g, cat, until) {
  if (!pair(g) || Math.abs(g.angle) > WARN) return;
  const wave = pulse(until, FLIGHT - .17, .92);
  if (wave) return { wave, waveSide: -cat.side };
}
