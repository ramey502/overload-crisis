const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

// Celebrate a real bridge only: two distinct lower parcels contact it on opposite
// sides of its mass centre. Side-by-side touching and a single pedestal do not count.
export function bridgeSupportPairs(game, parcel) {
  const body = parcel.body,
    supports = new Map();
  for (const pair of game.engine.pairs.list) {
    if (!pair.isActive) continue;
    const a = pair.bodyA.parent || pair.bodyA,
      b = pair.bodyB.parent || pair.bodyB;
    const p = a.plugin.parcel, q = b.plugin.parcel;
    const other = p === parcel ? q?.body : q === parcel ? p?.body : null;
    if (
      other?.plugin.parcel &&
      !other.plugin.parcel.lost &&
      other.position.y > body.position.y + 8 &&
      Math.abs(pair.collision.normal.y) > 0.7
    )
      supports.set(other, pair);
  }
  const bodies = [...supports.keys()];
  const left = bodies.find((b) => b.position.x < body.position.x - 8);
  const right = bodies.find((b) => b.position.x > body.position.x + 8);
  return left && right ? [supports.get(left), supports.get(right)] : null;
}

export function bridgeContactPoints(game, parcel) {
  const pairs = bridgeSupportPairs(game, parcel) ?? [];
  return pairs.flatMap(({ collision }) => {
    const points = collision.supports.slice(0, collision.supportCount).filter(Boolean);
    if (!points.length) return [];
    return [{
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    }];
  });
}

export function bridgePlacement(game, parcel) {
  return bridgeSupportPairs(game, parcel) !== null;
}

// This observer only reads the simulation. A leaning but motionless load is quiet.
export function createTensionFeedback() {
  let peak = 0,
    cues = 0,
    nextCue = 0,
    startingLoss = 0;
  return {
    begin(game) {
      peak = 0;
      cues = 0;
      startingLoss = game.lost;
    },
    sample(game) {
      if (!['ready', 'settling', 'closing'].includes(game.phase)) return null;
      const contacts = new Set();
      for (const pair of game.engine.pairs.list)
        if (pair.isActive) {
          contacts.add(pair.bodyA.parent || pair.bodyA);
          contacts.add(pair.bodyB.parent || pair.bodyB);
        }
      let strongest = null;
      for (const parcel of game.cargo) {
        if (parcel.soft) continue;
        const body = parcel.body;
        if (body.isSleeping || !contacts.has(body)) continue;
        const tilt = Math.abs(body.angle - (Math.round(body.angle / (Math.PI / 2)) * Math.PI) / 2);
        const turn = Math.abs(body.angularVelocity),
          slide = Math.abs(body.velocity.x);
        if (tilt < 0.045 || (turn < 0.002 && slide < 0.12)) continue;
        const strength = clamp((tilt - 0.045) / 0.22) * clamp(turn / 0.014 + slide / 1.6);
        if (!strongest || strength > strongest.strength)
          strongest = {
            type: 'wobble',
            strength,
            heavy: parcel.shape.mass >= 8,
            x: body.bounds.max.x + 5,
            y: (body.bounds.min.y + body.bounds.max.y) / 2,
          };
      }
      peak = Math.max(peak, strongest?.strength || 0);
      if (!strongest || strongest.strength < 0.16 || cues >= 2 || game.elapsed < nextCue)
        return null;
      nextCue = game.elapsed + 1.4;
      cues++;
      return strongest;
    },
    settled(game) {
      const closeCall = peak >= 0.32 && game.cargo.length > 1 && game.lost === startingLoss;
      peak = 0;
      return closeCall;
    },
  };
}

// A presentation clock, separate from physics and payout. It advances only in foreground.
export function createDeparture() {
  let elapsed = 0,
    running = false,
    duration = 1.3;
  return {
    get active() {
      return running;
    },
    get progress() {
      return duration ? clamp(elapsed / duration) : 0;
    },
    start(reason, count, reducedMotion = false) {
      elapsed = 0;
      running = reason === 'checkout' && count > 0 && !reducedMotion;
      duration = running ? 1.3 : 0;
      return running;
    },
    advance(dt) {
      if (!running) return false;
      elapsed = Math.min(duration, elapsed + Math.max(0, dt));
      if (elapsed < duration) return false;
      running = false;
      return true;
    },
    reset() {
      elapsed = 0;
      running = false;
      duration = 1.3;
    },
  };
}
