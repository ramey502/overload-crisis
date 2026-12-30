import { drawRainbow } from './rainbow.mjs';
import { drawDolphins } from './dolphins.mjs';
import { passage } from './route.mjs';
import { drawWeather } from './weather.mjs';

const width = 390;
const tau = Math.PI * 2;
const { sin, cos } = Math;

function wash(c, x, y, u, v, stops) {
  const color = c.createLinearGradient(x, y, u, v);
  for (const [at, tint] of stops) color.addColorStop(at, tint);
  return color;
}

function dot(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}

// Keep both garlands at the top, then ease the crop left across the empty blue
// part of the sky. At the skyline the crop ends just before the roof at x=590.
function headland(c, harbor, horizon) {
  const sky = Math.round(horizon * 0.35);
  const garland = Math.round(sky * 0.6);
  c.drawImage(harbor, 0, 0, 750, 165, 0, 0, width, garland);
  let y = garland;
  for (let i = 0; i < 5; i++) {
    const next = Math.round(garland + (sky - garland) * (i + 1) / 5);
    c.drawImage(harbor, 0, 165 + i * 37, 750 - i * 41, 37, 0, y, width, next - y + 0.5);
    y = next;
  }
  const fringe = (horizon - sky) * 44 / 404;
  c.drawImage(harbor, 0, 350, 586, 448, 0, sky, width, horizon - sky + fringe);
  c.fillStyle = wash(c, 0, horizon, 0, horizon + fringe, [
    [0, 'rgba(25,182,228,0)'], [0.45, 'rgba(25,182,228,0)'], [1, '#1dbbe6'],
  ]);
  c.fillRect(0, horizon, width, fringe + 0.5);
  return horizon + fringe;
}

function reef(c, rand, height) {
  c.lineCap = c.lineJoin = 'round';
  function coral(x, y, angle, length, depth) {
    const reach = length * (0.7 + rand() * 0.6);
    const u = x + sin(angle) * reach;
    const v = y - cos(angle) * reach;
    c.lineWidth = length * 0.52;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + sin(angle + 0.32) * reach * 0.5, (v + y) * 0.5, u, v);
    c.stroke();
    if (depth > 0) {
      coral(u, v, angle + rand() * 0.85, length * 0.76, depth - 1);
      coral(u, v, angle - rand() * 0.85, length * 0.76, depth - 1);
    }
  }
  for (const side of [1, -1]) {
    c.save();
    c.translate(side === 1 ? 0 : width, height);
    c.scale(side, height / 844);
    for (let i = 0; i < 3; i++) {
      c.strokeStyle = c.fillStyle = ['#1676a1', '#12659a', '#12528b'][i];
      const base = i * 16 - 26;
      const span = 150 - i * 24;
      for (let j = 0; j < 4; j++) {
        const x = rand() * span;
        coral(x, base + x * 0.26, rand() - 0.3, (19 + 13 * rand()) * (1 - x / 270), 4);
      }
      for (let x = -10; x < span; x += 9) {
        dot(c, x, base + x * 0.26, 16 + rand() * 19);
      }
    }
    c.restore();
  }
}

function ripples(c, rand, y, water) {
  // Overlapping light and dark sides of a ripple. The reflected sunlight
  // breaks into shorter, brighter fragments along the left side of the bay.
  for (let i = 0; i < 158; i++) {
    const depth = rand() ** 1.55;
    const x = rand() * 470 - 40;
    const v = y + (water - y) * depth * 1.46;
    const r = (0.45 + rand()) * (9 + depth * 50);
    const rise = (1 + depth * 8) * (0.55 + rand());
    c.globalAlpha = (0.035 + rand() * 0.09) * (1 - depth * 0.87);
    c.fillStyle = i % 3 ? '#d3fff9' : '#0b8eb6';
    c.beginPath();
    c.moveTo(x - r, v);
    c.bezierCurveTo(x - r * 0.3, v - rise, x + 0.4 * r, v + rise, x + r, v - rise * 0.25);
    c.quadraticCurveTo(x + r * 0.4, v + rise, x - r * 0.25, v + rise * 0.4);
    c.fill();
    if (x > 135 || depth > 0.73) continue;
    c.globalAlpha = (1 - depth) * 0.67;
    c.fillStyle = '#ffffe8';
    for (let j = 0; j < 7; j++) {
      const a = rand() * 2 - 1;
      c.fillRect(x + r * a, v + (rand() - 0.5) * rise, rand() * 5 + 0.8, 0.65 + rand() * 0.55);
    }
  }
  c.globalAlpha = 1;
}

// Light at the horizon, shallow water, waterline, two deep shades and sun path.
const colors = {
  harbor: ['#1dbbe6', '#39e1e1', '#12c9d8', '#099ac7', '#146da9', '#e1ffd0'],
  blue:   ['#1378c6', '#129fec', '#22bded', '#0669bc', '#0d3777', '#abfaff'],
  sunset: ['#67558e', '#d5828e', '#aa6298', '#633c87', '#292d67', '#ffbc56'],
  moon:   ['#192966', '#16458f', '#0c4a84', '#10275f', '#080f38', '#9099fc'],
  rain:   ['#365583', '#266489', '#1a5374', '#0a3657', '#121e38', '#74a8bf'],
  dawn:   ['#40acce', '#8ae0dc', '#38bfcc', '#1981a9', '#1c4a85', '#ffe098'],
};

function sky(c, art, id, horizon) {
  const sunset = id === 'sunset' || id === 'dawn';
  const image = (sunset ? art.sunset : art.moon) || art.harbor;
  if (id === 'harbor') return art.harbor ? headland(c, art.harbor, horizon) : horizon;
  if (id === 'blue') {
    // Leave the pier and the foreground garlands behind.
    if (art.harbor) c.drawImage(art.harbor, 96, 136, 470, 600, 0, 0, width, horizon);
    c.fillStyle = wash(c, 0, 0, 0, horizon, [
      [0, '#0630a28a'], [.58, '#067eda19'], [.92, '#c1ffff25'], [1, '#b3eeff'],
    ]);
    c.fillRect(0, 0, width, horizon);
    return horizon;
  }
  c.save();
  if (id === 'dawn') {
    c.translate(width, 0);
    c.scale(-1, 1);
  }
  // The paired illustrations share a 720px horizon. Avoid the pier at x=564.
  if (image) {
    // Leave the lanterns on shore. Keep the moon clear of the pause button
    // on short screens by keeping its centre 40% down the sky.
    const inset = sunset ? 222 : 182;
    c.drawImage(image, 0, inset, 562, 723 - inset, 0, 0, width, horizon + 1);
    if (id === 'rain') {
      // Roll a low ceiling of cloud in from the open water.
      c.save();
      c.translate(0, horizon * .57);
      c.scale(1, -1);
      c.drawImage(image, 205, 362, 354, 283, 0, 0, width, horizon * .57);
      c.restore();
    }
  }
  if (id === 'dawn' || id === 'rain') {
    const mist = id === 'dawn'
      ? [[0, '#408dea'], [.48, '#8fdcf79c'], [.82, '#fff1a557'], [1, '#fff8b56b']]
      : [[0, '#101c38b3'], [.30, '#33406d44'], [.57, '#293e68'], [.81, '#516a9487'], [1, '#8298b75c']];
    c.fillStyle = wash(c, 0, 0, 0, horizon, mist);
    c.fillRect(0, 0, width, horizon);
  }
  c.restore();
  return horizon;
}

function seascape(c, art, id, h, horizon, water) {
  let seed = 7523;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const palette = colors[id];
  const harbor = (id === 'moon' || id === 'rain' ? art.moon :
    id === 'sunset' || id === 'dawn' ? art.sunset : art.harbor) || art.harbor;
  c.fillStyle = wash(c, 0, 0, 0, horizon, [[0, '#3296ee'], [1, '#baecff']]);
  c.fillRect(0, 0, width, h);
  const y = sky(c, art, id, horizon);
  const surface = (water - y) / (h - y);
  c.fillStyle = wash(c, 0, y, 0, h, [
    [0, palette[0]], [surface * 0.48, palette[1]], [surface, palette[2]],
    [surface + (1 - surface) * 0.45, palette[3]], [1, palette[4]],
  ]);
  c.fillRect(0, y, width, h - y);
  if (id === 'dawn') {
    c.translate(width, 0);
    c.scale(-1, 1);
  }
  // Borrow broken reflections from the narrow clear strip of water between
  // the lighthouse and the dock. Increase the scale towards the viewer.
  if (harbor && id !== 'blue' && id !== 'rain') {
    const day = harbor === art.harbor;
    let edge = y;
    for (let i = 0; edge < water; i++) {
      const span = (day ? 490 : 554) / (1 + 0.14 * i);
      const step = 11 + i * 4;
      c.globalAlpha = (day ? .33 : .82) * (1 - ((edge - y) / (water - y)) ** 2) / (1 + i * .4);
      c.drawImage(harbor, day ? rand() * (598 - span) : 0, (day ? 768 : 727) + rand() * 9, span, 23,
        0, edge, width, step);
      edge += step;
    }
    c.globalAlpha = 1;
  }
  const sun = c.createRadialGradient?.(36, y, 0, 36, y, h - y) || c.createLinearGradient(0, y, width, h);
  sun.addColorStop(0, palette[5] + '57');
  sun.addColorStop(.6, palette[5] + '14');
  sun.addColorStop(1, palette[5] + '00');
  c.fillStyle = sun;
  c.fillRect(0, y, width, h - y);
  c.fillStyle = wash(c, 0, y, 0, h, [
    [0, 'rgba(225,255,242,0)'], [0.45, 'rgba(225,255,242,0.055)'],
    [1, 'rgba(225,255,242,0)'],
  ]);
  for (let i = 0; i < 12; i++) {
    const x = rand() * 240 - 120;
    const spread = 6 + rand() * 50;
    const lean = 55 + (x + 120) * 0.8;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + spread * 0.35, y);
    c.lineTo(x + lean + spread, h);
    c.lineTo(x + lean, h);
    c.fill();
  }
  reef(c, rand, h);
  c.fillStyle = 'rgba(166,255,249,0.22)';
  for (let i = 0; i < 190; i++) {
    dot(c, rand() * width, water + rand() * (h - water), 0.25 + rand() * 0.85);
  }
  ripples(c, rand, y, water);
  if (id !== 'harbor') {
    c.fillStyle = wash(c, 0, y, 0, h, [
      [0, palette[2] + '00'], [surface, palette[3] + '22'], [1, palette[4] + 'ac'],
    ]);
    c.fillRect(0, y, width, h - y);
  }
}

function gulls(c, horizon, time) {
  const lead = (time * 13 + 132) % 500 - 30;
  for (let i = 0; i < 3; i++) {
    const x = lead - i * 31;
    if (x < -15 || x > width + 15) continue;
    const y = horizon * (0.845 + 0.05 * i) + sin(time * 1.2 - i) * 5;
    const wing = -1 + 4.5 * sin(time * 3.7 + i * 1.6);
    c.save();
    c.translate(x, y);
    const scale = 1 - i * 0.19;
    c.scale(scale, scale);
    c.beginPath();
    c.moveTo(-12, wing);
    c.bezierCurveTo(-8, wing - 2, -5, wing * 0.45 - 4, 0, 0);
    c.bezierCurveTo(3, wing * 0.45 - 5, 6, wing - 4, 11, wing - 2);
    c.quadraticCurveTo(5, wing - 2, 0, 3);
    c.quadraticCurveTo(-5, wing, -12, wing);
    c.fillStyle = '#fffef4';
    c.strokeStyle = 'rgba(59,122,185,0.65)';
    c.lineWidth = 0.85;
    c.stroke();
    c.fill();
    c.restore();
  }
}

function glints(c, horizon, water, time, light) {
  c.fillStyle = '#fffee6';
  for (let i = 0; i < 90; i++) {
    const phase = time * (1.5 + (i % 7) * 0.25) + i * 13.7;
    const shine = 0.5 + 0.5 * cos(phase);
    const d = (i * 0.75488 % 1) ** 1.7;
    const y = horizon + 5 + d * (water - horizon) * 1.47 + sin(phase * 0.5) * d * 3;
    const bright = i % 3 === 1;
    const x = (i * 0.61803 % 1) * (bright ? 98 : 410) + sin(phase * 0.5) * 5;
    const r = (3 + 25 * d) * (0.5 + shine * 0.5);
    const rise = 0.55 + 1.9 * d;
    c.globalAlpha = light * shine * (bright ? 0.94 : 0.52) * (1 - d * 0.9);
    c.beginPath();
    c.moveTo(x - r, y);
    c.quadraticCurveTo(x - r * 0.3, y - rise, x, y);
    c.quadraticCurveTo(x + r * 0.4, y + rise * 0.6, x + r, y - rise);
    c.quadraticCurveTo(x + r * 0.45, y + rise * 1.4, x, y + rise * 0.7);
    c.fill();
    if (i % 5 || shine < 0.5) continue;
    const a = (shine - 0.5) * (5 + 11 * d);
    c.beginPath();
    c.moveTo(x - a, y);
    c.quadraticCurveTo(x, y, x, y - a * 1.3);
    c.quadraticCurveTo(x, y, x + a, y);
    c.quadraticCurveTo(x, y, x, y + a * 1.3);
    c.quadraticCurveTo(x, y, x - a, y);
    c.fill();
  }
  c.globalAlpha = 1;
}

function shoal(c, h, water, time) {
  c.fillStyle = 'rgba(5,68,127,0.37)';
  for (let i = 0; i < 7; i++) {
    const x = (time * 22 + 324 - i * 22) % 590 - 32;
    if (x < -25 || x > width + 25) continue;
    const y = water + (h - water) * (0.73 + 0.055 * sin(2 * i + time)) + 8 * sin(i + time);
    const w = cos(time * 7 + i) * 2;
    const size = 0.6 + 0.4 * sin(i * 8 + 1) ** 2;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.rotate(0.16 * cos(i + time));
    c.beginPath();
    c.moveTo(13, -1);
    c.quadraticCurveTo(8, -5, 2, -5);
    c.lineTo(-3, -8);
    c.lineTo(-3, -4.5);
    c.quadraticCurveTo(-6, -4, -10, -1);
    c.lineTo(-17 + w, -6);
    c.quadraticCurveTo(-14 + w, 0, -17 + w, 6);
    c.lineTo(-10, 1);
    c.quadraticCurveTo(3, 10, 13, -1);
    c.fill();
    c.restore();
  }
  c.strokeStyle = 'rgba(205,255,255,0.62)';
  c.fillStyle = '#edffff';
  c.lineWidth = 0.8;
  for (let i = 0; i < 15; i++) {
    const t = (time * (0.045 + i % 4 * 0.01) + i * 0.618) % 1;
    const left = 13 + (i * 36.6) % 66;
    const x = (i % 2 ? left : width - left) + 5 * sin(time * 1.5 + i);
    const y = h - (h - water) * t;
    const r = 1.2 + i % 4;
    c.globalAlpha = 0.62 * sin(t * Math.PI);
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.stroke();
    dot(c, x - r * 0.36, y - r * 0.4, r * 0.24);
  }
  c.globalAlpha = 1;
}

// Keep the home port ready for immediate retry. Reuse two other surfaces,
// one on each side of the dissolve, including on very long voyages.
const views = new WeakMap();
function background(c, art, id, h, horizon, water, alpha, keep) {
  let view = views.get(art);
  if (!view || view.h !== h || view.horizon !== horizon || view.water !== water) {
    view = { h, horizon, water, layers: new Map() };
    views.set(art, view);
  }
  const layers = view.layers;
  let canvas = layers.get(id);
  if (!canvas) {
    if (layers.size >= 3) {
      for (const [key, old] of layers) {
        if (key === 'harbor' || key === keep) continue;
        layers.delete(key);
        canvas = old;
        break;
      }
    }
    canvas ||= art.canvas?.();
    if (canvas) {
      if (canvas.width !== width * 2 || canvas.height !== Math.ceil(h * 2)) {
        canvas.width = width * 2;
        canvas.height = Math.ceil(h * 2);
      }
      const layer = canvas.getContext('2d');
      layer.save();
      layer.scale(2, 2);
      seascape(layer, art, id, h, horizon, water);
      layer.restore();
      layers.set(id, canvas);
    }
  }
  c.save();
  c.globalAlpha = alpha;
  if (canvas) c.drawImage(canvas, 0, 0, width, h);
  else seascape(c, art, id, h, horizon, water);
  c.restore();
}

// The card has a landscape crop. Paint directly without evicting any of the
// portrait surfaces that the very next frame may need for an instant retry.
export function drawSeaCard(c, art, seconds, rainbow) {
  const { area, elapsed } = passage(seconds);
  c.save();
  c.scale(600 / width, 1);
  c.save();
  seascape(c, art, area.id, 480, 304, 396);
  c.restore();
  drawWeather(c, 304, 396, seconds, 0, id => id === area.id ? 1 : 0, rainbow ? Infinity : 0);
  if (area.id === 'blue') drawDolphins(c, 304, 396, elapsed);
  c.restore();
}

export function drawSea(c, art, { h, horizon, water, time, rainbowAge, seconds = 0, drift = 0, route = passage(seconds), sea, exposure }) {
  c.save();
  const {from, to, mix, area, elapsed} = route;
  background(c, art, from.id, h, horizon, water, 1, to.id);
  if (mix) background(c, art, to.id, h, horizon, water, mix, from.id);
  const weight = id => (from.id === id ? 1 - mix : 0) + (to.id === id ? mix : 0);
  const birds = weight('harbor') + weight('dawn') + .55 * weight('sunset');
  const light = 1 - .78 * weight('moon') - .85 * weight('rain') - .48 * weight('sunset');
  if (birds > 0) {
    c.globalAlpha = birds;
    gulls(c, horizon, time);
    c.globalAlpha = 1;
  }
  glints(c, horizon, water, time, light);
  drawWeather(c, horizon, water, time, drift ? 0 : seconds, weight, rainbowAge, sea, exposure);
  if (area.id === 'blue') drawDolphins(c, horizon, water, elapsed + drift);
  if (rainbowAge > 0) drawRainbow(c, art, horizon, time, rainbowAge);
  shoal(c, h, water, time);
  c.restore();
}
