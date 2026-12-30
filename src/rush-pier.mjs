import { gradient, oval, shape, shine } from './rescue-ui.mjs';
import { createArtCanvas } from './art-textures.mjs';

const tides = [
  ['#078acc', '#15c5e4', '#30e6e6', '#0394bb', '#96ffff'],
  ['#52548e', '#486daf', '#7589bd', '#364692', '#ffcb92'],
  ['#012057', '#053580', '#056898', '#01336c', '#81d6ff'],
];

function sail(c, x, y, z, time, night) {
  c.save();
  c.translate(x, y + Math.sin(time * 1.7) * z);
  c.scale(z, z);
  oval(c, 0, 1, 29, 2, '#14386b55');
  oval(c, -8, 2, 17, 0.9, '#e7ffffa0');
  c.rotate(Math.sin(time * 1.7 - 1) * 0.06);
  shape(c, [[-20, -6], [22, -7], [14, -1], [-13, -1]], '#a84b33', '#2a4863', 1);
  shape(c, [[-19, -6], [21, -7], [17, -4], [-16, -3]], '#fffadc');
  c.fillStyle = '#65544b';
  c.fillRect(0, -43, 1.6, 37);
  shape(c, [[1, -43], [-9, -41], [1, -39]], '#ff4d2b');
  shape(c, [[-1, -38], [-2, -10], [-18, -9]], night ? '#709acd' : '#fff6d6');
  shape(c, [[3, -32], [19, -9], [3, -10]], night ? '#ffd67d' : '#ff7553');
  shape(c, [[3, -20], [10, -22], [13, -18], [3, -15]], '#fff9e3');
  if (night) shine(c, 1, -42, 6, '#ffe392');
  c.restore();
}

function sea(c, art, view, g, theme, opacity) {
  const { horizon, ground, side, bottom } = view;
  const { time } = g;
  c.globalAlpha = opacity;
  const colors = tides[theme];
  const width = 360 + side * 2 + 16;
  const left = 180 - width / 2;
  const wide = side > 130 && art.widePier?.(theme);
  const sky = wide || art.piers[theme];
  const waterline = wide ? [0.548, 0.537, 0.53][theme] : 0.529;
  const pan = (wide ? 0.131 : 0.014) + 0.013 * Math.sin(g.distance / 91);
  const sourceWidth = wide ? 0.63 : 0.75;
  const height = Math.max(horizon + 120, Math.min(width * 1.23, width * sky.height * waterline / (sky.width * sourceWidth)));
  const fringe = Math.min(0.025 * height / waterline, 25);
  // Below the skyline the source picture becomes a quay. Blend out before the bollards.
  c.fillStyle = gradient(c, horizon, ground, ...colors.slice(0, 4));
  c.fillRect(left, horizon, width, bottom - horizon + 200);
  c.drawImage(sky, sky.width * pan, 0, sky.width * sourceWidth,
    sky.height * waterline * (1 + fringe / height), left, horizon - height, width, height + fringe);
  c.fillStyle = gradient(c, horizon + 2, horizon + fringe, colors[0] + '00', colors[0]);
  c.fillRect(left, horizon + 2, width, fringe);
  // Mirror the water between lighthouse and mooring posts into deeper bands.
  // Increasing wave spacing draws the eye toward the horizon.
  const seaImage = art.piers[theme];
  const night = theme === 2;
  let row = horizon + 4;
  const maxHeight = bottom + 100 - row;
  for (let i = 0; i < 8; i++) {
    const h = maxHeight * (1 + i * i * 0.42) / 66.8;
    const rise = i % 2 ? -1 : 1;
    c.save();
    c.translate(left - 10 + Math.cos(time * 0.21 + i) * 6, row + (rise < 0 ? h : 0));
    c.scale(1, rise);
    c.globalAlpha *= (night ? 0.35 : 0.42) * (1 - i * 0.105);
    c.drawImage(seaImage, seaImage.width * (night ? 0.011 : pan), seaImage.height * 0.537,
      seaImage.width * (night ? 0.194 : sourceWidth), seaImage.height * 0.022, 0, 0, width + 20, h + 0.3);
    c.restore();
    row += h;
  }
  // A loose perspective field of glints, anchored to the water rather than the turning road.
  for (let i = 0; i < 60; i++) {
    const phase = (i * 0.618 + g.distance * 0.004) % 1;
    const z = 0.05 / (1.05 - phase);
    const x = 180 + ((i * 0.431 % 1) - 0.5) * width * (1 + z * 2);
    const y = horizon + (ground - horizon) * z * 1.4;
    if (x < left - 25 || x > left + width + 25 || Math.abs(x - 180) < z * 110) continue;
    const shimmer = Math.sin(2 * time + i * 7.5);
    c.globalAlpha = opacity * (0.4 + 0.28 * shimmer) * Math.min(1, phase * 10, (1 - phase) * 12);
    oval(c, x, y, (7 + i % 11) * (0.48 + z * 2), 0.6 + z * 2, colors[4]);
    if (i % 4 === 1) shine(c, x + 3, y, (4 + 3 * shimmer) * (0.6 + z), '#ffffed');
  }
  c.globalAlpha = opacity;
  sail(c, 180 + width * 0.31 - 12 * Math.sin(time * 0.12), horizon + 48, 0.81, time, night);
  c.save();
  c.translate(360, 0);
  c.scale(-1, 1);
  sail(c, 180 + width * 0.29 - 11 * Math.sin(time * 0.17), horizon + 32, 0.54, time + 1, night);
  c.restore();
  c.globalAlpha = 1;
}

// Sample the original plank grain between the two rows of nails. One strip
// occupies a fixed distance in the world, even when a boost changes speed.
function boards(c, art, rows, view, previous, theme, mix) {
  c.save();
  c.beginPath();
  for (const p of rows) c.lineTo(p.x - p.w, p.y);
  for (let i = rows.length - 1; i >= 0; i--) {
    const p = rows[i];
    c.lineTo(p.x + p.w, p.y);
  }
  c.closePath();
  c.clip();
  const { horizon, ground, bottom, side } = view;
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i], q = rows[i - 1];
    const h = p.y - q.y;
    if (q.y > bottom + 120) break;
    const left = Math.min(p.x - p.w, q.x - q.w) - 1;
    const width = Math.max(p.x + p.w, q.x + q.w) - left + 1;
    const v = (p.n & 3) * 0.037 + 0.672;
    if (mix < 1) {
      const old = art.piers[previous];
      c.drawImage(old, old.width * 0.228, old.height * v, old.width * 0.488,
        old.height * 0.037, left, q.y - 0.45, width, h + 0.9);
      c.globalAlpha = mix;
    }
    const image = art.piers[theme];
    c.drawImage(image, image.width * 0.228, image.height * v, image.width * 0.488,
      image.height * 0.037, left, q.y - 0.45, width, h + 0.9);
    c.globalAlpha = 1;
    c.fillStyle = '#632e2645';
    c.fillRect(left, q.y, width, 1.35 * p.z);
    c.fillStyle = '#fff2c766';
    c.fillRect(left, q.y + 1.35 * p.z, width, p.z);
  }
  c.fillStyle = gradient(c, horizon, ground, '#ffe8d35c', '#fff0cf08', '#48131f13');
  c.fillRect(-side - 8, horizon, 376 + 2 * side, bottom + 150);
  c.restore();
}

let post;
function makePost() {
  const image = createArtCanvas();
  image.width = 126;
  image.height = 264;
  const c = image.getContext('2d');
  c.scale(3, 3);
  c.translate(21, 79);
  oval(c, 0, 1, 16, 6, '#471c2480');
  c.fillStyle = '#5c3224';
  c.fillRect(-10, -49, 20, 49);
  c.fillStyle = gradient(c, -49, 0, '#f8b760', '#b9602e', '#8f4823');
  c.fillRect(-8, -49, 12, 48);
  c.fillStyle = '#ffe09965';
  c.fillRect(-7, -48, 3, 47);
  for (const y of [-42, -16]) {
    oval(c, 0, y + 4, 11, 4, '#5c291e');
    c.fillStyle = '#e59732';
    c.fillRect(-11, y - 2, 22, 6);
    oval(c, 0, y - 2, 11, 3, '#ffdc83');
  }
  oval(c, 0, -49, 13, 6, '#b85e25', '#653720', 2);
  oval(c, -1, -51, 12, 4, '#ffd688');
  return image;
}

// Interpolate both sides from the same projected cross-sections as the
// collectibles. The rope endpoints follow the road as it rounds a turn.
function edge(c, rows, side, g, light) {
  const outer = (p, f) => p.x + side * p.w * f;
  const stripe = (a, b, color) => {
    c.beginPath();
    for (const p of rows) c.lineTo(outer(p, a), p.y);
    for (let i = rows.length - 1; i >= 0; i--) c.lineTo(outer(rows[i], b), rows[i].y);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  stripe(1.05, 1.24, '#08385545');
  stripe(0.99, 1.12, '#68321e');
  stripe(0.93, 1, '#592b2229');
  stripe(1, 1.09, g.boost > 0 ? '#ff9f25' : '#1089af');
  stripe(0.985, 1.005, '#ffd387');
  stripe(1.065, 1.084, '#ffffff60');
  let last;
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i], q = rows[i - 1];
    if (p.n % 7 === 0) {
      shape(c, [[outer(q, 1), q.y], [outer(q, 1.09), q.y], [outer(p, 1.09), p.y],
        [outer(p, 1), p.y]], '#fff7d7');
    }
    const end = i === rows.length - 1;
    if (p.n % 9 !== 0 && !end) continue;
    const next = { x: outer(p, 1.074), y: p.y, z: p.z };
    if (last) {
      for (const [line, color] of [[6, '#8f4b2d'], [3, '#ffce7e']]) {
        c.lineWidth = Math.max(0.5, p.z * line);
        c.strokeStyle = color;
        c.beginPath();
        c.moveTo(last.x, last.y - 35 * last.z);
        c.quadraticCurveTo((last.x + next.x) / 2, (last.y + next.y) / 2,
          next.x, next.y - 35 * next.z);
        c.stroke();
      }
    }
    if (p.n % 9 === 0) {
      post ??= makePost();
      c.drawImage(post, next.x - 21 * p.z, next.y - 79 * p.z, 42 * p.z, 88 * p.z);
      if (light > 0) {
        c.globalAlpha = light;
        oval(c, next.x, p.y - 56 * p.z, 10 * p.z, 9 * p.z, '#ffbc40');
        shine(c, next.x, p.y - 56 * p.z, 20 * p.z, '#fffadb');
        c.globalAlpha = 1;
      }
    }
    last = next;
  }
}

// Bind the fade to game time, so pausing freezes both the scenery and the
// lighting. Only during a change do we sample two sets of source textures.
const lighting = new WeakMap();
export function drawPier(c, art, view, g) {
  c.save();
  const theme = g.theme;
  let state = lighting.get(g);
  if (state?.theme !== theme) {
    state = { theme, previous: state?.theme ?? theme, start: g.time };
    lighting.set(g, state);
  }
  const previous = state.previous;
  const t = previous === theme ? 1 : Math.min(1, (g.time - state.start) / 1.3);
  const mix = t * t * (3 - 2 * t);
  const light = previous === theme ? Number(theme === 2) : theme === 2 ? mix : previous === 2 ? 1 - mix : 0;
  if (mix < 1) sea(c, art, view, g, previous, 1);
  sea(c, art, view, g, theme, mix);
  const rows = [];
  function section(d, n) {
    const p = view.project(0, d);
    rows.push({ x: p.x, y: p.y, z: p.z, w: view.project(1, d).x - p.x, n });
  }
  section(500);
  for (let d = 144; d > 43; d -= 12) section(d);
  const length = 1.16;
  for (let n = Math.floor((g.distance + 43) / length); ; n--) {
    const d = n * length - g.distance;
    section(d, n);
    if (d < -2.8) break;
  }
  boards(c, art, rows, view, previous, theme, mix);
  edge(c, rows, -1, g, light);
  edge(c, rows, 1, g, light);
  c.restore();
}
