import { shine } from '../../src/rescue-ui.mjs';
import { swellAt } from './route.mjs';
import { drawWind } from './wind.mjs';

const { sin, cos, PI } = Math;
const unit = x => Math.min(1, Math.max(0, x));

// A broken column of moving reflections, anchored to the sun or lighthouse.
function reflections(c, h, water, t, strength, x, color) {
  c.fillStyle = color;
  for (let i = 0; i < 56; i++) {
    const depth = (i / 56) ** 1.6;
    const size = 1 + depth * 4;
    const phase = t * 2.3 + i * 6.93;
    const u = x + (16 + 49 * depth) * sin(i * 73) + 5 * sin(phase);
    const v = h + 4 + depth * (water - h) + 2 * sin(phase * .78);
    c.globalAlpha = strength * (.6 + .36 * cos(phase)) * (1 - .7 * depth);
    c.beginPath();
    c.ellipse(u, v, (2.5 + 2 * sin(phase)) * size + 2, .55 + size * .24, 0, 0, 2 * PI);
    c.fill();
  }
}

function night(c, h, t, strength) {
  // Moonlight, a glancing meteor and a lighthouse beam. Keep the score clear.
  for (let i = 0; i < 16; i++) {
    const f = .5 + .5 * sin(t * 1.6 + i * 7);
    c.globalAlpha = strength * f;
    const x = 15 + (i * 137) % 358;
    shine(c, x, h * (.08 + .64 * (i * .513 % 1)), 1.2 + 2.5 * f, '#fffcdf');
  }
  const u = (t % 6) / 1.21;
  if (u < 1) {
    const x = 392 - 175 * u, y = h * (.075 + .25 * u);
    const tail = c.createLinearGradient(x, y, x + 67, y - h * .095);
    tail.addColorStop(0, '#ffffea');
    tail.addColorStop(1, 'rgba(194,247,255,0)');
    c.globalAlpha = strength * sin(u * PI);
    c.fillStyle = tail;
    c.beginPath();
    c.moveTo(x - 1, y - 1);
    c.lineTo(x + 67, y - h * .095);
    c.lineTo(x + 1, y + 1);
    c.fill();
    shine(c, x, y, 4.5, '#fffad8');
  }
  c.save();
  c.translate(47, h * .93);
  c.rotate(-.16 + .16 * sin(t * .82));
  c.globalAlpha = .46 * strength;
  const beam = c.createLinearGradient(0, 0, 135, 0);
  beam.addColorStop(0, '#ffe8a5');
  beam.addColorStop(1, 'rgba(255,243,167,0)');
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(0, 0); c.lineTo(135, -16); c.lineTo(135, 11);
  c.fill();
  c.restore();
}

function shower(c, h, water, t, strength) {
  // Distant rain and short streaks. No flashes across the HUD.
  const x = 196 + sin(t * .47) * 226;
  const mist = c.createLinearGradient(x - 96, h * .42, x + 106, h * .62);
  mist.addColorStop(0, 'rgba(142,178,216,0)');
  mist.addColorStop(.49, 'rgba(142,178,216,.28)');
  mist.addColorStop(1, 'rgba(142,178,216,0)');
  c.fillStyle = mist;
  c.globalAlpha = strength;
  c.fillRect(0, 0, 390, h);
  for (let layer = 0; layer < 2; layer++) {
    c.globalAlpha = strength * (.26 + .15 * layer);
    c.strokeStyle = '#c4eeff';
    c.lineWidth = .75 + layer * .55;
    c.beginPath();
    for (let i = 0; i < 66; i++) {
      const y = ((t * (.89 + layer * .55) + .618 * i) % 1) * (water + 27) - 27;
      const x = (i * 59 + layer * 43) % 570 - y * .31;
      const len = 9 + i % 7 + layer * 7;
      if (x < 0 || x > 404 || y > water - len) continue;
      c.moveTo(x, y);
      c.lineTo(x - len * .31, y + len);
    }
    c.stroke();
  }
  for (let i = 0; i < 20; i++) {
    const f = (t * 2.1 + i * .311) % 1;
    c.globalAlpha = strength * sin(f * PI) * .64;
    c.beginPath();
    c.ellipse(i * 139 % 390, h + (water - h) * (i * .71 % 1), 1 + f * 12, 1 + f, 0, 0, 2 * PI);
    c.stroke();
  }
}

// The crest moves toward the low rail just ahead of the actual wave torque.
function crest(c, water, seconds, sea, exposure) {
  const force = swellAt(seconds + .52, sea) * exposure;
  const rise = unit((Math.abs(force) - 1.44) * .36);
  if (!rise) return;
  const current = unit(Math.abs(swellAt(seconds, sea)) * exposure * .24);
  c.save();
  c.translate(force > 0 ? 390 : 0, water - 6);
  if (force > 0) c.scale(-1, 1);
  c.globalAlpha = rise * .87;
  const x = 6 + 26 * current;
  const y = -12 - 36 * rise;
  const body = c.createLinearGradient(0, y, 0, 4);
  body.addColorStop(0, '#89efff');
  body.addColorStop(1, 'rgba(67,183,247,0)');
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(-3, 6);
  c.lineTo(-3, y * .64);
  c.quadraticCurveTo(x, y * 1.23, x + 14, y);
  c.quadraticCurveTo(x + 4, y, x + 11, y * .54);
  c.quadraticCurveTo(x + 20, 1, x + 61, 6);
  c.fill();
  c.strokeStyle = '#d7ffff';
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(-3, y * .64);
  c.quadraticCurveTo(x, y * 1.23, x + 14, y);
  c.stroke();
  c.restore();
}

export function drawWeather(c, h, water, t, seconds, weight, rainbowAge, sea, exposure = 1) {
  c.save();
  const sunset = weight('sunset'), moon = weight('moon'), rain = weight('rain'), dawn = weight('dawn');
  if (sunset) reflections(c, h, water, t, sunset, 78, '#fff4a1');
  if (moon) {
    night(c, h, t, moon);
    reflections(c, h, water, t, .75 * moon, 61, '#d8e2ff');
  }
  if (rain) shower(c, h, water, t, rain);
  if (dawn) {
    reflections(c, h, water, t, dawn, 312, '#ffffd6');
    // A low bow in the mist is separate from the full arch earned by beating yesterday.
    if (!(rainbowAge > 0)) {
      c.lineWidth = 3.8;
      for (const [i, color] of ['#ff8985','#ffbf68','#fff69a','#a6ffcd','#72dbff','#ada1ff'].entries()) {
        const bow = c.createLinearGradient(0, h * .54, 0, h);
        bow.addColorStop(0, color);
        bow.addColorStop(.7, color + 'aa');
        bow.addColorStop(1, color + '00');
        c.strokeStyle = bow;
        c.globalAlpha = dawn * .66;
        c.beginPath();
        c.arc(196, h * 1.05, h * .62 - i * 3.5, PI, PI * 2);
        c.stroke();
      }
    }
  }
  c.restore();
  crest(c, water, seconds, sea, exposure);
  if (sea) drawWind(c, h, water, seconds, sea.wind);
}
