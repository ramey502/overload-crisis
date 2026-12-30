export const guestNames = ['水手喵', '花花喵', '丝带喵', '海星喵', '蟹蟹喵', '珍珠喵', '船长喵'];

// The same drawings serve as headwear, enamel badges and uncollected silhouettes.
const white = '#fffdf0';
const navy = '#292442';
const ink = '#672a2d';
const gilt = '#ffdc54';

function brushes(c, silhouette = false) {
  const tint = '#93b2c4';
  c.lineJoin = c.lineCap = 'round';
  function shade(top, bottom, ...colors) {
    if (silhouette) return tint;
    const g = c.createLinearGradient(0, top, 0, bottom);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function paint(fill, line, width) {
    if (fill) {
      c.closePath();
      c.fillStyle = silhouette ? tint : fill;
      c.fill();
    }
    if (line) {
      c.strokeStyle = silhouette ? tint : line;
      c.lineWidth = width;
      c.stroke();
    }
  }
  function path(fill, line, width, x, y, ...parts) {
    c.beginPath();
    c.moveTo(x, y);
    for (const p of parts) {
      if (p.length === 2) c.lineTo(...p);
      else if (p.length === 4) c.quadraticCurveTo(...p);
      else c.bezierCurveTo(...p);
    }
    paint(fill, line, width);
  }
  function oval(x, y, rx, ry, fill, line, width = 1, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    paint(fill, line, width);
  }
  function pair(draw) {
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      draw();
      c.restore();
    }
  }
  return { c, shade, path, oval, pair };
}

function sailor({ shade, path, oval }) {
  const blue = shade(2, 9, '#3dbaff', '#2149aa');
  path(blue, navy, 1.15, -8, 3, [-14, 4, -14, 9], [-11, 8], [-10.8, 11], [-6, 5]);
  path(shade(-6, 4, white, '#ecfaff', '#92b9df'), navy, 1.4, -9, 4,
    [-17, -3, -10, -7.5, 0, -7.5], [10, -7.5, 17, -3, 9, 4]);
  path(null, '#80a4cb', .85, 0, -7, [-5, -4.5, -5, 2]);
  path(null, '#80a4cb', .85, 0, -7, [5, -4.5, 5, 2]);
  oval(0, -7.7, 3, 2.55, '#ff4a4f', ink, 1.15);
  oval(-.8, -8.4, 1.1, .6, white);
  path(blue, navy, 1.25, -9.8, 1.6, [0, -1, 9.8, 1.6], [9, 7.2], [0, 5, -9, 7.2]);
  path(null, white, 1, -9, 3.8, [0, 1.5, 9, 3.8]);
  oval(0, 3.1, 3.1, 3.1, gilt, ink, .85);
  oval(-.5, 2.3, 1.5, .8, white);
}

function blossom({ c, shade, path, oval }) {
  path(shade(2, 9, '#98ee46', '#20a26e'), '#245441', 1.5,
    4, 7, [8, .5, 14, 2.4], [14, 10, 4, 7]);
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate(i * Math.PI / 4);
    oval(0, -7.1, 3.95, 5.3, shade(-12, -4, '#fff99e', '#ffce22', '#ff8b00'), '#90431c', 1.15);
    oval(-1, -10, 1.3, .8, white, null, 0, -.5);
    c.restore();
  }
  oval(0, 0, 6.5, 6.5, shade(-6, 6, '#ffab44', '#ee6d13', '#d44a12'), ink, 1.15);
  oval(-1.9, -3.1, 2.6, 1.2, '#ffd465', null, 0, -.32);
  oval(0, 0, 4, 4, '#733328');
  oval(-1, -1.2, 1.45, .95, '#ffda81', null, 0, -.35);
}

function ribbon({ shade, path, oval, pair }) {
  pair(() => {
    path(shade(0, 10, '#a30a39', '#ff4c65'), ink, 1.25, 1, 0,
      [2, 6, 6.3, 10], [7, 6.2], [11.3, 7.5], [9, 3, 4, -.4]);
    path(shade(-8, 6, '#ff91a1', '#ff2d56', '#ca0b3c'), ink, 1.4, 1, -2,
      [12, -12, 14, -7, 12, 3.5], [11.2, 8.6, 6.5, 4.5, 1, 2]);
    path(null, '#ad0e3c', 1, 3, .5, [6, -1.6, 8, -.3]);
    path(null, '#fff1d7', 1.3, 7, -4.5, [10.4, -7.2, 10.8, -4.5]);
  });
  oval(0, -.4, 4.1, 4.45, gilt, ink, 1.15);
  oval(0, -.4, 2.7, 3, shade(-3, 3, '#a5ffff', '#15ccce', '#0565aa'), '#9e4f25', .65);
  oval(-.7, -1.3, 1.1, 1, white);
}

function starfish({ c, shade, path, oval, pair }) {
  path(shade(-12, 11, '#ffdf76', '#ff8a40', '#ff4941'), '#7d2724', 1.45, -4, -4.4,
    [-.9, -15.5, 1.6, -15.3, 4, -4.6], [16.2, -5, 16, -2.2, 6.5, 2.4],
    [11.4, 14, 7, 13, .1, 6.5], [-8.5, 14, -10.4, 13, -6.3, 2.4],
    [-16.7, -3.3, -15.4, -5, -4, -4.4]);
  for (let i = 0; i < 5; i++) {
    c.save();
    c.rotate(i * Math.PI * .4);
    oval(0, -7.5, 1.17, 1.17, '#fff9b1');
    oval(0, -9.9, .57, .57, white);
    c.restore();
  }
  pair(() => {
    oval(2.95, -.6, .95, 1.45, ink);
    oval(4.2, 1.3, 1.25, .75, '#ff4749');
  });
  path(null, ink, .95, -1.4, 1, [0, 3.6, 1.4, 1]);
}

function crab({ shade, path, oval, pair }) {
  const shell = shade(-5, 7, '#aaffec', '#22dfcc', '#008db1');
  pair(() => {
    path(null, navy, 1.8, 5, 1, [9, 1, 11, -3]);
    path(null, navy, 1.65, 6, 3, [11, 1.8, 12, 5.6]);
    path(null, navy, 1.65, 5, 5, [9, 4.8, 9, 8.5]);
    path(shell, navy, 1.25, 11.7, -9, [10.5, -5.5], [8, -8],
      [5, -.4, 14.7, .3, 13.5, -6.5], [13.1, -8, 11.7, -9]);
    oval(12, -5.1, .63, 1.2, white);
  });
  oval(0, 2.1, 8, 5.9, shell, navy, 1.25);
  oval(0, 5.2, 4.65, 1.6, '#8afbf4');
  pair(() => {
    oval(3.1, -3.4, 2.95, 3.5, white, navy, 1.15);
    oval(2.8, -3.2, 1.35, 1.97, navy);
    oval(3.15, -4.15, .48, .52, white);
    oval(5.5, 1.8, 1.45, .92, '#ff7c74');
  });
  path(null, navy, 1, -1.65, 1.5, [0, 4.5, 1.65, 1.5]);
}

function pearl({ shade, path, oval, pair }) {
  const purple = '#502860';
  path(shade(-10, 8, '#ffd7ff', '#cb81f8', '#7942c9'), purple, 1.4, -4, 8,
    [-9, 5, -17, -2, -10, -5], [-10, -9.4, -5, -8.4], [0, -15.7, 5, -8.4],
    [10, -9.4, 10, -5], [17, -2, 9, 5, 4, 8]);
  pair(() => {
    path(null, '#9740b6', 1.15, 1, 6, [1.6, -3.6, 5, -8.1]);
    path(null, '#9740b6', 1.15, 2, 6.4, [5, -.8, 10, -5]);
    path(null, white, .85, 2.2, -7.4, [1.3, -6.6, 1.3, -5.7]);
    oval(7.65, -6.34, 1.25, .66, white, null, 0, .55);
  });
  oval(0, 7.9, 7.4, 2.7, '#eba0f8', purple, 1.15);
  oval(0, 3.4, 5.55, 5.7, shade(-2, 9, white, '#cffffb', '#89bcf9', '#efc2ff'), purple, 1.2);
  oval(-1.6, 1.9, 2.1, 1.8, '#ffffff');
  oval(2.65, 4.25, 1, 1, white);
}

function captain({ shade, path, oval }) {
  path(shade(-10, 3, '#596994', '#2e3669', '#1d1b43'), navy, 1.45, -9.6, 4,
    [-17, -4.6, -12.8, -6.1, -3.8, -9.3], [0, -10.9, 3.8, -9.3],
    [12.8, -6.1, 17, -4.6, 9.6, 4]);
  path(null, '#acccf3', 1.1, -10, -4.2, [-8.3, -5.8, -5.3, -6.5]);
  path(white, navy, 1, -10.8, 1, [0, -1.1, 10.8, 1], [10, 5], [0, 3, -10, 5]);
  path(shade(4, 9, '#495579', '#191536'), navy, 1.2, -10.6, 4.1,
    [0, 2.3, 10.6, 4.1], [9.8, 10.2, -9.8, 10.2, -10.6, 4.1]);
  path(null, gilt, 1.5, -9.5, 4.5, [0, 2.7, 9.5, 4.5]);
  oval(0, -1.7, 5.2, 5.5, navy, gilt, 1.1);
  oval(0, -4.1, 1.24, 1.24, null, gilt, 1.1);
  path(null, gilt, 1.3, 0, -3, [0, 1.6]);
  path(null, gilt, 1.4, -3, -.9, [-2.4, 2.2, 2.4, 2.2, 3, -.9]);
}

const motifs = [sailor, blossom, ribbon, starfish, crab, pearl, captain];
// Head-relative centre, tilt, size and scale within the badge.
const layout = [
  [3, -21.8, .14, 1.07, .73],
  [14, -19.5, .18, .85, .79],
  [-12, -20, -.24, .98, .79],
  [13, -20.6, .21, .89, .84],
  [0, -21.6, -.06, 1.04, .78],
  [-13, -19.5, -.22, .9, .9],
  [1, -22.2, -.08, 1.1, .8],
];

function badge(c, index, earned) {
  const { shade, oval, path } = brushes(c);
  const rim = earned ? shade(-16, 16, '#fffbaa', '#ffcf35', '#ea8020') : '#dbe8ef';
  const center = earned ? shade(-12, 12, '#ffe8ac', white, '#ffe6ae') : '#ecf5fa';
  oval(0, 0, 15.45, 15.45, rim, earned ? '#8b431a' : '#88a5b4', 1.1);
  oval(0, 0, 12.8, 12.8, center, earned ? '#d4872d' : '#b8d0dc', .95);
  path(null, white, 1.35, -11.6, -8.1, [-8.6, -12.6, -3, -13.9]);
  if (earned) oval(9.5, 10.5, 1.65, .65, white, null, 0, -.75);
  const scale = layout[index][4];
  c.scale(scale, scale);
  motifs[index](brushes(c, !earned));
}

// Lazily fill a single 3x sheet per drawing context, one column per guest.
const sheets = new WeakMap();
const cell = 36;
const px = cell * 3;

function stamp(c, art, index, row) {
  let sheet = sheets.get(c);
  if (!sheet && art?.canvas) {
    const canvas = art.canvas();
    if (canvas) {
      canvas.width = px * motifs.length;
      canvas.height = px * 3;
      sheet = { canvas, ctx: canvas.getContext('2d'), filled: [] };
      sheets.set(c, sheet);
    }
  }
  const key = index * 3 + row;
  if (!sheet || !sheet.filled[key]) {
    const ctx = sheet ? sheet.ctx : c;
    ctx.save();
    if (sheet) {
      ctx.translate((index + .5) * px, (row + .5) * px);
      ctx.scale(3, 3);
    }
    if (row === 0) motifs[index](brushes(ctx));
    else badge(ctx, index, row === 1);
    ctx.restore();
    if (!sheet) return;
    sheet.filled[key] = true;
  }
  c.drawImage(sheet.canvas, index * px, row * px, px, px, -cell / 2, -cell / 2, cell, cell);
}

export function drawAccessory(c, index, time = 0, art) {
  if (!motifs[index]) return;
  const [x, y, tilt, size] = layout[index];
  c.save();
  c.translate(x, y + 5);
  c.rotate(tilt + .045 * Math.sin(time * 4.7 + index * 1.9));
  c.translate(0, -5);
  c.scale(size, size);
  stamp(c, art, index, 0);
  c.restore();
}

export function drawToken(c, art, index, x, y, r, earned = true) {
  if (!motifs[index] || !(r > 0)) return;
  c.save();
  c.translate(x, y);
  c.scale(r / 16, r / 16);
  stamp(c, art, index, earned ? 1 : 2);
  c.restore();
}
