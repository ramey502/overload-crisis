// Positions are in metres on the sea. A stroke describes a displacement
// from the previous landing, independent of camera lag and frame rate.
export const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
export const unit = n => clamp(n,0,1);
const step = 1/120;
const minPull=24, maxPull=156, shortJump=1.9, metresPerPixel=.058;
const reach=shortJump+(maxPull-minPull)*metresPerPixel;
const maxGap=7.2;
const { abs, sign, sin, PI } = Math;

function addWave(g) {
  const last = g.waves[g.waves.length - 1];
  const id = last.id + 1;
  // The wide first ridge is followed by a long left, then a shorter left.
  // From there the same side can repeat, with varying width and spacing.
  const random = () => (g.seed = g.seed * 16807 % 2147483647) / 2147483647;
  const direction = abs(last.x) > 2.1 ? -sign(last.x) : random() < .5 ? -1 : 1;
  const x = [0, 1.95, -.85, -2.94, .46, 2.7][id] ??
    clamp(last.x + direction * (1.62 + 2.55 * random()), -3.3,3.3);
  const gap = [0,4.65,7.2,4.15,6.05,4.22][id] ??
    4.1 + (maxGap-4.1) * random();
  const depth = id === 1 ? 1.82 : id <= 5 ? 1.36 : .88 + random() * .52;
  g.waves.push({ id, x, z:last.z + gap, depth, width:depth * 1.22 });
}

export function voyage() {
  const g = {
    waves:[{x:0,z:0,id:0,width:2.15,depth:1.4}], seed:7289, time:0, buffer:0,
    x:0, z:0, cx:0, cz:0, lift:0, roll:0, yaw:0, rollV:0, pitch:0, speed:0,
    origin:{x:0,z:0}, target:1, flight:null, queued:null,
    last:null, streak:0, hits:0, attempts:0, lean:0, pull:0, movedAt:0, events:[],
  };
  for (let i=0; i<9; i++) addWave(g);
  return g;
}

export const ridge = g => g.waves[g.target];
export const ideal = g => {
  const w = ridge(g);
  return (w.x >= g.origin.x ? 1 : -1) * (minPull + (w.z - g.origin.z - shortJump) / metresPerPixel);
};

// The lateral rudder follows the chosen side. Depth stays completely
// player-controlled. A full stroke can overshoot even a correctly aimed wave.
export function projectStroke(g, pull) {
  const w = ridge(g), o = g.origin;
  const dz = shortJump + metresPerPixel * (clamp(abs(pull),minPull,maxPull)-minPull);
  const gap = w.z - o.z;
  const extent = clamp(abs(w.x - o.x), .8, 7.45);
  const dx = sign(pull) * extent * clamp(dz / gap, .45, 1.26);
  const x = clamp(o.x + dx, -4.1, 4.1), z = o.z + dz;
  const error = ((x-w.x)/w.width)**2 + ((z-w.z)/w.depth)**2;
  const hit = error <= 1 && (w.x - o.x) * pull >= 0;
  return {x,z,hit,pull,error};
}

function launch(g, p) {
  const w = ridge(g);
  const dz = p.z - g.z;
  const boost = g.streak > 0;
  const duration = (.343 + .038 * dz) * (boost ? .88 : 1);
  const coast = p.hit ? .54 : .13;
  const miss = p.hit ? null : p.z < w.z-w.depth ? 'short' : p.z > w.z+w.depth ? 'long' : 'side';
  g.flight = { ...p, sx:g.x, sz:g.z, wave:w, at:g.time, duration, boost, coast, miss };
  // Reserve the next reachable crest immediately. Steering in the air
  // belongs to the next take-off, never to the jump already in progress.
  g.origin = {x:p.x, z:p.z};
  // A near miss must not put a distant following crest beyond full reach.
  if (p.hit) g.target++;
  while (g.waves[g.target].z-p.z < reach-maxGap) g.target++;
  while (g.target > 3) { g.waves.shift(); g.target--; addWave(g); }
  g.events.push('lift');
}

function fire(g) {
  if (abs(g.pull) >= minPull && !g.queued) {
    const p = projectStroke(g,g.pull);
    if (g.flight) g.queued = p;
    else launch(g,p);
  }
  g.pull = 0;
}

export function cancel(g) {
  g.lean = g.pull = 0;
  g.queued = null;
}

// Keep the apex on the return stroke, even if a slow device skips the
// centre. A stationary finger can still trim an overshoot before release.
export function steer(g, x) {
  const raw = clamp(x-195,-maxPull,maxPull);
  if (abs(raw-g.lean) > .8) g.movedAt = g.time;
  g.lean = abs(raw) < 15 ? 0 : raw;
  if (g.queued) return;
  if (g.pull && g.pull * g.lean <= 0) fire(g);
  if (!g.lean || g.queued) return;
  if (abs(g.lean) >= abs(g.pull)) g.pull = g.lean;
}

function land(g,f) {
  g.flight = null;
  g.x = f.x;
  g.z = f.z - f.coast;
  g.lift = 0;
  g.last = { ...f, at:g.time };
  g.attempts++;
  if (f.hit) {
    g.hits++;
    g.streak++;
    g.events.push('ride');
  } else {
    g.streak = 0;
    g.rollV += (f.miss === 'side' ? 3.1 : 1.5) * sign(f.pull);
    g.events.push('splash');
  }
  if (g.queued) {
    const next = g.queued;
    g.queued = null;
    launch(g,next);
  }
}

function tick(g) {
  g.time += step;
  if (!g.queued && abs(g.lean) >= minPull && g.time-g.movedAt >= .083) g.pull = g.lean;
  const f = g.flight;
  const before = g.z;
  let heading = 0, pitch = 0, bank = 0;
  if (f) {
    const u = unit((g.time-f.at)/f.duration);
    const p = u * (1.25 - .25 * u);
    const swing = 4*u*(1-u);
    g.x = f.sx + (f.x-f.sx) * p;
    g.z = f.sz + (f.z-f.coast-f.sz) * p;
    g.lift = swing * (.69 + (f.z-f.sz)*.097 + (f.boost ? .27 : 0));
    pitch = .24 * (1-2*u);
    heading = Math.atan2(f.x-f.sx, f.z-f.sz) * .79;
    bank = heading * (.34 - .62*u);
    if (u >= 1) land(g,f);
  } else {
    g.z += (g.origin.z - g.z) * (1 - Math.exp(-6.9*step));
  }
  const after = g.last ? g.time - g.last.at : 99;
  if (after < .44) pitch -= (g.last.hit ? .13 : .48) * sin(16 * after) * Math.exp(-6*after);
  const lean = (g.queued?.pull || g.lean)/maxPull;
  const steerWeight = f ? .45 : 1;
  const desired = .34*lean*steerWeight + bank;
  g.rollV += (185*(desired-g.roll)-18*g.rollV)*step;
  g.roll += g.rollV*step;
  g.yaw += (clamp(heading + lean * steerWeight * .55,-.82,.82) - g.yaw) * (1-Math.exp(-15*step));
  g.pitch += (pitch-g.pitch) * (1-Math.exp(-22*step));
  g.speed += ((g.z-before)/step - g.speed) * (1-Math.exp(-13*step));
  // The camera trails the launch, then catches up as the boat skims out.
  g.cz += (g.z-g.cz) * (1-Math.exp(-9*step));
  g.cx += (g.x-g.cx) * (1-Math.exp(-7.8*step));
}

export function advance(g,seconds) {
  g.buffer += clamp(seconds,0,.1);
  while (g.buffer + 1e-10 >= step) {
    tick(g);
    g.buffer -= step;
  }
}
