import { gradient, oval, paw, shape, shine } from '../../src/rescue-ui.mjs';
import { approachingTender, clamp, departureTime, exitTime, LAST_JUMP, sizeOf } from './boat.mjs';
import { drawCat } from './cats.mjs';
import { familyCabin, familySeat } from './family-art.mjs';
import { firstLandings, nearShorePose } from './island.mjs';

const { sin, cos, PI } = Math;
const unit = t => clamp(t, 0, 1);
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const ink = '#5b2924';

// A reflection widens and accelerates as it passes the boat.
function crest(c, x, y, r, h, color) {
  c.beginPath();
  c.moveTo(x - r, y);
  c.quadraticCurveTo(x - .3 * r, y - h, x, y);
  c.quadraticCurveTo(x + .5 * r, y + h * .6, x + r, y - h);
  c.quadraticCurveTo(x + r * .42, y + h * 1.7, x, y + h * .75);
  c.quadraticCurveTo(x - .3 * r, y, x - r, y);
  c.fillStyle = color;
  c.fill();
}

function buoy(c, v, t, side) {
  const u = ((t + (side > 0 ? 1.4 : 5.7)) % 8.6) / 3.65;
  if (u >= 1) return;
  const f = u * (.28 + .72 * u);
  const x = 195 + side * (70 + 169 * f);
  const y = v.horizon + 10 + (v.water - v.horizon) * f * (side > 0 ? .87 : .72);
  const size = .18 + f * 1.05;
  c.save();
  c.globalAlpha *= unit(u * 5) * (.54 + f * .46);
  c.translate(x, y + size * sin(t * 5) * 2);
  c.scale(size, size);
  oval(c, 0, 1, 20, 3.3, '#0644756b', '#ebffffbd', 1.3);
  crest(c, -1, 6, 10, 1.4, '#defaff99');
  c.rotate(.13 * sin(t * 4.2 + side));
  const red = side > 0 ? '#ff5130' : '#ffb715';
  const edge = '#29415c';
  shape(c, [[-8,-4],[-4,-19],[4,-19],[8,-4]], '#fffada', edge, 1.4);
  shape(c, [[-5,-11],[-4,-17],[4,-17],[5,-11]], red);
  oval(c, 0, -3, 12, 4.4, red, edge, 1.6);
  oval(c, -4, -4.4, 4.4, .86, '#fff7ba');
  oval(c, 0, -21, 3.6, 3.8, '#fff58b', edge, 1.5);
  shine(c, -.8, -22, 4 + 3.5 * cos(t * 6.3), '#fffde1');
  c.restore();
}

// Small whitecaps run outwards along two widening wakes. The centre stays
// clear for the steering cue, even at the minimum viewport height.
export function drawPassage(c, art, v, g) {
  const drift = g.lost ? g.clock - g.ended : 0;
  const power = unit(g.time / .65) * (1 - unit(drift / .7));
  if (!g.started || !power) return;
  const t = g.time + drift;
  const depth = v.water - v.horizon;
  c.save();
  c.globalAlpha *= power;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const u = (t * .43 + i * .619 + side * .22 + 1) % 1;
      const f = u * u;
      const x = 195 + side * (31 + (i * 47 % 109)) * (.69 + f * 1.06);
      const y = v.horizon + 10 + depth * f;
      c.globalAlpha = power * sin(PI * u) * .58;
      crest(c, x, y, 4 + 25 * f, .75 + 3 * f, '#c6ffff');
    }
    c.globalAlpha = power;
    buoy(c, v, t, side);
    c.save();
    c.translate(195, v.water + 3);
    c.scale(side * v.scale, v.scale);
    const wash = gradient(c, 0, 92, '#8cffff4f', '#74eaff25', '#62e6ff00');
    const sway = 7 * sin(3.4 * t + side);
    contour(c, [[78,0],[148,0],[170 + sway,48,230,96],[160,96],
      [159 + sway,58,78,0]], wash);
    for (let i = 0; i < 19; i++) {
      const u = (t * (.83 + .09 * (i % 3)) + i * .53 + .2 * side + 1) % 1;
      const x = 108 + 89 * u + 24 * sin(i * 5.3 + side) * (1 + u);
      const y = 98 * u * (.6 + u * .4);
      const a = power * (1 - u);
      const r = 12 + (i % 5) * 4 + u * 15;
      c.globalAlpha = a * .26;
      crest(c, x - 4, y + 3, r * 1.28, 6, '#78efff');
      c.globalAlpha = a * .83;
      crest(c, x, y, r, 2 + i % 4, '#e1ffff');
      oval(c, x - r, y + 3, 3.4, 1.25, '#b6ffff');
    }
    c.restore();
  }
  c.restore();
}

const landing = (p, i) => p.jumps ? p.jumps[i].landing
  : p.cats[i] === p.lastCat ? p.departure - .1 : 1.38 + (p.seats > 4 ? .1 : .125) * i;

// Both passes use the same moving deck. Keep sailing after a capsize using
// the animation clock, without advancing the voyage or starting new jumps.
function tender(v, g, approach) {
  const trip = approach || g.transfer;
  if (!trip) return;
  const drift = g.lost ? g.clock - g.ended : 0;
  const t = approach ? -approach.until : g.time - trip.start + drift;
  const departure = departureTime(trip);
  const exit = exitTime(trip);
  if (t >= exit) return;
  const { side } = trip;
  // Turn in from the horizon. The distant and docking passes meet at t=0
  // with the same scale, wake, roll and location, also on short screens.
  const far = approach ? ease(unit(approach.until / approach.duration)) : 0;
  const enter = 1 - ease(unit(t / .7));
  const leave = ease(unit((t - departure) / (exit - departure)));
  const depth = v.water - v.horizon;
  const zoom = Math.min(1, depth / 185);
  const size = zoom * (1 - .4 * enter - .37 * far - .8 * leave);
  const alpha = approach ? unit((approach.duration + t) * 5)
    : unit((exit - t) * 5) * (trip.sweep || trip.cats.length ? 1 : 1 - unit(drift * 3));
  if (!alpha) return;
  // Keep the final seat reserved even if the last cat misses the boat.
  const lastCat = trip.finale ? trip.lastCat : null;
  // Each successive takeoff owns a fixed seat. Never re-sort airborne
  // passengers or shift the feet of a kitten already on the little boat.
  const cats = approach ? [] : trip.jumps ? trip.cats : trip.cats.slice().sort((a, b) =>
    a === lastCat ? 1 : b === lastCat ? -1 : side * (b.x - a.x));
  const seats = trip.jumps ? trip.riders.length : cats.length + (lastCat && !cats.includes(lastCat) ? 1 : 0);
  // Teach the gold flag and the glowing seat without awarding an offshore medal.
  const lesson = approach ? g.teachBalance && g.count + 1 === g.harborSize : !!trip.lesson;
  const p = { t, departure, size, alpha, side, cats, seats, lastCat, lesson, jumps:trip.jumps, gold: trip.sweep || lesson };
  if (g.family && !p.gold && (approach ? g.count + 1 > g.harborSize : trip.jumps)) {
    p.pilot = approach ? g.pilot : trip.pilot;
    p.kitten = approach ? (g.cats.includes(g.kitten) ? g.kitten : null) : trip.kitten;
    if (p.kitten) {
      p.kittenSlot = approach ? -1 : trip.riders.indexOf(p.kitten);
      p.reunion = p.kittenSlot >= 0 && cats[p.kittenSlot] === p.kitten
        ? t - landing(p, p.kittenSlot) : -1;
    }
  }
  let dip = 0;
  for (let i = 0; i < cats.length; i++) {
    const f = unit((t - landing(p, i)) / .26);
    dip += sin(2 * PI * f) * (1 - f) * (cats[i] === lastCat && lastCat.fat ? 1.8 : 1);
  }
  p.x = 195 + side * mix(195 - zoom * (58 - 22 * enter) - 109 * leave, 88, far);
  // As the island returns, keep the skiff between the score and the shore.
  const shore = ease(unit(drift / .65));
  p.y = v.horizon + depth * (.13 - .055 * enter - .065 * far - .12 * leave + .155 * shore)
    + size * (sin(g.clock * 5.1) * (1.8 + 3 * enter) + dip * 3.3);
  p.tilt = (.036 + .056 * enter) * sin(g.clock * 4.7) + side * (.049 * dip + .08 * sin(PI * leave));
  p.speed = sin(PI * enter) + sin(PI * leave) - .7 * sin(PI * far);
  if (p.kitten) {
    // Bring the cabin a little closer together with the crew, their paws
    // and the actual landing target. Never zoom the steering surface.
    const close = (1 - enter) * (1 - leave);
    p.x -= side * 10 * close * zoom;
    p.size *= 1 + (.1 + .12 * ease(unit((p.reunion + .24) / .35))) * close;
  }
  if (trip.turnAt != null && t < trip.turnAt + .5) {
    const turn = unit((t - trip.turnAt) / .5);
    p.turn = sin(PI * turn);
    p.x -= side * 15 * zoom * p.turn;
    p.y -= 5 * zoom * sin(2 * PI * turn);
    p.tilt += side * .12 * sin(2 * PI * turn);
    p.speed += 1.4 * p.turn;
  }
  return p;
}

function contour(c, points, fill, stroke, width = 1.5) {
  c.beginPath();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (!i) c.moveTo(...p);
    else if (p.length === 2) c.lineTo(...p);
    else c.quadraticCurveTo(...p);
  }
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

function signalFlag(c, t, sweep, helper) {
  const flutter = 2.3 * sin(t * 11);
  // Move the tall mast inboard to keep its pennant inside the screen.
  c.save();
  const lift = helper ? 23 : 0;
  c.translate(sweep ? 28 : 40, -lift);
  shape(c, [[0,lift],[0,sweep ? -55 : -39]], null, ink, 3);
  shape(c, [[0,lift],[0,sweep ? -55 : -39]], null, '#ffdc67', 1.25);
  if (sweep) c.scale(1.5, 1.4);
  const cloth = sweep ? gradient(c, -38, -26, '#fff9ac', '#ffdc24', '#ff8b0a') : '#ef342e';
  contour(c, [[0,-37],[7,-40,15,-36+flutter],[11,-31+flutter],[15,-26+flutter],
    [6,-30,0,-26]], cloth, ink, 1.2);
  paw(c, 5.5, -32, .45, sweep ? '#8e3813' : '#fff8ce');
  oval(c, 0, -40, 2.5, 2.5, '#ffcf33', ink, 1.2);
  oval(c, -.6, -40.8, 1, .8, '#ffffc6');
  if (sweep) {
    const glint = 5 + 2 * sin(t * 8);
    shine(c, 0, -40, glint);
    shine(c, -7, -34, 8 - glint, '#fff090');
  }
  c.restore();
}

// A separate wheelhouse behind the passenger deck. The pilot looks out
// once the skiff reaches us, after any earlier skiff has left the scene.
function wheelhouse(c, art, t, p) {
  c.save();
  c.translate(6,-31);
  const rise = ease(unit((p.t + (p.pilot ? 1.25 : 0)) / .38));
  if (rise > 0) {
    c.save();
    c.beginPath();
    c.rect(-32,-60,64,60);
    c.clip();
    c.translate(0,44*(1-rise)+4);
    c.scale(.62,.62);
    drawCat(c,art,{ id:1,coat:4,guest:6,...p.pilot,time:t,
      look:-.65-.28*sin(4*t),wave:rise,waveSide:-1,surprise:p.turn });
    c.restore();
  }
  contour(c,[[-18,0],[18,0],[21,30],[-22,30]],
    gradient(c,0,24,'#f7bd64','#fffad6','#ffa13d'),ink,1.7);
  for (const x of [-11,1]) {
    contour(c,[[x,6],[x+10,6],[x+11,16],[x-1,16]],
      gradient(c,6,16,'#07446e','#66e7ff'),ink,1.25);
    shape(c,[[x+2,11],[x+5,8]],null,'#fff8de',1.2);
  }
  shape(c,[[-20,0],[20,0]],null,ink,6);
  shape(c,[[-20,0],[20,0]],null,'#e14527',3.5);
  shape(c,[[-19,-1],[19,-1]],null,'#ffe589',1.2);
  helm(c, t, 5, 1, p.turn);
  c.restore();
}

function helm(c, t, x, y, turn = 0) {
  c.save();
  c.translate(x,y);
  c.rotate(.35*sin(t*3) + turn * 1.6);
  oval(c,0,0,5.6,5.6,'#205386',ink,1.5);
  oval(c,0,0,4.4,4.4,null,'#ffc645',1.5);
  for (let i=0;i<3;i++) {
    c.rotate(PI/3);
    shape(c,[[0,-6],[0,6]],null,'#ffdf70',1.2);
  }
  oval(c,0,0,2.2,2.2,'#fff6bb',ink,1);
  c.restore();
}

function skiff(c, art, t, p, helper) {
  const gold = gradient(c, -4, 6, '#ffad22', '#fff9b7', '#ffbc29', '#bc5413');
  signalFlag(c, t, p.gold, helper || p.kitten || p.pilot);
  if (p.kitten) {
    familyCabin(c, art, t, p);
    helm(c, t, p.pilot ? 26 : 7, -24, p.turn);
  } else if (helper || p.pilot) wheelhouse(c, art, t, p);
  contour(c, [[-47,-3],[-39,-11,37,-8],[46,-6],[41,6],[-38,6]],
    gradient(c, -9, 5, '#ffde85', '#c96621', '#ffbb50'), ink, 2);
  contour(c, [[-49,-3],[-43,17,-29,18],[3,21,34,18],[42,16,46,-2]],
    gradient(c, 7, 19, '#2785ba', '#103e78', '#12234d'), ink, 2);
  contour(c, [[-49,-3],[-43,11,-28,12],[12,16,39,10],[44,5,46,-2]],
    gradient(c, 0, 12, '#d27c30', '#fffadf', '#ffde88'), '#a64319', 1);
  contour(c, [[-45,1],[-31,8,2,7],[36,7,44,2]], null, p.gold ? '#f6970a' : '#db3022', 3);
  const rim = [[-49,-4],[-26,3,3,2],[31,2,46,-3]];
  contour(c, rim, null, ink, 6);
  contour(c, rim, null, gold, 3.4);
  for (const d of [-1,1]) {
    oval(c, d * 23, 8, 4.7, 4.7, '#ffcb36', ink, 1);
    oval(c, d * 23, 8, 3.3, 3.3, '#09547a');
    oval(c, d * 23 - 1, 7, 1.3, 1, '#a9ffff');
  }
  oval(c, 0, 9, 8.7, 8.7, '#ffc735', ink, 1.6);
  oval(c, 0, 9, 6.9, 6.9, '#163858', '#ffeeb6', 1);
  paw(c, 0, 9, .63, '#ffda3f');
}

// Paw-line coordinates, measured in skiff pixels. Fill the outermost seat
// first so the following kittens don't have to jump over a seated passenger.
const seatWidth = p => p.kitten ? Math.min(20, 78 / Math.max(1, p.seats - 1)) : Math.min(32, 78 / p.seats);
const seatY = dx => -1.2 - dx * dx * .002;

function position(p, i) {
  if (p.kitten && i === p.kittenSlot) return familySeat(p);
  const width = seatWidth(p);
  const n = p.kitten ? p.seats - 1 : p.seats;
  const slot = p.kitten && i > p.kittenSlot ? i - 1 : i;
  const x = ((n - 1) * .5 - slot) * width;
  return { x, y:seatY(x), size:width / 55 * (p.cats[i]?.fat ? 1.1 : 1) };
}

function seat(p, i) {
  const pos = position(p, i);
  const dx = p.side * pos.x, dy = pos.y;
  return {
    x: p.x + (dx * cos(p.tilt) - dy * sin(p.tilt)) * p.size,
    y: p.y + (dx * sin(p.tilt) + dy * cos(p.tilt)) * p.size,
    size: p.size * pos.size,
  };
}

// Light the empty seat as the first group jumps. The glow fades early on
// a missed pickup, or follows the last passenger right down to the deck.
function lastSeat(c, p) {
  const jumped = p.cats[p.cats.length - 1] === p.lastCat;
  const until = jumped || p.lesson ? p.departure - .1 : 1.49;
  if (p.t <= .7 || p.t >= until) return;
  const width = seatWidth(p);
  const x = -(p.seats - 1) * .5 * width;
  const pulse = .5 + .5 * sin((p.t - .7) * 10);
  c.save();
  c.globalAlpha *= unit((p.t - .7) / .15) * unit((until - p.t) / .23);
  c.translate(x, seatY(x));
  oval(c, 0, -1, width * (.32 + .12 * pulse), 3.2, '#ffbc22ba', '#fffcc1', 1.4);
  const y = -10 - 4 * pulse;
  shine(c, 0, y, 9, '#b8650e');
  shine(c, 0, y, 7, '#fff160');
  shine(c, 0, y, 4);
  c.restore();
}

export function drawTender(c, art, v, g, hasHelper = false, island) {
  // A loaded skiff can still be heading for the island when the next one
  // becomes visible further out, so draw both on their own clocks.
  const approach = g.started && !g.lost && approachingTender(g);
  const first = g.compact && !g.short && (g.count <= 4 || (g.transfer?.finale && !g.transfer.sweep));
  const helper = hasHelper && !first;
  if (approach) drawSkiff(c, art, g, tender(v, g, approach), helper);
  if (g.transfer) {
    const landing = first && island && g.homeAt != null && !g.lost;
    const age = g.time - g.homeAt;
    const shore = landing && { age, ...nearShorePose(v, island, age) };
    drawSkiff(c, art, g, tender(v, g), helper, shore);
  }
}

// Leave from the actual passenger seat. The white and orange kittens
// become island residents on touchdown, the others duck behind the palms.
function goAshore(c, art, t, p, cat, pos, shore, dest) {
  const u = unit((shore.age - dest.start) / (dest.end - dest.start));
  if (u >= 1) return;
  const f = ease(u), jump = sin(PI*u);
  const x = mix(pos.x, shore.x + dest.x*shore.zoom, f);
  const y = mix(pos.y, shore.y + dest.y*shore.zoom, f);
  const z = mix(pos.size, dest.z*shore.zoom, f);
  c.save();
  if (dest.inland) c.globalAlpha *= unit((1-u)*3);
  c.translate(x,y - dest.height*shore.zoom*jump);
  c.rotate(p.tilt*(1-f) - .15*jump);
  c.scale(z,z);
  drawCat(c,art,{ ...cat, time:t, jump, flight:2*u-1, look:-p.side });
  c.restore();
}

function drawSkiff(c, art, g, p, helper, shore) {
  if (!p) return;
  c.save();
  c.globalAlpha *= p.alpha;
  c.save();
  c.translate(p.x, p.y);
  c.scale(p.side * p.size, p.size);
  oval(c, 0, 20, 49, 5, '#03477470');
  oval(c, 0, 20, 55, 5.5, null, '#dcffffa8', 1.4);
  c.rotate(p.side * p.tilt);
  skiff(c, art, g.clock, p, helper);
  if (p.gold && p.lastCat) lastSeat(c, p);
  if (p.jumps && !g.transfer.closed && !g.lost) {
    const width = seatWidth(p);
    const { x, y } = position(p, p.cats.length);
    const waiting = g.transfer.waiting;
    oval(c, x, y - 1, width * .46, 3.3, waiting ? '#ff8055' : '#fff176', '#fffbd3', 1);
    if (g.family && g.transfer.beats) {
      const charged = unit(g.transfer.charge / g.transfer.beats[p.cats.length]);
      const light = waiting ? '#ff9860' : '#ffed76';
      const r = 6 + 3 * charged;
      const cy = y - 11;
      oval(c, x, cy, r, r, '#163b63d9', '#fffde8', 1);
      c.beginPath();
      c.arc(x, cy, r, -PI / 2, -PI / 2 + PI*2*charged);
      c.strokeStyle = light;
      c.lineWidth = 2.9;
      c.stroke();
      shine(c, x, cy, 2.6 + charged * 3.7, light);
    } else if (!waiting) {
      const pulse = .5 + .5 * sin(g.clock * 12);
      shine(c, x, y - 8 - pulse * 3, 4 + 3 * pulse, '#fff88b');
    }
  }
  for (let i = 0; i < 12; i++) {
    const u = (g.clock * 1.9 + i * .618) % 1;
    const x = (i % 2 ? -1 : 1) * (26 + u * 23) + p.speed * u * 65;
    c.globalAlpha = p.alpha * (1 - u);
    crest(c, x, 18 + (3 + i % 3) * u + Math.abs(p.speed) * u * 14, 13, 3, '#deffff');
  }
  c.restore();
  for (let i = 0; i < p.cats.length; i++) {
    if (i === p.kittenSlot) continue;
    const age = p.t - landing(p, i);
    if (age < 0) continue;
    const cat = p.cats[i], pos = seat(p, i);
    const dest = shore && firstLandings[cat.id];
    if (dest && shore.age >= dest.start) {
      goAshore(c, art, g.clock, p, cat, pos, shore, dest);
      continue;
    }
    const impact = sin(PI * unit(age / .17));
    c.save();
    c.translate(pos.x, pos.y);
    c.rotate(p.tilt);
    c.scale(pos.size * (1 + .13 * impact), pos.size * (1 - .13 * impact));
    oval(c, 0, 0, 19, 3, '#5c271a9e');
    drawCat(c, art, { ...cat, time: g.clock, impact, flight: Math.max(.55, 1 - age * 3.8),
      look: -p.side * unit(age * 2) });
    shine(c, -17 * p.side, -54 - age * 55, 10 * sin(PI * unit(age / .28)), '#fff292');
    c.restore();
  }
  // A little thank-you travels with the departing skiff. Final landings
  // already have their own welcome on the island.
  if (!p.lastCat && !p.kitten && p.cats.length && g.transfer?.arrived && !g.lost) {
    const u = unit((p.t - p.departure) / .92);
    if (u > 0 && u < 1) {
      c.save();
      // Let the thank-you float clear of the pilot's face and waving paw.
      c.translate(p.x - p.side * (helper ? 36 : 9), p.y - 38*p.size - 24*u);
      const pop = Math.sin(PI * u) ** .55;
      c.scale(pop, pop);
      contour(c, [[0,8],[-12,-1,-8,-6],[-5,-10,0,-5],[5,-10,8,-6],[12,-1,0,8]],
        '#ff5369', '#fff8dc', 2);
      oval(c, -5, -4, 1.6, 1.1, '#ffefca');
      for (const d of [-1,1]) shine(c, d*16, d*4, 4.5);
      c.restore();
    }
  }
  c.restore();
}

export function drawTransfers(c, art, v, g, angle, deckY) {
  if (!g.transfer?.cats.length) return;
  const p = tender(v, g);
  if (!p) return;
  const trip = g.transfer;
  // Freeze the takeoff coordinates in world space. A counter-swipe or a
  // sinking deck can't pull an airborne kitten away from its landing spot.
  for (let i = 0; i < p.cats.length; i++) {
    const touchdown = landing(p, i);
    if (p.t >= touchdown) continue;
    const cat = p.cats[i], pos = seat(p, i);
    const last = cat === p.lastCat;
    const pose = trip.jumps ? trip.jumps[i] : last ? trip.lastPose : trip;
    const launch = trip.jumps ? pose.at : last ? LAST_JUMP + (trip.lesson?.delay ?? 0) : .7;
    const roll = pose.angle ?? angle;
    const y = pose.rock == null ? deckY :
      v.water - v.scale * (56 - pose.rock) + sin(pose.clock * 3.1) * 3.6;
    const x0 = 195 + v.scale * (cat.x * cos(roll) + (6 + cat.row) * sin(roll));
    const y0 = y + v.scale * (cat.x * sin(roll) - (6 + cat.row) * cos(roll));
    const s0 = v.scale * (pose.size ?? sizeOf(g)) * (cat.fat ? 1.31 : 1) * (1 - cat.row * .0007);
    // Stagger the arcs, but lift every pair of paws as soon as their support
    // leaves the deck. No passenger waits in mid-air above a collapsing row.
    const u = unit((p.t - launch) / (touchdown - launch));
    const f = last || trip.jumps ? u : u * (1 - .21 * i * (1 - u));
    const jump = sin(PI * f);
    const room = clamp((v.water - v.horizon - 82) / 122, .38, 1);
    const height = v.scale * room * (last ? 87 : clamp(75 - cat.row * .32 - i * 5, 33, 75));
    const tilt = roll * (1 - unit(cat.row / 74) * .27);
    const size = mix(s0, pos.size, f * (1.5 - .5 * f));
    c.save();
    c.translate(mix(x0, pos.x, f), mix(y0, pos.y, f) - 4 * f * (1 - f) * height);
    c.rotate(mix(tilt, p.tilt, f) + p.side * jump * (.31 - .48 * f));
    c.scale(size, size);
    drawCat(c, art, { ...cat, time: g.clock, look: p.side, jump, flight: f * 2 - 1 });
    c.restore();
  }
}
