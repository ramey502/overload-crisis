import { roundBox, text } from '../minigame/draw.mjs';

export const ink = '#56291c';
export const cream = '#fff5d6';
export function gradient(c, y, bottom, ...colors) {
  const fill = c.createLinearGradient(0, y, 0, bottom);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  return fill;
}
export function oval(c, x, y, w, h, fill, stroke, line = 1.5) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
  paint(c, fill, stroke, line);
}
function paint(c, fill, edge, line) {
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (edge) {
    c.lineWidth = line;
    c.strokeStyle = edge;
    c.stroke();
  }
}
export function shape(c, points, fill, stroke, line = 1.5) {
  c.beginPath();
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  if (fill) c.closePath();
  paint(c, fill, stroke, line);
}
export function paw(c, x, y, z, color) {
  c.save();
  c.translate(x, y);
  c.scale(z, z);
  oval(c, 0, 3, 5.6, 4.4, color);
  for (const i of [-1, 1]) {
    oval(c, i * 6.6, -2, 1.9, 2.55, color);
    oval(c, i * 2.5, -5.3, 2, 2.9, color);
  }
  c.restore();
}
export function shine(c, x, y, s, color = '#fffdeb') {
  if (s <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  shape(
    c,
    [
      [0, -1],
      [0.2, -0.2],
      [0.8, 0],
      [0.2, 0.2],
      [0, 1],
      [-0.2, 0.2],
      [-0.8, 0],
      [-0.2, -0.2],
    ],
    color,
  );
  c.restore();
}

const badges = {
  star: [31, 38, 390, 377],
  home: [457, 19, 418, 398],
  retry: [918, 9, 380, 421],
  on: [1336, 59, 431, 347],
  hint: [75, 447, 291, 432],
  undo: [460, 490, 386, 359],
  map: [890, 473, 426, 370],
  paw: [1352, 483, 403, 361],
};
export function badge(c, art, name, x, y, size) {
  const [u, v, w, h] = badges[name];
  const z = size / Math.max(w, h),
    img = art.badges;
  const sx = img.width / 1774,
    sy = img.height / 887;
  c.drawImage(img, u * sx, v * sy, w * sx, h * sy, x - (w * z) / 2, y - (h * z) / 2, w * z, h * z);
}
export function star(c, art, x, y, r, on = true, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  if (on) badge(c, art, 'star', 0, 0, r * 2.12);
  else {
    const points = Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5,
        d = i % 2 ? 0.52 * r : 0.88 * r;
      return [Math.sin(a) * d, -Math.cos(a) * d];
    });
    shape(c, points, '#9c735c', '#6f422b', r * 0.27);
    shape(c, points, null, '#e5b588', r * 0.12);
  }
  c.restore();
}
const palette = {
  milk: ['#fffdeb', '#ffe9b9', '#ffc479', '#c7773f', '#71371f'],
  gold: ['#fff594', '#ffca35', '#ff941c', '#da5918', '#732c17'],
  sea: ['#9afff7', '#26d9d2', '#0caab4', '#096c89', '#123850'],
  coral: ['#ffac65', '#ff6743', '#e63c29', '#a62423', '#672619'],
  stone: ['#f8eac9', '#c5b299', '#ac9786', '#866553', '#57443c'],
};
export function enamel(c, x, y, w, h, theme = 'milk', down = false, r = Math.min(h / 2, 20)) {
  const [top, mid, foot, depth, edge] = palette[theme];
  const dy = down ? 3 : 0;
  roundBox(c, x - 1, y + 5, w + 2, h, r, '#49232a50');
  roundBox(c, x, y + dy, w, h + 3.6 - dy, r, depth, edge, 2.3);
  y += dy;
  roundBox(c, x, y, w, h - 1, r, gradient(c, y, y + h, top, mid, foot), edge, 2);
  roundBox(c, x + 2.1, y + 2.1, w - 4.2, h - 5.2, r - 1.9, null, '#fffbd299', 1.4);
  roundBox(c, x + r * 0.68, y + 3, w - 1.36 * r, 2.6, 1.3, '#fffbe7aa');
  oval(c, x + r * 0.51, y + 6, 2.6, 1.5, '#fffde9');
}
export function lock(c, x, y) {
  roundBox(c, x - 5, y - 9, 10, 13, 5, null, '#775642', 3);
  roundBox(c, x - 8, y - 2, 16, 12, 3, '#775642');
  oval(c, x, y + 4, 1.8, 1.8, '#ead8bb');
}
function icon(c, art, name, x, y, size, color = ink) {
  if (name === 'next') {
    shape(
      c,
      [
        [x - 6, y - 7],
        [x + 1, y],
        [x - 6, y + 7],
      ],
      null,
      color,
      4,
    );
  } else if (name === 'off') {
    badge(c, art, 'on', x, y, size);
    shape(
      c,
      [
        [x - 10, y - 11],
        [x + 10, y + 11],
      ],
      null,
      '#fff8d1',
      5,
    );
    shape(
      c,
      [
        [x - 10, y - 11],
        [x + 10, y + 11],
      ],
      null,
      '#c1392b',
      3,
    );
  } else badge(c, art, name, x, y, size);
}
export function control(
  c,
  art,
  run,
  hit,
  label,
  glyph,
  x,
  y,
  w,
  h,
  action,
  theme = 'milk',
  caption = true,
) {
  const down = run.pressed === label;
  enamel(c, x, y, w, h, theme, down, Math.min(w / 2, h / 2, 22));
  const cy = y + h / 2 + (down ? 3 : 0),
    cx = x + w / 2;
  const small = w < 105,
    white = theme === 'sea' || theme === 'coral';
  const color = white ? '#fff9d5' : ink;
  if (caption) {
    const shift = small ? 14 : 18;
    const size = small ? 15 : 20;
    const dx = (label.length * size) / 2 + (small ? 3 : 5);
    const next = glyph === 'next';
    const k = next ? -1 : 1;
    icon(c, art, glyph, cx - k * dx, cy, small ? 26 : 34, color);
    text(c, label, cx + k * shift, cy + 0.5, size, color, 'center', white ? 2.1 : 0);
  } else icon(c, art, glyph, cx, cy, w > 46 ? 34 : 28, color);
  hit(label, x, y, w, h + 4, action);
}
export function ribbon(c, art, title, y, w = 216, theme = 'coral') {
  c.save();
  c.translate(180, y);
  const [top, mid, base, shade, edge] = palette[theme];
  for (const i of [-1, 1]) {
    c.save();
    c.scale(i, 1);
    c.translate(w / 2 - 11, 0);
    shape(
      c,
      [
        [0, -8],
        [36, -10],
        [28, 6],
        [35, 23],
        [0, 20],
      ],
      gradient(c, -7, 20, mid, shade),
      edge,
      2.2,
    );
    shape(
      c,
      [
        [0, 13],
        [10, 16],
        [0, 20],
      ],
      edge,
      edge,
      1.5,
    );
    shape(
      c,
      [
        [11, 0],
        [19, 5],
        [12, 10],
      ],
      null,
      '#ffd062',
      2,
    );
    c.restore();
  }
  roundBox(c, -w / 2, -17, w, 37, 9, shade, edge, 2);
  roundBox(c, -w / 2, -20, w, 37, 9, gradient(c, -20, 18, top, mid, base), edge, 2.3);
  roundBox(c, -w / 2 + 2, -18, w - 4, 33, 7, null, '#ffe79e', 1.6);
  for (const i of [-1, 1]) star(c, art, i * (w / 2 - 18), -2, 8.5, true, i * 0.15);
  text(c, title, 0, -1, 20, '#fff9d9', 'center', 3.2, w - 69);
  c.restore();
}
