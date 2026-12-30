import { createArtCanvas } from './art-textures.mjs';
import { roundBox } from '../minigame/draw.mjs';
import { gradient, oval, shape, shine } from './rescue-ui.mjs';

// The pier can have many objects visible at once. Paint the detailed shapes
// once at high resolution, leaving only bobbing and glints in the frame loop.
function sprite(width, height, baseline, paint) {
  const image = createArtCanvas();
  image.width = width * 3;
  image.height = height * 3;
  const c = image.getContext('2d');
  c.scale(3, 3);
  c.translate(width / 2, baseline);
  c.lineCap = c.lineJoin = 'round';
  paint(c);
  return image;
}

function goldfish(c) {
  const ink = '#662617';
  function curve(x, y, segments, fill, stroke, width = 1.5) {
    c.beginPath();
    c.moveTo(x, y);
    for (const points of segments) c.bezierCurveTo(...points);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }

  for (let i = 0; i < 12; i++)
    oval(c, 0, 0, 31 - i, 25 - i, '#fff54513');
  const fins = gradient(c, -14, 10, '#ff7429', '#ffb510', '#ff5717');
  curve(-8, -6, [[-9,-14,-5,-16,1,-13], [4,-12,7,-8,8,-7]], fins, ink);
  curve(-6, 7, [[-7,18,1,15,6,8]], fins, ink);
  curve(-8, -1, [
    [-11,-5,-16,-10,-19,-9], [-21,-8,-18,-2,-17,0],
    [-21,6,-21,11,-16,9], [-12,8,-9,4,-8,1],
  ], gradient(c, -10, 10, '#ffeb43', '#ff8017', '#ff4c15'), ink, 1.8);
  curve(-18, -7, [[-17,-7,-14,-5,-13,-4]], null, '#fff79b', 1.35);
  curve(-18, 6, [[-16,5,-13,3,-11,1]], null, '#ffbb17', 1.65);

  // Rounded belly, tangerine rim and a patch of reflected skylight.
  const body = [[-4,-15,13,-15,18,-4], [24,8,9,15,-2,10], [-6,8,-9,5,-12,1],
    [-13,0,-12,-2,-10,-3]];
  curve(-10, -3, body, gradient(c, -12, 11, '#ffdf25', '#fff334', '#ffbc09', '#fb6316'), ink, 1.8);
  curve(-7, 3, [[0,8,10,10,18,2],[17,10,3,15,-7,3]], '#fff9b3');
  curve(-9, -3, [[-2,-11,10,-15,17,-4], [10,-8,3,-9,-9,-3]], '#fffbd4');
  oval(c, 1, -7, 2.8, 1.05, '#fff');
  oval(c, 5, -7.7, 0.8, 0.66, '#fff');
  curve(2, 0, [[-5,-3,-8,0,-4,5],[-1,8,2,6,3,3]],
    gradient(c, -1, 6, '#ffcf22', '#fe6512'), '#b34112', 1.05);
  curve(-4, 1, [[-3,1,-2,1,-1,2]], null, '#ffef66', 1.15);
  oval(c, 9.4, -1.7, 4.25, 5.15, '#fffdf3', '#b45b22', 0.65);
  oval(c, 10.2, -1.5, 3.35, 4.1, '#332031');
  oval(c, 10.7, -0.2, 2.25, 1.9, '#844025');
  oval(c, 9.5, -3.2, 1.48, 1.43, '#fff');
  oval(c, 11.7, -0.2, 0.64, 0.62, '#fff8a8');
  oval(c, 6.3, 4.2, 2.45, 1.35, '#ff7043');
  curve(13.5, 3, [[15,5,16.7,4,17,2.3]], null, ink, 1.3);
}

let fishImage, blockImage;
export function drawFish(c, x, y, s = 1, t = 0) {
  fishImage ??= sprite(64, 52, 26, goldfish);
  const wave = Math.sin(t * 5);
  c.save();
  c.translate(x, y + wave * s * 1.65);
  c.rotate(-0.12 + Math.sin(t * 6.3) * 0.085);
  c.scale(s, s);
  c.drawImage(fishImage, -32, -26, 64, 52);
  if (s > 0.28) {
    shine(c, -13, -11, 4.3 + wave * 2.3);
    shine(c, 15, 10, 3.3 - wave * 2.1, '#fffde3');
  }
  c.restore();
}

function barricade(c) {
  const ink = '#541725';
  // The lid and right-hand face share the same vanishing edges.
  shape(c, [[-41,-58],[-30,-74],[38,-74],[41,-70],[41,-15],[31,-1],[-41,-1]],
    gradient(c, -74, -1, '#da2826', '#921126', '#641831'), ink, 2.6);
  shape(c, [[-40,-59],[-30,-74],[38,-74],[40,-71],[30,-58]],
    gradient(c, -74, -58, '#ffb15e', '#ff3d21'), ink, 1.9);
  for (const x of [-18, 5, 27]) {
    shape(c, [[x,-71.5],[x-8,-60]], null, '#c6361d', 1.5);
    shape(c, [[x+1.5,-72],[x-5,-62]], null, '#ffbf77', 1.2);
  }
  shape(c, [[-27,-72],[34,-72]], null, '#ffe39b', 1.5);
  shape(c, [[34,-55],[39,-62],[39,-24],[34,-17]], '#8c1326', '#601126', 1);
  shape(c, [[34,-49],[38,-54],[38,-48],[34,-42]], '#f83621');
  shape(c, [[34,-32],[38,-37],[38,-31],[34,-25]], '#f83621');
  roundBox(c, -41, -61, 73, 60, 5, gradient(c,-61,-1,'#ff915a','#ee241b','#b61828'), ink, 2.6);
  roundBox(c, -39.5, -59.5, 70, 56, 4, null, '#ffb069', 1.25);
  roundBox(c, -34, -54, 59, 46, 2, gradient(c,-54,-8,'#af101e','#fe371e','#d61123'), '#921323', 1.9);
  for (const x of [-14, 5]) {
    shape(c, [[x,-52],[x,-9]], null, '#a91023', 1.6);
    shape(c, [[x+1,-49],[x+1,-10]], null, '#ff6c43', 1);
  }
  shape(c, [[-36,-58],[13,-58]], null, '#fff2b2', 1.8);
  shape(c, [[-31,-9],[23,-9]], null, '#ff8750', 1.7);
  for (const x of [-35, 26]) for (const y of [-55, -7]) {
    roundBox(c, x-5, y-5, 10, 10, 2.6, gradient(c,y-5,y+5,'#ffe395','#ea7c20','#ad421b'), ink, 1.45);
    oval(c, x, y, 2.4, 2.4, '#722c20');
    oval(c, x, y-0.55, 1.75, 1.65, '#ffd975');
    oval(c, x-0.4, y-1.2, 0.85, 0.75, '#fffbe0');
  }
  // A single raised cross stays legible even on the furthest row.
  c.translate(-4.5,-31);
  const cross = [[-19,-12],[-12,-19],[0,-7],[12,-19],[19,-12],[7,0],
    [19,12],[12,19],[0,7],[-12,19],[-19,12],[-7,0]];
  c.translate(0,2);
  shape(c, cross, '#871123', '#871123', 3);
  c.translate(0,-2);
  shape(c, cross, gradient(c,-18,18,'#fff','#fffce8','#ffd5ae'), '#8e1823', 2.3);
  shape(c, [[-16,-12],[-12,-16],[0,-4],[12,-16],[16,-12]], null, '#fff', 2.6);
}

export function drawBlock(c, x, y, s = 1, t = 0) {
  blockImage ??= sprite(88, 80, 78, barricade);
  c.drawImage(blockImage, x - 44 * s, y - 78 * s, 88 * s, 80 * s);
  if (s > 0.45) {
    // Warm reflection across the lid as the obstacle comes into view.
    const light = 23 * Math.sin(t * 1.4);
    oval(c, x + light * s, y - 72 * s, 6 * s, 0.78 * s, '#fffcd9af');
  }
}
