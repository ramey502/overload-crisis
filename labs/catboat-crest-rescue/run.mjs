import { advance, cancel, clamp, steer, voyage } from '../catboat-crest/motion.mjs';

// The existing simulation owns the course, steering, jump and hit counter.
// This layer only observes completed contacts and manages the life of a run.
export function startRun() {
  return Object.assign(voyage(), {
    floodedAt:null, savedAt:null, endedAt:null, retry:false, restartX:null,
  });
}

export function update(g, dt) {
  const seconds = clamp(dt, 0, .1);
  if (g.endedAt !== null) {
    g.time += seconds;
    // Ease the trailing camera into the wreck, with the score and world frozen.
    const blend = 1 - Math.exp(-9*seconds);
    g.cx += (g.x - g.cx)*blend;
    g.cz += (g.z - g.cz)*blend;
    g.speed *= 1-blend;
    return;
  }
  const before = g.attempts;
  const f = g.flight;
  const wet = g.floodedAt !== null;
  // An ordinary landing consumes a pending jump synchronously. Only on the
  // fatal contact must we prevent that third shot from leaving the water.
  if (wet && f && !f.hit && g.time+seconds+g.buffer+1e-9 >= f.at+f.duration)
    g.queued = null;
  advance(g,seconds);
  if (g.attempts === before) return;
  if (g.last.hit) {
    if (wet) g.savedAt = g.last.at;
    g.floodedAt = null;
  } else if (!wet) {
    g.floodedAt = g.last.at;
    g.savedAt = null;
  } else {
    g.endedAt = g.last.at;
    g.restartX = g.lean;
    cancel(g);
    g.events.length = 0;
    g.events.push('capsize');
  }
}

export function control(g,kind,x) {
  if (kind === 'cancel') {
    cancel(g);
    return;
  }
  if (g.endedAt !== null) {
    // A finger still down at impact must neither restart on release nor
    // need lifting before it can start a new run.
    if (kind === 'end' || !Number.isFinite(x)) return;
    if (kind === 'move' && Math.abs(clamp(x-195,-156,156)-g.restartX) < 9) return;
    const time = g.time;
    Object.assign(g, startRun(), {time, retry:true});
    g.events.push('retry');
  }
  if (kind === 'end') steer(g,195);
  else if (Number.isFinite(x)) steer(g,x);
}
