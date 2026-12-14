import { roundBox } from '../minigame/draw.mjs';
import { quoteShop } from './shops.mjs';
import { loadout, drawStyledVehicle, drawCargoMark } from './cosmetic-paint.mjs';
import { arrival, emptyPlayfield } from './interaction.mjs';
import { WIDTH, DECK_Y, SHAPES, parcelPose } from './physics.mjs';
import {
  parcelAtlas,
  parcelRects,
  cartRect,
  createArtCanvas,
  cargoSprites,
  vehicleSprites,
} from './art-textures.mjs';
import { canStand, isUpright, localPolygons, parcelBounds } from './shapes.mjs';
import { sackOutline } from './soft-freight.mjs';
import { packingHint } from './loading-freight.mjs';
import { bundleHint } from './bundles.mjs';
import { floorLockTarget, previewJoin, shapeFitHint } from './shape-fits.mjs';
import { drawOnboarding, ROTATION_CHIP } from './onboarding-art.mjs';
import { HEIGHT_LIMIT } from './transport-orders.mjs';
import { landingOrderHint, landingOrderLabel, landingPreviewLabel } from './risk-presentation.mjs';
import { balanceNotice, createLoadBalance, loadMoment, rotatePoint, tiltPose } from './load-balance.mjs';

const CLOSE_ZOOM = 1.35;
const FLOOR_Y = DECK_Y + 56;
const FLOOR_INSET = 24;
const FORECAST_TOP = 56;

function line(ctx, points, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  points.slice(1).forEach((p) => ctx.lineTo(...p));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function outlinedText(ctx, text, x, y, size, color = '#fff2ad') {
  ctx.font = `900 ${size}px -apple-system, "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.22;
  ctx.strokeStyle = '#6b3029';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

let flatTexture;
function flatParcelTexture(shape) {
  if (flatTexture) return flatTexture;
  const texture = createArtCanvas();
  texture.width = shape.width * 3;
  texture.height = shape.height * 3;
  const brush = texture.getContext('2d');
  const [sx, sy, sw, sh] = parcelRects.flat;
  const imageScale = texture.height / sh;
  const left = 84,
    middle = 32,
    right = sw - left - middle;
  const leftWidth = left * imageScale,
    rightWidth = right * imageScale;
  // Extend a plain strip of cardboard; tape, label and corners scale uniformly.
  // Composite once so a shadow is applied to the whole box, never to slice seams.
  brush.drawImage(parcelAtlas, sx, sy, left, sh, 0, 0, leftWidth, texture.height);
  brush.drawImage(
    parcelAtlas,
    sx + left,
    sy,
    middle,
    sh,
    leftWidth,
    0,
    texture.width - leftWidth - rightWidth,
    texture.height,
  );
  brush.drawImage(
    parcelAtlas,
    sx + left + middle,
    sy,
    right,
    sh,
    texture.width - rightWidth,
    0,
    rightWidth,
    texture.height,
  );
  flatTexture = texture;
  return texture;
}

function parcelPath(ctx, shape) {
  ctx.beginPath();
  if (shape.geometry) {
    const polygons = shape.outline
      ? [shape.outline.map(([x, y]) => ({ x, y }))]
      : localPolygons(shape);
    for (const vertices of polygons) {
      ctx.moveTo(vertices[0].x, vertices[0].y);
      for (const p of vertices.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.closePath();
    }
    return;
  }
  ctx.roundRect(-shape.width / 2, -shape.height / 2, shape.width, shape.height, 3);
}
function silhouette(ctx, shape, x, y, angle, fill, stroke) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  parcelPath(ctx, shape);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.restore();
}

function drawShapedFreight(ctx, shape, appearance) {
  const { width: w, height: h, color, tape } = shape;
  const wedge = shape.id === 'wedge';
  const edge = shape.id === 'hex' ? '#264e42' : '#553a2c';
  const fill = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  fill.addColorStop(0, tape);
  fill.addColorStop(0.35, color);
  fill.addColorStop(1, edge);
  parcelPath(ctx, shape);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.shadowColor = 'transparent';
  if (shape.id !== 'hammer') {
    ctx.save();
    ctx.scale(0.88, 0.8);
    if (wedge) ctx.translate(-2, 3);
    ctx.lineWidth = 1.6;
    silhouette(ctx, shape, 0, 0, 0, '#ffedb62a', tape);
    ctx.restore();
  }
  if (wedge) {
    ctx.save();
    ctx.scale(w / 96, h / 54);
    ctx.strokeStyle = '#8344216b';
    ctx.lineWidth = 1.2;
    for (const y of [-14, -5, 4, 13, 20]) {
      ctx.beginPath();
      ctx.moveTo(-48, y);
      ctx.bezierCurveTo(-31, y + 4, -16, y - 5, 48, y + 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#44352f';
    ctx.fillRect(-48, 22, 96, 5);
    ctx.fillStyle = '#846857';
    for (let x = -43; x < 44; x += 7) ctx.fillRect(x, 23, 3, 2);
    ctx.restore();
  } else if (shape.id === 'hex') {
    ctx.save();
    ctx.scale(w / 70, h / 58);
    ctx.fillStyle = '#e2eaca';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ced58a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 21px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#30513a';
    ctx.fillText('茶', 0, 1);
    ctx.restore();
  } else if (shape.id === 'hammer') {
    const rubber = ctx.createLinearGradient(23, -19, 44, 19);
    rubber.addColorStop(0, '#73777b');
    rubber.addColorStop(0.5, '#40464b');
    rubber.addColorStop(1, '#202a33');
    ctx.fillStyle = rubber;
    ctx.fillRect(23, -19, 21, 38);
    ctx.fillStyle = '#9fa6aa';
    ctx.fillRect(27, -13, 12, 3);
    ctx.fillRect(27, 10, 12, 3);
    ctx.fillStyle = '#313b3a';
    ctx.fillRect(-44, -5, 25, 10);
    ctx.fillStyle = '#c18b55';
    for (let x = -40; x < -22; x += 5) ctx.fillRect(x, -4, 2, 8);
    ctx.fillStyle = '#bdc5be';
    ctx.fillRect(17, -5, 6, 10);
  } else {
    for (const [radius, fill, stroke] of [[23, '#2e5061', '#66442a'], [7, '#ecd7a8', '#342e2a']]) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, 2 * Math.PI);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = '#7fb5c4';
    ctx.lineWidth = 1.4;
    for (const radius of [11, 15, 19]) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, -0.4, 5.4);
      ctx.stroke();
    }
  }
  drawCargoMark(ctx, shape, appearance.cargo);
  ctx.restore();
  ctx.shadowColor = 'transparent';
  parcelPath(ctx, shape);
  ctx.strokeStyle = edge;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawSack(ctx, points) {
  const minX = Math.min(...points.map(([x]) => x)), maxX = Math.max(...points.map(([x]) => x));
  const minY = Math.min(...points.map(([, y]) => y)), maxY = Math.max(...points.map(([, y]) => y));
  const fill = ctx.createLinearGradient(minX, minY, maxX, maxY);
  fill.addColorStop(0, '#f6d7a0');
  fill.addColorStop(0.58, '#bd925c');
  fill.addColorStop(1, '#815638');
  ctx.save();
  ctx.beginPath();
  const first = points[0], last = points.at(-1);
  ctx.moveTo((first[0] + last[0]) / 2, (first[1] + last[1]) / 2);
  for (const [i, point] of points.entries()) {
    const next = points[(i + 1) % points.length];
    ctx.quadraticCurveTo(...point, (point[0] + next[0]) / 2, (point[1] + next[1]) / 2);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#704a31';
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#70492b38';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let y = minY + 3; y < maxY; y += 4) {
    ctx.moveTo(minX, y);
    ctx.lineTo(maxX, y + 7);
  }
  ctx.stroke();
  ctx.beginPath();
  for (let x = minX + 3; x < maxX; x += 5) {
    ctx.moveTo(x, minY);
    ctx.lineTo(x + 3, maxY);
  }
  ctx.strokeStyle = '#fff0c352';
  ctx.stroke();
  const [bx, by] = points[3], [cx, cy] = points[4];
  line(ctx, [[bx, by], [cx, cy]], '#68402a', 3.5);
  line(ctx, [[bx - 3, by], [cx - 3, cy]], '#f4d59b', 1.4);
  ctx.beginPath();
  ctx.arc((bx + cx) / 2 - 5, (by + cy) / 2, 2.7, 0, 2 * Math.PI);
  ctx.fillStyle = '#654127';
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

// Artwork and the held silhouette follow the same cargo geometry.
export function drawParcel(ctx, shape, x, y, angle = 0, scale = 1, alpha = 1, ghost = false, appearance = loadout()) {
  const w = shape.width,
    h = shape.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.globalAlpha *= alpha;
  ctx.shadowColor = ghost ? '#fff7e4' : '#51292e55';
  ctx.shadowBlur = ghost ? 3 : 2;
  ctx.shadowOffsetY = ghost ? 0 : 2;
  const shaped = shape.geometry && !shape.artwork;
  if (shape.soft) {
    drawSack(ctx, shape.outline);
  } else if (shaped) {
    drawShapedFreight(ctx, shape, appearance);
  } else if (shape.artwork) {
    ctx.drawImage(cargoSprites[shape.artwork], -w / 2, -h / 2, w, h);
  } else if (shape.id === 'flat') {
    ctx.drawImage(flatParcelTexture(shape), -w / 2, -h / 2, w, h);
  } else {
    ctx.drawImage(parcelAtlas, ...parcelRects[shape.texture || shape.id], -w / 2, -h / 2, w, h);
  }
  ctx.shadowColor = 'transparent';
  if (!shaped) drawCargoMark(ctx, shape, appearance.cargo);
  if (ghost) {
    ctx.lineWidth = 1.7;
    silhouette(ctx, shape, 0, 0, 0, '#a09ae16e', '#fff8ee');
  }
  ctx.restore();
}

const CHOICE_ANGLE = -0.025;
const choiceBounds = (shape) => ({
  width: shape.width * Math.cos(CHOICE_ANGLE) + shape.height * Math.abs(Math.sin(CHOICE_ANGLE)),
  height: shape.height * Math.cos(CHOICE_ANGLE) + shape.width * Math.abs(Math.sin(CHOICE_ANGLE)),
});
const CHOICE_WIDTH = Math.max(...SHAPES.map((shape) => choiceBounds(shape).width));
const CHOICE_HEIGHT = choiceBounds(SHAPES.find((shape) => shape.id === 'tall')).height;

// Stretch only the empty middle of the bed; wheels, handles and engine retain scale.
function drawExtendedBed(ctx, sprite, x, y, width, height, extra, start, end) {
  const left = start * width,
    right = (1 - end) * width;
  ctx.drawImage(sprite, 0, 0, sprite.width * start, sprite.height, x, y, left, height);
  ctx.drawImage(
    sprite,
    sprite.width * start,
    0,
    sprite.width * (end - start),
    sprite.height,
    x + left,
    y,
    width - left - right + extra,
    height,
  );
  ctx.drawImage(
    sprite,
    sprite.width * end,
    0,
    sprite.width * (1 - end),
    sprite.height,
    x + width - right + extra,
    y,
    right,
    height,
  );
}

export function vehiclePreview(vehicle) {
  // Includes the tricycle's decorative cab, which is not a physics support.
  return vehicle.id === 'tricycle'
    ? { center: 228.5, width: vehicle.deckWidth + 117, height: 106 }
    : { center: 180, width: vehicle.deckWidth + 32, height: vehicle.id === 'trolley' ? 124 : 110 };
}

export function drawVehicle(ctx, vehicle, appearance = loadout(vehicle?.id), pose,
  bed = vehicle?.cargoBed, dividerX = bed?.start) {
  drawStyledVehicle(ctx, vehicle, appearance, DECK_Y, drawBaseVehicle, pose);
  if (!bed) return;
  if (bed.type === 'platform') {
    const w = vehicle.deckWidth, x = 180 - w / 2;
    // Inlay the trim below the contact plane so the whole top stays playable.
    roundBox(ctx, x, DECK_Y, w, 6, 2, finish(ctx, x, DECK_Y, 0, 6,
      ['#fff6b4', '#ebb354', '#bc6927', '#793c1b']), '#612b19', 1.2);
    for (const side of [-1, 1]) {
      const edge = 180 + side * (w / 2 - 8);
      roundBox(ctx, edge - 7, DECK_Y, 14, 7, 2, '#1b9787', '#5e301e', 1.1);
      bolt(ctx, edge, DECK_Y + 3.4);
    }
  } else if (bed.type === 'recess') {
    const sideWidth = (vehicle.deckWidth - bed.opening) / 2;
    ctx.fillStyle = '#634635';
    ctx.fillRect(180 - bed.opening / 2, DECK_Y, bed.opening, 5);
    for (const x of [180 - vehicle.deckWidth / 2, 180 + bed.opening / 2]) {
      woodenSupport(ctx, x, DECK_Y - bed.height, sideWidth, bed.height);
    }
  } else if (bed.type === 'bin') {
    bed.heights.forEach((height, i) => {
      const x = i ? 180 + vehicle.deckWidth / 2 - bed.width : 180 - vehicle.deckWidth / 2;
      railPost(ctx, x, DECK_Y - height, bed.width, height, true);
    });
  } else if (bed.type === 'divider') {
    line(ctx, [[bed.min, DECK_Y + 5], [bed.max, DECK_Y + 5]], '#362e25', 3);
    for (let x = bed.min; x <= bed.max; x += 16)
      line(ctx, [[x, DECK_Y + 4], [x, DECK_Y + 6]], '#ffdb89', 2);
    if (dividerX != null) drawDivider(ctx, bed, dividerX);
  }
}

function finish(ctx,x,y,dx,dy,colors) {
  const g=ctx.createLinearGradient(x,y,x+dx,y+dy);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
}
function brass(ctx,x,y,w,h) {
  roundBox(ctx,x,y,w,h,Math.min(2,h/2),
    finish(ctx,x,y,0,h,['#ffffba','#ffba39','#b65811','#ffcc54']),'#611f14',1.15);
}
function bolt(ctx,x,y){
  ctx.beginPath();
  ctx.arc(x,y,2.05,0,Math.PI*2);
  ctx.fillStyle='#ffc644';
  ctx.fill();
  ctx.lineWidth=1;
  ctx.strokeStyle='#693213';
  ctx.stroke();
  ctx.fillStyle='#ffffcf';
  ctx.fillRect(x-1,y-1,1.4,1.3);
}
function woodenSupport(ctx,x,y,w,h) {
  const rim='#4a261b';
  roundBox(ctx,x+.6,y+.6,w-1.2,h-1.2,3,
    finish(ctx,x,y,0,h,['#fee49b','#ce7233','#a04f1e','#703317']),rim,1.6);
  for(let i=0;i<3;i++){
    const t=y+5+i*(h-10)/3;
    const k=(h-10)/3;
    roundBox(ctx,x+4,t,w-8,k-1,1,
      finish(ctx,x,t,0,k,['#ffde88','#e79947','#ce702b']),'#87411f',.85);
    line(ctx,[[x+15,t+3],[x+22,t+4],[x+35,t+3]],'#ffebb279',.8);
    line(ctx,[[x+w-16,t+6],[x+w-30,t+5],[x+w-37,t+7]],'#ab541f93',.9);
  }
  for(const s of [x+3,x+w-12]){
    roundBox(ctx,s,y+2,9,h-4,2,finish(ctx,s,y,9,0,['#0b5757','#91e3ba','#37a088','#085051']),rim,1);
    for(const t of [y+10,y+h-10])bolt(ctx,s+4.5,t);
  }
  brass(ctx,x+.5,y+.25,w-1,5);
  brass(ctx,x+.5,y+h-5,w-1,4.8);
}
function railPost(ctx,x,y,w,h,red) {
  const rim='#4c201a';
  const body=red?['#951325','#ff9876','#ff4d2a','#af1419']:['#b54b0b','#ffe971','#ff9a12','#dd5a0a'];
  roundBox(ctx,x+.7,y+1,w-1.4,h-2,2,finish(ctx,x,y,w,0,body),rim,1.4);
  if(!red) {
    for(let t=y+10;t<y+h-9;t+=8)
      line(ctx,[[x+2,t+4],[x+w-2,t]],'#45292a',3);
  }
  const foot=y+h-10;
  roundBox(ctx,x,foot,w,9.7,1.6,finish(ctx,x,foot,w,0,['#353041','#f5e3cc','#a58872','#493332']),rim,1.4);
  bolt(ctx,x+w/2,foot+5);
  brass(ctx,x,y,w,6);
}
function drawDivider(ctx, bed, x) {
  const top = DECK_Y - bed.height;
  railPost(ctx,x-bed.width/2,top,bed.width,bed.height,false);
  brass(ctx,x-9,top-1,18,8);
  line(ctx,[[x-5,top+3],[x+5,top+3]],'#7b3c20',1.8);
}

// Source pixels in the 1671x941 harbour atlas. The wheels, cab and central
// medallion keep their aspect ratios even when the trolley deck is unfolded.
// [left, top, right, bottom, deckLeft, deckRight, deckTop, leftCut, rightCut, floor, badgeStart, badgeEnd]
const fleetRects = {
  trolley: [23,62,791,467,84,782,285,224,610,48,346,493],
  flatbed: [843,207,1646,468,882,1636,285,1062,1450,43,1196,1326],
  tricycle: [25,518,794,896,33,506,731,222,449,49],
  shortbed: [846,713,1651,892,854,1640,720,1100,1390,56,1160,1337],
};
export const vehicleFloor = (vehicle) => fleetRects[vehicle.id][9];
function drawFleetVehicle(ctx, atlas, vehicle) {
  const [x,y,right,bottom,deckLeft,deckRight,line,a,b,floor,emblem,end]=fleetRects[vehicle.id];
  const k=floor/(bottom-line-4);
  const sx=atlas.width/1671, sy=atlas.height/941;
  const start=180-vehicle.deckWidth/2-(deckLeft-x)*k;
  const leftEnd=start+(a-x)*k;
  const rightStart=180+vehicle.deckWidth/2-(deckRight-b)*k;
  const part=(u,v,dx,width)=>ctx.drawImage(atlas,u*sx,y*sy,(v-u)*sx,(bottom-y)*sy,
    dx,DECK_Y-(line-y)*k,width,(bottom-y)*k);
  part(x,a,start,leftEnd-start);
  if (emblem) {
    const badgeWidth=(end-emblem)*k;
    const space=(rightStart-leftEnd-badgeWidth)/2;
    part(a,emblem,leftEnd-.28,space+.56);
    part(emblem,end,leftEnd+space,badgeWidth);
    part(end,b,rightStart-space-.28,space+.56);
  } else part(a,b,leftEnd-.28,rightStart-leftEnd+.56);
  part(b,right,rightStart,(right-b)*k);
}
function drawBaseVehicle(ctx, vehicle) {
  if (vehicleSprites.fleet && fleetRects[vehicle?.id]) {
    drawFleetVehicle(ctx, vehicleSprites.fleet, vehicle);
    return;
  }
  if (vehicle?.id === 'shortbed') {
    const sprite = vehicleSprites.shortbed;
    // Source deck x151..1616, y386; crop origin48,223 and size1579×653.
    const width = 168 / 0.928,
      height = (width * sprite.height) / sprite.width;
    drawExtendedBed(
      ctx,
      sprite,
      180 - vehicle.deckWidth / 2 - width * 0.0652,
      DECK_Y - height * 0.25,
      width,
      height,
      vehicle.deckWidth - 168,
      0.56,
      0.58,
    );
    return;
  }

  if (vehicle?.id === 'tricycle') {
    const sprite = vehicleSprites.tricycle;
    const width = 168 / 0.634,
      height = (width * sprite.height) / sprite.width;
    drawExtendedBed(
      ctx,
      sprite,
      180 - vehicle.deckWidth / 2,
      DECK_Y - height * 0.477,
      width,
      height,
      vehicle.deckWidth - 168,
      0.33,
      0.47,
    );
    return;
  }
  if (vehicle?.id === 'flatbed') {
    const sprite = vehicleSprites.flatbed;
    const width = vehicle.deckWidth / 0.928,
      height = (width * sprite.height) / sprite.width;
    ctx.drawImage(
      sprite,
      180 - vehicle.deckWidth / 2 - width * 0.066,
      DECK_Y - height * 0.411,
      width,
      height,
    );
    return;
  }
  const scale = 156 / 407;
  ctx.drawImage(
    parcelAtlas,
    ...cartRect,
    102 + (cartRect[0] - 1095) * scale,
    DECK_Y + (cartRect[1] - 807) * scale,
    cartRect[2] * scale,
    cartRect[3] * scale,
  );
}

export function drawChoice(canvas, shape) {
  const box = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(box.width * ratio);
  canvas.height = Math.round(box.height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  return drawChoiceInRect(ctx, shape, box.width, box.height);
}

export function drawChoiceInRect(ctx, shape, width, height) {
  const box = { width, height };
  const bounds = choiceBounds(shape);
  // Give compact cargo a readable shelf preview without changing its in-world size.
  // The fixed size curve preserves small/large distinctions across every offer pair.
  const commonScale = Math.min(
    (box.width - 12) / CHOICE_WIDTH,
    (box.height - 12) / CHOICE_HEIGHT,
    1.3,
  );
  const enlargement = Math.min(
    1.8,
    Math.max(1, Math.sqrt(CHOICE_WIDTH / Math.max(bounds.width, bounds.height))),
  );
  const scale = Math.min(
    commonScale * enlargement,
    (box.width - 12) / bounds.width,
    (box.height - 12) / bounds.height,
  );
  const parcelWidth = bounds.width * scale;
  const parcelHeight = bounds.height * scale;
  const x = box.width / 2;
  const y = box.height - 6 - parcelHeight / 2;
  ctx.fillStyle = '#56303735';
  ctx.beginPath();
  ctx.ellipse(box.width / 2, box.height - 4, shape.width * scale * 0.48, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  drawParcel(ctx, shape, x, y, CHOICE_ANGLE, scale);
  return {
    left: x - parcelWidth / 2,
    top: y - parcelHeight / 2,
    width: parcelWidth,
    height: parcelHeight,
  };
}

export function createRenderer(canvas, gameGetter, selectedGetter, environment = {}) {
  const ctx = canvas.getContext('2d');
  const motionPreference =
    environment.reducedMotion == null ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = environment.reducedMotion ?? motionPreference.matches;
  const getBounds = environment.getBounds || (() => canvas.getBoundingClientRect());
  const getPixelRatio = environment.getPixelRatio || (() => devicePixelRatio || 1);
  let cssWidth = 360,
    cssHeight = 492,
    fit = 1;
  const initialZoom = () => {
    const v = gameGetter().vehicle;
    return Math.min(
      CLOSE_ZOOM,
      (WIDTH - 16) / (2 * Math.max(94, v.deckWidth / 2 + 20, v.viewReach || 0)),
    );
  };
  let zoom = initialZoom(),
    bump = 0,
    shake = 0;
  const balance = createLoadBalance();
  let lean = { angle: 0, level: 'level' };
  let pose = tiltPose(gameGetter().vehicle, 0);
  let moment = 0, nextSample = 0;
  const liveTilt = () => !!gameGetter().loadBalance;
  const particles = [],
    shipments = [],
    rings = [],
    wobbles = [];
  const sprites = new Map();
  function cargoSprite(shape) {
    const appearance = loadout(gameGetter().vehicle.id);
    const key = shape.id + '/' + appearance.cargo;
    if (sprites.has(key)) return sprites.get(key);
    const sprite = createArtCanvas();
    sprite.width = (shape.width + 24) * 3;
    sprite.height = (shape.height + 24) * 3;
    const brush = sprite.getContext('2d');
    brush.scale(3, 3);
    drawParcel(brush, shape, (shape.width + 24) / 2, (shape.height + 24) / 2, 0, 1, 1, false, appearance);
    sprites.set(key, sprite);
    return sprite;
  }
  const resize = () => {
    const box = getBounds();
    cssWidth = box.width;
    cssHeight = box.height;
    const dpr = Math.min(getPixelRatio(), 2.5);
    const width = Math.round(cssWidth * dpr), height = Math.round(cssHeight * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    fit = cssWidth / WIDTH;
  };
  if (environment.observeResize !== false) new ResizeObserver(resize).observe(canvas);
  resize();
  function worldTransform() {
    // Zoom around the ground, keeping the wheels above the compact control area.
    ctx.translate(cssWidth / 2, cssHeight - FLOOR_INSET);
    ctx.scale(fit * zoom, fit * zoom);
    ctx.translate(-WIDTH / 2, -FLOOR_Y);
  }
  const worldPoint = (clientX, clientY, screenLift = 0) => {
    const rect = getBounds();
    return rotatePoint({
      x: (clientX - rect.left - cssWidth / 2) / (fit * zoom) + WIDTH / 2,
      y: (clientY - screenLift - rect.top - cssHeight + FLOOR_INSET) / (fit * zoom) + FLOOR_Y,
    }, pose, true);
  };
  const screenPoint = (x, y) => {
    const rect = getBounds();
    const point = rotatePoint({ x, y }, pose);
    return {
      x: rect.left + cssWidth / 2 + (point.x - WIDTH / 2) * fit * zoom,
      y: rect.top + cssHeight - FLOOR_INSET + (point.y - FLOOR_Y) * fit * zoom,
    };
  };
  function rotationGuide(game, selected) {
    const stage = getBounds();
    const point = (x, y) => worldPoint(stage.left + x, stage.top + y);
    const preview = game.placement(selected.shape, selected.x, selected.y, selected.angle, selected.cargo);
    const occupied = game.cargo.map(parcelBounds);
    occupied.push({
      min: { x: preview.x - preview.width / 2, y: preview.y - preview.height / 2 },
      max: { x: preview.x + preview.width / 2, y: preview.y + preview.height / 2 },
    });
    const clear = (x, y, w, h) => {
      const points = [point(x - 3, y - 3), point(x + w + 3, y - 3),
        point(x - 3, y + h + 3), point(x + w + 3, y + h + 3)];
      const min = { x: Math.min(...points.map((p) => p.x)), y: Math.min(...points.map((p) => p.y)) };
      const max = { x: Math.max(...points.map((p) => p.x)), y: Math.max(...points.map((p) => p.y)) };
      // Leave the trolley handle and cab clear as well as the actual colliders.
      if (max.y >= DECK_Y - (x < cssWidth / 2 ? 76 : 43)) return false;
      return !occupied.some(
        (b) => min.x < b.max.x && max.x > b.min.x && min.y < b.max.y && max.y > b.min.y,
      );
    };
    const right = cssWidth - ROTATION_CHIP.width - 8;
    const chip =
      [43, 77, 111]
        .flatMap((y) => [right, 8].map((x) => ({ x, y })))
        .find(({ x, y }) => clear(x, y, ROTATION_CHIP.width, ROTATION_CHIP.height)) ??
      { x: right, y: 43 };
    const target = [98, 124, 150]
      .flatMap((y) => [cssWidth - 24, 24].map((x) => ({ x, y })))
      .find(({ x, y }) => {
        const onChip =
          x + 12 >= chip.x &&
          x - 12 <= chip.x + ROTATION_CHIP.width &&
          y + 12 >= chip.y &&
          y - 12 <= chip.y + ROTATION_CHIP.height;
        return (
          !onChip &&
          clear(x - 12, y - 12, 24, 24) &&
          emptyPlayfield(environment.Matter, game, selected, point(x, y))
        );
      });
    return { chip, target };
  }
  function drawRiskNotice(notice, game, y) {
    const income = notice.kind === 'income';
    const deduction = notice.kind === 'deduction' || notice.kind === 'lean-critical';
    const size = income ? 16 : 13;
    ctx.save();
    ctx.font = `750 ${size}px -apple-system, "PingFang SC", sans-serif`;
    const width = Math.min(
      cssWidth - 16,
      Math.max(...notice.lines.map((line) => ctx.measureText(line).width)) + 28,
    );
    const height = 14 + notice.lines.length * 20;
    const mid = (cssWidth - width) / 2;
    const stage = getBounds();
    const cargo = game.cargo;
    const x =
      [mid, cssWidth - width - 8, 8].find((left) => {
        const points = [
          worldPoint(stage.left + left - 4, stage.top + y - 4),
          worldPoint(stage.left + left + width + 4, stage.top + y - 4),
          worldPoint(stage.left + left - 4, stage.top + y + height + 4),
          worldPoint(stage.left + left + width + 4, stage.top + y + height + 4),
        ];
        const min = { x: Math.min(...points.map((p) => p.x)), y: Math.min(...points.map((p) => p.y)) };
        const max = { x: Math.max(...points.map((p) => p.x)), y: Math.max(...points.map((p) => p.y)) };
        return cargo.every(
          (parcel) => {
            const bounds = parcelBounds(parcel);
            return (
            max.x <= bounds.min.x ||
            min.x >= bounds.max.x ||
            max.y <= bounds.min.y ||
            min.y >= bounds.max.y);
          },
        );
      });
    // On a short screen a tall stack may leave only a narrow strip at the side.
    // Keep the price feedback there without hiding a parcel or its check mark.
    if (x == null && game.bundles && income && notice.lines.length === 1) {
      const price = notice.lines[0].match(/\+¥\d+$/)?.[0];
      if (price) {
        ctx.restore();
        if (price !== notice.lines[0]) drawRiskNotice({ ...notice, lines: [price] }, game, y);
        return;
      }
    }
    const left = x ?? mid;
    ctx.beginPath();
    ctx.roundRect(left, y, width, height, 10);
    ctx.fillStyle = income ? '#6b3029' : deduction ? '#ffe6cc' : '#fff3d4';
    ctx.strokeStyle = income ? '#ffda86' : '#713a2d';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [i, line] of notice.lines.entries()) {
      ctx.fillStyle = income ? '#fff0a1' : deduction && i === 0 ? '#94392e' : '#553028';
      ctx.fillText(line, left + width / 2, y + 17 + i * 20, width - 12);
    }
    ctx.restore();
  }
  function drawLandingOrder(label, hint, active) {
    ctx.save();
    ctx.font = '750 12px -apple-system, "PingFang SC", sans-serif';
    const width = Math.min(cssWidth - 16, Math.max(ctx.measureText(label).width, ctx.measureText(hint).width) + 26);
    ctx.beginPath();
    ctx.roundRect((cssWidth - width) / 2, FORECAST_TOP, width, hint ? 42 : 27, 13);
    ctx.fillStyle = active ? '#174839' : '#34475e';
    ctx.fill();
    ctx.strokeStyle = active ? '#9ee7a8' : '#cde1f7';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = active ? '#e6ffce' : '#ecf5ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cssWidth / 2, FORECAST_TOP + 14, width - 16);
    if (hint) {
      ctx.font = '650 11px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(hint, cssWidth / 2, FORECAST_TOP + 30, width - 16);
    }
    ctx.restore();
  }
  function cartShadow(bob) {
    ctx.save();
    ctx.translate(0, bob);
    ctx.fillStyle = '#35335a44';
    ctx.beginPath();
    const vehicle = gameGetter().vehicle;
    const preview = vehiclePreview(vehicle);
    ctx.ellipse(
      preview.center,
      pose.y,
      preview.width / 2,
      8,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }
  function drawSpeedBump(x, braked, height) {
    const y = FLOOR_Y - 3;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - 26, y);
    ctx.quadraticCurveTo(x - 16, y - height, x - 9, y - height);
    ctx.lineTo(x + 9, y - height);
    ctx.quadraticCurveTo(x + 16, y - height, x + 26, y);
    ctx.closePath();
    ctx.fillStyle = '#494143';
    ctx.fill();
    ctx.clip();
    for (let i = -20; i < 24; i += 15)
      line(ctx, [[x + i - 5, y + 2], [x + i + 3, y - height - 1]], braked ? '#b6dc85' : '#f1bb4f', 7);
    ctx.restore();
  }
  function drawReleaseLimit(point) {
    const y = screenPoint(point.x, point.y).y - getBounds().top;
    if (y < 0 || y > cssHeight) return;
    ctx.save();
    ctx.setLineDash([6, 5]);
    const guide = [[0, y], [cssWidth, y]];
    line(ctx, guide, '#3f302965', 2.5);
    line(ctx, guide, '#fff4d7', 1.15);
    ctx.setLineDash([]);
    outlinedText(ctx, '可轻放到这里', cssWidth - 56, Math.min(y + 13, cssHeight - 6),
      10, '#fff5df');
    ctx.restore();
  }
  function ghost(selected, order) {
    if (!selected || (selected.cargo && !selected.dragging)) return;
    const { shape, x, y, angle, visualAngle, dragging } = selected;
    const game = gameGetter();
    const pos = game.placement(shape, x, y, angle, selected.cargo);
    const inZone = order && pos.supported && pos.x >= order.left && pos.x <= order.right;
    const turnNeeded = order?.upright && !isUpright(pos);
    const aligned = inZone && !turnNeeded;
    const join = previewJoin(game, shape, pos, angle);
    ctx.save();
    const lift = reduced ? 1 : arrival(selected.age);
    drawParcel(ctx, shape, pos.x, pos.y, dragging ? angle : visualAngle, 0.94 + lift * 0.06, 0.9, true);
    const hintY = pos.y - pos.height / 2 - 13;
    const hintX = Math.max(86, Math.min(274, pos.x));
    if (!pos.supported) outlinedText(ctx, '小心，下面没有支撑', hintX, hintY, 10, '#ffe2aa');
    else if (dragging && join) outlinedText(ctx, '斜面对齐 · 放下拼平', hintX, hintY, 11, '#ffde86');
    else if (dragging && pos.lockAligned) outlinedText(ctx, '贴准斜面脚 · 落稳 +¥30', hintX, hintY, 11, '#ffde86');
    else if (turnNeeded && (dragging || selected.age > 0.15))
      outlinedText(ctx, canStand(shape) ? '旋转后立着放' : '细长货物可接这单', hintX, hintY, 11, '#ffe2aa');
    else if (dragging && aligned)
      outlinedText(ctx, `对准了 · 落稳 +¥${order.prize}`, hintX, hintY, 11, '#c7ff9a');
    ctx.restore();
    return dragging ? pos.guide : null;
  }
  return {
    resize,
    worldPoint,
    screenPoint,
    get balanceNotice() { return liveTilt() ? balanceNotice(lean.level, lean.angle) : null; },
    reducedMotion: reduced,
    heldPlacement(selected, clientX, clientY) {
      const { shape, angle } = selected;
      const visualAngle = angle + pose.angle;
      const halfWidth = (Math.abs(Math.cos(visualAngle)) * shape.width +
        Math.abs(Math.sin(visualAngle)) * shape.height) / 2;
      const halfHeight = (Math.abs(Math.sin(visualAngle)) * shape.width +
        Math.abs(Math.cos(visualAngle)) * shape.height) / 2;
      // Clamp in screen space first. At a tilt, raising the preview also changes
      // its inverse-projected X. The release and the preview use the same pose.
      const rect = getBounds();
      const offset = selected.grabOffset ?? { x: 0, y: -44 };
      const point = clientX === undefined
        ? screenPoint(selected.x, selected.y)
        : { x: clientX + offset.x, y: clientY + offset.y };
      const scale = fit * zoom;
      const halfSpan = Math.max(0, cssWidth / 2 - 6 - halfWidth * scale);
      const mid = rect.left + cssWidth / 2;
      const x = Math.max(mid - halfSpan, Math.min(mid + halfSpan, point.x));
      const y = Math.max(point.y, rect.top + 49 + halfHeight * scale);
      const world = worldPoint(x, y);
      return gameGetter().placement(shape, world.x, world.y, angle, selected.cargo);
    },
    reset() {
      shipments.length = 0;
      particles.length = 0;
      rings.length = 0;
      wobbles.length = 0;
      zoom = initialZoom();
      balance.reset();
      lean = { angle: 0, level: 'level' };
      pose = tiltPose(gameGetter().vehicle, 0);
      moment = nextSample = 0;
      bump = 0;
      shake = 0;
    },
    clearWobble() {
      wobbles.length = 0;
    },
    effect(event) {
      if (event.type === 'shipment' && !reduced) {
        for (const item of event.items) shipments.push({ ...item, age: 0 });
      }
      if (['drop', 'stable', 'lost', 'finished'].includes(event.type)) wobbles.length = 0;
      if (event.type === 'skill-bridge' && !reduced)
        for (const point of event.points) rings.push({ ...point, age: 0, support: true });
      if (event.type === 'turn' && !reduced)
        rings.push({ x: event.x, y: event.y, age: 0, turn: true });
      const award = event.fit ?? event.landing;
      if (award && !reduced)
        rings.push({ x: award.x, y: award.y, age: 0, support: true });
      if (event.type === 'wobble' && !reduced) wobbles.push({ x: event.x, y: event.y, age: 0 });
      if (event.type === 'impact') {
        bump = Math.min(1.7, event.speed * 0.17);
        shake = reduced ? 0 : Math.min(1.4, event.speed * 0.11);
        if (!reduced) {
          rings.push({ x: event.x, y: event.y, age: 0 });
          for (let i = 0; i < 7; i++)
            particles.push({
              x: event.x + (Math.random() - 0.5) * 24,
              y: event.y,
              vx: (Math.random() - 0.5) * 75,
              vy: -12 - Math.random() * 35,
              life: 0.35 + Math.random() * 0.2,
              age: 0,
            });
        }
      }
    },
    render(dt, time, departure = 0, hint = null, notice = null) {
      const game = gameGetter(),
        selected = selectedGetter();
      const order = game.landingOrder;
      const fitHint = shapeFitHint(game, selected);
      const road = game.roadProgress;
      const bundle = game.bundles && game.phase === 'ready' ? bundleHint(game, selected) : null;
      const landingLabel = bundle ? bundle[0] : road != null ? (game.brakedBump >= 0 ? `第${game.brakedBump + 1}坎减速 · 近路 +15%`
        : game.canBrake ? `下一坎向${game.nextBumpSide}晃 · 可刹一次` : `发车 · ${game.route.name}`)
        : order ? landingOrderLabel(order) : fitHint || packingHint(game, selected) || landingPreviewLabel(game.nextLandingSide);
      const landingHint = bundle ? bundle[1] : order ? landingOrderHint(order) : '';
      const noticeY = FORECAST_TOP + (landingHint ? 50 : landingLabel ? 36 : 0);
      if ((order?.upright || fitHint || selected?.shape.soft) && hint?.kind === 'rotation') hint = null;
      const tilted = liveTilt();
      const holding = environment.isHolding?.() ?? selected?.dragging;
      const cargo = game.cargo;
      if (tilted && !holding && game.phase !== 'finished') {
        if (game.elapsed >= nextSample) {
          moment = loadMoment(game, environment.Matter.Query, cargo);
          nextSample = game.elapsed + 0.025;
        }
        lean = balance.advance(moment, dt, motionPreference?.matches ?? reduced);
        const physicalLean = game.cargoBed?.type === 'rocker' ? game.deckSlope * 0.42 : lean.angle;
        pose = tiltPose(game.vehicle, physicalLean + (reduced || road == null ? 0 : game.roadTilt ?? 0));
      }
      // Use the actual visible stack and preview, avoiding the old double headroom reserve.
      const offerHeight = Math.max(0, ...game.offers.map(shape => shape.height));
      let sceneTop = game.top - Math.min(100, offerHeight + 34);
      if (selected) {
        const preview = game.placement(selected.shape, selected.x, selected.y, selected.angle, selected.cargo);
        sceneTop = Math.min(
          sceneTop,
          preview.y - preview.height / 2 - 28,
        );
      }
      let reach = Math.max(94, game.vehicle.deckWidth / 2 + 20, game.vehicle.viewReach || 0);
      for (const parcel of cargo) {
        const { min, max } = parcelBounds(parcel);
        if (min.y > DECK_Y) continue;
        if (!tilted) {
          reach = Math.max(reach, WIDTH / 2 - min.x, max.x - WIDTH / 2);
          continue;
        }
        for (const x of [min.x, max.x]) {
          for (const y of [min.y, max.y]) {
            const display = rotatePoint({ x, y }, pose);
            reach = Math.max(reach, Math.abs(display.x - WIDTH / 2) + 4);
            sceneTop = Math.min(sceneTop, display.y - 46);
          }
        }
      }
      const targetZoom = Math.min(
        CLOSE_ZOOM,
        Math.max(100, cssHeight - FLOOR_INSET - 28) / ((FLOOR_Y - sceneTop) * fit),
        (cssWidth - 16) / (2 * reach * fit),
      );
      // Keep the cart anchored above the controls even for unlimited tall runs.
      // Fit the complete stack by zooming; never pan the wheels out of the stage.
      // Preserve camera and touch coordinates while the player's finger is down.
      if (!holding && game.phase !== 'finished') {
        const easing = 1 - Math.exp(-dt * (targetZoom < zoom ? 6 : 3));
        zoom += (targetZoom - zoom) * easing;
      }
      if (selected) {
        selected.age = (selected.age || 0) + dt;
        selected.visualAngle = reduced
          ? selected.angle
          : selected.visualAngle +
            (selected.angle - selected.visualAngle) * (1 - Math.exp(-dt * 22));
      }
      const dpr = canvas.width / cssWidth;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);
      ctx.save();
      if (!tilted && shake > 0.02) {
        ctx.translate(Math.sin(time * 75) * shake, Math.cos(time * 63) * shake);
        shake *= Math.exp(-dt * 12);
      }
      worldTransform();
      if (road != null && !reduced) {
        if (game.route.bumps) {
          const frontWheel = tiltPose(game.vehicle, 0).x;
          game.route.bumps.forEach(({ hit }, i) => {
            const x = frontWheel + road * 16 + (hit - game.phaseTime) * 160;
            drawSpeedBump(x, game.brakedBump === i, i === 0 ? 10 : 17);
          });
        }
        ctx.translate(road * 16, -5 * Math.sin(road * Math.PI));
      }
      if (departure > 0) {
        const p = Math.min(1, departure);
        const distance = cssWidth / (2 * fit * zoom) + reach + 32 / (fit * zoom);
        ctx.translate(distance * p * p * (3 - 2 * p), 0);
      }
      const bob = reduced || tilted ? 0 : Math.sin(time * 26) * bump;
      cartShadow(bob);
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.angle);
      ctx.translate(-pose.x, -pose.y);
      if (game.transportOrder?.id === 'low' && game.phase !== 'finished') {
        ctx.save();
        ctx.setLineDash([6, 5]);
        const half = game.vehicle.deckWidth / 2;
        line(ctx, [[180 - half, HEIGHT_LIMIT], [180 + half, HEIGHT_LIMIT]], '#9a4f25', 2.4);
        ctx.setLineDash([]);
        outlinedText(ctx, '限高', 180 - half + 15, HEIGHT_LIMIT - 8, 10, '#fff0ae');
        ctx.restore();
      }
      ctx.save();
      ctx.translate(0, bob);
      drawVehicle(ctx, game.vehicle, loadout(game.vehicle.id), pose, game.cargoBed, null);
      if (game.divider) {
        const draft = environment.dividerPreview?.();
        drawDivider(ctx, game.cargoBed, draft ?? game.divider.position.x);
      }
      ctx.restore();
      const sale = quoteShop(game);
      for (const p of cargo) {
        ctx.save();
        if (p === selected?.cargo && selected.dragging) ctx.globalAlpha = 0.25;
        if (p.soft) {
          drawSack(ctx, sackOutline(p.soft.nodes));
          ctx.restore();
          continue;
        }
        const { x, y, angle } = parcelPose(p);
        ctx.translate(x, y);
        ctx.rotate(angle);
        const packed = sale?.ready && sale.group.includes(p);
        if (packed) {
          ctx.shadowColor = '#fff483';
          ctx.shadowBlur = 9;
        }
        ctx.drawImage(
          cargoSprite(p.shape),
          -(p.shape.width + 24) / 2,
          -(p.shape.height + 24) / 2,
          p.shape.width + 24,
          p.shape.height + 24,
        );
        if (packed) {
          ctx.shadowBlur = 0;
          ctx.translate(p.shape.width * 0.33, -p.shape.height * 0.33);
          ctx.rotate(-angle);
          ctx.fillStyle = '#278062';
          ctx.strokeStyle = '#ffefb7';
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.arc(0, 0, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-4, 0);
          ctx.lineTo(-1, 3);
          ctx.lineTo(4, -3);
          ctx.stroke();
        }
        ctx.restore();
      }
      for (let i = shipments.length - 1; i >= 0; i--) {
        const item = shipments[i];
        item.age += dt;
        const t = Math.min(1, item.age / 0.43);
        if (t === 1) {
          shipments.splice(i, 1);
          continue;
        }
        const { shape, x, y, angle } = item;
        const w = shape.width + 24, h = shape.height + 24;
        ctx.save();
        ctx.translate(x + (292 - x) * t * t, y - 105 * t);
        ctx.scale(1 - 0.72 * t * t, 1 - 0.72 * t * t);
        ctx.rotate(angle * (1 - t));
        ctx.globalAlpha = 1 - t * t;
        ctx.drawImage(cargoSprite(shape), -w / 2, -h / 2, w, h);
        ctx.restore();
      }
      if (order) {
        const { left, right } = order;
        const y = DECK_Y + 6;
        const bracket = [[left, y - 5], [left, y], [right, y], [right, y - 5]];
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        line(ctx, bracket, '#123e31', 7);
        line(ctx, bracket, '#adf48c', 3.5);
      }
      const lockX = selected ? floorLockTarget(game, selected.shape, selected.angle) : null;
      if (lockX !== null) {
        ctx.beginPath();
        ctx.arc(lockX, DECK_Y + 5, 5, 0, 2 * Math.PI);
        ctx.fillStyle = '#ffdb7e';
        ctx.fill();
        ctx.strokeStyle = '#723d28';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const releaseLimit = ghost(selected, order);
      for (let i = wobbles.length - 1; i >= 0; i--) {
        const cue = wobbles[i];
        cue.age += dt;
        if (cue.age > 0.45) {
          wobbles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.sin((cue.age / 0.45) * Math.PI) * 0.8;
        ctx.lineCap = 'round';
        for (let j = 0; j < 2; j++) {
          const x = cue.x + j * 6;
          line(
            ctx,
            [
              [x, cue.y - 7 - j],
              [x + 2, cue.y],
              [x, cue.y + 7 + j],
            ],
            '#fff2bd',
            2,
          );
        }
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.age += dt;
        const life = ring.support ? 0.55 : 0.25;
        if (ring.age > life) {
          rings.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = (1 - ring.age / life) * (ring.support ? 1 : 0.8);
        const supportRadius = 6 + ring.age * 22;
        ctx.beginPath();
        ctx.ellipse(
          ring.x,
          ring.y,
          ring.support ? supportRadius : ring.turn ? 5 + ring.age * 55 : 9 + ring.age * 75,
          ring.support ? supportRadius : ring.turn ? 5 + ring.age * 55 : 2 + ring.age * 13,
          0,
          0,
          Math.PI * 2,
        );
        ctx.strokeStyle = ring.support ? '#ffdc82' : '#fff4ce';
        ctx.lineWidth = ring.support ? 3 : 2;
        ctx.stroke();
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age > p.life) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 90 * dt;
        ctx.globalAlpha = (1 - p.age / p.life) * 0.9;
        ctx.fillStyle = i % 2 ? '#fff4c3' : '#ffcf5d';
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.age * 4);
        ctx.fillRect(-1.5, -1.5, 3, 3);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      if (releaseLimit) drawReleaseLimit(releaseLimit);
      if (landingLabel && !hint) drawLandingOrder(landingLabel, landingHint, !!order);
      if (hint && !(game.deliveryRun && (hint.kind === 'intro' || hint.kind === 'rotation'))) {
        drawOnboarding(ctx, hint, {
          width: cssWidth,
          height: cssHeight,
          deckY: screenPoint(WIDTH / 2, DECK_Y).y - getBounds().top,
          rotation: hint.kind === 'rotation' ? rotationGuide(game, selected) : null,
          order,
          fitHint,
          reduced: motionPreference?.matches ?? reduced,
        });
      } else if (notice) drawRiskNotice(notice, game, noticeY);
      else if (tilted && !holding && game.phase === 'ready') {
        const cue = balanceNotice(lean.level, lean.angle);
        if (cue) drawRiskNotice(cue, game, noticeY);
      }
      bump *= Math.exp(-dt * 6);
    },
  };
}
