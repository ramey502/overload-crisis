import { shine } from '../../src/rescue-ui.mjs';

// Keep the crest above the title. The ends fade out inside the painted
// cloud banks, before the skyline. All heights use a 320 px reference sky.
const cx = 195, cy = 218, radius = 171;
const bands = ['#ff8093', '#ffb46b', '#fff88a', '#94f6a3', '#75fafa', '#8db4ff', '#dfabff'];
const layers = new WeakMap();

function arch(c, opacity = 1) {
  const stroke = (r, thickness, color, alpha) => {
    const mist = c.createLinearGradient(0, 78, 0, 211);
    mist.addColorStop(0, color);
    mist.addColorStop(.48, color);
    mist.addColorStop(1, color + '00');
    c.globalAlpha = opacity * alpha;
    c.strokeStyle = mist;
    c.lineWidth = thickness;
    c.beginPath();
    c.arc(cx, cy, r, Math.PI, 2 * Math.PI);
    c.stroke();
  };

  for (let i = 0; i < 12; i++) stroke(radius, 34 + i * 3, '#fff9df', .065 - .004 * i);
  for (let i = 0; i < bands.length; i++) {
    const r = radius + (3 - i) * 4.3;
    stroke(r, 7.3, bands[i], .29);
    stroke(r, 4.5, bands[i], .76);
  }
  stroke(radius + 15, 1.5, '#fff8e1', .68);
  stroke(radius - 15, 1.2, '#fff8ff', .5);
  c.globalAlpha = opacity;
}

function paintedArch(art) {
  let image = layers.get(art);
  if (image) return image;
  image = art.canvas?.();
  if (!image) return null;
  image.width = 390 * 1.5;
  image.height = cy * 1.5;
  const layer = image.getContext('2d');
  layer.scale(1.5, 1.5);
  arch(layer);
  layers.set(art, image);
  return image;
}

function glint(c, angle, r, size) {
  const x = cx - r * Math.cos(angle);
  const y = cy - r * Math.sin(angle);
  shine(c, x, y, size, '#fffcdc');
  shine(c, x + 5, y + 5, size * .32);
}

export function drawRainbow(c, art, horizon, time, age) {
  if (!(age > 0)) return;
  const t = Math.min(1, age / 1.05);
  const fade = t * t * (3 - 2 * t);
  const image = paintedArch(art);
  c.save();
  c.scale(1, horizon / 320);
  c.translate(0, 8 * (1 - fade));
  c.globalAlpha = fade;
  if (image) c.drawImage(image, 0, 0, 390, cy);
  else arch(c, fade);

  // A single glimmer travels between the clouds when the reward arrives.
  // Later rounds pass Infinity, leaving only a few slow points of light.
  if (t < 1) {
    c.globalAlpha = Math.sin(t * Math.PI);
    for (let i = 0; i < 3; i++) glint(c, .33 + t * 2.48 - i * .085, radius, 13 - i * 4);
  }
  for (let i = 0; i < 7; i++) {
    const pulse = .5 + .5 * Math.sin(time * 2.1 + i * 4.8);
    const r = radius + (i % 2 ? 1 : -1) * (11 + (i * 7) % 12);
    c.globalAlpha = fade * pulse;
    glint(c, .42 + i * .385, r, 3 + pulse * 4);
  }
  c.restore();
}
