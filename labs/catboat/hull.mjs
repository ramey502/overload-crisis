// The deck origin is its front edge. All shading lives in boat coordinates
// so the enamel, brass and rope stay together as the boat heels over.
const paintCache = new WeakMap();
const ink = '#50231d';
const tau = 2 * Math.PI;

function ramp(c, y, end, ...colors) {
  const g = c.createLinearGradient(0, y, 0, end);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function paint(c, fill, edge, weight) {
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = weight;
    c.stroke();
  }
}

// A contour can mix straight edges, quadratic curves and cubic curves.
function contour(c, points, fill, edge, weight = 1) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (p.length === 2) c.lineTo(...p);
    else if (p.length === 4) c.quadraticCurveTo(...p);
    else c.bezierCurveTo(...p);
  }
  if (fill) c.closePath();
  paint(c, fill, edge, weight);
}

function disk(c, x, y, r, fill, edge, weight = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  paint(c, fill, edge, weight);
}

function brass(c, y, h) {
  return ramp(c, y, y + h, '#ffe175', '#fff6b1', '#ffbb1a', '#d16604', '#ffae13');
}

function stud(c, x, y, r) {
  disk(c, x, y + .7, r + .45, '#6a2018');
  disk(c, x, y, r, brass(c, y - r, 2 * r), '#873908', .65);
  disk(c, x - r * .28, y - r * .35, r * .32, '#ffffdd');
}

function deck(c) {
  const top = [
    [-165, -5], [-163, -16, -154, -26, -142, -31],
    [-137, -33, -126, -33], [126, -33], [137, -33, 142, -31],
    [154, -26, 163, -16, 165, -5], [162, 5], [-162, 5],
  ];
  contour(c, top, ramp(c, -33, 0, '#ffe4a2', '#e98a2c', '#994018'), ink, 2.8);
  const planks = [
    [-159, -5], [-154, -22, -140, -29], [140, -29],
    [154, -22, 159, -5], [145, 3], [-145, 3],
  ];
  c.save();
  contour(c, planks, ramp(c, -30, 2, '#b8571b', '#f5a23c', '#ffcf75', '#eda042'), '#803b1b', 1.4);
  c.clip();
  const rows = [-29, -23, -16, -8, 1];
  for (let j = 0; j < rows.length - 1; j++) {
    const y = rows[j], h = rows[j + 1] - y;
    contour(c, [[-164, y], [164, y]], null, '#9a491c', 1);
    contour(c, [[-164, y + 1], [164, y + 1]], null, '#ffdc89', .85);
    for (let i = 0; i < 3; i++) {
      const x = -132 + 105 * i + [22, 61, 4, 48][j];
      const shift = x * .022;
      contour(c, [[x, y], [x + shift, y + h]], null, '#b95a1d', .9);
      for (const offset of [-3, 3]) disk(c, x + shift / 2 + offset, y + h / 2, .62, '#aa521d');
    }
    for (let i = 0; i < 8; i++) {
      const x = -159 + i * 42 + Math.sin(i * 3 + j * 2) * 14;
      const mid = y + h * (.5 + .16 * Math.cos(i + j));
      contour(c, [[x, mid], [x + 9, mid - 1.5, x + 16, mid + 1, x + 26, mid]],
        null, i % 3 ? '#bf622450' : '#fff2aeaa', .78);
    }
  }
  c.restore();
  contour(c, [[-154, -21], [-145, -32, -128, -32], [125, -32], [141, -32, 150, -25]],
    null, '#fff2a5', 1.4);
}

function shell(c) {
  const hull = [
    [-163, -4], [-159, 30, -145, 64, -113, 71],
    [-67, 79, 67, 79, 113, 71], [145, 64, 159, 30, 163, -4],
  ];
  c.save();
  contour(c, hull, ramp(c, 20, 75, '#093352', '#154f96', '#123b77', '#0d244f', '#071931'));
  c.clip();

  // The dipping brass stripe follows the curved planking on both cheeks.
  const stripe = [[-165, 11], [-131, 39, -63, 42, 0, 42], [63, 42, 131, 39, 165, 11]];
  const cream = [[-165, -8], ...stripe, [165, -8]];
  contour(c, cream, ramp(c, 4, 44, '#a65835', '#ffe2b4', '#fff7db', '#fff0c6', '#e99748'));
  contour(c, stripe, null, '#713022', 6.4);
  contour(c, stripe, null, '#ed9711', 4.1);
  contour(c, stripe, null, '#fff3a1', 1.25);
  contour(c, [[-146, 32], [-117, 52, -76, 51, -32, 51]], null, '#56a7dc', 1.3);
  contour(c, [[36, 51], [76, 51, 117, 52, 146, 32]], null, '#56a7dc', 1.3);

  const sash = [[-168, 1], [-129, 18, -74, 14, 0, 14], [74, 14, 129, 18, 168, 1]];
  contour(c, [[-168, -12], ...sash, [168, -12]],
    ramp(c, -1, 15, '#a81d24', '#ff6d4c', '#ff342c', '#ce1124'), '#8d2720', 1.4);
  contour(c, [[-155, 9], [-113, 17, -72, 16, -26, 16]], null, '#fffdf0', 1.6);
  contour(c, [[26, 16], [76, 16, 113, 17, 155, 9]], null, '#fffdf0', 1.6);
  const sideShade = c.createLinearGradient(-163, 0, 163, 0);
  for (const [at, color] of [[0, '#7314269c'], [.11, '#7c300400'], [.24, '#fffad625'],
    [.52, '#fea81c00'], [.86, '#91340c00'], [1, '#732523ad']]) sideShade.addColorStop(at, color);
  c.fillStyle = sideShade;
  c.fillRect(-165, -8, 330, 90);
  c.restore();
  contour(c, hull, null, ink, 3);

  // A rounded bright cap rail gives the feet a crisp edge to stand on.
  const cap = [
    [-164, -11], [-122, -1, -77, -1, 0, -1], [77, -1, 122, -1, 164, -11],
    [168, -10, 166, -3], [165, -.4, 161, 0],
    [118, 7, 73, 6, 0, 6], [-73, 6, -118, 7, -161, 0],
    [-165, -.4, -166, -3], [-168, -10, -164, -11],
  ];
  contour(c, cap, ramp(c, -9, 6, '#ffa521', '#ffdc71', '#fff4a4', '#e8870f', '#9d3f0d'), ink, 2);
  contour(c, [[-163, -8], [-119, 1, -79, .6, -4, .6], [79, .6, 119, 1, 163, -8]], null, '#fff9bc', 1.2);
}

// A short twisted hawser, hung between two bronze eyes.
function hawser(c) {
  const curve = [[91, 11], [116, 36, 140, 5]];
  contour(c, curve, null, '#672c1c', 5);
  contour(c, curve, null, '#f4af53', 3.5);
  contour(c, curve, null, '#fff0ab', 1.5);
  for (let i = 1; i < 15; i++) {
    const t = i / 15;
    c.save();
    c.translate(91 + 50 * t - t * t, 11 + 50 * t - 56 * t * t);
    c.rotate(Math.atan2(50 - 112 * t, 50 - 2 * t));
    contour(c, [[-1, -1.55], [.6, -1.2, 1, 1.55]], null, '#aa5927', .88);
    contour(c, [[.1, -1.65], [1, -1.15, 1.7, .6]], null, '#fffce1', .8);
    c.restore();
  }
  stud(c, 91, 11, 3.5);
  stud(c, 140, 5, 3.5);
}

function porthole(c, x) {
  c.save();
  c.translate(x, 25);
  disk(c, 0, 1.4, 14, '#8d442a');
  disk(c, 0, 0, 13.6, brass(c, -14, 28), ink, 1.5);
  disk(c, 0, 0, 10.65, '#803414', '#ffda4b', .9);
  disk(c, 0, .2, 9, ramp(c, -8, 9, '#0d234b', '#096196', '#34cee0', '#92fff1'), '#17293d', 1.2);
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6;
    disk(c, 12 * Math.cos(a), 12 * Math.sin(a), .8, '#974213');
    disk(c, 12 * Math.cos(a), 12 * Math.sin(a) - .38, .48, '#fff4a5');
  }
  contour(c, [[-7, 1], [-7, -4, -3, -7, 2, -6]], null, '#98f3ff', 1.1);
  contour(c, [[-5.7, 4.2], [1.5, -5.8]], null, '#ffffff99', 2.2);
  contour(c, [[-2, 5.4], [4.3, -3.7]], null, '#ffffff77', 1.15);
  disk(c, -4.4, -4.3, 1.7, '#ffffff');
  disk(c, 4.4, 4.5, 1, '#efffff');
  c.restore();
}

function medallion(c) {
  c.save();
  c.translate(0, 26);
  disk(c, 0, 2.2, 25.5, '#5d241e');
  disk(c, 0, 0, 25, '#f3bc6b', ink, 1.6);
  for (let i = 0; i < 38; i++) {
    c.rotate(tau / 38);
    contour(c, [[-1, -25], [1.5, -24, 1.6, -21]], null, '#9e5520', .95);
    contour(c, [[0, -24.8], [1.5, -24, 2.3, -22]], null, '#ffe6a2', .9);
  }
  disk(c, 0, 0, 22.5, ramp(c, -22, 22, '#ffffff', '#fff7de', '#fff3d0', '#dc9267'), ink, 1.7);
  for (let i = 0; i < 4; i++) {
    const a = (i + .5) * tau / 4;
    c.beginPath();
    c.arc(0, 0, 21.85, a - .39, a + .39);
    c.arc(0, 0, 11.5, a + .39, a - .39, true);
    c.closePath();
    paint(c, ramp(c, -21, 21, '#ff8066', '#ff3732', '#ff3725', '#b10921'), '#a02f22', .65);
  }
  c.beginPath();
  c.arc(0, 0, 20.3, 3.5, 5.75);
  paint(c, null, '#fff3cfb0', 1.6);
  c.beginPath();
  c.arc(0, 0, 13.4, .25, 2.83);
  paint(c, null, '#fff0c38c', 1.45);
  for (const angle of [3.84, 5.2]) {
    c.beginPath();
    c.arc(0, 0, 19.8, angle, angle + .23);
    paint(c, null, '#fff8da', 1.25);
  }
  disk(c, 0, 0, 12.35, ramp(c, -11, 13, '#341824', '#0b2c56', '#0a679a'), ink, 1.6);
  // Recessed gold paw in the centre of the life ring.
  for (const [x, y, tilt] of [[-7, -2, -.44], [-2.7, -5.5, -.18], [2.7, -5.5, .18], [7, -2, .44]]) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(.78, 1.08);
    disk(c, 0, 0, 2.9, brass(c, -3, 6), '#622700', 1);
    disk(c, -.5, -1, .75, '#fff7bf');
    c.restore();
  }
  contour(c, [[-6.5, 5], [-6.5, 2, -2.5, -.6, 0, -.6], [2.5, -.6, 6.5, 2, 6.5, 5],
    [6.5, 10, 2.5, 7, 0, 7], [-2.5, 7, -6.5, 10, -6.5, 5]],
    brass(c, -.5, 9), '#632900', 1);
  contour(c, [[-4, 3.5], [-2, 1.3, -.5, 1.5]], null, '#fffaab', 1.15);
  c.restore();
}

function illustrate(c) {
  c.lineCap = c.lineJoin = 'round';
  deck(c);
  shell(c);
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(sign, 1);
    hawser(c);
    stud(c, 36, 10.3, 2.05);
    stud(c, 115, 7.8, 2.05);
    stud(c, 36, 48, 1.7);
    stud(c, 100, 42, 1.7);
    c.restore();
    porthole(c, sign * 67);
  }
  medallion(c);
}

export function drawHull(c, art, time = 0) {
  let layer = art && paintCache.get(art);
  if (!layer && art?.canvas) {
    layer = art.canvas();
    if (layer) {
      layer.width = 340 * 3;
      layer.height = 120 * 3;
      const ctx = layer.getContext('2d');
      ctx.scale(3, 3);
      ctx.translate(170, 39);
      illustrate(ctx);
      paintCache.set(art, layer);
    }
  }
  c.save();
  if (layer) c.drawImage(layer, -170, -39, 340, 120);
  else illustrate(c);
  const flash = Math.cos(time * 1.7);
  if (Math.abs(flash) > .92) {
    const size = 4 * (Math.abs(flash) - .92) / .08;
    c.translate(flash > 0 ? -74 : 60, 15);
    c.scale(size, size);
    contour(c, [[0, -1.2], [.18, -.2], [1, 0], [.18, .2], [0, 1.2], [-.18, .2], [-1, 0], [-.18, -.2]], '#fffde2');
  }
  c.restore();
}
