const { sin, cos } = Math;
const unit = n => Math.max(0, Math.min(1, n));
export const WIND_LEAD = 1.1;

function leaf(c, x, y, phase) {
  c.save();
  c.translate(x, y);
  c.rotate(.52 * sin(phase) - .25);
  c.scale(1.22, .98 + .26 * cos(phase * 1.8));
  c.beginPath();
  c.moveTo(-7, 0);
  c.quadraticCurveTo(-2, -7, 8, -1);
  c.quadraticCurveTo(1, 7, -7, 0);
  c.fillStyle = '#d7f777';
  c.fill();
  c.strokeStyle = '#376f67';
  c.lineWidth = 1;
  c.stroke();
  c.beginPath();
  c.moveTo(-7, 0);
  c.quadraticCurveTo(-2, 1, 6, -1);
  c.strokeStyle = '#76a651';
  c.stroke();
  c.restore();
}

// Wind is drawn in its own downwind coordinates. The leading leaf and the
// tapered wake travel together, even when mirroring a gust from starboard.
export function drawWind(c, horizon, water, seconds, wind) {
  if (!wind) return;
  const age = seconds - (wind.start - WIND_LEAD);
  const left = wind.start + wind.duration - seconds;
  if (age <= 0 || left <= 0) return;
  const power = unit(wind.strength - 1);
  const speed = 322 + 78 * power;
  const space = Math.min(19, (water - horizon) * .1);
  const opacity = c.globalAlpha * unit(age / .2) * unit(left / .38);
  c.save();
  c.translate(wind.side < 0 ? 390 : 0, horizon - space);
  c.scale(wind.side, 1);
  for (let i = 0; i < 3; i++) {
    const distance = age * speed - i * 170;
    if (distance < 0) continue;
    const x = distance % 510 - 9;
    const phase = age * 5.5 + i * 2.1;
    const y = (i - 1) * space + 6 * sin(phase);
    const length = 67 + power * 20 - i * 6;
    const bend = 8 * cos(phase);
    // Keep both shorelines easy to read, leaving the centre for the score.
    c.globalAlpha = opacity * (.36 + .64 * unit((Math.abs(x - 195) - 35) / 78));
    c.beginPath();
    c.moveTo(x - length, y + bend);
    c.bezierCurveTo(x - 46, y - 9, x - 23, y + 7, x, y - 2);
    c.quadraticCurveTo(x + 3, y, x, y + 1);
    c.bezierCurveTo(x - 26, y + 9, x - 43, y - 9, x - length, y + bend);
    c.lineWidth = 1.4;
    c.strokeStyle = 'rgba(12,106,148,.4)';
    c.stroke();
    c.fillStyle = '#f1ffff';
    c.fill();
    if (i === 1) {
      leaf(c, x, y, phase);
    } else {
      c.beginPath();
      c.arc(x + 7, y - 3, 1.75, 0, 2 * Math.PI);
      c.moveTo(x + 14, y - 6);
      c.arc(x + 13, y - 6, 1, 0, 2 * Math.PI);
      c.fill();
    }
  }
  c.restore();
}
