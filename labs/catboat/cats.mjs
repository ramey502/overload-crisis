import { drawAccessory } from './guests.mjs';

// All poses share a paw-line origin. Each coat owns one small 3x sprite sheet.
// No pixel reads, filters, SVG or browser globals are needed on a WeChat canvas.
const sheets = new WeakMap();
const sides = [-1, 1];
const cream = '#fff8e6';
const cocoa = '#48232b';
const coats = [
  // Crown, back, shadow, markings, outline, iris.
  ['#ffdc68', '#ff9e2c', '#d95818', '#bd4815', '#732d1b', '#d77817'],
  ['#8391ad', '#43455f', '#272339', '#231f34', '#302036', '#3dbcbb'],
  ['#f2f4fa', '#b1bcd1', '#79869e', '#56637e', '#384060', '#4eabf1'],
  ['#fff3d6', '#ffdaa5', '#dc8861', '#d05f23', '#673635', '#6abb76'],
  ['#fffff5', '#ffecc3', '#e9b388', '#e4a16a', '#855040', '#629efa'],
];

function gradient(c, top, bottom, ...inks) {
  const g = c.createLinearGradient(0, top, 0, bottom);
  inks.forEach((ink, i) => g.addColorStop(i / (inks.length - 1), ink));
  return g;
}

function paint(c, fill, line, thickness) {
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (line) {
    c.lineWidth = thickness;
    c.strokeStyle = line;
    c.stroke();
  }
}

function oval(c, x, y, rx, ry, fill, line, thickness = 1, tilt = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, tilt, 0, 2 * Math.PI);
  paint(c, fill, line, thickness);
}

// Segments are lines, quadratic or cubic curves according to point count.
function path(c, fill, line, thickness, x, y, ...segments) {
  c.beginPath();
  c.moveTo(x, y);
  for (const s of segments) {
    if (s.length === 2) c.lineTo(...s);
    else if (s.length === 4) c.quadraticCurveTo(...s);
    else c.bezierCurveTo(...s);
  }
  paint(c, fill, line, thickness);
}

function mirrored(c, fn) {
  for (const d of sides) {
    c.save();
    c.scale(d, 1);
    fn(d);
    c.restore();
  }
}

function ear(c, p) {
  path(c, gradient(c, -23, -4, p[0], p[1], p[2]), p[4], 1.6, 5, -13,
    [9, -18, 16, -23.5, 20, -22.6], [23.6, -22, 24, -7, 19.4, -3], [6, -10]);
  path(c, gradient(c, -21, -7, '#ae444c', '#ff8980', '#ffc7ab'), '#923d40', .7,
    10, -13, [13.6, -17.7, 18.8, -21.7, 20, -19.5], [22.3, -15, 20, -9, 18.6, -7]);
  path(c, '#fff1c8', null, 0, 12, -12, [15, -16, 18.3, -15.8], [16.6, -14],
    [19, -14.1, 19.7, -12], [17.7, -12.5], [19, -11, 18.9, -9], [15, -9]);
  path(c, null, '#fff3be', .85, 12.5, -18.5, [17, -22.3, 19.7, -21.7]);
}

function forehead(c, coat, p) {
  if (coat === 1 || coat === 3) {
    // A crooked milk blaze separates the two patches, keeping the eyes legible.
    if (coat === 3) {
      oval(c, -14, -10, 15, 15, gradient(c, -18, 5, '#ffbe47', '#ed7122'));
      oval(c, 15, -10, 14, 15, gradient(c, -20, 5, '#66657e', '#30263b'));
    }
    path(c, gradient(c, -15, 6, '#fff4d3', '#fffdf2', '#ffeac9'), null, 0,
      -18, 6, [-15, 2, -7, 2, -4, -5], [-2, -9, -3, -13, .6, -15],
      [0, -11, 3.8, -11, 4.3, -6], [5.2, -.4, 9, 2, 18, 6], [0, 14]);
    return;
  }
  c.globalAlpha = coat === 4 ? .39 : .85;
  path(c, p[3], null, 0, -2.2, -20, [-2, -14, -.9, -10, 0, -7.5],
    [1.9, -13, 2.3, -16, 2.1, -20]);
  mirrored(c, () => {
    path(c, p[3], null, 0, 4.6, -18.2, [7.9, -17.4], [5.3, -15, 3.2, -9],
      [3, -15.5, 4.6, -18.2]);
    path(c, p[3], null, 0, 23, -4, [19.7, -3.6, 16, -.7], [21, -1.4, 24, .3]);
    path(c, p[3], null, 0, 25, 1.6, [21, 1, 17.7, 3.1], [22, 3.1, 24.5, 5.8]);
  });
  c.globalAlpha = 1;
}

function head(c, coat, p) {
  const outline = () => {
    c.beginPath();
    c.moveTo(-5.7, -16.9);
    c.quadraticCurveTo(-6, -18.3, -8, -19.4);
    c.quadraticCurveTo(-4.8, -20, -2, -18.7);
    c.quadraticCurveTo(-2.3, -20.4, -3, -21);
    c.quadraticCurveTo(1, -20.4, 3.2, -17.5);
    c.bezierCurveTo(11, -17.2, 17.8, -12, 21.4, -4);
    c.quadraticCurveTo(22.8, -.8, 25.1, -.4);
    c.quadraticCurveTo(24.7, 1.4, 23.2, 2.2);
    c.quadraticCurveTo(24.7, 3.8, 26, 4);
    c.quadraticCurveTo(25.5, 6.3, 23, 7.1);
    c.quadraticCurveTo(23.8, 8.4, 23.2, 10.8);
    c.lineTo(21, 10);
    c.bezierCurveTo(18.3, 15.4, 11.6, 17, 0, 17);
    c.bezierCurveTo(-10.5, 17, -17.2, 15.8, -21.1, 10.5);
    c.lineTo(-23.1, 11.3);
    c.quadraticCurveTo(-24, 8.5, -23.1, 7.5);
    c.quadraticCurveTo(-25.6, 6.8, -26, 4.5);
    c.quadraticCurveTo(-24.2, 4, -23.2, 2.4);
    c.quadraticCurveTo(-24.7, 2, -25.5, -.2);
    c.quadraticCurveTo(-22.5, -.4, -20.9, -4.8);
    c.bezierCurveTo(-17.7, -12.1, -11.5, -15.6, -5.7, -16.9);
    c.closePath();
  };
  outline();
  c.save();
  c.clip();
  c.fillStyle = gradient(c, -20, 14, p[0], p[1], p[1], p[2]);
  c.fillRect(-28, -22, 56, 42);
  forehead(c, coat, p);
  path(c, gradient(c, -.5, 18, '#fff6df', '#fff9e9', '#ffe5bd', '#edb786'), null, 0,
    -24, 9, [-21, 5.8, -18, 6.8, -15, 5], [-12, 3.4, -6, 6.2, -3.3, .6],
    [-1, -2.1, 1.5, -2.2, 3.5, .8], [6.6, 6.1, 11, 3.4, 16, 5.4],
    [19.6, 7.1, 22.6, 6.5, 24, 9], [22, 19], [-21, 21]);
  mirrored(c, () => {
    path(c, null, '#ffffff86', .8, 5.6, -16, [11, -15.7, 15.7, -10.6]);
    oval(c, 15.4, 6, 5.6, 3.6, '#ff827744', null, 0, -.18);
    oval(c, 15.4, 6, 4.5, 2.6, '#ff6a6a8a', null, 0, -.18);
    for (const x of [14.5, 16.3]) path(c, null, '#ffded1', .65, x, 6.3, [x + .6, 5.2]);
  });
  c.restore();
  outline();
  paint(c, null, p[4], 1.6);
  mirrored(c, () => {
    path(c, null, '#87442b', .8, 17.5, 5.8, [23.4, 3.4, 28.2, 4.7]);
    path(c, null, '#87442b', .8, 17.2, 7.1, [23.3, 7.5, 26.6, 11.1]);
    path(c, null, cream, .65, 15.5, 5.9, [22.7, 3.3, 27, 4.1]);
    path(c, null, cream, .65, 15.6, 7.1, [21.7, 7, 26.1, 10]);
  });
}

function body(c, p) {
  path(c, gradient(c, -28, -4, p[2], p[1], p[0], p[2]), p[4], 1.5, -13, -26,
    [-18, -22, -20, -8, -13, -5], [-9, -2, 9, -2, 14, -5],
    [20, -9, 17, -23, 12, -26]);
  oval(c, 0, -12.5, 11.6, 8.3, gradient(c, -18, -4, '#e5a475', cream, '#f9d3af'));
  path(c, gradient(c, -22, -13, '#9a1e27', '#ff412f', '#cd1230'), '#771d26', 1,
    -16.6, -25, [-17, -18], [-13, -16.9, -9, -17], [-1.5, -12.6],
    [0, -11.5, 1.6, -12.6], [9, -17], [14, -16.9, 16.5, -18], [16, -25]);
  path(c, null, '#ff8360', .9, -9, -18.9, [0, -14.3], [8, -18.6]);
  oval(c, 0, -13.7, 3.6, 3.7, gradient(c, -17.1, -10, '#fff8a8', '#ffcd17', '#e97812'), '#782d16', .8);
  oval(c, -1, -15.3, 1.3, .75, '#fffce1');
  oval(c, 0, -12.6, .9, .9, '#753321');
  path(c, null, '#753321', .65, 0, -12.4, [0, -10.4]);
}

function tail(c, p) {
  const bend = [[25, 7, 26, -13, 21, -17], [18, -19, 15, -16, 16, -13]];
  for (const [width, ink] of [[11, p[4]], [8, gradient(c, -21, 6, p[0], p[1], p[2])]])
    path(c, null, ink, width, 0, 0, ...bend);
  path(c, null, p[3], 3, 9, -1, [10, 2, 10, 5.1]);
  path(c, null, p[3], 3, 16.4, -4, [18, -2, 21.1, -1]);
  path(c, null, '#fff0cc', 7.7, 21.7, -15.8, [20, -19, 15, -17, 16, -13]);
  path(c, null, '#fffaf0', 1.4, 18.4, -19.5, [16, -19.5, 14.6, -17]);
}

function paw(c, p, raised) {
  if (raised) {
    path(c, gradient(c, -4, 7, p[2], p[1], p[0]), p[4], 1.3, -4.5, -2,
      [-4, -6.5, 3.8, -6.7, 4.5, -2], [5, 5], [-4.7, 6]);
  }
  const y = raised ? 5 : 0;
  c.translate(0, y);
  oval(c, 0, 0, 6.4, 4.7, gradient(c, -5, 5, '#fffdf0', '#fff2d5', '#ecb386'), p[4], 1.25);
  for (const x of [-2.1, 1.9]) path(c, null, '#c98965', .7, x, 1, [x - .6, 2, x, 3.7]);
  oval(c, -1.8, -2.4, 2.7, 1, '#fff');
}

function iris(c, p) {
  oval(c, 0, 0, 4.9, 5.9, gradient(c, -5, 6, '#281524', '#53252b', p[5]), '#341929', .7);
  oval(c, 0, -.9, 3.75, 4.15, '#1d1421');
  path(c, null, '#fff2ab', .85, -.5, 4.8, [1.3, 5, 2.7, 3.5]);
  oval(c, -1.9, -3, 1.68, 1.68, '#fff');
  oval(c, .7, -3.9, .64, .64, '#fff9ea');
  oval(c, 2.5, 1.3, .77, .77, '#fff');
}

function mouth(c, expression) {
  if (expression === 1) {
    path(c, '#792337', cocoa, .9, -3.8, 2.5, [0, 2, 3.8, 2.5],
      [3.5, 10.7, -3.3, 10.7, -3.8, 2.5]);
    oval(c, 0, 6.4, 2.1, 1.6, '#ff8993');
  } else if (expression === 2) {
    oval(c, 0, 5.3, 2.65, 3.8, gradient(c, 2, 9, '#491b2b', '#902537'), cocoa, .9);
    oval(c, 0, 7.4, 1.8, 1.4, '#ff8889');
  }
  if (expression !== 2) {
    mirrored(c, () => {
      path(c, '#fff9e8', null, 0, 0, -.3, [0, 4.5, 4.2, 4.4, 5, 2.1]);
      path(c, null, cocoa, .95, 0, .5, [0, 4.5, 4.2, 4.4, 5, 2.1]);
    });
  }
  path(c, gradient(c, -1.3, 1.9, '#ff9f8b', '#ea5063'), '#913635', .58, -1.8, .5,
    [-3.6, -1.9, 3.7, -1.9, 1.8, .5], [0, 2.6, -1.8, .5]);
  oval(c, -.6, -.56, .8, .29, '#ffe2d4');
}

function crown(c) {
  path(c, gradient(c, -12, 2, '#fff8aa', '#ffcf24', '#eb7915'), '#73351b', 1.3,
    -9, 1, [-12, -10], [-5, -6.6], [0, -13], [5, -6.6], [12, -10], [9, 1]);
  for (const x of [-12, 0, 12]) {
    oval(c, x, x ? -10 : -13, 2, 2, '#ffce39', '#803d1d', .8);
    oval(c, x - .5, x ? -10.6 : -13.6, .86, .86, cream);
  }
  path(c, null, '#fff88b', 1.25, -8.8, -1.2, [0, -2.3, 8.8, -1.2]);
  path(c, '#2adad5', '#8a4415', .9, 0, -8.6, [3.3, -5], [0, -1.5], [-3.3, -5]);
  oval(c, -.45, -6, .84, .84, '#fff');
}

function atlas(art, coat) {
  let cache = sheets.get(art);
  if (!cache) sheets.set(art, cache = []);
  if (cache[coat]) return cache[coat];
  const p = coats[coat];
  const sheet = art.canvas();
  const z = 3;
  sheet.width = 188 * z;
  sheet.height = 78 * z;
  const c = sheet.getContext('2d');
  c.scale(z, z);
  c.lineJoin = c.lineCap = 'round';
  const sprites = {};
  function stamp(name, x, y, w, h, ox, oy, draw) {
    c.save();
    c.translate(x + ox, y + oy);
    draw();
    c.restore();
    sprites[name] = (ctx, px = 0, py = 0) =>
      ctx.drawImage(sheet, x * z, y * z, w * z, h * z, px - ox, py - oy, w, h);
  }
  stamp('head', 0, 0, 60, 42, 30, 23, () => head(c, coat, p));
  stamp('ear', 61, 0, 26, 27, 0, 25, () => ear(c, p));
  stamp('body', 88, 0, 40, 32, 20, 31, () => body(c, p));
  stamp('tail', 129, 0, 38, 33, 7, 25, () => tail(c, p));
  stamp('paw', 168, 0, 18, 19, 9, 7, () => paw(c, p, true));
  stamp('foot', 168, 20, 18, 13, 9, 6, () => paw(c, p, false));
  stamp('eye', 0, 44, 20, 21, 10, 10, () => {
    oval(c, 0, 0, 7.15, 7.15, gradient(c, -7, 7, '#d9ab91', '#fff9eb', '#fffaf1'), cocoa, .95);
    path(c, null, cocoa, 1.6, -7, -1, [-6, -9.7, 5.1, -10, 7, -1]);
  });
  stamp('iris', 21, 44, 14, 17, 7, 8, () => iris(c, p));
  stamp('closed', 36, 44, 18, 14, 9, 6, () => {
    path(c, null, cocoa, 1.9, -6.1, -1.1, [-3.1, 3.5, 3.3, 3.5, 6, -1.1]);
  });
  for (let i = 0; i < 3; i++)
    stamp('mouth' + i, 55 + i * 15, 44, 14, 16, 7, 4, () => mouth(c, i));
  stamp('crown', 101, 44, 32, 21, 16, 17, () => crown(c));
  stamp('bow', 135, 44, 26, 18, 5, 6, () => {
    path(c, gradient(c, -3, 8, '#ff6250', '#d51335'), '#801726', 1.1, 0, 0,
      [7, -5, 16, 0, 19, 4], [13, 4], [15, 9], [8, 8, 2, 5, 0, 0]);
    path(c, null, '#ff9680', .85, 4, .3, [8, 0, 11, 2]);
  });
  stamp('sweat', 163, 44, 12, 15, 6, 7, () => {
    path(c, gradient(c, -5, 5, '#edffff', '#63f6ff', '#2380df'), '#2b5879', 1,
      0, -5, [-2, -.9, -4, .4, -3.7, 2.4], [-3.4, 6.7, 3.6, 6.7, 3.7, 2.2],
      [4, .4, 1.8, -1, 0, -5]);
    oval(c, -1.6, 1.9, 1.2, 1.2, '#fff');
  });
  stamp('snooze', 0, 66, 12, 12, 6, 6, () => {
    oval(c, 0, 0, 4.8, 4.8, '#baf3ffbf', '#527888', .65);
    oval(c, -1.8, -1.8, 1.45, 1.45, '#fff');
    oval(c, .4, -3, .5, .5, '#fff');
  });
  for (const i of [0, 1])
    stamp('brow' + i, 14 + i * 12, 66, 10, 8, 5, 4, () => {
      path(c, i ? '#fff4d8' : cocoa, null, 0,
        -3, .4, [-1, -2.4, 1.6, -1.2, 3, .4], [.5, -.2, -3, .4]);
    });
  stamp('leg', 40, 65, 13, 13, 6, 6, () => {
    oval(c, 0, 0, 4.75, 5.2, p[1], p[4], 1.15);
  });
  // The free strip below the mouths fits both parts of a raised paw.
  // Stretch only the foreleg so the pink pads keep their round shape.
  stamp('arm', 56, 65, 28, 13, 5, 6.5, () => {
    path(c, gradient(c, -5, 5, p[0], p[1], p[2]), p[4], 1.2, 0, -4.6,
      [6, -6.5, 14, -3.8, 20, -3.6], [20, 4], [6, 6.5, 1, 4.8],
      [-4, 4, -5, -3, 0, -4.6]);
    path(c, null, '#fff8e6bc', 1.25, 1, -3.1, [5, -4.6, 12, -2.6]);
    path(c, null, p[3], 1.7, 10, 3.4, [12, 1, 11, -.5]);
  });
  stamp('pads', 85, 66, 18, 12, 9, 6, () => {
    oval(c, 0, 0, 6.5, 5, gradient(c, -5, 5, '#fffff4', cream, '#efb58a'), p[4], 1.15);
    oval(c, 0, 1.5, 2.6, 1.75, '#ee7979');
    for (const d of [-1, 0, 1]) oval(c, d * 3.4, d ? -1.3 : -2.5, 1.2, 1.3, '#f88886');
  });
  cache[coat] = sprites;
  return sprites;
}

function raisePaw(c, s, side, x, y, turn) {
  c.save();
  c.scale(side, 1);
  c.save();
  c.translate(13, -16);
  c.rotate(Math.atan2(y + 16, x - 13));
  c.scale(Math.hypot(x - 13, y + 16) / 20, 1.13);
  s.arm(c);
  c.restore();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(1.21, 1.34);
  s.pads(c);
  c.restore();
}

// Draw the reaching paw last, over both coats even when the helper is one
// row behind the sleeper. The shoulder stays fixed to its own body.
export function drawPat(c, art, cat, paw) {
  c.save();
  c.translate(cat.x, -6 - cat.row);
  raisePaw(c, atlas(art, cat.coat), paw.side, paw.x, paw.y, paw.turn);
  c.restore();
}

export function drawCat(c, art, {
  id = 0, coat = 0, time = 0, speed = 0, look = 0, scared = false,
  asleep = false, jump = 0, fat = false, flight, impact = 0, guest,
  wave = 0, waveSide = 1, patSide, brace = 0, relief = 0, surprise = 0, yawn = 0, lean = 0, bubble = 0,
}) {
  const s = atlas(art, coats[coat] ? coat : 0);
  const offset = id * 2.39996;
  // Reach on the way up, tuck at the apex, then bring the paws under the chest.
  const phase = flight ?? 0;
  const reach = jump * (1 - .72 * phase);
  const tuck = jump * (1 - phase * phase);
  const land = Math.max(0, (phase - .55) / .45);
  const rest = asleep ? 1 : land * land * (3 - 2 * land);
  const drive = asleep || flight != null ? 0 : speed * (1 - jump);
  const run = Math.min(1, Math.abs(drive));
  const gait = time * 18 + offset;
  const stride = Math.sin(gait) * run;
  const step = Math.cos(gait) * drive;
  const breath = Math.sin(time * (asleep || flight != null ? 2.5 : 3.8) + offset);
  const facing = look * (1 - rest);
  const tilt = drive * .11 + facing * (.065 + .06 * phase * jump) + lean;
  const shiver = scared ? Math.sin(time * 44 + offset) : 0;
  const stretch = 1 + .025 * breath + .035 * run * Math.sin(gait * 2) + .07 * reach
    + .14 * yawn + .075 * surprise - .055 * relief;
  const bob = 2 * rest - 2.2 * Math.abs(stride) - .8 * reach + 2 * relief;
  const blink = (time + id * 1.917 + 1.2) % (3.4 + (id % 4) * .21);
  c.save();
  c.scale((fat ? 1.07 : 1) * (2 - stretch + .03 * rest), stretch - .13 * rest);
  c.translate(shiver * .75, 0);
  c.save();
  c.translate(10, -10.6 + bob * .35);
  c.rotate(-.16 + .18 * breath + .13 * stride - .37 * jump - .24 * impact);
  s.tail(c);
  c.restore();

  // Only the swinging foot rolls. The supporting sole stays at y=0 even
  // when the sleeping cat flattens its feet under its weight.
  const sole = 4.7 + 1.25 / 2;
  const flat = .1 * rest + .08 * impact;
  const trail = 3.4 * reach * facing;
  for (const d of sides) {
    const lift = Math.max(0, d * stride);
    c.save();
    c.translate(d * (9 + 2.7 * rest + 2 * jump - 3.1 * step) - 2 * drive - trail,
      -sole * (1 - flat) - 4.8 * lift - 3.5 * tuck - .8 * jump);
    if (jump || run) s.leg(c, drive + d * step + trail * .5, -4.7);
    c.rotate(lift * drive * .55 + d * tuck * .4 + facing * reach * .26);
    c.scale(1 + flat * .6, 1 - flat);
    s.foot(c);
    c.restore();
  }

  c.save();
  c.translate(0, bob);
  c.rotate(tilt * .55);
  c.save();
  c.translate(14, -21);
  c.rotate(Math.sin(time * 7 + offset) * .22 - run * .44 + jump * phase * .54);
  s.bow(c);
  c.restore();
  s.body(c);
  for (const d of sides) {
    if (yawn || patSide === d || ((wave || brace) && waveSide === d)) continue;
    c.save();
    c.translate(d * (12.2 + 3.3 * reach - 2.4 * rest - 1.4 * impact),
      -14 - reach * 2 + 1.1 * rest);
    c.rotate(-d * (.12 + reach * 1.38 + (scared ? .8 : 0)) - stride * d * .88 - facing * jump * .33);
    s.paw(c);
    c.restore();
  }

  c.translate(facing * 2.7 + drive * 2.4, -38.6 + 5.6 * rest + 1.4 * impact + .5 * breath - 3 * yawn);
  c.rotate(tilt * .53 + .03 * breath + .04 * shiver + .11 * rest);
  for (const d of sides) {
    c.save();
    c.scale(d, 1);
    c.translate(14, -9);
    const twitch = Math.max(0, Math.sin(time * 4 + offset + d) - .87);
    c.rotate(twitch + (scared ? .46 : .26 * rest) + d * stride * .065 + .15 * impact
      - .23 * surprise + .23 * yawn);
    s.ear(c, -14, 9);
    c.restore();
  }
  s.head(c);
  if (guest != null) drawAccessory(c, guest, time, art);
  else if (fat) {
    c.save();
    c.translate(3, -16 - 8 * surprise);
    c.rotate(.16 - .1 * stride - .42 * surprise);
    s.crown(c);
    c.restore();
  }
  if (scared) s.sweat(c, 22, -5 - Math.abs(shiver) * 1.6);
  c.translate(facing * 1.4, -1.5 - jump * .8);
  for (const d of sides) {
    c.save();
    c.translate(d * 9.7, .15);
    if (relief > .3 || yawn > .26) {
      c.scale(1, -1);
      s.closed(c);
    } else if (asleep || (!scared && !surprise && blink > .04 && blink < .145)) s.closed(c);
    else {
      const wide = scared ? 1.05 : .94 + .22 * surprise;
      c.scale(wide, wide);
      s.eye(c);
      const at = facing * 1.35 - d * .44;
      const irisScale = scared ? .74 : 1 - .44 * surprise;
      if (irisScale !== 1) c.scale(irisScale, irisScale);
      s.iris(c, at, -.25 - .45 * jump);
      if (irisScale !== 1) c.scale(1 / irisScale, 1 / irisScale);
      c.translate(-d, -9.45);
      c.rotate(d * (scared ? .55 : .03));
      if (coat === 1 || (coat === 3 && d === 1)) s.brow1(c);
      else s.brow0(c);
    }
    c.restore();
  }
  const expression = scared || yawn || surprise ? 2 : run > .42 || jump > .12 || wave || relief ? 1 : 0;
  if (yawn) c.scale(1 + yawn * .65, 1 + yawn * .16);
  s['mouth' + expression](c, 0, 5.4);
  if (asleep) {
    const size = .6 + .26 * breath + 1.02 * bubble;
    c.translate(1.5 + 4 * size - 21 * bubble, 5.1 - size * 4);
    c.scale(size, size);
    s.snooze(c);
  }
  c.restore();
  if (yawn) {
    for (const d of sides) raisePaw(c, s, d, 13 + 14 * yawn, -9 - 21 * yawn, d * .24);
  } else if (brace) {
    raisePaw(c, s, waveSide, 13 + 14 * brace, -9 - 10 * brace, .57);
  } else if (wave) {
    const sway = Math.sin(time * 13 + offset);
    raisePaw(c, s, waveSide, 13 + (16 + 4 * sway) * wave, -9 - (21 - 3 * sway) * wave, sway * .42);
  }
  c.restore();
}
