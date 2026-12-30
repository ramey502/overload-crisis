const { sin, PI } = Math;

// Local origin at the centre of mass. Only the flukes flex during flight.
function dolphin(c, phase) {
  c.save();
  c.translate(-20, 6);
  c.rotate(.36 * sin(phase * PI * 2 - .7));
  c.beginPath();
  c.moveTo(3, 0);
  c.quadraticCurveTo(-1, -5, -11, -3);
  c.lineTo(-4, 1);
  c.lineTo(-9, 8);
  c.quadraticCurveTo(-1, 7, 3, 0);
  c.fillStyle = '#175686';
  c.fill();
  c.restore();

  const skin = c.createLinearGradient(0, -9, 0, 6);
  skin.addColorStop(0, '#174274');
  skin.addColorStop(.62, '#1b70a2');
  skin.addColorStop(1, '#65d3e5');
  c.beginPath();
  c.moveTo(-21, 7);
  c.quadraticCurveTo(-17, 0, -9, -5);
  c.quadraticCurveTo(-7, -9, -12, -14);
  c.quadraticCurveTo(-3, -14, .5, -8);
  c.bezierCurveTo(10, -10, 18, -6, 19, 0);
  c.bezierCurveTo(28, 1, 27, 5, 18, 5);
  c.bezierCurveTo(8, 8, -5, -1, -19, 8);
  c.closePath();
  c.fillStyle = skin;
  c.fill();
  c.strokeStyle = '#174877';
  c.lineWidth = .85;
  c.stroke();
  c.fillStyle = '#bbf8fc';
  c.beginPath();
  c.moveTo(-17, 6);
  c.bezierCurveTo(-1, -3, 14, 4, 24, 3);
  c.bezierCurveTo(13, 10, 0, -1, -17, 6);
  c.fill();
  c.beginPath();
  c.moveTo(6, 1);
  c.quadraticCurveTo(6, 8, -6, 11);
  c.quadraticCurveTo(-2, 6, -1, 1);
  c.fillStyle = '#174877';
  c.fill();
  c.beginPath();
  c.arc(14, -.6, 1.1, 0, 2 * PI);
  c.fillStyle = '#06284a';
  c.fill();
  c.beginPath();
  c.moveTo(2, -7.8);
  c.quadraticCurveTo(11, -9, 16, -3.8);
  c.strokeStyle = '#d6ffff';
  c.lineWidth = 1.3;
  c.stroke();
}

function spray(c, x, t, scale) {
  if (t <= 0 || t >= 1) return;
  c.save();
  c.translate(x, 0);
  c.scale(scale, scale);
  c.globalAlpha *= Math.min(1, t * 10) * (1 - t);
  c.strokeStyle = c.fillStyle = '#e4ffff';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(-6 - 26 * t, 0);
  c.quadraticCurveTo(0, 2 + 8 * t, 6 + 26 * t, 0);
  c.stroke();
  for (let i = 0; i < 11; i++) {
    const f = t * (1.4 + i % 3 * .22);
    if (f > 1) continue;
    const lift = 4 * f * (1 - f);
    c.beginPath();
    c.arc((i - 5) * (1 + 4 * f), -(4 + i * 7 % 15) * lift, 2 - f - i % 2 * .65, 0, 2 * PI);
    c.fill();
  }
  c.restore();
}

function leap(c, x, y, dt, size) {
  const f = dt / (1.44 * size);
  if (f < -.14 || f > 1.56) return;
  const span = 101 * size, rise = 48 * size;
  const at = x + span * (f - .5);
  c.save();
  c.translate(0, y);
  if (f < 1.14) {
    c.save();
    c.beginPath();
    c.rect(0, -90, 390, 90);
    c.clip();
    c.translate(at, -4 * f * (1 - f) * rise);
    c.rotate(Math.atan2(4 * rise * (2 * f - 1), span));
    c.scale(size, size);
    dolphin(c, f);
    c.restore();
  }
  // The beak crosses the water first, just before the centre of mass.
  spray(c, x - span / 2, (f + .1) * 1.6, size * .8);
  spray(c, x + span / 2, (f - .9) * 1.55, size);
  c.restore();
}

export function drawDolphins(c, horizon, water, elapsed) {
  if (elapsed < 0 || elapsed > 5.5) return;
  const depth = water - horizon;
  // The pair surface again on the far side of the boat.
  for (let i = 0; i < 2; i++) {
    const t = elapsed - 2.96 * i;
    const x = 64 + 264 * i;
    leap(c, x - 12, horizon + depth * .13, t - .88, .72);
    leap(c, x, horizon + depth * .22, t - .2, 1);
  }
}
