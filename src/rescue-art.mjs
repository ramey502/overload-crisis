import { drawParcel, drawVehicle, vehicleFloor } from './art.mjs';
import { DECK_Y } from './physics.mjs';
import { DECK } from './rescue.mjs';
import { roundBox, text } from '../minigame/draw.mjs';
import { gradient, oval, shape, paw, shine, ink } from './rescue-ui.mjs';

// Atlas rectangles in original source pixels. Scale UVs to either runtime format.
const faces = {
  idle: [54, 6, 540, 606],
  scared: [673, 8, 549, 604],
  won: [54, 633, 540, 606],
  nap: [682, 633, 539, 606],
};
const goods = {
  fish: [39, 68, 606, 458],
  spring: [708, 51, 493, 492],
  pair: [113, 588, 435, 600],
  wheel: [635, 595, 599, 597],
};
function crop(c, image, rect, width, height, x, y, w, h) {
  const [sx, sy, sw, sh] = rect,
    rx = image.width / width,
    ry = image.height / height;
  c.drawImage(image, sx * rx, sy * ry, sw * rx, sh * ry, x, y, w, h);
}
export function cargo(c, art, key, x, y, w, h) {
  crop(c, art.cargo, goods[key], 1261, 1247, x, y, w, h);
}
export function kitten(c, art, mood = 'idle', t = 1) {
  const pose = mood === 'idle' && t % 4.2 > 4.07 ? 'nap' : mood;
  crop(c, art.kitten, faces[pose], 1254, 1254, -34, -47, 72, 78.5);
  if (mood === 'nap') {
    for (let i = 0; i < 2; i++) {
      const v = (t * 0.74 + i * 0.5) % 1;
      c.save();
      c.globalAlpha *= Math.sin(Math.PI * v);
      text(c, 'z', 35 + 12 * v, -28 - v * 22, 11 + 7 * v, '#fff9e7', 'center', 2.6);
      c.restore();
    }
  }
  if (mood === 'scared') {
    for (const i of [-1, 1]) {
      shape(
        c,
        [
          [i * 36, -28],
          [i * 43, -33],
          [i * 45, -29],
        ],
        '#fff3a9',
        ink,
        1,
      );
    }
  }
}
export function rescueDeck(c, mat, t, won, vehicle) {
  c.save();
  const floor = vehicleFloor(vehicle);
  const cab = vehicle.id === 'tricycle' ? 42 : 0;
  for (let i = 0; i < 5; i++) oval(c, 2 + cab, floor, 139 + cab - i * 9, 11 - i * 1.4, '#37162a19');
  c.save();
  c.translate(-180, -DECK_Y);
  drawVehicle(c, { id: vehicle.id, deckWidth: DECK }, undefined, undefined, null);
  c.restore();
  const [x, w] = mat;
  c.translate(x, 0);
  const pulse = Math.sin(t * 4);
  c.fillStyle = gradient(c, -42, 0, '#caff7700', '#bcffac30', '#adff6eab');
  c.fillRect(-w / 2, -42, w, 44);
  roundBox(c, -w / 2, 0, w, 19, 6, '#085039', '#352724', 1.9);
  roundBox(
    c,
    -w / 2,
    -1,
    w,
    17,
    6,
    gradient(c, -1, 16, '#e1ff91', '#72ee60', '#2ec864', '#119761'),
    '#215034',
    1.8,
  );
  roundBox(c, -w / 2 + 4, 1, w - 8, 2.8, 2, '#e6ff91');
  oval(c, 0, 9, 13, 8, '#07503c40');
  paw(c, 0, 9, 0.82, '#0d613c');
  for (const side of [-1, 1]) {
    for (let n = 16; n < w / 2 - 6; n += 6)
      roundBox(c, side * n - 1.4, 10, 3.6, 1.3, 0.5, '#e2ff9a');
    if (!won) {
      c.save();
      c.translate(side * (w / 2 - 9), -9 + pulse * 2);
      shape(
        c,
        [
          [-7, -6],
          [0, -2],
          [7, -6],
          [7, -2],
          [0, 3],
          [-7, -2],
        ],
        '#bcff53',
        '#125435',
        1.7,
      );
      c.restore();
    }
    for (let n = 0; n < 3; n++) {
      const k = (t * 0.65 + n / 3 + side * 0.1) % 1;
      shine(c, side * (w / 2 - 6 - n * 9), -3 - k * 29, 3.6 * Math.sin(Math.PI * k), '#fbffbf');
    }
  }
  c.restore();
}
function steel(c, w, h, pinned) {
  const x = -w / 2,
    y = -h / 2;
  roundBox(
    c,
    x,
    y,
    w,
    h,
    5,
    gradient(c, y, -y, '#fdf4db', '#b1ccd9', '#5782a0', '#345875'),
    '#2c2631',
    2,
  );
  roundBox(c, x + 4, y + 2, w - 8, 2, 1, '#fffce5');
  roundBox(
    c,
    x + 5,
    y + 5,
    w - 10,
    h - 10,
    4,
    gradient(c, y, -y, '#17273c', '#4d6783'),
    '#c5dae3',
    1.2,
  );
  if (!pinned) {
    for (let i = -2; i <= 2; i++)
      shape(
        c,
        [
          [i * 12 - 6, 6],
          [i * 12, -6],
          [i * 12 + 6, -6],
          [i * 12, 6],
        ],
        gradient(c, -6, 6, '#ffef8a', '#ff9921'),
      );
  }
  for (const i of [-1, 1]) {
    const bx = i * (w / 2 - 12);
    oval(
      c,
      bx,
      0,
      pinned ? 7 : 5.5,
      pinned ? 7 : 5.5,
      gradient(c, -6, 6, '#fffddc', '#e6af59', '#8a5436'),
      '#272636',
      1.9,
    );
    if (pinned) roundBox(c, bx - 4, -1.4, 8, 2.8, 1, '#633113');
    else oval(c, bx - 1.5, -1.5, 1.4, 1.4, '#fff3bc');
  }
}
export function rescuePiece(c, art, p, t, mood, dim) {
  const { body, w, h, kind } = p;
  c.save();
  c.translate(body.position.x, body.position.y);
  c.rotate(body.angle);
  if (dim) c.globalAlpha *= 0.34;
  const x = -w / 2,
    y = -h / 2;
  if (kind === 'box') {
    const texture = w > h * 3 ? 'long' : w > h * 1.6 ? 'flat' : h > w * 1.4 ? 'tall' : 'square';
    drawParcel(c, { id: texture, width: w, height: h }, 0, 0);
  } else {
    c.shadowColor = '#300c2957';
    c.shadowBlur = 3;
    c.shadowOffsetY = 2;
    if (kind === 'cat') kitten(c, art, mood, t);
    else if (kind === 'bar' || kind === 'pin') steel(c, w, h, kind === 'pin');
    else {
      const spring = kind === 'left' || kind === 'right';
      if (kind === 'left') c.scale(-1, 1);
      cargo(c, art, spring ? 'spring' : kind, x - 0.35, y - 0.35, w + 0.7, h + 0.7);
      const glint = Math.max(0, Math.sin(t * 2.3 + p.id * 3) - 0.9) * 65;
      if (spring || kind === 'fish') shine(c, x + w * 0.26, y + h * 0.16, glint);
    }
  }
  c.restore();
}
export function spotlight(c, p, t, press) {
  c.save();
  c.translate(p.body.position.x, p.body.position.y);
  c.rotate(p.body.angle);
  const r = press ? 1 : 3 + Math.sin(t * 6) * 1.3;
  const a = [-p.w / 2 - r, -p.h / 2 - r, p.w + 2 * r, p.h + 2 * r, 7];
  roundBox(c, ...a, press ? '#fff49d33' : null, press ? '#075578' : '#7b3820', 5.5);
  roundBox(c, ...a, null, press ? '#b3ffff' : '#fff37a', 3);
  if (!press) shine(c, -p.w / 2, -p.h / 2, 9);
  c.restore();
}
export function trajectory(c, run) {
  const { path, shifts } = run.preview;
  c.save();
  for (const { x, y, angle, w, h, kind } of shifts) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    if (kind === 'wheel') oval(c, 0, 0, w / 2, h / 2, '#36cfff55', '#e3fffe', 1.8);
    else roundBox(c, -w / 2, -h / 2, w, h, 5, '#2bd9fa43', '#eaffff', 1.8);
    c.restore();
  }
  const initial = run.game.cat.body.position;
  let prev = initial;
  for (const p of path) {
    if (Math.hypot(p.x - prev.x, p.y - prev.y) < 10) continue;
    oval(c, p.x, p.y, 3.3, 3.3, '#fffcd7', '#164e62', 1.6);
    prev = p;
  }
  const end = path.at(-1);
  if (end && Math.hypot(end.x - initial.x, end.y - initial.y) > 10) {
    oval(c, end.x, end.y, 13, 13, '#0e949d', '#133f59', 2.8);
    oval(c, end.x, end.y, 12, 12, null, '#fffdd3', 2);
    paw(c, end.x, end.y, 0.99, '#fffbd8');
  }
  c.restore();
}
export function burst(c, { piece, age }) {
  const { position, angle } = piece.body;
  const k = age / 0.44;
  const spring = ['left', 'right'].includes(piece.kind);
  c.save();
  c.translate(position.x, position.y);
  c.rotate(angle);
  c.globalAlpha = (1 - k) ** 1.35;
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4,
      rd = 0.22 + 0.62 * Math.sqrt(k);
    c.save();
    c.translate(Math.cos(a) * piece.w * rd, Math.sin(a) * piece.h * rd + 45 * k * k);
    c.rotate(a + 5 * k);
    if (i % 3 === 0) oval(c, 0, 0, 9 * (1 - k), 8 * (1 - k), '#fffbe9de');
    else if (i % 3 === 1) shine(c, 0, 0, 7);
    else
      roundBox(
        c,
        -4,
        -3,
        9,
        6,
        1.5,
        spring ? '#cf9bff' : piece.kind === 'pair' ? '#ff4e3c' : '#ffcd72',
        '#993711',
        0.8,
      );
    c.restore();
  }
  oval(c, 0, 0, 10 + k * 47, 10 + k * 47, null, '#fffee4', 5 * (1 - k));
  c.restore();
}
