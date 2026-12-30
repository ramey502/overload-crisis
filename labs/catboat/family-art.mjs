import { gradient, oval, shape, shine } from '../../src/rescue-ui.mjs';
import { approachingTender, clamp, WARN } from './boat.mjs';
import { drawCat, drawPat } from './cats.mjs';

const { sin, PI } = Math;
const unit = t => clamp(t, 0, 1);
const ease = t => t * t * (3 - 2 * t);
const ink = '#5b2924';

// Gestures never move the paws, consume steering input or delay a launch.
export function familyGesture(g, cat) {
  if (!g.family || !g.started || g.lost || g.water || Math.abs(g.angle) > WARN || cat.wake > g.time) return;
  const trip = g.transfer;
  if (cat === g.kitten) {
    const boat = trip?.kitten === cat ? trip : approachingTender(g);
    if (!boat || boat.sweep || boat.closed) return;
    const age = boat === trip ? g.time - trip.start : -boat.until;
    const wave = unit((age + 1.4) * 3) * (.8 + .2 * sin(8 * g.clock));
    if (wave) return { look: boat.side, wave, waveSide: boat.side, lean: .07 * boat.side };
  }
  if (trip?.shy !== cat || trip.closed || trip.riders[trip.cats.length] !== cat) return;
  const u = unit(trip.charge / trip.beats[trip.cats.length]);
  if (u >= .625) return;
  const flinch = sin(PI * u * 1.6);
  return { look: trip.side, lean: -.27 * trip.side * flinch, surprise: .8 * flinch,
    brace: .62 * flinch, waveSide: trip.side };
}

// The kitten jumps directly onto the cabin step, beside its mother. Use
// this single destination for the waiting light, flight and touchdown.
export function familySeat(p) {
  return { x: p.pilot ? -32 : -27, y: -25, size: .51 };
}

function heart(c, x, y, size) {
  if (size <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.beginPath();
  c.moveTo(0, 8);
  c.bezierCurveTo(-19, -3, -7, -14, 0, -6);
  c.bezierCurveTo(7, -14, 19, -3, 0, 8);
  c.fillStyle = '#ff4262';
  c.fill();
  c.strokeStyle = '#fffbe4';
  c.lineWidth = 1.9;
  c.stroke();
  oval(c, -5, -4, 1.8, 1.3, '#ffdbce');
  c.restore();
}

// Work in mirrored skiff space, with the main boat always to our left.
// Unmirror each coat so the markings still match the kitten in flight.
export function familyCabin(c, art, time, p) {
  const { kitten, pilot, side, reunion } = p;
  const seat = familySeat(p);
  const hello = ease(unit((p.t + 1.45) * 2));
  const hug = ease(unit(reunion / .18));
  const rub = hug * sin(14 * reunion);
  const motherX = (pilot ? -4 : 7) - (pilot ? 1 : 4) * hug;
  const motherSize = pilot ? .68 : .75;
  const y = seat.y;
  shape(c, [[-38,y],[33,y],[36,0],[-39,0]],
    gradient(c, y, -6, '#e88b39', '#ffecaa', '#cd6928'), ink, 1.7);
  for (const x of [-30, -14, 2, 18])
    oval(c, x, -17, 5.5, 4.6, '#237baf', '#8a4124', 1.4);
  if (pilot) {
    c.save();
    c.translate(26, y);
    c.scale(side * .52, .52);
    drawCat(c, art, { ...pilot, time, look: -side, waveSide: side, wave: p.turn || 0 });
    c.restore();
  }
  c.save();
  c.translate(motherX, y);
  c.scale(side * motherSize, motherSize);
  drawCat(c, art, { coat: kitten.coat, guest: kitten.guest, time, id: 5,
    waveSide: -side, wave: hello * unit(-reunion / .17), look: -side * (1 - .65 * hug),
    patSide: reunion >= 0 ? -side : 0, relief: hug, lean: -side * (.13 * hug + .055 * rub) });
  c.restore();
  if (reunion >= 0) {
    const impact = sin(PI * unit(reunion / .14));
    c.save();
    c.translate(seat.x + 2 * hug, y);
    c.scale(side * seat.size * (1 + .13 * impact), seat.size * (1 - .13 * impact));
    drawCat(c, art, { coat: kitten.coat, guest: kitten.guest, id: kitten.id, time, impact,
      look: side, flight: unit(1 - reunion * 4), relief: hug, lean: side * (.12 * hug + .07 * rub) });
    c.restore();
    // Put the reaching foreleg in front of both bodies, rooted at the
    // mother's shoulder. Her paw comes to rest below the kitten's chin.
    c.save();
    c.translate(motherX, y);
    c.scale(motherSize, motherSize);
    drawPat(c, art, { coat: kitten.coat, x: 0, row: -6 },
      { side: -1, x: 16 + 19 * hug, y: -12 - 4 * sin(PI * hug) + rub, turn: .28 });
    c.restore();
    const pop = sin(PI * unit(reunion / .24));
    heart(c, -31, -62 - 6 * hug, hug + .26 * pop);
    for (const d of [-1,1]) shine(c, -31 + d * 14, -65 + d * 4, pop * 6);
  }
  const rail = [[-41,y],[35,y]];
  shape(c, rail, null, ink, 4.8);
  shape(c, rail, null, '#ffdf86', 2);
}
