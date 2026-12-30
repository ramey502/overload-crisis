import { gradient, oval } from '../../src/rescue-ui.mjs';
import { clamp } from './boat.mjs';

const { sin, cos, PI } = Math;
const unit = u => clamp(u, 0, 1);
const mix = (a, b, f) => a + (b - a) * f;
export const FLIGHT = .62;
export const APPROACH = 1.13;

// The float bobs independently in the water. A jumping cat is no longer
// attached to it or to the rotating deck. Only the final landing tracks roll.
export function approach(v, cat, until, time, angle, deckY) {
  const f = unit(1 - until / FLIGHT);
  const enter = unit((APPROACH - until) / .31);
  const crouch = sin(PI * unit((FLIGHT + .18 - until) / .18));
  const bob = sin(time * 6.4 + cat.id) * 2;
  const sx = 195 + cat.side * (146 + 104 * (1 - enter) ** 2);
  const sy = v.water + 24 + bob + 4 * crouch;
  const ex = 195 + (cat.x * cos(angle) + 6 * sin(angle)) * v.scale;
  const ey = deckY + (cat.x * sin(angle) - 6 * cos(angle)) * v.scale;
  // Start in world space and ease in the motion of the target. This keeps
  // a fast counter-swipe from dragging a kitten sideways in mid-air.
  const track = f * f * (3 - 2 * f);
  const lift = 4 * f * (1 - f);
  const dy = mix(v.water - 62 * v.scale, ey, track);
  const dx = mix(195 + cat.x * v.scale, ex, track);
  const bobAtLaunch = 2 * sin((time - FLIGHT * f) * 6.4 + cat.id);
  return {
    f, crouch,
    x: mix(sx, dx, f),
    y: mix(f ? v.water + 24 + bobAtLaunch : sy, dy, f) - lift * v.scale * (cat.fat ? 74 : 82),
    tilt: angle * track - cat.side * lift * (.23 - .26 * f),
    ringX: sx + cat.side * f * 83,
    ringY: sy + 6 + 6 * sin(PI * unit(f * 3)),
    ringTilt: .045 * sin(6.4 * time + cat.id) - cat.side * .21 * sin(PI * unit(f * 2.3)),
  };
}

export function float(c, p, s, side) {
  const {ringX, ringY, ringTilt, f} = p;
  if (f > .97) return;
  c.save();
  c.translate(ringX, ringY);
  c.scale(s, s);
  c.globalAlpha *= unit((.97 - f) * 8);
  oval(c, 0, 6, 33, 5.7, '#04699283');
  oval(c, 0, 5, 36 + f * 19, 7.5 + f * 5, null, '#d1ffffbb', 1.7);
  c.rotate(ringTilt);
  oval(c, 0, 0, 29, 10, gradient(c, -9, 10, '#fff184', '#ff7c20', '#da3623'), '#753120', 1.8);
  for (const d of [-1, 1]) {
    c.save();
    c.translate(d * 17, 0);
    c.rotate(.27 * d);
    oval(c, 0, -.2, 5.7, 8.5, gradient(c, -8, 9, '#fffefd','#fff4cb','#e39c65'));
    c.restore();
  }
  oval(c, 0, -3, 16.5, 4.6, '#197994', '#ac4322', 1.7);
  oval(c, 0, 3, 6, 1.3, '#fff3bf');
  if (f > 0 && f < .56) {
    const u = f / .56;
    c.globalAlpha = 1 - u;
    for (let i = 0; i < 9; i++) {
      const x = (i % 2 ? 1 : -1) * (19 + u * (20 + 3*i));
      const y = 4 - 4 * u * (1-u) * (13 + i%4 * 7);
      oval(c, x - side * u * 14, y, 1.9, 3.3, '#edffff');
    }
  }
  c.restore();
}
