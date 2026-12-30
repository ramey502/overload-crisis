import { gradient, oval, paw, shape, shine } from '../../src/rescue-ui.mjs';

const { cos, sin, PI } = Math;
const rim = '#71221b';
const facets = Array.from({ length: 10 }, (_, i) => {
  const a = i * PI / 5, r = i % 2 ? 17.5 : 32;
  return [sin(a) * r, -cos(a) * r];
});

// The big medal folds down to the same little star kept on the score.
export function medal(c, x, y, radius) {
  c.save();
  c.translate(x, y);
  c.scale(radius / 32, radius / 32);
  shape(c, facets, '#ffaa21', '#fff6bf', 9);
  shape(c, facets, gradient(c, -31, 26, '#fffcd0', '#ffe650', '#ff9416'), rim, 5);
  for (let i = 0; i < 10; i += 2)
    shape(c, [[0,0], facets[i], facets[i+1]], i === 8 ? '#ffec77' : '#ed791acf');
  shape(c, [...facets, facets[0]], null, '#fff391', 1.45);
  if (radius > 11) {
    oval(c, 0, 0, 13.8, 13.8, '#ffee7b', '#ae4f17', 1.4);
    oval(c, 0, 0, 11.3, 11.3, gradient(c, -12, 12, '#ff813a', '#cc2030'), rim, 1);
    paw(c, 0, .3, 1, '#fffeed');
  }
  c.restore();
}

// Sprays of golden leaves unfurl behind the star during the first beat.
export function laurels(c, open) {
  const gold = gradient(c, -23, 19, '#fffec0', '#ffd434', '#ff9725');
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.rotate(.38 * (1 - open));
    c.beginPath();
    c.moveTo(21, 18);
    c.quadraticCurveTo(61, 22, 79, -13);
    c.strokeStyle = rim; c.lineWidth = 4; c.stroke();
    c.strokeStyle = '#ffdb46'; c.lineWidth = 2; c.stroke();
    for (let i = 0; i < 4; i++) {
      for (const d of [-1,1]) {
        c.save();
        c.translate(31 + 12 * i, 18 - 1.8 * i * i);
        c.rotate(-.22 * i + d * .53);
        c.scale(1, open);
        c.beginPath();
        c.moveTo(0,0);
        c.quadraticCurveTo(5,-10,20,0);
        c.quadraticCurveTo(8,9,0,0);
        c.fillStyle = gold; c.fill();
        c.strokeStyle = '#953d1b'; c.lineWidth = 1.35; c.stroke();
        shape(c, [[4,-.8],[13,-.5]], null, '#fffbc1', 1.2);
        c.restore();
      }
    }
    shine(c, 91, -17, 8 * open);
    c.restore();
  }
}

// Spark paths are ballistic and independent of frame rate. Stagger the
// two volleys so the smaller falling glints outlast the large inscription.
function burst(c, x, y, size, t) {
  if (t <= 0 || t >= 1) return;
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  const glow = 1 - t;
  const travel = t * (2 - t);
  const tail = Math.max(0, t - .14 * glow);
  c.globalAlpha *= Math.min(1, glow * 3);
  for (let i = 0; i < 20; i++) {
    const a = i * PI / 10;
    const r = i % 2 ? 34 + 8 * sin(12 * i) : 61;
    const dx = r * cos(a), dy = r * sin(a);
    const px = dx * travel, py = dy * travel + 44 * t * t;
    c.beginPath();
    c.moveTo(dx * tail * (2 - tail), dy * tail * (2 - tail) + 44 * tail * tail);
    c.lineTo(px, py);
    c.strokeStyle = '#f59319'; c.lineWidth = 3 * glow + 1; c.stroke();
    c.strokeStyle = i % 2 ? '#ffe356' : '#fffed4'; c.lineWidth = 2 * glow + .7; c.stroke();
    if (i % 4 === 0) shine(c, px, py, 5.5 * sin(PI * t));
  }
  c.restore();
}

export function fireworks(c, v, age) {
  if (age < 0 || age >= 3.5) return;
  const h = v.horizon - v.top;
  const z = Math.min(1, h / 210);
  for (const d of [-1,1]) {
    burst(c, 195 + 137 * d, v.top + .42 * h, z, (age - .24 - d * .12) / 1.32);
    burst(c, 195 + 106 * d, v.top + .27 * h, z * .74, (age - 1.08 + d * .17) / 1.2);
    burst(c, 195 + 147 * d, v.top + .62 * h, z * .82, (age - 1.98 + d * .15) / 1.34);
  }
}
