import { drawHull } from '../catboat/hull.mjs';
import { drawCat } from '../catboat/cats.mjs';
import { drawSea } from '../catboat/sea.mjs';
import { oval, shine, paw, gradient, shape } from '../../src/rescue-ui.mjs';
import { airTime, signed, unit } from './motion.mjs';
import { flow, crest, wake, foam } from './water.mjs';

const { sin, cos, abs, PI } = Math;

export function layout(h, top, bottom) {
  const compact = unit((785 - h) / 160);
  const water = h * (.62 + compact * .038);
  return { h, compact, horizon: h * .32, water, scale: Math.min(.94, h / 690),
    dial: Math.min(h * .216, Math.max(top + 33, h * .158)),
    pad: Math.min(water + (h - bottom - water) * .64, h - bottom - 28) };
}

function boat(c, art, v, g) {
  const t = g.time, age = t - g.flew;
  const swell = g.wave ? Math.exp(-((g.wave.gap / 2) ** 2)) : 0;
  const phase = unit(age / airTime);
  const jump = 4 * phase * (1 - phase);
  const landing = sin(PI * unit((age - airTime) / .19));
  const burst = g.power * sin(PI * unit((t - g.last) / .43) ** .61);
  const speed = unit(g.speed / 8);
  const angle = g.roll + .014 * sin(t * 2.85);
  const water = v.water - 18 * swell * (1 - jump) - 11 * speed;
  const altitude = jump * (65 - 16 * v.compact) * v.scale;
  const y = water - (55 + 10 * burst + 3 * speed - 9 * landing) * v.scale +
    2.7 * sin(t * 3.8) - altitude;
  const shift = 13 * g.roll - 3 * g.omega;
  wake(c, v, g, water, speed, burst, landing);
  oval(c, 195, water + 5, (139 - 35 * jump) * v.scale, 13, '#003e6e45');
  oval(c, 195, water + 11, (116 - 28 * jump) * v.scale, 8, '#0454784f');
  c.save();
  c.beginPath();
  for (let i = 0; i <= 390; i += 5) {
    const yy = water + 2.7 * sin(i * .087 + t * 4.3) + 1.5 * cos(i * .149 - t * 4.2);
    c.lineTo(i, yy);
  }
  c.lineTo(390,0); c.lineTo(0,0);
  c.closePath(); c.clip();
  c.translate(195 + shift, y);
  c.rotate(angle);
  c.scale(v.scale, v.scale * (1 + .036 * burst - .06 * landing));
  drawHull(c, art, t);
  for (const i of [-1,0,1]) {
    const orange = i === 0;
    const z = orange ? 1.45 : 1.1;
    const x = i * 68 + 28 * g.lean;
    const bounce = (orange ? 9 : 17) * jump * phase * 1.6;
    oval(c, x, -7, z * 22, z * 4, '#6030235c');
    c.save();
    c.translate(x, -7 - bounce);
    c.scale(z * (1 + .09 * landing), z * (1 - .11 * landing));
    drawCat(c, art, {
      id:i + 1, coat:orange ? 0 : i === 1 ? 1 : 3, time:t, fat:orange,
      speed:signed((g.aim - g.lean) * 1.75), look:signed(g.aim * 1.5 - i * .3),
      lean: signed(.12 * g.omega) - angle * .28 - .075 * burst,
      scared:abs(angle) > .345, jump, flight:jump ? phase : undefined,
      impact:landing, surprise:unit(jump + burst * .45), relief:landing,
    });
    c.restore();
  }
  c.restore();
  c.save();
  c.globalAlpha = unit(1 - jump * 3);
  c.beginPath();
  const span = v.scale * 130;
  for(let x = 195 - span; x <= 195 + span; x += 4)
    c.lineTo(x, water + 2.7 * sin(x * .087 + t * 4.3) + 1.5 * cos(x * .149 - t * 4.2));
  c.lineWidth = 2.8;
  c.strokeStyle = '#dcffff';
  c.stroke();
  c.restore();
  foam(c, g, v, water, angle, burst, landing, altitude);
  if (jump > 0) {
    for (let i = 0; i < 18; i++) {
      const u = unit(phase * 1.6 - i % 3 * .08);
      const x = 195 + sin(i * 24) * (108 + 40 * u) * v.scale;
      oval(c, x, water - 4 * u * (1 - u) * (19 + i * 13 % 50), 2.5 * (1-u), 4 * (1-u), '#defeff');
    }
  }
}

function label(c, str, x, y, size, fill = '#fffce7', border = 4) {
  c.font = '900 ' + size + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = border;
  c.strokeStyle = '#103a63';
  c.strokeText(str,x,y+1.5);
  c.strokeText(str,x,y);
  c.fillStyle = fill;
  c.fillText(str,x,y);
}

function meter(c, g, v) {
  const a = g.time - g.flew, boost = sin(PI * unit(a / .87));
  const pop = g.power * sin(PI * unit((g.time - g.last) / .32));
  c.save();
  c.translate(195, v.dial);
  const z = (1 + .065 * pop + .12 * boost) * (1 - .17 * v.compact);
  c.scale(z,z);
  const value = String(Math.round(g.distance));
  const half = (value.length * 28 + 27) / 2;
  for (const d of [-1,1]) {
    c.save();
    c.scale(d,1);
    for (let i = 0; i < 3; i++) {
      const y = i * 7 - 7, x = half + 11 + i;
      shape(c, [[x,y],[x+22-i*6,y-4],[x+14-i*4,y+1],[x+1,y+2]], i===0?'#ffda63':'#fffbe1','#164673',1.6);
    }
    c.restore();
  }
  label(c, value, -13, 0, 47, gradient(c, -18, 19, '#fffffa','#fff8c2','#ffca4a'), 6);
  label(c, '米', half-10, 7, 20);
  if (boost > 0) {
    c.globalAlpha = boost;
    shine(c, half + 16, -22, 11 * boost);
    shine(c, -half - 16, 18, 9 * boost);
  }
  c.restore();
}

function guidance(c, g, v, down) {
  const t = g.time, y = v.pad;
  const demo = !down && !g.strokes;
  const hand = demo ? 86 * sin(t * 2.8) ** 2 * (sin(t * 2.8) >= 0 ? 1 : -1) : g.aim * 140;
  const first = g.strokes === 0;
  if (first) label(c, g.peak > .14 ? '滑回中间，冲！' : '往旁边压，再滑回中间', 195,y-47,19);
  c.save();
  c.translate(195, y);
  c.globalAlpha = first || down ? 1 : .53;
  c.lineWidth = 4;
  c.strokeStyle = '#07345e98';
  c.beginPath(); c.moveTo(-136,0); c.lineTo(136,0); c.stroke();
  c.lineWidth = 2;
  c.strokeStyle = '#adf0ffad';
  c.stroke();
  for (const d of [-1,1]) {
    c.save();
    c.scale(d,1);
    c.lineWidth = 4;
    c.strokeStyle = '#fff0ad';
    c.beginPath(); c.moveTo(72,0); c.lineTo(96,0); c.stroke();
    if (first) shape(c, [[146,-7],[154,0],[146,7]],null,'#fffcde',3);
    c.restore();
  }
  oval(c,0,0,14,14,'#10385877','#fffacd',2);
  const bright = abs(g.roll) > .19 && abs(g.roll) < .314;
  const color = abs(g.roll) > .34 ? '#ec4931' : bright ? '#ffbc2e' : '#ed722d';
  const r = first || down ? 15 : 11;
  oval(c,hand,0,r+6,r+6,'#fff7af32');
  oval(c,hand,1,r+1,r+1,color,'#703525',3);
  oval(c,hand,0,r,r,color,'#fffacd',2);
  paw(c,hand,0,r/13,'#fffce0');
  c.restore();
}

export function draw(c, art, v, g, down) {
  c.save();
  c.lineCap = c.lineJoin = 'round';
  drawSea(c, art, { ...v, time: g.time, seconds: 0, exposure: 0 });
  flow(c, v, g);
  crest(c, v, g);
  boat(c, art, v, g);
  meter(c, g, v);
  guidance(c, g, v, down);
  c.restore();
}
