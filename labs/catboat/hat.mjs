import { oval, shine } from '../../src/rescue-ui.mjs';
import { drawAccessory } from './guests.mjs';

const unit = n => Math.max(0, Math.min(1, n));
const flight = .48;

// Record the time on the comparable stretch of water. The one-off trip to
// the island must not give a returning player six extra seconds to beat.
export function droppedHat(g) {
  return Math.round((g.time - (g.homeAt ?? 0)) * 1000);
}

export function advanceHat(hat, g) {
  // A repeat starts on the same stretch where the previous spill happened.
  // Do not reset the chase if we pass the marker while all four are ashore.
  if (!g.started || g.lost || hat.caughtAt != null || Math.round(g.time * 1000) <= hat.target) return;
  // Avoid replacing a guest's costume or putting a hat on a departing cat.
  // If the deck is empty the next arrival can still collect it.
  let receiver;
  for (const cat of g.cats) {
    if (cat.guest != null || cat.fat || g.transfer?.riders.includes(cat)) continue;
    if (!receiver || cat.row > receiver.row) receiver = cat;
  }
  if (receiver) {
    hat.id = receiver.id;
    hat.caughtAt = g.time;
  }
}

export function wearingHat(hat, g) {
  if (hat?.caughtAt != null && g.time - hat.caughtAt >= flight) return hat.id;
}

function cap(c, art, t, x, y, size, tilt) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(size, size);
  c.translate(-1, 22);
  drawAccessory(c, 6, t, art);
  c.restore();
}

export function drawHat(c, art, g, v, hat, deckY, angle) {
  if (!g.started) return;
  const t = g.clock;
  const bob = 2.4 * Math.sin(4 * t);
  const side = g.lost ? -Math.sign(g.angle) || 1 : g.short ? 1 : -1;
  // The approaching rings run through x = 195 ± 146. Keep the hat inboard.
  let x = 195 + side * 72, y = v.water + 33 * v.scale + bob;
  if (g.lost) {
    // The hat goes overboard and stays afloat alongside the actual spill.
    const u = unit((t - g.ended) / .78);
    x = 195 + side * 124 * u;
    y = (1 - u) * (v.water - 68 * v.scale) + y * u - 57 * Math.sin(Math.PI * u);
    if (u < 1) {
      cap(c, art, t, x, y, v.scale * 1.32, side * Math.PI * 2 * u);
      return;
    }
  } else {
    if (!hat) return;
    if (hat.caughtAt != null) {
      const u = (g.time - hat.caughtAt) / flight;
      if (u >= 2) return;
      const cat = g.cats.find(cat => cat.id === hat.id);
      if (!cat) return;
      const h = 6 + cat.row + (cat.wake > g.time ? 48 : 60);
      const ex = 195 + v.scale * (cat.x * Math.cos(angle) + h * Math.sin(angle));
      const ey = deckY + v.scale * (cat.x * Math.sin(angle) - h * Math.cos(angle));
      if (u < 1) {
        const lift = Math.sin(Math.PI * u);
        cap(c, art, t, x + (ex - x) * u, y + (ey - y) * u - 69 * lift * v.scale,
          v.scale * (1.32 - .32 * u), side * .58 * lift + angle * u);
      } else {
        const flash = Math.sin(Math.PI * (u - 1));
        for (const d of [-1, 1]) shine(c, ex + d * (20 + 10 * flash), ey - 9 * flash, 9 * flash, '#ffe66d');
      }
      return;
    }
    const left = hat.target / 1000 - g.time;
    if (left >= 2.4) return;
    // Approach along the near side, clear of the steering dot and cat floats.
    const u = unit(left / 2.4);
    x -= side * 58 * u;
    y += 9 * u;
    c.save();
    c.globalAlpha *= unit((1 - u) * 6);
    shine(c, x - 23 * side, y - 9, 5 + 2 * Math.sin(9 * t), '#fff59e');
  }
  oval(c, x, y + 8, 25, 4.5, '#13668685', '#d9ffffcb', 1.6);
  cap(c, art, t, x, y, 1.32 * v.scale, .14 * Math.sin(4 * t));
  oval(c, x + 7, y + 10, 10, 1.3, '#e9ffff');
  if (!g.lost) c.restore();
}
