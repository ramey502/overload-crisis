import { gradient, oval, shape, shine } from '../../src/rescue-ui.mjs';
import { unit } from './motion.mjs';

const { sin, cos, abs } = Math;
const sides = [-1, 1];

function float(c, x, y, z, i, t) {
  c.save();
  c.translate(x, y);
  c.scale(z, z);
  oval(c, 0, 0, 19, 4, '#036ba17a');
  oval(c, 0, 2, 22, 4, null, '#b4fffcd9', 1.7);
  c.rotate(sin(t * 3 + i) * .11);
  const red = i % 2, color = red ? '#ff5438' : '#ffc117';
  const edge = red ? '#932e2b' : '#9b4d1c';
  c.translate(0, sin(t * 3 + i) * 1.4);
  shape(c, [[-9,-6],[-5,-24],[5,-24],[9,-6]], color, edge, 2);
  shape(c, [[-8,-12],[-6,-18],[6,-18],[8,-12]], '#fffcdd');
  oval(c, 0,-5,13,5, color,edge,2);
  oval(c, 0,-26,4,4, '#ffef93', edge,2);
  oval(c, -2,-26,1.5,1.5,'white');
  oval(c,-6,-7,4,1.1,'#fff3c4');
  c.restore();
}

// World positions use the integrated distance, including when gliding.
// The two rows of marker buoys are outside the path and have no hitboxes.
export function flow(c, v, g) {
  const { horizon, water } = v;
  const t = g.time;
  const reach = water - horizon;
  c.save();
  for (let i = 0; i < 108; i++) {
    const gap = ((i * 7.839 - g.distance % 23 + 23) % 23) - 2.7;
    const z = 1 / (1 + gap * .236);
    const x = 195 + z * (i * 337.4 % 928 - 464);
    const y = horizon + reach * z + sin(i + t * 2) * 1.6;
    if (x < -16 || x > 406 || y > v.h + 12) continue;
    const s = unit(g.speed / 8);
    c.globalAlpha = (.18 + .18 * (1 + sin(i + t * 2.5))) * unit((20.3-gap)/3);
    c.strokeStyle = i % 3 ? '#aefffa' : '#ffffff';
    c.lineWidth = .6 + z * 1.8;
    c.beginPath();
    c.moveTo(x, y);
    const tail = z * z * s * .095;
    c.lineTo(x + (x - 195) * tail + (i % 7 + 4) * z, y + reach * tail);
    c.stroke();
    if (i % 9 === 0) shine(c, x, y, 5 * z);
  }
  const spacing = 3.9;
  const first = Math.floor((g.distance - 2) / spacing);
  for (let i = first + 7; i >= first; i--) {
    const gap = i * spacing + 1.4 - g.distance;
    if (gap < -1.2 || gap > 23) continue;
    const z = 1 / (1 + gap * .236);
    const x = 195 + (i % 2 ? -1 : 1) * (188 + 12 * cos(i)) * z;
    c.globalAlpha = unit((23 - gap) / 7);
    float(c, x, horizon + reach * z, z * 1.23, i, t);
  }
  c.restore();
}

export function crest(c, v, g) {
  const w = g.wave;
  if (!w) return;
  const d = w.gap;
  const z = d > 0 ? 1 / (1 + .27 * d) : 1 - d * .18;
  const y = v.horizon + (v.water - v.horizon) * z;
  if (y > v.h + 110) return;
  const t = g.time;
  const rise = Math.min(1.3, z);
  c.save();
  c.globalAlpha = unit((12 - d) / 3) * unit(2.9 - z);
  c.beginPath();
  for (let x = -6; x <= 396; x += 3) {
    const yy = y - rise * (28 + 8 * sin(x * .029 + t * 4) + 3 * cos(x * .19 - t * 6) + 1.5 * sin(x * .53 + t * 11));
    c.lineTo(x, yy);
  }
  c.strokeStyle = '#18bfc4';
  c.lineWidth = 13 * rise;
  c.stroke();
  c.strokeStyle = d < 2 && d > -2 ? '#fff9b9' : '#f1fffd';
  c.lineWidth = 6 * rise;
  c.stroke();
  c.lineTo(396, y + 52 * rise);
  c.lineTo(-6, y + 52 * rise);
  c.fillStyle = gradient(c, y - 32 * rise, y + 52 * rise, '#d1fffe', '#13dccde6', '#019ad2aa', '#17adcf00');
  c.fill();
  for (let i=0; i<53; i++) {
    const x = i * 7.5;
    const off = 8 * sin(x * .029 + t * 4) + 3 * cos(x * .19 - t * 6);
    const life = (t * 2 + i * .397) % 1;
    oval(c, x, y - (26 + off + life * life * 22) * rise, 3 * rise, 3 * rise * (1 - life), '#dcfffc');
  }
  c.restore();
}

export function wake(c, v, g, y, speed, burst, landing) {
  const run = unit(.87 * speed + .46 * burst + .47 * landing);
  if (!run) return;
  const length = (v.h - y) * (.2 + 1.25 * run);
  c.save();
  c.translate(195, y);
  for (const sign of sides) {
    c.save();
    c.scale(sign, 1);
    const shore = 82 * v.scale;
    const paint = gradient(c, 0, length, '#cefffcde', '#55f8f56e', '#82ffff2a', '#60d9ff00');
    c.globalAlpha = .75 * run;
    c.fillStyle = paint;
    c.beginPath();
    // Let broken foam peel off the hull in two irregular fans.
    for (const edge of sides) {
      for (let j = 0; j <= 32; j++) {
        const u = edge < 0 ? j / 32 : 1 - j / 32;
        const ripple = sin(u * 23 - g.distance + sign) * 8 + cos(u * 51 - 2 * g.distance + edge) * 4;
        const x = shore + 102 * u + 16 * Math.sqrt(u) + edge * (20 + 28 * u) + ripple;
        c.lineTo(x, length * u);
      }
    }
    c.fill();
    for (let i=0; i<47; i++) {
      const u = (.611 * i + g.distance / 10 + .09 * g.time) % 1;
      const x = shore - 5 + u * (116 + 15 * sin(i)) + 24 * sin(i * 72 + sign) * (1 + u);
      const dy = u * length;
      c.globalAlpha = run * (1 - u) ** 1.3;
      c.strokeStyle = i % 3 === 0 ? '#91efff' : '#ecffff';
      c.lineWidth = (i % 4 + 1) * 1.3;
      c.beginPath();
      c.moveTo(x, dy);
      c.quadraticCurveTo(x + 5, dy + 1, x + 3 + run * 4, dy + 3 + run * (i % 7 + 4) * 2);
      c.stroke();
    }
    c.restore();
  }
  c.restore();
}

export function foam(c, g, v, y, angle, burst, landing, altitude) {
  const speed = unit(g.speed / 8);
  for (const d of sides) {
    const wet = unit(d * angle / .29);
    const dry = unit(-d * angle / .36);
    const x = 195 + d * v.scale * (121 + 24 * wet - 84 * dry - 1.4 * Math.min(altitude,39));
    const size = unit(wet * .88 + speed * .28 + burst * .68 + landing);
    c.save();
    c.globalAlpha = unit(1 - altitude / 18);
    c.translate(x, y);
    c.scale(d, 1);
    c.fillStyle = '#c8ffff';
    c.beginPath();
    c.moveTo(-32, 0);
    c.quadraticCurveTo(4, -3 - 24 * size, 25, -5 - 9 * size);
    c.quadraticCurveTo(10, -4 - 9 * size, 40, 5);
    c.quadraticCurveTo(4, 8, -32, 0);
    c.fill();
    for (let i = 0; i < 20 && size > .02; i++) {
      const t = (g.time * (1.9 + i % 4 * .41) + i * .47) % 1;
      const xx = (i * 17 % 36) - 26 + t * (21 + i * 3 % 55) * size;
      const yy = 4 - 4 * t * (1 - t) * size * (16 + i * 17 % 31);
      oval(c, xx, yy, (4 - 3 * t) * size, (6 - 4 * t) * size, i%2 ? 'white' : '#81f4ff');
    }
    if (d * angle > .19 && g.side === d && abs(angle) < .312) {
      shine(c, -6, -28, 7 + 2 * sin(g.time * 13), '#ffef83');
      shine(c, -19, -16, 4);
    }
    c.restore();
  }
}
