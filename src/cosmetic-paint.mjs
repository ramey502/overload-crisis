// All coordinates below are canvas artwork coordinates. The simulation never imports this module.
import { createArtCanvas } from './art-textures.mjs';
import { DEFAULT_COSMETICS } from './cosmetic-catalog.mjs';

let active;
let activeVehicle;
export function bindCosmetics(inventory, getVehicle) {
  active = inventory;
  activeVehicle = getVehicle;
}
export function loadout(vehicleId) {
  return active?.equipped(vehicleId || activeVehicle?.()) || DEFAULT_COSMETICS;
}
export function resolveYard(art, vehicleId, appearance = loadout(vehicleId)) {
  return (appearance.scene === 'scene-night' && art?.night) || art?.yard;
}

const paint = {
  'vehicle-garden': [38, 153, 111],
  'vehicle-festival': [198, 57, 48],
  'vehicle-city': [82, 82, 174],
};
const styled = new Map();
const TAU = Math.PI * 2;
function star(ctx, x, y, size, color) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2,
      radius = i % 2 ? size * 0.46 : size;
    const px = x + Math.cos(angle) * radius,
      py = y + Math.sin(angle) * radius;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
function flower(ctx, x, y, size) {
  ctx.fillStyle = '#fff3c7';
  for (let i = 0; i < 5; i++) {
    const angle = (i * TAU) / 5;
    ctx.beginPath();
    ctx.arc(
      x + Math.cos(angle) * size * 0.58,
      y + Math.sin(angle) * size * 0.58,
      size * 0.45,
      0,
      TAU,
    );
    ctx.fill();
  }
  ctx.fillStyle = '#edac28';
  ctx.beginPath();
  ctx.arc(x, y, size * 0.36, 0, TAU);
  ctx.fill();
}

export function drawCargoMark(ctx, shape, id) {
  if (!id || id === 'cargo-classic') return;
  const { width: w, height: h } = shape;
  const size = Math.min(9, w * 0.16, h * 0.24, shape.id === 'stool' ? 6 : 20);
  const x = w * 0.16,
    y = shape.id === 'stool' ? -h * 0.38 : shape.id === 'gramophone' ? h * 0.35 : h * 0.1;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.12);
  const fill = id === 'cargo-garden' ? '#38824b' : id === 'cargo-gift' ? '#bd403a' : '#f0af29';
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#fff4cb';
  ctx.lineWidth = size * 0.17;
  ctx.beginPath();
  ctx.roundRect(-size * 1.3, -size * 0.78, size * 2.6, size * 1.56, size * 0.22);
  ctx.fill();
  ctx.stroke();
  if (id === 'cargo-garden') flower(ctx, 0, 0, size * 0.64);
  else if (id === 'cargo-gift') {
    ctx.strokeStyle = '#ffdf8d';
    ctx.lineWidth = size * 0.24;
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.lineTo(size, 0);
    ctx.moveTo(0, -size * 0.72);
    ctx.lineTo(0, size * 0.72);
    ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * size * 0.34, -size * 0.27, size * 0.38, size * 0.21, side * 0.4, 0, TAU);
      ctx.stroke();
    }
  } else star(ctx, 0, 0, size * 0.7, '#7b431d');
  ctx.restore();
}

function styledVehicle(vehicle, appearance, deckY, baseDraw) {
  const key = [
    vehicle.id,
    vehicle.deckWidth,
    appearance.vehicle,
    appearance.wheel,
    appearance.handle,
    appearance.decal,
  ].join('/');
  if (styled.has(key)) return styled.get(key);
  const canvas = createArtCanvas();
  const left = 180 - vehicle.deckWidth / 2 - 30,
    top = deckY - 90;
  const width = vehicle.deckWidth + (vehicle.id === 'tricycle' ? 160 : 62),
    height = 160;
  canvas.width = width * 2;
  canvas.height = height * 2;
  const c = canvas.getContext('2d');
  c.scale(2, 2);
  c.translate(-left, -top);
  baseDraw(c, vehicle);
  const rgb = paint[appearance.vehicle];
  const needsTint = rgb || appearance.wheel || appearance.handle;
  const pixels = needsTint && c.getImageData?.(0, 0, canvas.width, canvas.height);
  if (pixels?.data) {
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      const y = top + Math.floor(i / 4 / canvas.width) / 2;
      const x = left + ((i / 4) % canvas.width) / 2;
      let tint;
      if (rgb && b > r * 1.18 && b > g * 1.02) tint = rgb;
      if (appearance.wheel && y > deckY + 14 && r > g * 1.02 && g > b * 1.4) tint = [230, 118, 57];
      if (appearance.handle && y < deckY - 8 && x < 180 && r > g * 1.2 && r > b * 1.2)
        tint = [248, 167, 41];
      if (!tint) continue;
      const light = Math.max(r, g, b) / 198;
      for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, tint[k] * light);
    }
    c.putImageData(pixels, 0, 0);
  }
  c.globalCompositeOperation = 'source-atop';
  const deck = deckY + (vehicle.id === 'tricycle' ? 4 : 7);
  if (appearance.vehicle === 'vehicle-garden') {
    for (const sign of [-1, 1]) flower(c, 180 + sign * vehicle.deckWidth * 0.27, deck, 4.5);
  }
  if (appearance.vehicle === 'vehicle-festival' || appearance.vehicle === 'vehicle-city') {
    for (const side of [-1, 1]) {
      c.save();
      c.translate(180 + side * vehicle.deckWidth * 0.26, deck);
      c.rotate(Math.PI / 4);
      c.fillStyle = appearance.vehicle === 'vehicle-city' ? '#a6f7fe' : '#ffdf70';
      c.fillRect(-3, -3, 6, 6);
      c.restore();
    }
  }
  if (appearance.decal === 'decal-star') star(c, 180, deck, 5, '#fff1a1');
  const result = { canvas, left, top, width, height };
  if (styled.size >= 24) styled.delete(styled.keys().next().value);
  styled.set(key, result);
  return result;
}
export function drawStyledVehicle(ctx, vehicle, appearance, deckY, baseDraw, pose) {
  if (
    !vehicle ||
    (!pose?.angle && !paint[appearance.vehicle] && !appearance.wheel && !appearance.handle && !appearance.decal)
  ) {
    baseDraw(ctx, vehicle);
    return;
  }
  const image = styledVehicle(vehicle, appearance, deckY, baseDraw);
  const { canvas, left, top, width, height } = image;
  if (!pose?.angle) {
    ctx.drawImage(canvas, left, top, width, height);
    return;
  }
  // All source slices share the same cached paint and wheel decorations.
  // Their join crosses transparent space between the two wheels.
  const split = pose.split - left, cut = pose.cut - top;
  const loadedX = pose.loadedRight ? split : 0;
  const loadedWidth = pose.loadedRight ? width - split : split;
  const otherX = pose.loadedRight ? 0 : split;
  const otherWidth = width - loadedWidth;
  const pixels = canvas.width / width;
  const lowerHeight = height - cut;
  ctx.drawImage(canvas, 0, 0, canvas.width, cut * pixels, left, top, width, cut);
  ctx.drawImage(canvas, otherX * pixels, cut * pixels, otherWidth * pixels, lowerHeight * pixels,
    left + otherX, pose.cut, otherWidth, lowerHeight);
  ctx.drawImage(canvas, loadedX * pixels, cut * pixels, loadedWidth * pixels, lowerHeight * pixels,
    left + loadedX, pose.cut, loadedWidth, lowerHeight * pose.tireScale);
}
