// A stroke is measured at the rail, not from the number of touch events.
const step = 1 / 120;
export const unit = n => Math.max(0, Math.min(1, n));
export const signed = n => Math.max(-1, Math.min(1, n));
export const airTime = .56;

export function surf() {
  return {
    time: 0, remainder: 0, aim: 0, lean: 0, roll: 0, omega: 0, side: 0, peak: 0,
    distance: 0, speed: 0, thrust: 0, strokes: 0, last: -10, power: 0,
    nextWave: 3.4, wave: null, jumps: 0, flew: -10, dunk: -10,
  };
}

export function steer(g, x) {
  g.aim = signed((x - 195) / 140);
}

// Raise spray on the immersed side. Only the buoyant return towards level
// converts this travel to thrust. A flooded rail sheds most of its energy.
export function strength(depth) {
  const reach = unit((depth - .035) / .18);
  const soaked = unit((depth - .28) / .125);
  return reach ** 1.55 * (1 - .83 * soaked ** 1.45);
}

function pump(g) {
  const depth = Math.abs(g.roll);
  if (!g.side) {
    if (depth < .062 || g.omega * g.roll <= 0 || g.aim * g.roll <= 0) return;
    g.side = Math.sign(g.roll);
  }
  const tilt = g.roll * g.side;
  if (tilt > .35 && g.peak <= .35) g.dunk = g.time;
  g.peak = Math.max(g.peak, tilt);
  if (tilt > Math.min(.132, .63 * g.peak)) return;
  // Slow easing still works. A clean carve has a stronger snap.
  // Churning the same broken water gives less push. This only affects
  // propulsion, never input or roll, and has no timing gate.
  const grip = 1 - Math.exp(-(((g.time - g.last) / .335) ** 2.6));
  const power = grip * strength(g.peak) * (.68 + .32 * unit(-g.omega * g.side / .93));
  g.side = g.peak = 0;
  g.last = g.time;
  g.power = power;
  g.strokes++;
  g.thrust += 3.95 * power;
}

function tick(g) {
  g.time += step;
  // Immediate weight transfer followed by a damped roll, including the
  // catboat's extra response to small drags. No auto-repeat on a held side.
  const chase = g.aim * (1 + .55 * (1 - Math.abs(g.aim)));
  const shift = (chase - g.lean) * (1 - Math.exp(-21 * step));
  g.lean += shift;
  const equilibrium = .39 * (.67 * g.aim + .33 * g.lean);
  g.omega += ((equilibrium - g.roll) * 118 - 15.4 * g.omega) * step + 1.08 * shift;
  g.roll += g.omega * step;
  pump(g);

  // Momentum, never a conveyor belt. Deep immersion adds drag immediately.
  const rush = g.thrust * (1 - Math.exp(-22 * step));
  g.thrust -= rush;
  const brake = unit((Math.abs(g.roll) - .32) / .08);
  g.speed += rush - step * g.speed * (.76 + .072 * g.speed + 2.2 * brake);
  if (g.speed < .007 && g.thrust < .001) g.speed = 0;
  const drift = g.speed * step;
  g.distance += drift;

  // A moving swell closes the gap even if the rider coasts. It can add
  // lift to a real stroke, but cannot start or propel a stationary boat.
  if (!g.wave && g.distance >= g.nextWave)
    g.wave = { gap: 12, passed: null, caught: false };
  const w = g.wave;
  if (!w) return;
  w.gap -= drift + 3.1 * step;
  if (w.gap > 0) return;
  if (w.passed === null) w.passed = g.time;
  const age = g.time - w.passed;
  if (!w.caught && age < .29 && g.power >= .36 && g.last > w.passed - .4) {
    w.caught = true;
    g.flew = g.time;
    g.jumps++;
    g.thrust += 4.9 * (.6 + .4 * g.power);
  }
  if (age > .97) {
    g.wave = null;
    g.nextWave = g.distance + 6 + 3 * Math.sin(g.distance);
  }
}

export function advance(g, seconds) {
  g.remainder += Math.max(0, Math.min(.1, seconds));
  while (g.remainder + 1e-10 >= step) {
    tick(g);
    g.remainder -= step;
  }
}
