import { roundBox } from '../../minigame/draw.mjs';
import { enamel, gradient, oval, paw, shape, shine } from '../../src/rescue-ui.mjs';
import { drawSettings, gearButton } from './settings.mjs';
export { settingsHit, settingsLayout } from './settings.mjs';
import { drawSea } from './sea.mjs';
import { WIND_LEAD } from './wind.mjs';
import { farthestSea, passage, seas } from './route.mjs';
import { souvenirLine } from './harbour.mjs';
import { drawHull } from './hull.mjs';
import { drawHat, wearingHat } from './hat.mjs';
import { drawIsland, drawShore, nearShorePose } from './island.mjs';
import { fireworks, laurels, medal } from './honors.mjs';
import { drawPassage, drawTender, drawTransfers } from './tender.mjs';
import { drawCat, drawPat } from './cats.mjs';
import { deckGesture, floatGesture, openingWake } from './reactions.mjs';
import { familyGesture } from './family-art.mjs';
import { familyLook } from './family.mjs';
import { approach, float, APPROACH, FLIGHT } from './boarding.mjs';
import {
  APPROACH_TIME, FINAL_LANDING, WARN, WET,
  approachingTender, clamp, departureTime, floatSide, lessonRate, previewCat, sizeOf, sweepSteady, waterFlow, waveExposure,
} from './boat.mjs';
import { compareScores, fleetGoal, guestNumber, inviteDelivered, milestones, nextLandmark } from './daily.mjs';
import { drawToken, guestNames } from './guests.mjs';

const cx = 195;
const moon = seas.find(sea => sea.id === 'moon');
const openingSeconds = 2.6;
const unit = x => clamp(x, 0, 1);
const { abs, sin, cos, PI } = Math;
const navy = '#103f65', cream = '#fff9df';
export function layout(h, inset, bottom) {
  const top = inset + 24;
  const horizon = Math.max(h * .38, top + 136);
  const water = h * .622;
  const pad = water + (h - water - bottom) * .47;
  return { h, top, horizon, water, pad, bottom, scale: Math.min(1.035, h / 673) };
}

function label(c, str, x, y, size, fill = cream, edge = navy, width = 4, depth = 1.5) {
  c.save();
  c.translate(x, y);
  c.font = '900 ' + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.strokeStyle = edge;
  c.lineWidth = width;
  if (depth) c.strokeText(str, 0, depth);
  c.strokeText(str, 0, 0);
  c.fillStyle = fill;
  c.fillText(str, 0, 0);
  c.restore();
}

// Five full characters sit on the crest. The narrow exclamation sits
// outside the arch, balanced by the splash on the opposite side.
function title(c, y, z, decorated, words = '大橘快坐稳！') {
  const hasExclamation = words.endsWith('！');
  const letters = hasExclamation ? words.length - 1 : words.length;
  const size = hasExclamation ? 59 : 56;
  c.save();
  c.translate(cx, y);
  c.scale(z, z);
  if (!hasExclamation) c.rotate(-.035);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < words.length; i++) {
      const mark = i === letters;
      const n = i - (letters - 1) / 2;
      // A half-width glyph keeps the mark centred on both phone font stacks.
      const ch = mark ? '!' : words[i];
      c.save();
      if (mark) {
        c.translate(167, 10);
        c.rotate(.16);
      } else if (hasExclamation) {
        c.translate(n * 59, n * n * 2.45);
        c.rotate(n * .071);
      } else {
        c.translate(n * 57, n * n * 2.7);
        c.rotate(n * .073 + sin(i * 3) * .052);
      }
      const f = i < 2 ? ['#ffffff', '#fffde4', '#ffdd8f'] : ['#fffdbb', '#ffdf4c', '#ff9b13'];
      if (!pass) {
        label(c, ch, 0, 3, size, '#fefde7', '#fefde7', 15, 5);
        label(c, ch, 0, 3, size, '#62202a', '#62202a', 11, 4);
      } else {
        label(c, ch, 0, 1, size, '#db5115', '#732626', 7.4, 3);
        label(c, ch, 0, -1.7, size, gradient(c, -21, 23, ...f), '#732626', 5, 0);
      }
      c.restore();
    }
  }
  if (hasExclamation) {
    for (const i of [-1, 0, 1]) {
      c.save();
      c.translate(-155, 8 + i * 7);
      c.rotate(-i * .62);
      const end = i ? -18 : -25;
      const points = [[-4, 0], [end, -4], [end - 1, 4]];
      shape(c, points, '#fff6bd', '#fff6db', 8);
      shape(c, points, '#ffcf32', '#732626', 3.5);
      c.restore();
    }
  }
  const edge = hasExclamation ? 156 : 151;
  shine(c, -edge, hasExclamation ? -22 : -14, 8);
  if (decorated) medal(c, hasExclamation ? 161 : 135, hasExclamation ? -27 : -21, 16);
  else shine(c, edge, hasExclamation ? -22 : -12, 8);
  c.restore();
}

function buttons(c, run, top) {
  gearButton(c, 32, top);
  if (!run.g.started || run.g.lost || run.waiting || run.paused) return;
  enamel(c, 62, top - 17, 34, 34, 'milk', false, 17);
  for (const d of [-1,1]) roundBox(c, 79 + d * 4.5 - 2.5, top - 8, 5, 15, 2, '#864021');
}

function catPose(c, art, cat, t, x, y, angle, scale, look, scared, asleep, jump, since = 1, flight, crouch = 0, gesture) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const speed = clamp(cat.v / 430, -1, 1);
  const impact = sin(PI * unit(since / .145));
  const settle = sin(PI * unit((since - .145) / .15));
  const rebound = sin(PI * ((cat.spring || 0) / .13));
  const squash = impact * (cat.fat ? .128 : .108) - settle * .064 + rebound * .065 + crouch * .115;
  c.scale(scale * (1 + squash), scale * (1 - squash));
  drawCat(c, art, { id: cat.id, coat: cat.coat, guest: cat.guest, time: t, speed, look,
    scared, asleep, jump, fat: cat.fat, flight, impact, ...gesture });
  if (asleep && cat.fat && since > .21 && !gesture?.bubble) {
    label(c, 'Z', -21, -53 + 2 * sin(t * 5), 12, '#fffaff', '#604989', 2, 0);
    label(c, 'z', -31, -62 + 2 * sin(t * 5 - 1), 10, '#fffaff', '#604989', 2, 0);
  }
  c.restore();
}

function crew(c, art, g, hat) {
  const hatId = wearingHat(hat, g);
  const t = g.clock, size = sizeOf(g), scared = abs(g.angle) > WARN;
  const wakeUp = openingWake(g);
  const rows = g.cats.slice();
  rows.sort((a, b) => b.row - a.row || a.id - b.id);
  const latest = g.cats[g.cats.length - 1];
  const landed = latest ? g.time - latest.landed : Infinity;
  const trip = g.transfer;
  const next = trip?.jumps && !trip.closed && trip.riders[trip.cats.length];
  // Cast shadows on the boards first. Never draw detached shadows in the sky.
  for (const cat of rows) {
    if (cat.row > 25) continue;
    const width = size * (cat.fat ? 28 : 20);
    const y = -6 - cat.row;
    oval(c, cat.x, y, width * 1.2, width * .24, '#64311b38');
    oval(c, cat.x, y, width, width * .15, '#44222c72');
  }
  if (g.started && g.next - g.time < FLIGHT) {
    const u = 1 - (g.next - g.time) / FLIGHT;
    const x = g.side * (g.fat ? 106 : 121);
    oval(c, x, -6, (g.fat ? 28 : 20) * (.43 + .57 * u), 4 * u, 'rgba(65,30,23,' + (.5*u*u) + ')');
  }
  for (const cat of rows) {
    const s = size * (cat.fat ? 1.31 : 1) * (1 - cat.row * .0007);
    const asleep = cat.wake > g.time;
    const look = clamp((g.aim * 138 - cat.x) / 48, -1, 1);
    // Keep both soles on the deck. Only the upper tiers sway against the roll.
    const angle = -g.angle * unit(cat.row / 74) * .27;
    if (cat === wakeUp?.orange) {
      const { asleep, surprise, yawn, bubble, crouch } = wakeUp;
      catPose(c, art, cat, t, cat.x, -6 - cat.row, angle, s, surprise ? -1 : g.transfer.side,
        false, asleep, 0, g.time - cat.landed, -1, crouch, { surprise, yawn, bubble });
      continue;
    }
    if (g.transfer?.lastCat === cat && !g.transfer.sweep && g.cats.length === 1) {
      // Stretch up on the hind paws, then gather for the jump. The next
      // pose starts on the same plank in drawTransfers.
      const wake = g.time - cat.wake;
      const stretch = sin(PI * unit((wake + .25) / .36));
      const gather = sin(PI * unit((wake - .07) / .11));
      catPose(c, art, cat, t, cat.x, -6 - cat.row, angle, s, g.transfer.side, false, asleep,
        .65 * stretch, g.time - cat.landed, -1, -.65 * stretch + gather);
      const flash = sin(PI * unit((wake + .05) / .23));
      if (flash > .01) for (const d of [-1, 1])
        shine(c, cat.x + d * 28 * s, -cat.row - 55 * s, flash * 7, '#fff28b');
      continue;
    }
    const near = unit(1 - abs(cat.x - latest.x) / 85);
    const jostle = cat === latest ? 0 : near * sin(PI * unit((landed - .04) / .19));
    const captain = cat.id === hatId;
    const gesture = familyGesture(g, cat) ?? deckGesture(g, cat, wakeUp, captain && g.time - hat.caughtAt < 1.55);
    const ready = next === cat && !asleep;
    const crouch = ready ? trip.beats ? unit(trip.charge / trip.beats[trip.jumps.length]) * .97
      : unit(trip.charge / .13) * .8 : 0;
    catPose(c, art, captain ? { ...cat, guest: 6 } : cat, t, cat.x, -6 - cat.row,
      angle, s, ready ? trip.side : look, scared && !asleep, asleep, 0, g.time - cat.landed, undefined,
      Math.max(crouch, jostle * (latest.fat ? .85 : .45)), gesture);
  }
  if (wakeUp?.paw) drawPat(c, art, wakeUp.helper, wakeUp.paw);
  if (wakeUp && wakeUp.burst > 0 && wakeUp.burst < 1) {
    const { orange, burst } = wakeUp;
    const pop = sin(PI * burst);
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3;
      const x = orange.x - 16 + cos(a) * (10 + 23 * burst);
      const y = -44 - orange.row + sin(a) * (10 + 23 * burst) - 10 * burst;
      if (i % 2) shine(c, x, y, pop * 6, '#fff29b');
      else oval(c, x, y, pop * 2.8, pop * 3.5, '#afffff', '#30799d', .8);
    }
  }
  if (landed < .24) {
    // A few short sprays from wet paws, locked to the landing plank.
    const f = landed / .24;
    const scale = size * (latest.fat ? 1.31 : 1);
    c.save();
    c.translate(latest.x, -6);
    c.scale(scale, scale);
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = dir * (12 + (15 + i * 5) * f);
        const y = -(36 + i * 20) * f * (1 - f);
        oval(c, x, y, (1 - f) * 2.6, (1 - f) * 4, '#dfffff', '#4aafca', .55);
      }
    }
    c.restore();
  }
}

function boarder(c, art, g, v, angle, deckY) {
  const until = g.next - g.time;
  if (!g.started || g.lost || until > APPROACH) return;
  const cat = previewCat(g);
  const p = approach(v, cat, until, g.clock, angle, deckY);
  const s = sizeOf(g) * v.scale * (cat.fat ? 1.31 : 1);
  float(c, p, s, cat.side);
  if (p.f > .04 && p.f < .78) {
    // Drips trail the takeoff instead of staying fixed to the hull.
    for (let i = 0; i < 5; i++) {
      const f = unit((p.f - .04 - i * .04) / .56);
      const r = sin(PI * f) * 2.4;
      if (r < .05) continue;
      const x = p.x + cat.side * (10 + 30 * f + sin(i * 2.41) * 8);
      const y = p.y + f * (44 + 9 * i);
      oval(c, x, y, r * .74, r, '#e6ffff', '#58bdda', .65);
    }
  }
  catPose(c, art, cat, g.clock, p.x, p.y, p.tilt, s, -cat.side, false, false,
    sin(p.f * PI), 1, p.f * 2 - 1, p.crouch * (cat.coat === 1 ? 1.85 : 1),
    floatGesture(g, cat, until));
}

function wave(c, y, t) {
  c.beginPath();
  for (let x = 0; x <= 390; x += 5) {
    const h = y + sin(x * .086 + t * 4.3) * 2.5 + cos(x * .142 - t * 3.5) * 1.8;
    if (!x) c.moveTo(x, h);
    else c.lineTo(x, h);
  }
}

// Short breaking crests and spray only at the rail touching the sea.
function foam(c, v, g, angle, sink, stars) {
  const t = g.clock;
  for (const d of [-1, 1]) {
    const dip = clamp(d * angle * 2.8 + sink, -.55, 1);
    const x = cx + d * v.scale * (121 + Math.min(0, dip) * 96 + Math.max(0,dip) * 13);
    const y = v.water + sin(t * 6 + d) * 2;
    const n = 10 + Math.round(8 * dip);
    const splash = 8 * unit(d * g.omega) + Math.max(0, g.rock);
    c.save();
    c.translate(x, y);
    c.scale(d, 1);
    for (let i = 0; i < n; i++) {
      const f = (i * .519 + t * (.8 + .2 * (i%3))) % 1;
      const a = sin(f * PI);
      const h = Math.max(2, (8 + dip * 18 + 17 * g.water + splash) * (.5 + (i%4) * .2));
      c.globalAlpha = a * .86;
      oval(c, -24 + 59 * f, 2 - a * h * .27, 5 + a * 9, a * h * .38 + 1,
        i%2 ? '#f2ffff' : '#9bf7ff');
      oval(c, -5 + 54 * f, 2 - h * a * 1.35, a * 2.3, a * 3.2, '#e6ffff');
    }
    if (stars) {
      c.globalAlpha = 1;
      for (let i = 0; i < 5; i++) {
        const f = (t * .91 + i / 5) % 1;
        const a = sin(f * PI);
        const y = -a * (16 + 8 * (i % 3)) + 3;
        shine(c, -12 + f * 70, y, 8 * a, '#ffb825');
        shine(c, -12 + f * 70, y, 5 * a, '#fffcc3');
      }
    }
    c.restore();
  }
}

function dot(c, x, y, r, t) {
  const pulse = .5 + .5 * sin(t * 9);
  oval(c, x, y, r * (2.3 + pulse), r * (2.1 + pulse), 'rgba(255,51,26,.16)');
  oval(c, x, y, r + 4, r + 4, 'rgba(255,42,9,.4)');
  oval(c, x, y, r, r, '#ff1434', '#fffbe9', 2.3);
  oval(c, x - 1, y - 1.8, r * .44, r * .36, '#fff2c5');
}

// Water pours off the two scuppers as the low rail comes back above the sea.
function drain(c, g, v, y, angle) {
  const a = unit(g.water * 5);
  c.save();
  for (const d of [-1, 1]) {
    const x0 = cx + v.scale * (d*92*cos(angle) - 14*sin(angle));
    const y0 = y + v.scale * (d*92*sin(angle) + 14*cos(angle));
    const h = v.water - y0;
    if (h < 4) continue;
    c.globalAlpha = a * .86;
    c.beginPath();
    c.moveTo(x0, y0);
    c.quadraticCurveTo(x0 + 16*d, y0 + 1, x0 + 28*d, y0 + h);
    c.lineWidth = 3 + 3 * a;
    c.strokeStyle = '#2bc2ea';
    c.stroke();
    c.lineWidth = 1.6;
    c.strokeStyle = '#e4ffff';
    c.stroke();
    for (let i = 0; i < 6; i++) {
      const f = (g.clock * 2.5 + i / 6) % 1;
      oval(c, x0 + d * f * (27 + i * 2.8), y0 + h * f*f, 1.5, 2.2, '#fff');
    }
  }
  c.restore();
}

function vessel(c, art, g, v, stars, hat) {
  const t = g.clock;
  const end = g.lost ? t - g.ended : 0;
  const sink = unit(end * 1.55);
  const angle = g.angle + Math.sign(g.angle) * sink * .56;
  const lift = !g.cats.length && g.transfer?.lastPose
    ? 6 * sin(PI * unit((t - g.transfer.lastPose.clock) / 1.8)) : 0;
  const y = v.water - v.scale * (56 + lift - g.rock - g.draft - 9 * g.water) + sin(t * 3.1) * 3.6 + sink * 260;
  oval(c, cx, v.water + 6, v.scale * 140, 14, 'rgba(0,74,115,.25)');
  oval(c, cx, v.water + 19, v.scale * 102, 5, 'rgba(6,110,155,.20)');
  c.save();
  wave(c, v.water, t);
  c.lineTo(390,0); c.lineTo(0,0); c.closePath();
  c.clip();
  c.save();
  c.translate(cx, y);
  c.rotate(angle);
  c.scale(v.scale, v.scale);
  if (sink < 1) {
    drawHull(c, art, t);
    if (!g.lost) crew(c, art, g, hat);
  }
  c.restore();
  if (!g.lost && g.water > 0 && waterFlow(g) < 0) drain(c, g, v, y, angle);
  if (g.lost && g.cats.length) {
    // Retain every passenger during the spill. Start at each cat's last
    // deck pose and fan out into small groups at the waterline.
    const n = g.cats.length;
    const lanes = Math.ceil(n / 8);
    const rowSize = Math.ceil(n / lanes);
    for (let i = n - 1; i >= 0; i--) {
      const cat = g.cats[i];
      const layer = Math.floor(i / rowSize);
      const count = Math.min(rowSize, n - layer * rowSize);
      const u = unit(end * 1.75 - (i % 3) * .06);
      const dx = cat.x * cos(g.angle) + (cat.row + 6) * sin(g.angle);
      const dy = cat.x * sin(g.angle) - (cat.row + 6) * cos(g.angle);
      const position = count === 1 ? 0 : i % rowSize / (count - 1) - .5;
      const x = cx + dx * v.scale * (1-u) + u * (311 * position +
        (layer % 2) * 14 - (lanes > 1 ? 7 : 0));
      const z = v.water + 17 - layer * 18.5 + 3 * sin(t * 5 + i);
      const cy = (y - sink * 260 + dy * v.scale) * (1-u) + z * u - 72 * sin(u * PI);
      const size = v.scale * sizeOf(g) * (cat.fat ? 1.31 : 1);
      catPose(c, art, cat, t, x, cy, (1-u) * angle, size * (1-u) + (.84 - .04 * layer) * u,
        sin(t + i), true, false, sin(u * PI));
    }
  }
  c.restore();
  c.save();
  wave(c, v.water, t);
  c.strokeStyle = '#cdfdff'; c.lineWidth = 2.5; c.stroke();
  c.restore();
  if (sink < 1) foam(c, v, g, angle, sink, stars);
  drawTransfers(c, art, v, g, angle, y);
  boarder(c, art, g, v, angle, y);
  if (hat !== undefined) drawHat(c, art, g, v, hat, y, angle);
  if (!g.lost) {
    const x = g.aim * 139;
    const lx = cx + (x * cos(angle) - 2 * sin(angle)) * v.scale;
    const ly = y + (x * sin(angle) + 2 * cos(angle)) * v.scale;
    dot(c, lx, ly, 7.7, t);
  }
}

function chevrons(c, x, y, direction, t, color) {
  c.save();
  c.translate(x, y);
  c.scale(direction, 1);
  for (let i = 0; i < 3; i++) {
    const dx = i * 13 + 4 * sin(t * 5 - i * .25);
    const points = [[dx - 7,-10],[dx + 2,0],[dx - 7,10]];
    c.globalAlpha = .63 + .36 * sin(t * 6 - i);
    shape(c, points, null, '#12416a', 8);
    shape(c, points, null, color, 5);
  }
  c.restore();
}

export function resultActions(run, v) {
  if (!run.g.lost) return [];
  const y = v.water + (v.h - v.water - v.bottom) * .79;
  const actions = [];
  let text = run.shareLabel;
  if (run.result?.rescue && run.rescueLabel) text = run.rescueLabel;
  if (run.result?.extra && run.replyLabel) text = run.replyLabel;
  if (text) actions.push({ key: 'share', text, x: run.offer ? 100 : cx, y, w: 134 });
  if (run.offer && !run.log.tried && run.reward.ready)
    actions.push({ key: 'reward', text: '看广告领今日星光浪花', x: 272, y, w: 178 });
  return actions;
}

function rivalGoal(rival) {
  const sent = inviteDelivered(rival);
  return sent ? '好友送回 ' + sent + ' 只' : '好友接到 ' + rival.count + ' 只';
}

function replyLine(rival) {
  return rival?.extra ? '好友多撑了 ' + (rival.extra / 10).toFixed(1) + ' 秒，换你了！' : '';
}

function duelLine(result, rival) {
  const delta = compareScores(result, rival);
  if (delta >= 0) return delta ? '超过好友！' : '打平啦！';
  // A tie on deliveries still compares boardings, then time. Report the
  // actual difference without promising the next boarding will be a tie.
  const sent = inviteDelivered(result);
  const gap = inviteDelivered(rival) - sent;
  if (gap > 0) return gap > 4 ? rivalGoal(rival) : '比好友少送回 ' + gap + ' 只';
  const prefix = gap === 0 && sent ? '都送回 ' + sent + ' 只，' : '比好友';
  const cats = rival.count - result.count;
  if (cats > 0) return cats > 4 ? '好友接到 ' + rival.count + ' 只' : prefix + '少接 ' + cats + ' 只';
  return prefix + '少撑 ' + (-delta / 10).toFixed(1) + ' 秒';
}

// A failed save must not promise an unlock on the next visit.
function resultNotice(run) {
  return run.notice || (!run.rescue && run.storageFailed ? '本机暂时无法保存进度' : '');
}

// The score gets one supporting line. Prefer a real near miss to a distant goal.
function resultLine(run, route) {
  const { g, log, rival } = run;
  const sent = g.delivered;
  if (g.clears) return allSafe(g.clears);
  const notice = resultNotice(run);
  if (notice) return notice;
  if (rival) return duelLine(run.result, rival);
  // A lone NEW arrival after an empty deck has no last jump to miss.
  const trip = g.transfer;
  if (trip?.finale && trip.launched && !trip.lastPose && g.count - g.delivered === 1 &&
      g.cats.length === 1 && g.cats[0] === trip.lastCat) {
    return trip.sweep ? '就差最后一只啦！' : '就差大橘最后一跳！';
  }
  if (sent < fleetGoal && sent + 8 >= fleetGoal) return '差 ' + (fleetGoal - sent) + ' 只成为百猫船长';
  if (!g.family && g.guest != null && !(log.mask & (1 << g.guest)) && g.count === guestNumber - 1)
    return '就差一只，' + guestNames[g.guest] + '就上船了！';
  if (run.newGuest && log.mask === 127) return '集齐啦！永久解锁星光浪花';
  if (g.kitten && run.reunionAt == null && log.waitingGuest === g.guest)
    return guestNames[g.guest] + '的妈妈还在等它';
  if (run.firstReunion && run.newGuest)
    return guestNames[g.guest] + '明天开船来帮你！';
  if (run.delivery?.firstOffshoreToday) return '今天第一次闯进外海！';
  if (run.hat?.caughtAt != null && g.time - run.hat.caughtAt < 3) return '上次的船长帽，捞回来啦！';
  if (g.compact && !g.short && !sent) return g.count < 3 ? '先稳住船，等大橘上来' : '大橘还没到家呢！';
  for (let i = milestones.length - 1; i > 0; i--) {
    const [at, name] = milestones[i];
    if (run.departedWith < at && log.island >= at) return name + '建好啦！';
  }
  if (sent) {
    const gap = run.deliveryTarget - sent;
    if (gap === 0) return '再稳住一趟，就破纪录了！';
    if (run.result.deliveryRecord) return '单局送达新纪录！';
    if (trip && !trip.launched) return '接猫船都到身边了！';
    if (gap > 0 && gap <= 4) return '纪录是 ' + run.deliveryTarget + ' 只，再冲一趟！';
  }
  const souvenir = souvenirLine(run.shore?.fresh);
  if (souvenir) return souvenir;
  if (run.rainbowAt === null && log.previous) {
    const gap = log.previous.count + 1 - g.count;
    if (gap > 0 && gap <= 2) return '再接 ' + gap + ' 只就有彩虹！';
  }
  if (route.until <= 3) {
    const gap = Math.ceil((route.until - 1e-8) * 10) / 10;
    return '再撑 ' + Math.max(.1, gap).toFixed(1) + ' 秒就到' + route.next.name;
  }
  if (run.firstReunion) return guestNames[g.guest] + '明天开船来帮你！';
  if (run.newGuest) return guestNames[g.guest] + '明天陪你出航！';
  if (run.hat?.caughtAt != null) return '船长帽捞回来啦！';
  if (sent) {
    const next = nextLandmark(log.island);
    if (next && next[0] - log.island <= 5) return '再送回 ' + (next[0] - log.island) + ' 只就能建' + next[1];
    return sent < g.harborSize ? '再送回 ' + (g.harborSize - sent) + ' 只就到外海' : '最高送回 ' + log.bestDelivered + ' 只';
  }
  if (!run.record && run.best >= guestNumber && run.best - g.count <= 1)
    return '再接 ' + (run.best + 1 - g.count) + ' 只破纪录！';
  if (!g.family && g.guest != null && g.count < guestNumber && !(log.mask & (1 << g.guest)))
    return '第 ' + guestNumber + ' 只是' + guestNames[g.guest];
  return run.record ? '新纪录！' : '最高接到 ' + run.best + ' 只';
}

function balanceMeter(g) {
  const trip = g.transfer;
  if (trip?.lesson && (!trip.lastPose || g.clock - trip.lastPose.clock < .25)) return trip.lesson;
  if (g.sweep && !g.sweep.resolved && g.time >= g.sweep.start - APPROACH_TIME) return g.sweep;
}

// Only the skiff carries this count. Clear it before the departure heart.
function jumpCue(c, g, v) {
  const trip = g.transfer;
  if (!trip?.jumps || trip.arrived || g.lost) return;
  const n = trip.jumps.length, t = g.time - trip.start;
  if (!n) return;
  const zoom = Math.min(1, (v.water - v.horizon) / 185);
  const x = cx + trip.side * (195 - Math.max(47, 58 * zoom));
  const y = v.horizon - (trip.kitten ? 80 : 62) * zoom;
  const age = t - trip.jumps[n - 1].at;
  const pulse = trip.waiting ? 0 : sin(PI * unit(age / .18));
  const color = trip.waiting ? '#ffab6a' : n < 3 ? cream : '#ffea63';
  c.save();
  c.globalAlpha *= unit((departureTime(trip) - t) / .22);
  label(c, '×' + n, x, y - pulse * 3, 18 + n + pulse * 5, color);
  if (n >= 3 && pulse > 0) {
    for (const d of [-1, 1]) shine(c, x + d * 26, y + d * 5, 7 * pulse, '#fff59c');
  }
  c.restore();
}

function guidance(c, run, v) {
  const g = run.g;
  const t = g.clock, pad = v.pad;
  const tilt = run.tilt?.enabled;
  if (run.tiltNotice || run.tiltPending) {
    label(c, run.tiltNotice ? '重力不可用，已切回滑动' : '拿稳手机，正在校准', cx, pad - 23, 19, '#fff29f');
    return;
  }
  if (g.lost) {
    // Returning from a friend's card can leave the previous result on screen.
    // Use the existing retry prompt so its medal or relay score stays intact.
    const retry = replyLine(run.nextRival) || (run.nextRival ? (run.nextRival.rescue ? '接手好友的船' : '接受挑战')
      : run.rescue ? '自己出航' : '再来一局');
    // Keep the medal and the relay scoring rule visible after a share error.
    const notice = (g.clears || run.rescue) && resultNotice(run);
    const y = pad - (notice ? 17 : 0);
    const size = Math.min(27, 314 / retry.length);
    label(c, retry, cx, y, size);
    for (const d of [-1,1]) shine(c, cx + d * (retry.length * size / 2 + 20), y, 8 + sin(t*4 + d)*2);
    if (notice) label(c, notice, cx, y + 31, 15, '#fff7bd', navy, 3);
    for (const {key, x, y, w, text} of resultActions(run, v)) {
      enamel(c, x - w/2, y - 18, w, 36, key === 'share' ? 'milk' : 'sea', false, 17);
      label(c, text, x, y, key === 'share' ? 16 : 14, key === 'share' ? '#763616' : navy, cream, 2, 0);
    }
    return;
  }
  if (run.waiting) {
    const dir = -Math.sign(g.angle);
    label(c, tilt ? '轻触接手' : dir < 0 ? '往左滑，接手！' : '往右滑，接手！', cx, pad - 25, 25, '#ffef8c');
    chevrons(c, cx + dir*108, pad - 25, dir, t, '#ffdf56');
    return;
  }
  if (!g.started) {
    label(c, tilt ? '轻触出航，左右倾斜' : '左右滑动，稳住船', cx, pad - 20, 21);
    const x = cx + g.aim * (tilt ? 81 : 140);
    const y = pad + 24;
    // The dot follows the same motion as the cats. Keep the arrows still.
    roundBox(c, cx - 87, y - 3, 174, 6, 3, '#05467066', '#fbffff99', 1.5);
    for (const d of [-1, 1]) {
      const tip = cx + 108*d;
      shape(c, [[tip - d*8,y - 8],[tip,y],[tip - d*8,y + 8]], null, '#fff7dc', 3.5);
    }
    oval(c, x, y, 17, 17, '#ffe8ad50', '#fffdda', 2);
    dot(c, x, y, 11, t);
    return;
  }
  const dir = -Math.sign(g.angle);
  const stillTipping = abs(g.angle) + .24 * g.omega * Math.sign(g.angle);
  const draining = g.water > 0 && waterFlow(g) < 0;
  if (g.water > 0) {
    const x = cx - 65, y = pad - 12;
    roundBox(c, x, y, 130, 9, 4, '#194765', cream, 1.2);
    roundBox(c, x + 1, y + 1, Math.max(4, 128 * g.water), 7, 3, draining ? '#5cfbff' : '#ff823e');
    label(c, draining ? '排水中' : '进水了', x - 29, y + 4, 13, draining ? '#a9ffff' : '#ffe363', navy, 2, 0);
  }
  if (stillTipping > WARN * .81 && abs(g.angle) > .095) {
    const risk = abs(g.angle) > WET;
    const prompt = tilt ? (dir < 0 ? '往左倾！' : '往右倾！') : (dir < 0 ? '往左滑！' : '往右滑！');
    label(c, prompt, cx, pad - 41, risk ? 29 : 24,
      risk ? '#ffe250' : cream, risk ? '#a12321' : navy, 5);
    chevrons(c, cx + dir * 70, pad - 41, dir, t, '#ffda3c');
  } else if (g.time - g.lastSave < .88 && !balanceMeter(g)) {
    const u = (g.time - g.lastSave) / .88;
    c.save();
    c.globalAlpha = Math.min(1, (1-u)*4);
    label(c, '稳住了！', cx, pad - 39 - u * 12, 24 + 4 * sin(PI*u), '#fff68d', navy, 4);
    for (const d of [-1,1]) shine(c, cx + d * (72 + 16*u), pad - 34 - 14*u, 10);
    c.restore();
  } else if (g.time < openingSeconds) {
    const pilot = g.short && !run.rival && g.pilot;
    label(c, pilot ? guestNames[pilot.guest] + '来帮忙啦！' : '把猫引到翘起的一边', cx, pad - 40, 18);
  }
  // A second locator stays above the player's thumb if the deck dips under water.
  const y = pad + 24;
  const x = cx + g.aim * 140;
  roundBox(c, cx - 142, y - 2, 284, 4, 2, '#c3fcff7d');
  for (const d of [-1,1]) oval(c, cx + d * 142, y, 3, 3, '#deffff');
  oval(c, x, y, g.drag ? 19 : 14, g.drag ? 19 : 14, '#fff6cc33', '#fffcdfbd', 1.6);
  dot(c, x, y, 8, t);
}

const clothColors = {
  harbor: ['#50ccd5', '#1382ab', '#0b568c'],
  blue: ['#51bbff', '#2178da', '#224295'],
  sunset: ['#ff8a45', '#ea4328', '#b52627'],
  moon: ['#bc95ff', '#824ac6', '#51388c'],
  rain: ['#5986b6', '#195294', '#202d61'],
  dawn: ['#ff7951', '#ea3e28', '#af1427'],
};

// A folded pennant occupies the old heading space. It has no hit target.
function pennant(c, sea, y, scale, decorated) {
  c.save();
  c.translate(cx, y);
  c.scale(scale, scale);
  const name = sea.title;
  const half = 14 * name.length + 39;
  const colors = clothColors[sea.id];
  const edge = sea.id === 'dawn' || sea.id === 'sunset' ? '#72211b' : '#102d60';
  const cloth = gradient(c, -21, 20, ...colors);
  const trim = gradient(c, -23, 22, '#fff7b1', '#ffbe30', '#ffde62');
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.translate(half, 0);
    shape(c, [[-22,7],[35,0],[24,16],[35,32],[-16,29]], colors[2], edge, 3);
    shape(c, [[-16,29],[0,21],[-17,10]], edge);
    shape(c, [[6,5],[28,3],[21,15]], null, '#ffbd45', 2);
    shape(c, [[21,17],[29,28],[1,26]], null, '#ffbd45', 2);
    c.restore();
  }
  c.beginPath();
  c.moveTo(-half, -16);
  c.quadraticCurveTo(0, -31, half, -16);
  c.lineTo(half, 22);
  c.quadraticCurveTo(0, 11, -half, 22);
  c.closePath();
  c.strokeStyle = edge; c.lineWidth = 8; c.stroke();
  c.fillStyle = cloth; c.fill();
  c.strokeStyle = trim; c.lineWidth = 3.5; c.stroke();
  for (const side of [-1, 1]) {
    const x = side * (half - 18);
    if (decorated) medal(c, x, 0, 12);
    else {
      paw(c, x, 2, 1, edge);
      paw(c, x, 0, 1, '#ffdf63');
    }
    shine(c, side * (half + 12), -12, 6);
  }
  label(c, name, 0, -2, 27, '#fff7c2', edge, 4, 2);
  c.restore();
}

// These pennants describe the two stretches of one voyage. The first
// floats away on launch, and the next one arrives with the offshore cats.
const stages = [
  { id:'harbor', title:'第一关·试试水' },
  { id:'sunset', title:'第二关·闯外海' },
];
const OPENING_FLAG_TIME = 1.35;
const HOME_TIME = 1.55;

function openingPennant(c, run, v, mid, z) {
  const { g, log } = run;
  const t = g.time;
  const dock = dockLayout(v, g, log);
  const y = dock.mid - 37*dock.z - 16;
  // Stay between the controls and the WeChat capsule on short screens.
  const start = .48 + .11 * unit((y - v.top) / 24);
  const move = run.retry || run.visiting ? 1 : unit(t / .36);
  const ease = move * move * (3 - 2 * move);
  c.save();
  c.globalAlpha *= unit((OPENING_FLAG_TIME - t) / .32);
  pennant(c, stages[g.short ? 1 : 0], y + (mid - y)*ease, start + (.76*z - start)*ease);
  c.restore();
}

// The sky briefly carries the whole message. No overlay on the deck, and
// no separate screen to dismiss while the next floats are coming in.
function welcome(c, count, age, mid, z, first) {
  const paper = ['#fff06d', '#f45b50', '#66fff1', '#fff9de', '#ffaf25'];
  c.save();
  c.translate(cx, mid);
  c.scale(z,z);
  c.globalAlpha *= unit((HOME_TIME - age) / .24);
  for (let i = 0; i < 32; i++) {
    const f = unit((age - i % 5 * .05) / 1.3);
    if (f <= 0 || f >= 1) continue;
    const x = (i % 2 ? -1 : 1) * (50 + (28 + 103 * sin(i * 2.4) ** 2) * (2 - f) * f);
    const y = 43 + 28 * f - (154 + i % 8 * 54) * f * (1 - f);
    c.save();
    c.translate(x, y);
    c.rotate(i + f * 9);
    c.scale(sin(PI * f), 1);
    c.fillStyle = paper[i % paper.length];
    c.fillRect(-2.8, -5, 5.6, 10);
    c.restore();
  }
  const pop = 1 + .08 * sin(PI * unit(age / .34)) - .16 * unit(1 - age / .16);
  c.scale(pop, pop);
  label(c, first ? '第一关过啦！' : '这一船，全都到家啦！', 6, -11, first ? 34 : 29, '#fff7b3', '#752925', 6, 3);
  label(c, first ? count + ' 只猫都到家啦！' : '已送回 ' + count + ' 只猫', 0, 30, 18);
  for (const d of [-1,1]) shine(c, d * (first ? 86 : 75), 30, 8 + 3 * sin(age * 10 + d));
  c.restore();
}

const allSafe = n => n > 1 ? '全员获救 ×' + n : '全员获救';

// Fold the award into a small badge so the sea stays visible.
function award(c, g, age, mid, z, milestone) {
  const f = unit((age - 1.96) / .5);
  const fold = f * f * (3 - 2 * f);
  const pop = sin(PI * unit(age / .39));
  const open = unit(age / .23);
  const x = -(g.clears > 1 ? 53 : 39) * fold;
  c.save();
  c.translate(cx, mid);
  c.scale(z, z);
  if (fold < .82) {
    c.save();
    c.globalAlpha *= 1 - fold / .82;
    c.translate(0, -14 * fold);
    const size = .86 + .14 * open + .1 * pop;
    c.scale(size, size);
    c.save();
    c.translate(0, -55);
    laurels(c, open);
    c.restore();
    label(c, '全员获救', 0, 3, 44, '#ffeda0', '#fff9d7', 11, 3);
    label(c, '全员获救', 0, 3, 44, gradient(c, -17, 23, '#fffef4', '#ffe763', '#ffac17'), '#85281e', 6, 3);
    for (const d of [-1,1]) shine(c, d * 107, 3, 8 + 3 * sin(age * 8 + d));
    label(c, milestone ? '百猫船长！' : '救援之星', -71, 47, 18, '#fff8c6', navy, 4);
    shine(c, -19, 47, 6, '#fff171');
    label(c, '送回 ' + g.delivered + ' 只猫', 55, 47, 18, '#fffae1', navy, 4);
    c.restore();
  }
  medal(c, x, -55 - 19 * fold, 31 - 18 * fold + 5 * pop);
  if (fold > .82) {
    c.globalAlpha *= (fold - .82) / .18;
    label(c, allSafe(g.clears), 12, -73, 15, '#ffed88', '#78252a', 3);
  }
  c.restore();
}

function drawBalanceMeter(c, g, meter, mid, z) {
  const p = unit(meter.progress);
  const steady = p >= 1 || (meter === g.sweep ? sweepSteady(g) : lessonRate(g) === 1);
  c.save();
  if (g.transfer?.lesson && g.transfer.lastPose) {
    c.globalAlpha *= unit(1 - (g.clock - g.transfer.lastPose.clock) / .25);
  }
  c.translate(cx, mid + 21 * z);
  c.scale(z, z);
  roundBox(c, -77, -5, 154, 10, 5, navy, cream, 2);
  if (p > 0) roundBox(c, -75, -3, 150 * p, 6, 3, steady ? '#ffe15a' : '#ff8646');
  if (steady) shine(c, -75 + 150 * p, 0, 6 + sin(g.clock * 12));
  medal(c, 78, 0, p < 1 ? 12 : 15);
  c.restore();
}

const GUEST_TIME = 1.35;
const SQUALL_FADE = .3;

// Match the lead of the blowing leaves. They already show the wind direction.
function squallCue(c, g, mid, z) {
  const wind = g.sea?.wind;
  if (!wind?.squall || g.count <= g.harborSize || !g.cats.length) return;
  if (g.time <= wind.start - WIND_LEAD || g.time >= wind.start + SQUALL_FADE) return;
  const age = g.time - wind.start;
  c.save();
  c.globalAlpha *= unit((age + WIND_LEAD) / .18) * unit(1 - age / SQUALL_FADE);
  label(c, '浪来了！', cx, mid, Math.max(18, 23*z), '#fff38c');
  c.restore();
}

function offshorePennant(c, g, mid, z) {
  const wind = g.sea.wind;
  let start = g.homeAt + HOME_TIME, duration = 1.45;
  // If a squall leaves too little time to read the pennant, let the
  // forecast finish first. Neither animation holds up the next landing.
  if (wind.squall && wind.start + SQUALL_FADE > start) {
    const room = wind.start - WIND_LEAD - start;
    if (room < .85) {
      start = wind.start + SQUALL_FADE;
      duration = Math.min(duration, wind.duration - SQUALL_FADE);
    } else duration = Math.min(duration, room);
  }
  const age = g.time - start;
  if (age < 0 || age >= duration) return;
  const enter = unit(age / .2);
  c.save();
  c.globalAlpha *= enter * unit((duration - age) / .32);
  pennant(c, stages[1], mid - 12*z*(1-enter), .86*z*(.88 + .12*enter));
  c.restore();
}

// Keep the sky clear for the gold-flag meter and the full rescue celebration.
function voyageEvents(c, art, run, mid, z) {
  const { g, delivery } = run;
  const age = g.homeAt == null ? Infinity : g.time - g.homeAt;
  if (age < HOME_TIME) {
    welcome(c, g.delivered, age, mid, z, g.compact && !run.rival);
    return;
  }
  const sinceClear = g.clearAt == null ? Infinity : g.time - g.clearAt;
  if (g.clears > 0) {
    award(c, g, sinceClear, mid, z, delivery?.milestone);
    if (sinceClear < 2.35) return;
  }
  const meter = balanceMeter(g);
  const goal = delivery?.milestone && g.time - delivery.at < 1.7 ? '百猫船长！'
    : meter ? (meter.progress < 1 ? '稳住！' : '')
    : g.transfer?.finale && !g.transfer.sweep && !g.transfer.lastPose ? '大橘，该回家啦！' : '';
  if (goal) label(c, goal, cx, mid - (meter ? 15*z : 0), Math.max(18, 23*z), '#fff38c');
  if (meter) drawBalanceMeter(c, g, meter, mid, z);
  if (meter || goal || (g.transfer?.sweep && !g.transfer.arrived)) return;
  if (g.homeAt != null && g.compact && !run.rival && g.count < guestNumber) offshorePennant(c, g, mid, z);
  squallCue(c, g, mid, z);
  if (g.family) {
    const wind = g.sea.wind;
    if (wind?.squall && g.time >= wind.start - WIND_LEAD && g.time <= wind.start + SQUALL_FADE) return;
    const trip = g.transfer;
    const turn = trip?.turnAt != null && g.time - trip.start - trip.turnAt < .85;
    if (turn) {
      label(c, '回来接你啦！', cx, mid, 22*z, '#fff38c');
    } else if (run.reunionAt != null && g.time - run.reunionAt < GUEST_TIME && run.firstReunion) {
      const u = unit((g.time - run.reunionAt) / GUEST_TIME);
      c.save();
      c.globalAlpha *= unit((1-u)*4);
      drawToken(c, art, g.guest, cx, mid - 12*u, 24*z*(1 + .16*sin(PI*unit(u*5))));
      c.restore();
    } else if (g.kitten && run.log.reunited !== g.guest && g.delivered === g.harborSize && g.cats.includes(g.kitten)) {
      const approach = !trip && approachingTender(g);
      const age = trip?.kitten ? g.time - trip.start : approach ? -approach.until : -Infinity;
      if (age > -1.2 && age < .42) {
        c.save();
        c.globalAlpha *= unit((age + 1.2)*5) * unit((.42 - age)*5);
        label(c, '妈妈来啦！', cx, mid, Math.max(18, 23*z), '#fff38c');
        c.restore();
      }
    }
    return;
  }
  const guest = g.count === guestNumber && g.guest != null && g.cats.find(cat => cat.guest === g.guest);
  if (guest && g.time - guest.landed < GUEST_TIME) {
    // A guest can board halfway through a forecast. Reserve its landing
    // side for the entire badge animation so neither cue jumps or blinks.
    const wind = g.sea?.wind;
    const overlap = wind?.squall && guest.landed < wind.start + SQUALL_FADE &&
      guest.landed + GUEST_TIME > wind.start - WIND_LEAD;
    const x = overlap ? cx + guest.side * Math.max(83, 100*z) : cx;
    const u = unit((g.time - guest.landed) / GUEST_TIME);
    const y = mid + (16 - 30*u)*z;
    c.save();
    c.globalAlpha *= unit((1-u)*4);
    drawToken(c, art, g.guest, x, y, 24*z*(1 + .16*sin(PI*unit(u*5))));
    for (const d of [-1,1]) shine(c, x + d*(29 + 12*u)*z, y + d*7*z, 9*z*sin(PI*u));
    c.restore();
  }
}

function score(c, art, run, v, route) {
  const g = run.g;
  const space = v.horizon - v.top;
  let mid = v.top + space * .47;
  let z = clamp(space / 228, .65, 1.04);
  if ((g.lost && !run.rescue) || (!g.started && !run.rival)) {
    ({ mid, z } = dockLayout(v, g, run.log));
  } else if (g.lost) {
    // Keep the pennant below the controls and leave the island unobstructed.
    z = clamp((space - 21) / 177, .63, 1.07);
    mid = v.top + space * .54 + 10;
  } else if (!g.started) {
    // Fit the title and the friend's challenge above the distant beach.
    z = clamp((space - 25) / 164, .62, .96);
    mid = v.top + space * .5 - 16*z;
  }
  const rival = run.rival;
  if (run.visiting && !g.started) {
    const dock = visitLayout(v, run);
    title(c, dock.mid, dock.z, run.visiting.scene.flag, '好友的猫岛');
    if (rival) label(c, replyLine(rival) || rivalGoal(rival), cx, dock.lineY, Math.max(16, 22*dock.z));
    return;
  }
  if (run.rescue) {
    const { from, target } = run.rescue;
    if (run.waiting) {
      if (run.visiting) mid = visitLayout(v, run).lineY;
      const remaining = Math.round((target - from) * 10) / 10;
      const line = replyLine(rival) || '好友翻船前 ' + remaining.toFixed(1) + ' 秒';
      label(c, line, cx, mid, Math.min(26*z, 346 / line.length), '#ffeb6d', '#622a20', 5);
    } else if (g.lost) {
      const extra = run.result.extra;
      label(c, extra ? '救回来了！' : '差一点！', cx, mid - 48*z, 36*z, '#ffeb6d', '#622a20', 5);
      const seconds = extra ? extra / 10 : g.time - from;
      label(c, (extra ? '多撑了 ' : '撑了 ') + seconds.toFixed(1) + ' 秒', cx, mid + 9*z, 29*z);
      label(c, '接力成绩单独计算', cx, mid + 49*z, Math.max(13, 15*z), cream, navy, 3);
    } else {
      const saved = run.rescue.saved;
      const seconds = g.time - target;
      label(c, saved ? '救回来了！' : '稳住这船猫', cx, mid - 24*z, 26*z, '#fff1af');
      label(c, (saved ? '+' : '') + abs(seconds).toFixed(1) + ' 秒', cx, mid + 24*z, 38*z, '#ffeb6d', '#622a20', 5);
    }
    return;
  }
  if (!g.started) {
    title(c, mid, z, run.log.bestClears > 0);
    if (rival) label(c, replyLine(rival) || rivalGoal(rival), cx, mid + 69*z, 19*z);
    else if (g.compact) openingPennant(c, run, v, mid, z);
  } else if (g.lost) {
    const sent = g.delivered;
    const byDelivery = sent > 0 && (g.clears > 0 || !rival || rival.delivered != null);
    const sea = farthestSea(g.time);
    const hero = g.clears > 0;
    const title = sent >= fleetGoal ? '百猫船长' : hero ? '救援之星' : sea.title;
    pennant(c, { ...sea, title }, mid - 56*z, z, hero);
    const headline = byDelivery ? '送回 ' + sent + ' 只猫' : '接到 ' + g.count + ' 只猫';
    label(c, headline, cx, mid + 11*z, 36*z, cream, navy, 5, 3);
    const line = resultLine(run, route);
    label(c, line, cx, mid + 56*z, Math.min(Math.max(15, 19*z), 346 / line.length), '#fff294', '#692720', 4, 2);
  } else if (!rival && g.compact && g.time < OPENING_FLAG_TIME) {
    openingPennant(c, run, v, mid, z);
  } else voyageEvents(c, art, run, mid, z);
}

function helperAway(run) {
  const g = run.g;
  return run.log.learned && !!g.transfer && !(g.compact && !g.short && g.count <= g.harborSize);
}

// The skiff heads back to the player's own island. Keep the lighthouse
// clear of the score even when the stretch of visible water is shallow.
function landfall(c, art, run, v) {
  const { g } = run;
  if (g.lost || g.legacy || run.rescue) return;
  const star = !!g.sweep?.won || g.clearAt != null;
  const age = g.sweep?.won && !g.transfer?.arrived ? g.time - g.sweep.start - FINAL_LANDING
    : g.clearAt != null ? g.time - g.clearAt
    : g.homeAt != null ? g.time - g.homeAt
    : g.transfer?.finale ? g.time - g.transfer.start - departureTime(g.transfer) : Infinity;
  if (age < -1.2 || age > 3.2) return;
  const depth = v.water - v.horizon;
  const shore = !star && nearShorePose(v, run.log.island, age);
  const show = star ? unit((age + .9) / .9) * unit((2.45 - age) / 1.08) : shore.show;
  if (show) {
    const zoom = star ? Math.min(1.07, depth / 192, (v.horizon - v.top) / 231) * (.52 + .48 * show)
      : shore.zoom;
    c.save();
    c.globalAlpha *= unit(show * 2);
    if (star) c.translate(cx - (run.log.island >= 50 ? 94 : 80) * zoom, v.horizon + 18 * show);
    else c.translate(shore.x, shore.y);
    c.scale(zoom, zoom);
    const arriving = !star && g.compact && !g.short;
    const since = arriving ? age - .45 : age;
    const cheer = since > 0 && since < (star ? 1.8 : 1) ? abs(sin(PI * since * (star ? 5/3 : 1))) : 0;
    drawShore(c, art, run.log.island, g.clock, cheer, helperAway(run), arriving ? age : undefined,
      run.log.learned, star ? run.shore : undefined);
    if (since >= 0) {
      for (const x of [57, 99, 131]) {
        const cheer = sin(PI * unit((since - (x % 5) * .065) / .95));
        if (cheer < .01) continue;
        c.save();
        c.translate(x + 3 * sin(g.clock * 8 + x), -28 - 21 * cheer);
        c.scale(cheer, cheer);
        shape(c, [[0,6],[-7,-1],[-7,-5],[-3,-7],[0,-4],[3,-7],[7,-5],[7,-1]],
          '#ff5853', '#fff6d1', 1.8);
        c.restore();
      }
    }
    c.restore();
  }
}

function distantFloats(c, art, g, v) {
  if (g.lost) return;
  const wave = g.surgeUntil > g.count;
  const age = g.homeAt == null ? Infinity : g.time - g.homeAt;
  if (!wave && age > 3.2) return;
  const depth = v.water - v.horizon;
  // The following pair must approach the same rail they'll actually land on.
  const first = wave ? g.surgeUntil - 5 : g.harborSize;
  const across = g.count - first;
  let landing = g.next - g.time;
  for (let i = 1; i <= 2; i++) {
    if (across > i) continue;
    if (wave && across < i) landing += i === 1 ? 1.44 : 1.39;
    const u = wave ? unit(1 - (landing - APPROACH) / (i === 1 ? 1.45 : 2.5))
      : unit((age - .38 - .3 * i) / (i === 1 ? 1.1 : 2.2));
    if (!u || u >= 1) continue;
    const side = floatSide(g, i - across);
    const cat = previewCat({ count: first + i, side, fat: false });
    const s = Math.min(1, depth / 185) * (.31 + .36 * u) * unit(u * 6);
    const x = cx + side * (wave ? 60 + 170 * u * u : 84 + 146 * u * u);
    const y = v.horizon + depth * (wave ? .26 + .55 * u * u : .12 + .60 * u * u) + 3 * sin(g.clock * 5 + i);
    const tilt = .08 * sin(g.clock * 4 + i);
    float(c, { ringX: x, ringY: y, ringTilt: tilt, f: 0 }, s, side);
    catPose(c, art, cat, g.clock, x, y - 5*s, tilt, s, -side, false, false, 0);
  }
}

// Fit the beach between the last line of the title/score and the highest
// passenger. Only the camera moves. Keep the deck and touch space fixed.
export function dockLayout(v, g, log) {
  const space = v.horizon - v.top;
  const z = g.lost ? clamp(space / 218, .63, 1.03) : clamp(space / 215, .66, .94);
  const compact = unit((740 - v.h) / 160);
  const mid = v.top + (g.lost ? space * .46 : space * .30 - 17 * compact);
  const rows = Math.ceil(g.cats.length / 8);
  const rail = g.lost ? 70 + 18.5 * Math.max(0, rows - 1) : (156 - 11*compact) * v.scale;
  const y = v.water - rail;
  const top = mid + (g.lost ? 72 : 50) * z + 7;
  // A skipper can earn the flag before the pier has been built.
  const wide = log.island >= 50 || log.bestClears > 0;
  const scale = Math.min(wide ? 1.54 : 1.78, Math.max(.55, (y - top) / 85));
  return { mid, z, y, scale, centre: wide ? 98 : 80 };
}

export function dockPresence(run) {
  const { g } = run;
  if (run.waiting && run.visiting) return 1;
  if (run.rescue || (run.retry && g.started && !g.lost)) return 0;
  const u = g.lost ? unit((g.clock - g.ended - .06) / .68) : unit(1 - g.time / 1.12);
  return u*u*(3 - 2*u);
}

function visitLayout(v, run) {
  const { g, visiting: { total, scene } } = run;
  const dock = dockLayout(v, g, { island: total, bestClears: scene.flag });
  if (!run.rival) return dock;
  // Keep a tilted deck visible underneath the invitation, even with a
  // tall stack of passengers. The rescue clock is still parked here.
  if (run.waiting) {
    const size = sizeOf(g);
    for (const cat of g.cats) {
      const rail = 62 + cat.row + (cat.fat ? 81 : 65) * size - cat.x * sin(g.angle);
      dock.y = Math.min(dock.y, v.water - rail * v.scale - 16);
    }
    dock.y = Math.max(v.horizon + 5, dock.y);
  }
  dock.z *= .85;
  dock.mid -= 6;
  dock.lineY = run.waiting ? v.top + (v.horizon - v.top) * .24 : dock.mid + 65*dock.z;
  dock.scale = Math.min(dock.scale, Math.max(.52, (dock.y - dock.lineY - 23) / 85));
  return dock;
}

function home(c, art, run, v, show) {
  if (!show) return;
  const { g, log } = run;
  const guest = !g.lost && run.visiting;
  if (!guest && run.rival && !g.lost) {
    // Leave room for the friend's invitation beneath the title.
    drawIsland(c, art, v, log.island, g.clock, 1-show, false, log.learned);
    return;
  }
  const dock = guest ? visitLayout(v, run) : dockLayout(v, g, log);
  const scale = dock.scale * (.48 + .52 * show);
  const x = cx * show - (1-show) * 128 * scale - dock.centre * scale;
  const y = dock.y * show + (v.horizon + 6) * (1-show);
  const cheer = g.lost && g.delivered ? sin(PI * unit((g.clock - g.ended - .36) / .96)) : 0;
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  if (guest) drawShore(c, art, guest.total, g.clock, 0, false, undefined, guest.learned, guest.scene);
  else {
    let scene = run.shore;
    if (!run.rival && g.kitten && (g.lost || g.short)) {
      scene = { ...scene, mother:familyLook(g.guest), together:run.reunionAt != null };
    }
    drawShore(c, art, log.island, g.clock, cheer, helperAway(run), undefined, log.learned, scene);
  }
  c.restore();
}

export function pauseLayout(v, { tiltPending, tiltNotice }) {
  // Centre the entire visible group, including the optional sensor notice.
  const above = tiltPending ? 23 / 2 : 62 + 33;
  const below = tiltNotice ? 31 + 16 / 2 : 23 / 2;
  const textY = (v.h + above - below) / 2;
  return { x: cx, iconY: textY - 62, textY, noticeY: textY + 31 };
}

function paused(c, run, v) {
  c.fillStyle = 'rgba(6,32,58,.45)';
  c.fillRect(0, 0, 390, v.h);
  const { x, iconY, textY, noticeY } = pauseLayout(v, run);
  if (!run.tiltPending) {
    enamel(c, x - 33, iconY - 33, 66, 66, 'milk', false, 33);
    shape(c, [[x-8,iconY-14],[x+14,iconY],[x-8,iconY+14]], '#ffb322', '#88421c', 4);
  }
  label(c, run.tiltPending ? '拿稳手机，正在校准' : '轻触继续', x, textY, 23);
  if (run.tiltNotice) label(c, '重力信号中断，已切回滑动', x, noticeY, 16, '#ffed96');
}

export function draw(c, art, run, v) {
  const g = run.g;
  c.save();
  c.lineCap = c.lineJoin = 'round';
  const rainbowAge = run.rainbowAt === null ? 0 : g.clock - run.rainbowAt;
  const route = passage(g.time);
  const show = dockPresence(run);
  // Warm both backdrops on the first frame. While idle only draw the
  // moonlit one, then dissolve into the normal sky during the first swipe.
  let sky = route;
  const night = run.visiting ? run.visiting.scene.night : !run.rival && run.shore?.night;
  if (show && !run.rescue && !g.lost && night) {
    sky = show === 1 && g.clock > 0 ? { ...route, from: moon, to: moon }
      : { ...route, to: moon, mix: show };
  }
  drawSea(c, art, { ...v, time: g.clock, seconds: g.time, route: sky, rainbowAge, sea: g.sea,
    exposure: waveExposure(g), drift: g.lost ? g.clock - g.ended : 0 });
  drawPassage(c, art, v, g);
  if (!run.rescue && !g.lost && g.clearAt != null) fireworks(c, v, g.time - g.clearAt);
  landfall(c, art, run, v);
  if (!run.rescue) distantFloats(c, art, g, v);
  drawTender(c, art, v, g, run.log.learned && !run.rescue, run.rescue ? undefined : run.log.island);
  home(c, art, run, v, show);
  vessel(c, art, g, v, run.log.stars || run.log.mask === 127, run.rival ? undefined : run.hat);
  if (run.settingsOpen) drawSettings(c, art, run, v);
  else {
    if (run.paused) paused(c, run, v);
    else {
      jumpCue(c, g, v);
      score(c, art, run, v, route);
      guidance(c, run, v);
    }
    buttons(c, run, v.top);
  }
  c.restore();
}
