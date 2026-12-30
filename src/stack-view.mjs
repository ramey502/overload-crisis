import { DROP_SPEEDS } from './stack-play.mjs';
import { roundBox, text } from '../minigame/draw.mjs';
import { drawVehicle, vehicleFloor, vehiclePreview } from './art.mjs';
import { tiltPose, rotatePoint } from './load-balance.mjs';
import {
  star,
  shine,
  enamel,
  control,
  gradient,
  ribbon,
  oval,
  shape,
  ink,
  cream,
} from './rescue-ui.mjs';
import {
  PORTS,
  PEARL,
  SET_BONUS,
  RELEASE_Y,
  CEILING,
  boxSize,
  cargoSize,
  cargoName,
  speciesBit,
  freeLift,
  speciesCount,
} from './stack.mjs';

const hot = ['#ffce29', '#64fa48', '#33cfff', '#ff798d', '#cc74ff', '#ffb51d'];
const crops = [
  [
    [29, 33],
    [539, 33],
    [1049, 33],
    [29, 544],
    [539, 544],
    [1049, 544],
  ],
  [
    [29, 25, 454, 462],
    [524, 22, 487, 464],
    [1037, 23, 487, 463],
    [12, 533, 487, 465],
    [524, 533, 487, 465],
    [1037, 527, 487, 472],
  ],
  [
    [28, 31],
    [498, 118, 540, 304],
    [1049, 31],
    [28, 544],
    [539, 544],
    [1044, 536, 469, 458],
  ],
];
const clamp = (x) => Math.max(0, Math.min(1, x));

const rankColors = ['#0c9d7a', '#1779bf', '#a553c1', '#dc5841', '#bd6a0b'];
function rank(c, x, y, level, r) {
  oval(c, x, y + 1, r, r, '#58261e', '#58261e', 2.5);
  oval(c, x, y, r, r, rankColors[level], '#fffae4', 1.45);
  text(c, String(level + 1), x, y + 0.6, r * 1.58, '#fffde7', 'center');
}

function pearl(c, x, y, size) {
  const r = size / 2;
  const glow = c.createRadialGradient(x - r * 0.28, y - r * 0.37, 0, x, y, r);
  ['#ffffff', '#fff6fe', '#a3f5fc', '#64cffa', '#af75ed', '#fa8acd', '#fff1b6'].forEach(
    (color, i) => glow.addColorStop([0, 0.27, 0.48, 0.62, 0.78, 0.91, 1][i], color),
  );
  oval(c, x, y, r, r, glow, ink, 2);
  oval(c, x, y, r - 2, r - 2, null, '#fffbd3', 1.7);
  oval(c, x - r * 0.38, y - r * 0.52, r * 0.22, r * 0.15, '#ffffff');
  shine(c, x, y, r * 0.6, '#ffad21');
  shine(c, x, y, r * 0.43, '#ffffdd');
  shine(c, x + r * 0.55, y - r * 0.58, r * 0.26, '#ffffff');
}

function drawCrate(c, art, level, x, y, size, angle = 0, port = 0, numbered = false) {
  if (level === PEARL) return pearl(c, x, y, size);
  const img = art.stacks[port];
  const [u, v, sw = 458, sh = 447] = crops[port][level];
  const { w: width, h: height } = boxSize(port, level);
  const w = (width * size) / cargoSize(level),
    h = (height * size) / cargoSize(level);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.drawImage(
    img,
    (u * img.width) / 1536,
    (v * img.height) / 1024,
    (sw * img.width) / 1536,
    (sh * img.height) / 1024,
    -w / 2,
    -h / 2,
    w,
    h,
  );
  if (numbered && level < 5) {
    const r = Math.max(7.7, Math.min(10.7, size * 0.215));
    const inset = port === 1 && level === 0 ? 0.31 : 0.4;
    c.translate(w * inset, h * inset);
    c.rotate(-angle);
    rank(c, 0, 0, level, r);
  }
  c.restore();
}
function heart(c, x, y, on) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(0, 9);
  c.bezierCurveTo(-19, -3, -7, -15, 0, -6);
  c.bezierCurveTo(7, -15, 19, -3, 0, 9);
  c.fillStyle = on ? gradient(c, -8, 9, '#ffabaa', '#ff4643', '#d50125') : '#826253';
  c.fill();
  c.lineWidth = 1.6;
  c.strokeStyle = on ? '#83222b' : '#59322a';
  c.stroke();
  if (on) oval(c, -4, -5, 2.4, 1.4, '#fff9d3');
  c.restore();
}
function plate(c, x, y, w, h) {
  roundBox(c, x, y + 4, w, h, 17, '#72361d94');
  roundBox(c, x, y, w, h, 17, gradient(c, y, y + h, '#fffce9', '#ffdf9c'), ink, 2);
  roundBox(c, x + 2, y + 2, w - 4, h - 4, 15, null, '#fffbe2', 1.5);
}
function button(c, run, hit, label, x, y, w, h, action, theme = 'milk', size = 17) {
  const down = run.pressed === label;
  enamel(c, x, y, w, h, theme, down, 16);
  const white = theme === 'sea' || theme === 'coral';
  text(
    c,
    label,
    x + w / 2,
    y + h / 2 + (down ? 3 : 0),
    size,
    white ? cream : ink,
    'center',
    white ? 2 : 0,
    w - 10,
  );
  if (action) hit(label, x, y, w, h + 4, action);
}

export function stackLayout(g, { top, bottom, side = 0 }) {
  const deck = bottom - 169;
  const v = vehiclePreview(g.vehicle);
  const z = Math.min((deck - top - 121) / 361, (351 + Math.min(side * 1.25, 135)) / v.width, 1.53);
  const center = v.center;
  const pose = tiltPose(g.vehicle, g.lean);
  const project = (x, y) => {
    const p = rotatePoint({ x, y: y + 414 }, pose);
    return { x: 180 + (p.x - center) * z, y: deck + (p.y - 414) * z };
  };
  return { z, deck, center, pose, project, worldX: (x) => (x - 180) / z + center };
}

function lifeRing(c, x, y, r) {
  c.save();
  c.translate(x, y);
  oval(c, 0, 0, r * 0.78, r * 0.78, null, ink, r * 0.67);
  oval(c, 0, 0, r * 0.78, r * 0.78, null, '#ff5536', r * 0.47);
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    roundBox(c, -r * 0.23, -r, r * 0.46, r * 0.45, 1, '#fffae6');
  }
  c.restore();
}
const crownX = (i) => 213 + i * 52;
function header(c, art, run, { hit, top, side }) {
  const g = run.game,
    extra = Math.max(0, Math.min(350, side - 25));
  const x = 12 - extra,
    dy = run.pressed === '暂停' ? 3 : 0;
  enamel(c, x, top + 1, 44, 40, 'milk', dy > 0, 17);
  for (const i of [-1, 1]) roundBox(c, x + 19 + i * 5, top + 13 + dy, 6, 16, 2, ink);
  hit('暂停', x, top, 46, 45, run.back);
  const bank = g.canBank && !run.picking;
  const yFare = top + (run.pressed === '收车' ? 3 : 0);
  plate(c, 65, yFare + 2, 187, 39);
  text(c, '¥' + g.score, 104, yFare + 22, 21, '#a74215', 'center', false, 65);
  if (bank) {
    roundBox(c, 140, yFare + 9, 48, 26, 12, g.lost === 2 && !g.ring ? '#b23822' : '#07736d');
    text(c, '收车', 159, yFare + 22, 14, cream, 'center');
    shape(c, [[177, yFare + 19], [180, yFare + 22], [177, yFare + 25]], null, cream, 2);
    hit('收车', 64, top, 130, 48, run.requestBank);
  } else text(c, run.lastHook ? '试算' : '运费', 164, yFare + 22, 14, '#905431', 'center');
  roundBox(c, 194, yFare + 9, 1.4, 26, 0.5, '#ba7c40');
  if (g.endless) {
    text(c, g.moves + ' 手', 222, yFare + 22, 16, ink, 'center', false, 48);
  } else {
    text(c, '剩余', 222, yFare + 14, 11.5, '#905431', 'center');
    text(c, g.remaining + ' 手', 222, yFare + 29, 14, ink, 'center', false, 48);
  }
  const right = 305 + extra;
  const desperate = g.lost === 2 && !g.ring;
  roundBox(c, right - 43, top + 4, 86, 36, 18, desperate ? '#981f27ea' : '#522328ce',
    '#ffc777', desperate ? 2.6 + 0.7 * Math.sin(run.time * 5) : 1.8);
  for (let i = 0; i < 3; i++)
    heart(c, right - (g.ring ? 29 : 25) + (g.ring ? 19 : 25) * i, top + 22, i < 3 - g.lost);
  if (g.ring) lifeRing(c, right + 28, top + 22, 10);
  const y = top + 79;
  roundBox(c, 11, y - 23, 338, 46, 19, '#482932e8', '#ffcf6c', 2);
  if (!run.lastHook) {
    const down = run.pressed === '海岛图鉴' ? 2 : 0;
    text(c, PORTS[g.port].name, 48, y + down, 16, '#fff2b9', 'center');
    roundBox(c, 96, y - 12, 1.3, 24, 0.65, '#ffcf6c80');
    shape(
      c,
      [
        [74, y - 3 + down],
        [78, y + 1 + down],
        [82, y - 3 + down],
      ],
      null,
      cream,
      2.5,
    );
    if (g.ready) hit('海岛图鉴', 11, y - 24, 338, 48, run.routes);
    const celebrating = run.effects.some((e) => e.complete && run.time - e.start < 0.94);
    let title = g.sets ? '三冠 × ' + g.sets : '本车动物';
    let target = speciesCount(g.seen) + ' / 18';
    const prev = run.previous;
    if (prev?.lost && g.moves <= prev.moves) {
      title = '上次翻车';
      target = '第 ' + prev.moves + ' 手';
    } else if (prev) {
      title = prev.lost ? '已过上次难关' : '上次到手';
      target = '¥' + prev.earnings;
    } else if (g.dynamic && !g.shipped) {
      title = '5 号再合';
      target = '出皇冠';
    }
    text(c, title, 144, y - 9, 11.5, '#ffd680', 'center', false, 78);
    text(c, target, 144, y + 8, 16, cream, 'center', false, 80);
    for (let i = 0; i < PORTS.length; i++) {
      const cx = crownX(i),
        won = celebrating || g.crowns.includes(i);
      oval(c, cx, y, 19, 19, won ? '#ffcf49' : '#714536', won ? '#fff0a8' : '#b17d58', 1.5);
      c.save();
      if (!won) c.globalAlpha = 0.62;
      drawCrate(c, art, 5, cx, y - 1, won ? 34 : 29, 0, i);
      c.restore();
      star(c, art, cx + 12.5, y + 12, 8.1, won);
      if (won) shine(c, cx - 12, y - 12, 4 + Math.sin(run.time * 4 + i) * 2);
    }
    return;
  } else text(c, '最后一钩', 54, y, 14, cream, 'center');
  for (let i = 0; i < 6; i++) {
    const next = i === g.highest + 1;
    const cx = 117 + i * 41.5;
    c.save();
    if (next) {
      oval(c, cx, y, 19, 19, '#ffdf46', '#76301c', 2);
      shine(c, cx + 19, y - 15, 5 + Math.sin(run.time * 4) * 2);
    } else if (i > g.highest) c.globalAlpha = 0.64;
    drawCrate(c, art, i, cx, y, next ? 34 : 28, 0, g.port);
    c.restore();
    if (i < 5)
      shape(
        c,
        [
          [cx + 18, y - 3],
          [cx + 21, y],
          [cx + 18, y + 3],
        ],
        null,
        '#ffe8a1',
        2,
      );
    if (i >= 3) star(c, art, cx + 12, y + 14, 7.5, i <= g.highest);
  }
}
function rope(c, x, top, y, w) {
  const h = y - w / 2;
  if (h < top + 8) return;
  for (const k of [-5, 5]) {
    shape(
      c,
      [
        [x + k, top],
        [x + k, h - 6],
      ],
      null,
      '#633421',
      3.4,
    );
    shape(
      c,
      [
        [x + k - 0.5, top],
        [x + k - 0.5, h - 6],
      ],
      null,
      '#ffca6b',
      1.2,
    );
  }
  roundBox(
    c,
    x - 18,
    h - 12,
    36,
    14,
    5,
    gradient(c, h - 12, h + 2, '#fff99c', '#ffbc29', '#b3570c'),
    ink,
    2,
  );
  for (const k of [-9, 0, 9])
    shape(
      c,
      [
        [x + k + 2, h - 9],
        [x + k - 2, h - 1],
      ],
      null,
      '#58281c',
      3.7,
    );
}
// The badge pair describes the first contact, not a promise about later rolls.
function contactGuide(c, art, p, x, y, z) {
  if (!p.target) return;
  const width = p.result ? 114 : 108;
  const gap = p.w * z / 2 + 9;
  const left = x > 180 ? x - gap - width : x + gap;
  const { result } = p;
  roundBox(c, left, y - 18, width, 36, 16, result ? '#074c43f2' : '#443041e8',
    result ? '#fff19b' : '#ffd8a0', 1.6);
  const badge = (level, dx) => {
    if (level === PEARL) pearl(c, left + dx, y, 19);
    else rank(c, left + dx, y, level, 9.2);
  };
  badge(p.level, 15);
  text(c, '碰', left + 34, y, 13, cream, 'center');
  badge(p.target.level, 53);
  if (result) {
    shape(c, [[left + 68, y - 4], [left + 72, y], [left + 68, y + 4]], null, '#ffed97', 2.3);
    drawCrate(c, art, result.level, left + 91, y - 1, 26, 0, result.port);
    if (result.level < 5) rank(c, left + 102, y + 7, result.level, 8);
  } else {
    text(c, '叠放', left + 85, y, 14, cream, 'center');
  }
}

function spreader(c, x, rail, y, cargo, z, center) {
  const bar = Math.max(rail + 12, y - Math.max(...cargo.map(p => p.h)) * z / 2 - 13);
  const ends = cargo.map(p => 180 + (p.x - center) * z);
  for (const [i, anchor] of ends.entries()) {
    const bottom = y - cargo[i].h * z / 2 + 2;
    for (const [color, width] of [[ink, 5], ['#ffdd78', 2.2]]) {
      shape(c, [[x, rail + 6], [anchor, bar], [anchor, bottom]], null, color, width);
    }
    roundBox(c, anchor - 11, bottom - 8, 22, 9, 3, '#ffb532', ink, 1.5);
  }
  roundBox(c, ends[0] - 6, bar - 4, ends[1] - ends[0] + 12, 8, 4,
    gradient(c, bar - 4, bar + 4, '#fff5ad', '#f99d22', '#b25918'), ink, 1.4);
  for (const anchor of ends) oval(c, anchor, bar, 3, 3, '#fffcbd', ink, 1.4);
}

function drawTurn(c, run, base) {
  const g = run.game;
  const { bias, height } = g.balance;
  const approach = g.ready && !g.held && g.bendIn === 1;
  const severity = Math.abs(bias);
  if (!approach && !g.bump && severity < .29) return;
  const dir = g.drift || (approach ? g.direction : Math.sign(bias));
  const loaded = (height > 75 || bias * dir > .29) && !g.sheltered;
  const width = Math.min(70, base * .62);
  const pulse = Math.sin(run.time * 7);
  c.save();
  c.translate(180, 0);
  c.scale(dir, 1);
  const hue = loaded ? '#ff5629' : '#ffdc4c';
  roundBox(c,base-width,0,width,6,3,ink);
  roundBox(c,base-width+1,1,width-2,4,2,hue);
  if (approach || g.bump) {
    const shift = (run.time * (g.bump ? 110 : 34)) % 12;
    for (let i=0; i<4; i++) {
      const x = base - width + i * 12 + shift;
      c.globalAlpha = Math.min(1, (x - base + width) / 8);
      const chevron = [[x, 7],[x+5, 12],[x, 17]];
      shape(c, chevron, null, ink, 5);
      shape(c, chevron, null, hue, 2.8);
    }
  }
  if (loaded) shine(c,base-3,2,7+3*pulse,'#fff5bd');
  c.restore();
}

function scene(c, art, run, layout, viewport) {
  const g = run.game,
    { deck, z, center, pose, project } = layout;
  const ready = g.ready && !run.picking && !run.dispatch,
    p = ready ? g.preview() : null;
  const top = viewport.top;
  const x = 180 + (g.aimX - center) * z;
  const y = deck + RELEASE_Y * z;
  const parts = !p ? [] : p.partner ? [p, p.partner] : [p];
  const charged = !g.held && (g.streak % 3 === 2 ||
    (g.dynamic && p?.match && p.partner?.match));
  const floor = deck + vehicleFloor(g.vehicle) * z;
  const span = vehiclePreview(g.vehicle).width * z;
  const base = g.vehicle.deckWidth / 2;
  const left = 180 + (180 - base - center) * z;
  const right = left + base * 2 * z;
  const limit = deck + CEILING * z;
  const tooHigh = parts.some(a => !a.match && a.y - a.h / 2 < CEILING);
  const danger =
    tooHigh || g.boxes.some((b) => b.body.bounds.min.y < CEILING + 40 && b.body.speed < 0.6);
  if (danger && !run.dispatch) {
    for (let a = left - 12; a < right + 12; a += 13)
      shape(
        c,
        [
          [a, limit],
          [a + 6, limit],
        ],
        null,
        '#f8422a',
        2.5,
      );
    text(c, '限高', left + 4, limit - 10, 12, '#fff5cf', 'center', 3);
  }
  if (ready) {
    const rail = top + 111;
    roundBox(
      c,
      left - 14,
      rail,
      right - left + 28,
      6,
      3,
      gradient(c, rail, rail + 6, '#ffdea3', '#c67023'),
      ink,
      1.4,
    );
    if (p.partner) spreader(c, x, rail, y, parts, z, center);
    else rope(c, x, rail + 4, y, p.h * z);
    roundBox(c, x - 13, rail - 2, 26, 11, 4, '#e49034', ink, 1.7);
    for (const sign of [-1, 1]) oval(c, x + sign * 7, rail + 3, 2.7, 2.7, '#fff2a2', ink, 1);
    for (const part of parts) {
      const cx = 180 + (part.x - center) * z;
      if (charged && part.match) {
        const r = Math.max(part.w, part.h) * z * 0.66;
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3 + run.time * 2;
          shine(c, cx + r * Math.cos(a), y + r * Math.sin(a), 6 + 2 * Math.sin(a * 3), '#fff48b');
        }
      }
      drawCrate(c, art, part.level, cx, y, cargoSize(part.level) * z,
        g.vertical ? Math.PI / 2 : 0, part.port, !run.lastHook);
    }
    if (!run.lastHook && !p.partner) contactGuide(c, art, p, x, Math.max(y, rail + 29), z);
  }
  for (let i = 0; i < 5; i++)
    oval(c, 180, floor + 1, span * (0.49 - i * 0.037), z * (10 - i * 1.45), '#39202a1c');
  c.save();
  c.translate(180, deck);
  c.scale(z, z);
  c.translate(pose.x - center, pose.y - 414);
  c.rotate(pose.angle);
  c.translate(-pose.x, -pose.y);
  drawVehicle(c, g.vehicle, undefined, pose);
  c.translate(0, 414);
  if (g.dynamic && !run.dispatch && !run.receipt) drawTurn(c, run, base);
  const glimmer = (run.time % 5.2) / 1.65;
  if (glimmer < 1) {
    const x = 180 + (glimmer - 0.5) * (g.vehicle.deckWidth - 16);
    shine(c, x, 3, 5.4 * Math.sin(Math.PI * glimmer));
    shine(c, x - 8, 4, 2 * Math.sin(Math.PI * glimmer), '#fff1ad');
  }
  if (g.vehicle.id === 'trolley') {
    const h = g.vehicle.railHeight,
      d = g.vehicle.railWidth;
    for (const k of [-1, 1]) {
      const sx = 180 + k * (base - d / 2);
      roundBox(
        c,
        sx - d / 2,
        -h,
        d,
        h + 1,
        2,
        gradient(c, -h, 1, '#fff6af', '#ffbc16', '#bd4b04'),
        ink,
        1.5,
      );
      oval(c, sx, -4, 1.8, 1.8, '#e1f5ff', ink, 0.8);
    }
  }
  for (const p of parts) {
    if (!Number.isFinite(p.y)) continue;
    const gold = p.match && charged;
    const first = p.y - p.h / 2;
    const stride = gold ? 17 : 13;
    const drift = gold ? (run.time * 62) % stride : 0;
    for (let i = RELEASE_Y + p.h / 2 + 10 + drift; i < first - 4; i += stride) {
      if (gold) {
        shape(c, [[p.x - 4, i - 2], [p.x, i + 1], [p.x + 4, i - 2]], null, '#8a360e', 5);
        shape(c, [[p.x - 4, i - 2], [p.x, i + 1], [p.x + 4, i - 2]], null, '#fff06c', 3);
      } else {
        oval(c, p.x, i, 2.6, 2.6, p.match ? '#9cff70' : '#fff9cd', '#683926', 1.1);
      }
    }
    c.save();
    c.globalAlpha = run.aiming ? 0.61 : 0.3;
    drawCrate(c, art, p.level, p.x, p.y, cargoSize(p.level), g.vertical ? Math.PI / 2 : 0, p.port);
    c.restore();
    roundBox(
      c,
      p.x - p.w / 2,
      p.y - p.h / 2,
      p.w,
      p.h,
      p.round ? p.w * 0.5 : 7,
      null,
      gold ? '#ffec5f' : p.match ? '#ceff74' : first < CEILING ? '#ff5441' : '#fff2c0',
      2,
    );
  }
  for (const b of g.boxes) {
    const { position: q, angle } = b.body;
    if (b === g.held) {
      // Leave a visible outline of the support that will be removed on release.
      c.save();
      c.translate(q.x, q.y);
      c.rotate(angle);
      roundBox(c, -b.w / 2, -b.h / 2, b.w, b.h, b.round ? b.w / 2 : 7, '#60dafa44', '#bcfaff', 1.5);
      c.globalAlpha = 0.28;
      drawCrate(c, art, b.level, 0, 0, b.size, 0, b.port);
      c.restore();
      continue;
    }
    const opening = g.dynamic && ready && !g.held && !g.moves && !run.aiming && !g.score &&
      b.level === g.current && g.preview(q.x).target === b;
    const lit = opening || (run.picking && g.canLift(b)) || parts.some(a => a.match && a.target === b);
    const pulse = Math.sin(run.time * 6);
    if (lit) {
      c.save();
      c.translate(q.x, q.y);
      c.rotate(angle);
      const rx = b.w / 2 + 2 + pulse,
        ry = b.h / 2 + 2 + pulse;
      roundBox(
        c,
        -rx,
        -ry,
        rx * 2,
        ry * 2,
        b.round ? rx : 9,
        '#fcffb480',
        run.picking || charged ? '#ffdf3d' : '#d6ff53',
        3,
      );
      c.restore();
    }
    drawCrate(c, art, b.level, q.x, q.y, b.size, angle, b.port, !run.lastHook && !run.dispatch);
    if (run.picking && freeLift(b))
      text(c, '免费', q.x, q.y + b.h * 0.34, 13, '#fff085', 'center', 3);
    if (lit) shine(c, q.x + b.size * 0.4, q.y - b.size * 0.4, 5 + 2 * pulse);
  }
  if (g.held && run.fallPaths?.length) {
    for (const { box, x, y } of run.fallPaths) {
      const q = box.body.position;
      const theta = Math.atan2(y - q.y, x - q.x);
      c.save();
      c.translate(q.x, q.y);
      c.rotate(theta);
      const offset = Math.min(box.w, box.h) * 0.49 + Math.sin(6 * run.time) * 2;
      for (const n of [0, 8]) {
        const a = offset + n;
        const points = [[a,-7],[a+4,0],[a,7]];
        shape(c, points, null, ink, 6);
        shape(c, points, null, '#83ffff', 3);
      }
      c.restore();
    }
  }
  c.restore();
  if (run.dispatch) return;
  effects(c, art, run, layout, top);
  if (run.picking) {
    g.boxes.forEach((b, i) => {
      if (!g.canLift(b)) return;
      const a = project(b.body.position.x, b.body.position.y);
      const w = b.w * z,
        h = b.h * z;
      viewport.hit(
        '吊起' + cargoName(b) + ' ' + (i + 1),
        a.x - w / 2,
        a.y - h / 2,
        w,
        h,
        () => run.pick(b),
        b.body.angle + pose.angle,
      );
    });
  }
  if (ready)
    viewport.hit(
      '投放货箱',
      -viewport.side,
      top + 104,
      360 + viewport.side * 2,
      Math.min(deck + 52 * z, viewport.bottom - 116) - top - 104,
      () => run.drop(),
    );
  return { tooHigh, preview: p };
}

function coinBurst(c, x, y, top, dt, z) {
  // A fan of coins curls into the fare counter as the new box settles.
  for (let i = -3; i <= 3; i++) {
    const t = clamp((dt - Math.abs(i) * 0.014) / 0.33);
    if (t <= 0 || t >= 1) continue;
    const arc = Math.sin(Math.PI * t);
    const cx = x + (104 - x) * t * t + i * 27 * arc * Math.min(1, z);
    const cy = y + (top + 22 - y) * t * t - (96 - Math.abs(i) * 16) * arc * z;
    const r = 10 * Math.min(1, arc * 3);
    c.save();
    c.translate(cx, cy);
    c.rotate(i * 0.19 - t);
    c.scale(0.4 + 0.6 * Math.abs(Math.cos(t * 8 + i)), 1);
    oval(c, 0, 0, r, r, '#ffb21b', '#a34a12', 1.6);
    oval(c, 0, 0, r * 0.78, r * 0.78, null, '#fff7a9', 1.4);
    text(c, '¥', 0, 0, r * 1.3, '#903811', 'center');
    shine(c, -r * 0.55, -r * 0.7, r * 0.72);
    c.restore();
  }
}

// Each collision leaves a short-lived link to the next. All the positions
// are collision points or real boxes; no extra matches are simulated here.
function link(c, from, to, t, color) {
  c.save();
  c.globalAlpha *= 1 - t;
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const f = i / 10;
    pts.push([from.x + (to.x - from.x) * f,
      from.y + (to.y - from.y) * f - Math.sin(f * Math.PI) * 22]);
  }
  shape(c, pts, null, color, 9 * (1 - t) + 1);
  shape(c, pts, null, '#fffbe5', 3 * (1 - t) + 1);
  shine(c, ...pts[Math.floor(10 * t)], 13, '#fff5a6');
  c.restore();
}

function cascadeBadge(c, art, e, comeback, dt) {
  const n = e.chain;
  const flare = Math.sin(Math.PI * clamp(dt / 0.22));
  const milestone = comeback ? '翻盘' : e.complete ? '三冠' : '';
  const title = milestone && n < 2 ? milestone : n + ' 连' + milestone;
  const wide = milestone && n >= 2;
  const w = wide ? 113 : 85 + Math.min(n, 5) * 2;
  const colors = comeback ? ['#ff987c', '#e4324d', '#aa1231'] : ['#ffb93f', '#f26315', '#b02c10'];
  c.rotate(-0.045);
  c.scale(1 + flare * 0.12, 1 + flare * 0.12);
  for (const d of [-1, 1]) {
    c.save();
    c.scale(d, 1);
    const h = 16 + 6 * flare;
    shape(c, [[w-12,-9],[w+22,-h],[w+14,1],[w+24,h-2],[w-14,13]],
      colors[2], ink, 2);
    shape(c, [[w+2,-4],[w+16,-h+5],[w+7,1]], '#ffd564');
    c.restore();
  }
  roundBox(c, -w, -19, w * 2, 41, 13, ink, ink, 3);
  roundBox(c, -w, -20, w * 2, 38, 12, gradient(c,-20,18,...colors), '#ffe279', 2.4);
  text(c, title, wide ? -48 : -w * 0.54, -2, wide ? 23 : 26, '#fffab8', 'center', 3.8, wide ? 110 : 72);
  text(c, '+¥' + e.total, wide ? 58 : w * 0.4, 0, 22, '#fff', 'center', 3.4, wide ? 94 : 90);
  if (comeback) {
    heart(c, -w, -15, true);
  } else star(c, art, -w, -15, 13, true, -0.25 + flare * 0.4);
  shine(c, w - 4, -15, 9 + 4 * flare);
}

function effects(c, art, run, layout, top) {
  const latest =
    run.aiming || run.picking || run.game.held
      ? null
      : run.effects.filter((f) => ['merge', 'lost', 'save'].includes(f.type)).at(-1);
  // Let a big payout finish its beat when a ring catches a falling box.
  const lastMerge = latest?.type === 'save' && run.effects.filter(e => e.type === 'merge').at(-1);
  const protectedWin = lastMerge && (lastMerge.chain >= 3 || lastMerge.complete || lastMerge.comeback)
    && run.time - lastMerge.start < 0.51 ? lastMerge : null;
  // Keep captions clear of the pile without jumping when the hook returns.
  const clearance = layout.deck + Math.min(-144, ...run.game.boxes
    .filter(b => b.body.position.y > CEILING)
    .map(b => b.body.bounds.min.y - 35)) * layout.z;
  let previous, comeback = false;
  for (const e of run.effects) {
    const dt = run.time - e.start;
    if (e.type === 'bend' || e.type === 'departing') continue;
    const { x, y } = layout.project(e.x, e.y);
    const z = layout.z;
    c.save();
    const merge = e.type === 'merge';
    if (merge) {
      if (e.pull && dt < 0.18)
        link(c, layout.project(e.pull.x, e.pull.y), {x,y}, dt / 0.18, '#31eafa');
      if (previous && e.chain > 1 && dt < 0.24)
        link(c, previous, {x,y}, dt / 0.24, '#ffa11f');
      previous = {x,y};
      comeback ||= e.comeback;
    }
    if (merge && e.chain === (e.boosted ? 1 : 3) && dt < 0.38 && !run.aiming) {
      c.save();
      if (run.game.ready) c.globalAlpha = 0.28;
      coinBurst(c, x, y, top, dt, z);
      c.restore();
    }
    if (merge && dt < 0.085) {
      const t = dt / 0.085;
      c.globalAlpha = 1 - t;
      for (const source of e.from) {
        const a = layout.project(source.x, source.y);
        drawCrate(
          c,
          art,
          source.level,
          a.x + (x - a.x) * t,
          a.y + (y - a.y) * t,
          cargoSize(source.level) * z * (1 - t * 0.5),
          source.angle,
          source.port,
        );
      }
    }
    if (dt < 0.48 && (merge || e.type === 'impact')) {
      const t = dt / 0.48;
      c.globalAlpha = (1 - t) ** 2;
      if (merge && (e.chain > 1 || e.boosted || e.ship)) {
        c.save();
        c.translate(x, y);
        c.scale(z, z);
        for (let i = 0; i < 12; i++) {
          c.rotate(Math.PI / 6);
          const r = 28 + t * 76;
          shape(c, [[r, -5], [r + (i % 2 ? 38 : 58) * (1 - t), 0], [r, 5]],
            i % 2 ? '#ffad23' : '#fff9bd');
        }
        c.restore();
      }
      if (merge) oval(c, x, y, (34 + t * 47) * z, (34 + t * 47) * z, null, '#fff6a5', 5 * (1 - t));
      for (let i = 0; i < (merge ? 16 : 6); i++) {
        const a = i * 2.4,
          r = (merge ? 28 : 12) + t * (55 + (i % 3) * 15);
        const u = x + Math.cos(a) * r * z,
          v = y + (Math.sin(a) * r + 90 * t * t - 14 * t) * z;
        if (merge && i % 4 === 0) star(c, art, u, v, 7 * (1 - t), true, a + t * 5);
        else shine(c, u, v, 8 * (1 - t), i % 2 ? '#fff6b8' : hot[e.level ?? 0]);
      }
    }
    if (e === latest && e.type === 'save' && !protectedWin) {
      const px = Math.max(80, Math.min(280, x)),
        py = Math.max(layout.deck - 234 * z, Math.min(clearance, layout.deck - 96 - dt * 35));
      c.globalAlpha = clamp((1.03 - dt) * 4);
      lifeRing(c, px - 61, py, 14);
      text(c, '保住一颗心', px + 12, py, 19, '#ffeb80', 'center', 4);
    }
    if (e === protectedWin || (e === latest && (merge || e.type === 'lost'))) {
      const big = merge && (e.boosted || e.chain > 1 || e.ship);
      c.globalAlpha = clamp(((big || !merge ? 0.64 : 0.36) - dt) * 6);
      const margin = big ? 132 : 97;
      const px = Math.max(margin, Math.min(360 - margin, x));
      const ty = Math.max(
        layout.deck - 242 * z,
        Math.min(clearance, y - 61 * z) - dt * 54,
      );
      if (merge && (e.chain >= 3 || comeback || e.complete)) {
        const bannerY = Math.max(top + 149, Math.min(ty - 18, layout.deck - 182 * z));
        const hookY = layout.deck + RELEASE_Y * z;
        if (!run.game.ready || bannerY > hookY + 86) {
          c.translate(180, bannerY);
          cascadeBadge(c, art, e, comeback, dt);
          if (protectedWin) lifeRing(c, 98, -15, 16);
        }
        c.restore();
        continue;
      }
      const label = e.chain > 1 ? e.chain + ' 连' : e.ship ? (e.heal ? '装船 +1心' : '装船') :
        e.boosted ? '连中 ×2' : e.grab ? '吞箱' : e.double ? '同款 ×2' : '';
      const line = merge
        ? (label ? label + '  ' : '') + '+¥' + e.total
        : (e.count > 1 ? '掉箱' : e.reason === 'height' ? '超高' : '掉箱') + ' −' + e.count;
      const rise = merge ? Math.sin(clamp(dt / 0.19) * Math.PI) * (big ? 0.17 : 0.10) : 0;
      c.translate(px, ty);
      c.scale(1 + rise, 1 + rise);
      if (big) {
        c.rotate(-0.06);
        text(c, line, 0, 2, 25, '#cd5310', 'center', 6, 170);
      }
      text(c, line, 0, 0, big ? 25 : 20, big ? '#fff378' : merge ? '#fff3ac' : '#ff8467',
        'center', big ? 4 : 3.5, 170);
    }
    c.restore();
  }
}

function footer(c, art, run, { bottom, hit }, { tooHigh, preview }) {
  const g = run.game, y = bottom - 68;
  const wholeHook = !!(g.cargo?.partner || g.next?.partner);
  const swapLabel = wholeHook ? '调换整钩' : '调换下一箱';
  const down = run.pressed === swapLabel;
  const action = run.picking || g.held;
  const turn = g.canRotate && !run.picking;
  const undo = g.canUndo && !action;
  const cy = y - 24;
  const pair = !!preview?.partner;
  const warning = g.ready && !action && (tooHigh || (g.lost === 2 && !g.ring) || g.bendIn === 1);
  const hotHand = g.streak % 3 === 2;
  let tip = '';
  if (run.liftBlocked) tip = '移箱用完，二连可补';
  else if (run.picking) tip = g.lifts ? '选一箱，拖到新位置' : '拖动火烈鸟';
  else if (g.held) tip = run.returningLift ? '松手取消移箱'
    : run.fallPaths?.length ? '上层会滑落'
    : run.aiming ? '松手放下' : '点新落点' + (freeLift(g.held) ? ' · 免费' : '');
  else if (g.bump) tip = g.sheltered ? '海豹护航' : g.drift > 0 ? '向右甩 →' : '← 向左甩';
  else if (g.ready) {
    if (tooHigh) tip = '超高 −1 心';
    else if (g.bendIn === 1) tip = g.direction > 0 ? '过弯会向右甩 →' : '← 过弯会向左甩';
    else if (g.endless && g.lost === 2 && !g.ring) tip = '一手三连回一心';
    else if (g.lost === 2 && !g.ring) tip = '掉箱运费减半';
    else if (pair) tip = preview.match && preview.partner.match ? '两边都能合' : '双箱可左右换位';
    else if (run.lastHook) tip = '合出皇冠小橘';
    else if (g.dynamic && !g.moves) tip = '点同号箱，碰到就合';
    else if (g.dynamic && g.current === PEARL) tip = '珍珠让动物升一级';
    else if (g.dynamic && preview?.result?.grab) tip = '章鱼吞 3 号';
    else if (g.dynamic && g.moves < 5 && g.lifts) tip = '横拖车上的箱子移位';
    else if (g.dynamic && Math.abs(g.balance.bias) > .3) tip = g.balance.bias < 0 ? '← 左边偏重' : '右边偏重 →';
    else if (g.dynamic && g.chain >= 2 && run.time - run.readyAt < 2) tip = g.chain + ' 连 · ' + (g.ring ? '救生圈护航' : '可再移箱');
    else if (g.dynamic && run.nextUnlock?.vehicle && g.score >= run.nextUnlock.remaining)
      tip = '收车解锁' + run.nextUnlock.vehicle.name;
    else if (!g.moves) tip = run.leg > 1 ? '第 ' + run.leg + ' 港 · 移箱 +1' : '对准同号，松手合成';
    else if (g.current === PEARL) tip = '珍珠 · 万能升级';
    else if (preview?.result?.grab) tip = '章鱼吞 3 号';
    else if (!g.endless && g.moves === 1) tip = '集齐三冠或撑过 30 手';
  }
  // Leave the deck clear between actions. Only risks and short, contextual
  // cues need a caption. The utility targets stay in the same place.
  if (tip) {
    const showStreak = g.streak > 0 && !action;
    const w = Math.min(174, 26 + tip.length * 14 + (showStreak ? 55 : 0));
    roundBox(c, 180 - w / 2, cy - 14, w, 28, 14,
      action ? '#075e5af5' : warning ? '#942f1df5' : '#442129e8', '#ffdd93', 1.4);
    if (showStreak) {
      for (let i = 0; i < 3; i++)
        star(c, art, 196 - w / 2 + i * 17, cy, 8, i <= (g.streak - 1) % 3);
    }
    text(c, tip, showStreak ? 207 : 180, cy, 14, cream, 'center', false, w - (showStreak ? 64 : 14));
  } else if (g.ready && g.streak) {
    const steps = (g.streak - 1) % 3 + 1;
    const active = hotHand || steps === 3;
    roundBox(c, 97, cy - 14, 166, 28, 14, active ? '#8a310ff5' : '#442129e8',
      active ? '#ffed73' : '#ffdd93', 1.4);
    for (let i = 0; i < 3; i++)
      star(c, art, 113 + i * 18, cy, 8.6, i < steps);
    text(c, hotHand ? '再合一次 ×2' : steps === 3 ? '已获双倍' : '三手连中 ×2',
      211, cy, 14, active ? '#fff48b' : cream, 'center', false, 94);
  }
  function shortcut(x, rotate) {
    const label = rotate ? (pair ? '左右换位' : '旋转海獭箱') : '撤回';
    const sy = cy + (run.pressed === label ? 2 : 0);
    roundBox(c, x + 1, sy - 14, 74, 28, 14, '#442129ed', '#ffdd93', 1.4);
    const color = rotate ? '#99fff1' : '#ffe881';
    const iconX = x + (rotate ? 20 : 17);
    if (pair && rotate) {
      for (const d of [-1, 1])
        shape(c, [[iconX - d * 8, sy - 3 * d], [iconX + d * 7, sy - d * 3],
          [iconX + d * 3, sy - d * 7]], null, color, 2);
    } else {
      c.beginPath();
      c.arc(iconX, sy + 1, 6.5, rotate ? 0.15 * Math.PI : 0.32 * Math.PI, (rotate ? 1.9 : -0.93) * Math.PI, !rotate);
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.stroke();
      const dx = rotate ? 1 : -1;
      shape(c, [[iconX + dx, sy - 1], [iconX + dx * 7, sy - 1], [iconX + dx * 7, sy - 7]], color, color, 1.1);
    }
    text(c, rotate ? (pair ? '换位' : '旋转') : '撤回', x + (rotate ? 51 : 47), sy, 15, color, 'center');
    hit(label, x, y - 48, 76, 46, rotate ? run.rotate : run.undo);
  }
  if (turn) shortcut(12, true);
  if (undo) shortcut(272, false);
  if (action) {
    button(c, run, hit, '取消移箱', 98, y, 164, 49, run.crane, 'milk', 18);
    return;
  }
  const swap = g.canSwap;
  // The queue advances on release. Keep showing the actual next hook until
  // the load settles, rather than briefly skipping a box in the preview.
  const next = g.busy ? g.cargo : g.next;
  const swapY = y + 25 + (down ? 3 : 0);
  const blue = swap || g.busy;
  enamel(c, 12, y, 162, 49, blue ? 'sea' : 'milk', down, 18);
  if (next?.partner) {
    for (const [i, a] of [next, next.partner].entries()) {
      const size = a.port === 2 && a.level === 1 ? 25 : 30;
      drawCrate(c, art, a.level, 36 + i * 35, swapY, size, 0, a.port, true);
    }
  } else if (next != null)
    drawCrate(c, art, next.level, 47, swapY, 38, 0, next.port, !run.lastHook);
  const swapText = swap ? (wholeHook ? '换整钩' : '换一箱') : (next?.partner ? '下一钩' : '下一箱');
  text(c, next == null ? '最后一箱' : swapText,
    next == null ? 93 : next.partner ? 131 : 118, swapY, 18, blue ? cream : ink, 'center', blue ? 2 : 0);
  if (swap) hit(swapLabel, 12, y, 162, 54, run.swap);
  const canLift = g.boxes.some(g.canLift);
  const free = g.boxes.some(freeLift) && !g.lifts;
  const available = canLift || (g.busy && (g.lifts || free));
  const key = free ? '免费移箱' : '移箱 ×' + g.lifts;
  const held = run.pressed === key;
  const mid = y + 25 + (held ? 3 : 0);
  enamel(c, 186, y, 162, 49, available ? 'gold' : 'stone', held, 18);
  text(c, '移箱', 231, mid, 19, ink, 'center');
  roundBox(c, 262, mid - 12, 72, 24, 12, available ? '#8e420d' : '#6a4e40');
  text(c, free ? '火烈鸟免费' : g.lifts ? '× ' + g.lifts : '二连补充',
    298, mid, free ? 12 : 13, cream, 'center');
  if (canLift) hit(key, 186, y, 162, 54, run.crane);
}

function routes(c, art, run, mid, hit) {
  const t = mid - 238;
  const found = run.chart.seen.reduce((sum, value) => sum + value, 0);
  enamel(c, 13, t, 334, 490, 'milk', false, 26);
  ribbon(
    c,
    art,
    found === 18 ? '海岛收藏家' : '海岛图鉴',
    t + 1,
    203,
    found === 18 ? 'coral' : 'sea',
  );
  text(
    c,
    '已发现 ' +
      found +
      ' / 18   ·   ' +
      (run.game.endless ? '同号相碰升一级' : '最长连航 ' + run.chart.best + ' 港'),
    180,
    t + 43,
    15,
    ink,
    'center',
  );
  PORTS.forEach((port, i) => {
    const current = run.game.port === i;
    const label = current ? '继续' + port.name : '前往' + port.name;
    const y = t + 63 + i * 111 + (run.pressed === label ? 3 : 0);
    roundBox(c, 26, y + 3, 308, 102, 15, current ? '#10705c' : '#be8448');
    roundBox(
      c,
      26,
      y,
      308,
      102,
      15,
      current ? '#d8fbeb' : '#fff7dc',
      current ? '#158b82' : '#ca9452',
      1.8,
    );
    text(c, port.name, 40, y + 19, 17, current ? '#075a51' : ink, 'left');
    if (run.chart.seen[i] === 6) {
      star(c, art, 111, y + 18, 9, true);
      text(c, '已集齐', 125, y + 19, 12, '#ae4c10', 'left');
    }
    text(c, '④ ' + port.tip, 40, y + 40, 13, ink, 'left', false, 210);
    roundBox(
      c,
      253,
      y + 9,
      71,
      29,
      13,
      current ? '#118477' : '#ffcc58',
      current ? '#076454' : '#c67029',
      1.3,
    );
    text(c, current ? '继续' : '换港', 286, y + 24, 14, current ? cream : ink, 'center');
    shape(
      c,
      [
        [307, y + 20],
        [311, y + 24],
        [307, y + 28],
      ],
      null,
      current ? cream : ink,
      2,
    );
    for (let level = 0; level < 6; level++) {
      const x = 61 + level * 47.5;
      const bit = speciesBit(i, level);
      const seen = run.chart.discovered & bit;
      if (run.game.seen & bit) roundBox(c, x - 22, y + 52, 44, 44, 10, '#ffe36b', '#e59216', 1.5);
      c.save();
      if (!seen) c.globalAlpha = 0.36;
      drawCrate(c, art, level, x, y + 74, 37, 0, i, true);
      c.restore();
      if (level === 5) star(c, art, x + 13, y + 88, 8, !!seen);
    }
    hit(label, 26, y, 308, 105, () => run.choosePort(i));
  });
  text(
    c,
    '三港混装 · 金框标记本车见过的 ' + speciesCount(run.game.seen) + ' 种动物',
    180,
    t + 406,
    13,
    ink,
    'center',
    false,
    300,
  );
  button(c, run, hit, '继续搬运', 61, t + 424, 238, 45, run.back, 'gold', 19);
}
function loadHeight(g) {
  return vehicleFloor(g.vehicle) - Math.min(-60, ...g.boxes.map(b => b.body.bounds.min.y));
}

function dispatchHint(run) {
  const { game: g, lastHook, dispatch, receipt } = run;
  if (lastHook) return '本次为练习，运费不计入生涯';
  if (receipt) return '已发车';
  if (!g.endless) return '现在发车，本次连航结束';
  if (g.lost === 2 && !g.ring) return '只剩一颗心，再掉一箱运费减半';
  const goal = dispatch.goal;
  if (goal?.vehicle && g.score >= goal.remaining)
    return '现在发车就能解锁' + goal.vehicle.name + '！';
  return '发车收全额';
}

function drawDispatch(c, art, run, layout, viewport) {
  const { top, bottom, side, hit } = viewport;
  const { game: g, dispatch: cart, receipt } = run;
  const age = run.time - cart.at;
  const elapsed = receipt ? run.time - receipt.at : 0;
  const enter = 1 - (1 - clamp(age / 0.24)) ** 3;
  const roll = clamp(elapsed / 0.42);
  const reveal = clamp((elapsed - 0.4) / 0.15);
  const pull = cart.progress;
  const ready = pull >= 1;
  const ticketY = top + Math.min(112, (bottom - top) * 0.115);
  const fareY = ticketY + 45;
  const ground = layout.deck + vehicleFloor(g.vehicle) * layout.z;
  const floor = ground + enter * (bottom - 128 - ground);
  const span = vehiclePreview(g.vehicle).width * layout.z;
  const height = loadHeight(g) * layout.z;
  const origin = 180 - 33 * enter + pull * 86;
  const x = origin + (410 + side) * (0.28 * roll + 0.72 * roll * roll);
  const fit = Math.min(1.25, (272 + Math.min(170, side * 1.3)) / span, (floor - ticketY - 120) / height);
  const zoom = 1 + enter * (fit - 1);
  if (roll < 1) {
    c.save();
    c.translate(x, floor - Math.sin(roll * Math.PI * 4) * 2);
    c.scale(zoom, zoom);
    c.translate(-180, -ground);
    scene(c, art, run, layout, viewport);
    c.restore();
  }
  // A trail on the planks follows the actual back of the departing load.
  if (receipt && reveal < 1) {
    const rear = x - span * zoom * 0.4;
    c.save();
    c.globalAlpha = Math.sin(Math.PI * roll);
    for (let i = 0; i < 8; i++) {
      const r = 4 + (i % 3) * 3;
      oval(c, rear - i * 15, floor - r - i * 1.6, r * 1.35, r, '#fff3cfab');
    }
    c.restore();
    for (let i = 0; i < 7; i++) {
      const t = clamp((elapsed - 0.032 * i) / 0.31);
      if (!t || t >= 1) continue;
      const arc = Math.sin(Math.PI * t);
      const cx = 180 + (origin - 180) * (1 - t) + (i - 3) * 37 * arc;
      const cy = fareY + (floor - 83 - fareY) * (1 - t) ** 2;
      const r = 11 * Math.min(1, arc * 3);
      oval(c, cx, cy, r, r, '#ffc21e', '#a34a12', 1.6);
      oval(c, cx, cy, r * 0.78, r * 0.78, null, '#fff3a7', 1.2);
      text(c, '¥', cx, cy, r * 1.24, '#9a4114', 'center');
      shine(c, cx - r * 0.7, cy - r * 0.7, r * 0.55);
    }
  }
  if (reveal < 1) {
    c.save();
    c.globalAlpha = 1 - reveal;
    c.translate(0, -25 * (1 - enter) + reveal * 22);
    plate(c, 43, ticketY, 274, 101);
    ribbon(c, art, PORTS[g.port].name + ' · ' + g.moves + ' 手', ticketY, 206, 'sea');
    text(c, (run.lastHook ? '试算 ¥' : '运费 ¥') + g.score, 180, fareY, 28, '#ad4210', 'center', false, 246);
    text(c, dispatchHint(run), 180, ticketY + 79, 14, ink, 'center', false, 250);
    c.restore();
  }
  if (!receipt) {
    const y = bottom - 92;
    roundBox(c, 65, y - 15, 230, 31, 15, ready ? '#006954f5' : '#442129ed', '#ffdd93', 1.5);
    text(c, ready ? '松手发车' : pull > 0.04 ? '继续向右推' : '右推发车',
      166, y, 15, cream, 'center');
    for (let i = 0; i < 3; i++) {
      const ax = 240 + i * 11 + (ready ? 0 : 3 * Math.sin(run.time * 5 - i * 0.62));
      shape(c, [[ax, y - 5], [ax + 5, y], [ax, y + 5]], null,
        pull * 3 > i ? '#8effc4' : '#ffdf54', 3);
    }
    button(c, run, hit, '继续搬运', 21, bottom - 67, 128, 48, run.back, 'milk');
    control(c, art, run, hit, '发车', 'next', 158, bottom - 67, 181, 48, run.bank, 'gold');
    const startY = Math.max(ticketY + 105, floor - height * zoom - 42);
    const margin = Math.min(side, 94);
    hit('向右推车', -margin, startY, 360 + 2 * margin, bottom - 70 - startY, run.bank);
  } else if (reveal > 0) {
    c.save();
    c.globalAlpha = reveal;
    c.translate(0, 48 * (1 - reveal) ** 2);
    overlay(c, art, run, reveal === 1 ? viewport : { ...viewport, hit: () => {} });
    c.restore();
  }
}

function overlay(c, art, run, { top, bottom, hit, side }) {
  const g = run.game,
    receipt = run.receipt;
  const y = (top + bottom) / 2;
  c.fillStyle = '#33132780';
  c.fillRect(-side - 160, top - 180, 680 + 2 * side, bottom - top + 360);
  if (run.menu === 'rescue') {
    const t = y - 118;
    enamel(c, 24, t, 312, 235, 'milk', false, 25);
    ribbon(c, art, '还有一次撤回', t, 224, 'coral');
    text(c, '换个落点，救回这一车？', 180, t + 51, 19, ink, 'center');
    text(c, '结算只能拿到一半运费', 180, t + 82, 15, '#914129', 'center');
    control(c, art, run, hit, '撤回最后一手', 'undo', 51, t + 106, 258, 50, run.undo, 'gold');
    button(c, run, hit, '结算 ¥' + Math.floor(g.score / 2), 76, t + 174, 208, 41, run.acceptLoss, 'milk', 16);
    return;
  }
  if (receipt) {
    const crown = g.reason === 'crown';
    const title = crown
      ? run.lastHook
        ? '皇冠小橘到站！'
        : '三冠集齐！'
      : g.reason === 'lost'
        ? '掉了三箱'
        : g.reason === 'bank'
          ? run.lastHook ? '练习结束' : receipt.saved ? '运费到账' : '本车送达'
          : '本车送达';
    enamel(c, 23, y - 157, 314, 336, 'milk', false, 24);
    ribbon(c, art, title, y - 151, 222, crown ? 'coral' : 'sea');
    if (run.lastHook) {
      drawCrate(c, art, g.highest, 180, y - 72, 89, Math.sin(run.time * 3) * 0.04, g.highestPort);
      for (let i = 0; i < 3; i++)
        star(c, art, 126 + 54 * i, y - 18, 19, g.stars > i, (i - 1) * 0.15);
    } else {
      if (run.dispatch) {
        // A miniature of this exact load, even when there are no crowns yet.
        const viewport = { top, bottom, side };
        const layout = stackLayout(g, viewport);
        const k = Math.min(155 / vehiclePreview(g.vehicle).width, 93 / loadHeight(g)) / layout.z;
        const ground = layout.deck + vehicleFloor(g.vehicle) * layout.z;
        c.save();
        c.translate(180, y - 31);
        c.scale(k, k);
        c.translate(-180, -ground);
        scene(c, art, run, layout, viewport);
        c.restore();
        for (const s of [-1, 1]) {
          shine(c, 180 + s * 97, y - 77, 11 + 2 * Math.sin(run.time * 4 + s), '#ff9916');
          shine(c, 180 + s * 112, y - 92, 5, '#ffb523');
        }
      } else for (let i = 0; i < 3; i++) {
        const x = 180 + (i - 1) * 77;
        const won = g.sets > 0 || g.crowns.includes(i);
        c.save();
        if (!won) c.globalAlpha = 0.48;
        drawCrate(
          c,
          art,
          5,
          x,
          y - 78,
          won ? 63 : 54,
          won ? Math.sin(run.time * 3 + i) * 0.05 : 0,
          i,
        );
        c.restore();
        star(c, art, x, y - 46, 13, won);
      }
      text(
        c,
        '本车 ' +
          speciesCount(g.seen) +
          ' 种动物  ·  装船 ' +
          g.shipped +
          ' 次  ·  ' +
          (g.sets ? g.sets + ' 组三冠' : g.crowns.length + '/3 冠'),
        180,
        y - 16,
        14,
        ink,
        'center',
      );
    }
    text(
      c,
      (run.lastHook ? '试算 ¥' : '实收 ¥') + g.earnings,
      180,
      y + 21,
      26,
      '#a33e19',
      'center',
    );
    if (run.lastHook) {
      text(c, crown ? '翻盘成功！' : '再试一次，换个落点', 180, y + 49, 17, ink, 'center');
      text(c, '残局练习不计入生涯和纪录', 180, y + 73, 14, '#117257', 'center');
      control(c, art, run, hit, '再试一次', 'next', 46, y + 91, 268, 43, run.replay, 'gold');
      text(c, '退出练习', 180, y + 159, 15, ink, 'center');
      hit('退出练习', 76, y + 139, 208, 42, run.leave);
      return;
    }
    const summary = g.endless
      ? g.moves + ' 手  ·  最高 ' + g.maxChain + ' 连' + (g.streakBonus ? '  ·  含连中奖励 ¥' + g.streakBonus : '')
      : run.leg > 1 && !run.delivered
        ? '已过 ' +
          (run.leg - 1) +
          ' 港  ·  累计 ¥' +
          (run.freight + g.earnings) +
          '  ·  最高 ' +
          g.maxChain +
          ' 连'
        : run.delivered
          ? '连航 ' +
            run.leg +
            ' 港  ·  累计 ¥' +
            (run.freight + g.earnings) +
            '  ·  最高 ' +
            g.maxChain +
            ' 连'
          : g.merges + ' 次合成  ·  最高 ' + g.maxChain + ' 连  ·  本车最佳 ¥' + run.best.best;
    text(c, summary, 180, y + 49, 13, ink, 'center', false, 286);
    const tip = !receipt.saved
      ? '进度暂存本局'
      : receipt.newVehicle
        ? '解锁了' + receipt.newVehicle.name + '！'
        : g.reason === 'lost'
          ? '掉满三箱，运费减半'
          : run.delivered
            ? '下一港加送一次移箱，已收运费保留'
            : receipt.record
              ? '刷新本车纪录！'
              : g.endless
                ? '本车最佳 ¥' + run.best.best
                : '三种皇冠各得一星，撑过 30 手也能送达';
    const goal = receipt.goal;
    const unlock = run.dispatch && receipt.saved && !receipt.newVehicle && goal?.vehicle;
    const reward = run.driveReward && receipt.newVehicle;
    text(c, unlock ? '再赚 ¥' + goal.remaining + ' 解锁' + unlock.name : tip,
      180, y + 73, 14, '#117257', 'center', false, 282);
    control(
      c,
      art,
      run,
      hit,
      reward ? '开' + reward.name + '再来一局' : run.delivered ? '下一港 · ' + PORTS[run.nextPort].name : '再来一车',
      'next',
      46,
      y + 91,
      268,
      43,
      reward ? run.driveReward : run.again,
      'gold',
    );
    text(c, '同批重试', 111, y + 159, 15, ink, 'center');
    text(c, '返回大厅', 249, y + 159, 15, ink, 'center');
    hit('同批重试', 41, y + 139, 139, 42, run.replay);
    hit('返回大厅', 181, y + 139, 139, 42, run.leave);
    return;
  }
  if (run.menu === 'routes') return routes(c, art, run, y, hit);
  if (run.menu === 'switch') {
    enamel(c, 22, y - 98, 316, 196, 'milk', false, 24);
    ribbon(c, art, '改去' + PORTS[run.chartTarget].name + '？', y - 93, 206);
    text(
      c,
      g.endless ? '换港会清空当前货堆和未结运费' : '当前货堆和连航进度将重置',
      180,
      y - 28,
      16,
      ink,
      'center',
    );
    text(c, '已收运费和图鉴保留', 180, y, 15, '#117257', 'center');
    button(c, run, hit, '再想想', 40, y + 27, 130, 45, run.back);
    button(c, run, hit, '确认换港', 190, y + 27, 130, 45, run.changePort, 'gold');
    return;
  }
  const pause = run.menu === 'pause';
  const h = pause ? (run.lastHook ? 370 : 420) : 178,
    t = y - h / 2;
  enamel(c, 25, t, 310, h, 'milk', false, 24);
  ribbon(c, art, pause ? '搬运暂停' : '退出这一车？', t, 212);
  if (pause) {
    const lines = run.lastHook
      ? [
          '拖动瞄准，松手落箱。同款相碰就升级。',
          '点移箱，选车上的箱子，再点新位置。',
          '每五手过弯。超高或滑落会丢一颗心。',
          '本次为残局练习，不计入生涯和纪录。',
          '掉满三箱运费减半，合出皇冠小橘获胜。',
        ]
      : [
          g.dynamic ? '点落点放箱，横拖车上的动物能抽走支撑。'
            : g.endless ? '连续三手合成，第三手合成运费翻倍。' : '三港同车，凑齐三种皇冠或撑满 30 手。',
          '同号相碰升级，同款基础运费翻倍。',
          g.dynamic ? '五手一弯，越高越偏越容易掉，掉光心减半。' : '每五手过弯，掉箱或超高扣心，扣光减半。',
          '两个 5 号合成皇冠装船，新皇冠补一心。',
          g.endless ? '双箱可左右换位，点顶部运费收车。' : '点移箱，拖动箱子换位置。',
          g.endless ? '二连补移箱，仅剩一心时三连回血。' : '二连补移箱，三连送救生圈。',
          g.endless
            ? '三冠奖励 ¥' + SET_BONUS + '，补回撤回次数。'
            : '过首弯并合出过 4 号箱，就可以提前收车。',
        ];
    lines.forEach((s, i) => text(c, s, 180, t + 42 + 24 * i, 14, ink, 'center', false, 278));
    const speedY = t + h - 197;
    text(c, '落速', 62, speedY + 21, 15, ink, 'center');
    DROP_SPEEDS.forEach(({ label }, i) =>
      button(
        c,
        run,
        hit,
        label,
        88 + i * 76,
        speedY,
        69,
        40,
        () => run.setSpeed(i),
        i === run.speed ? 'sea' : 'milk',
        15,
      ),
    );
    button(c, run, hit, run.audio ? '关闭声音' : '开启声音', 45, t + h - 131, 129, 44, run.mute);
    button(c, run, hit, '退出本局', 186, t + h - 131, 129, 44, run.requestExit);
    button(c, run, hit, '继续搬运', 45, t + h - 72, 270, 48, run.back, 'gold', 20);
  } else {
    text(
      c,
      '退出后，本车运费不会入账',
      180,
      t + 65,
      16,
      ink,
      'center',
    );
    button(c, run, hit, '继续搬运', 45, t + 101, 126, 48, run.back, 'milk');
    button(
      c,
      run,
      hit,
      '确认退出',
      182,
      t + 101,
      132,
      48,
      run.leave,
      'gold',
    );
  }
}

export function drawStack(c, art, run, viewport) {
  c.lineCap = c.lineJoin = 'round';
  const blocking = run.menu || run.receipt;
  const screen = blocking ? { ...viewport, hit: () => {} } : viewport;
  const layout = stackLayout(run.game, viewport);
  if (run.dispatch) {
    drawDispatch(c, art, run, layout, viewport);
    return layout;
  }
  c.save();
  const hit = run.effects.filter((e) => e.type === 'merge' || e.type === 'impact').at(-1);
  if (hit && run.game.busy) {
    const t = clamp((run.time - hit.start) / 0.18);
    const kick = hit.type === 'impact' ? 1.4 : Math.min(4, hit.chain + 1);
    c.translate(0, Math.sin(t * Math.PI * 2) * kick * (1 - t));
  }
  const landing = scene(c, art, run, layout, screen);
  c.restore();
  header(c, art, run, screen);
  footer(c, art, run, screen, landing);
  for (const e of run.effects) {
    if (e.heal && !run.aiming) {
      const t = clamp((run.time - e.start) / 0.53);
      const point = layout.project(e.x, e.y);
      const right = 305 + Math.max(0, Math.min(350, viewport.side - 25));
      const x = point.x + (right - point.x) * t + 24 * Math.sin(t * Math.PI);
      const y = point.y + (viewport.top + 22 - point.y) * (1 - (1 - t) ** 2);
      c.save();
      c.translate(x, y);
      const pulse = 1 + Math.sin(t * Math.PI);
      c.scale(pulse, pulse);
      c.globalAlpha = clamp((1 - t) * 5);
      oval(c, 0, 0, 14, 14, '#ffcc66c0', '#fff5a5', 1);
      heart(c, 0, 0, true);
      shine(c, -9, -8, 5);
      c.restore();
    }
    if (!e.ship) continue;
    const t = clamp((run.time - e.start) / 0.68);
    const fly = clamp((t - 0.23) / 0.68);
    const a = layout.project(e.x, e.y);
    const x = a.x + (crownX(e.port) - a.x) * fly + Math.sin(fly * Math.PI) * 25;
    const y = a.y + (viewport.top + 79 - a.y) * fly;
    c.save();
    c.globalAlpha = 1 - clamp((t - 0.9) * 10);
    const r = (36 + 10 * Math.sin(Math.min(1, t * 4) * Math.PI)) * (1 - 0.55 * fly);
    oval(c, x, y, r + 4, r + 4, '#ffe072b0', '#fff4a7', 2);
    drawCrate(c, art, 5, x, y, r * 2, Math.sin(fly * Math.PI) * 0.2, e.port);
    for (let i = 0; i < 6; i++) {
      const ang = t * 3 + (i * Math.PI) / 3;
      shine(c, x + (r + 6) * Math.cos(ang), y + (r + 6) * Math.sin(ang), 7 - t * 3);
    }
    c.restore();
  }
  // Let the final cascade finish on screen before covering it with the receipt.
  const delay = run.game.reason === 'crown' ? 1.05 : 0.48;
  if (run.menu === 'rescue' && run.time - run.rescueAt < delay) return layout;
  if (blocking && (!run.receipt || run.time - run.receipt.at >= delay))
    overlay(c, art, run, viewport);
  return layout;
}
