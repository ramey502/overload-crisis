// Runs once per original 120 Hz tick. No touch handlers, forces or clocks
// of our own. The normal board() still owns arrivals, weight and ferries.
export const HOP = .285;
export const ENTER = .31;
export const GRIP = .145;
// Touch end can carry the only inward sample between two animation frames.
// Observe actual steering here, never the passive recentring after release.
export function samplePull(g) {
  const r = g.scoop;
  if (!r || r.jump!==null || !g.drag) return;
  const aim = r.cat.side*g.aim;
  if (aim>.14) {
    r.peak = Math.max(r.peak,aim);
    r.outward = g.time;
  }
  if (r.peak && aim<=Math.min(.22, r.peak-.14)) r.turn = g.time;
}

export function boardingDue(g, previewCat, exitTime) {
  const t = g.time;
  if (!g.scoopMode || (!g.short && g.homeAt == null)) return t >= g.next;
  let r = g.scoop;
  if (!r) {
    // Keep the deck clear until the gold boat has actually landed its cats.
    // A fast pickup must also never overwrite a skiff still carrying riders.
    const trip = g.transfer;
    if (g.sweep && !g.sweep.resolved) return false;
    if (trip && trip.finale && !trip.arrived) return false;
    const free = trip && g.count+1 === g.nextPickup ? trip.start+exitTime(trip) : 0;
    if (t < Math.max(g.next-1.42, (g.scoopedAt ?? -1)+.16, free-.48)) return false;
    const cat = previewCat(g);
    // There can be no cat ballast just after clearing the deck.
    const reach = !g.cats.length ? .057 : cat.fat ? .168 : .136;
    r = g.scoop = { cat, reach, start:t, peak:0, outward:-Infinity, turn:-Infinity, held:null, jump:null, free };
  }
  if (r.jump !== null) {
    if (t < g.next) return false;
    g.scoopedAt = t;
    g.scoopedSide = r.cat.side;
    g.scooped = (g.scooped || 0) + 1;
    g.scoop = null;
    return true;
  }

  // The float travels with the ship. Time alone can never board a cat.
  const d = r.cat.side;
  const tilt = d*g.angle;
  // Let the tender keep approaching smoothly even during a long hold.
  g.next = Math.max(g.next,t+HOP+.025);
  samplePull(g);
  if (r.held === null) {
    // Remember a quick outward stroke through the boat's natural roll lag,
    // but don't let a wave on its own rescue the kitten.
    if (t-r.start < .16 || tilt < r.reach || t-r.outward >= .32) return false;
    r.held = t;
    g.events.push({type:'grip'});
  }
  // Returning while the rail is still dipping doesn't lose the gesture.
  // A natural rebound without an inward movement cannot finish the rescue.
  if (r.turn>=r.held-.26) r.pulled = true;
  if (!r.pulled || tilt > r.reach*.62 || t-r.held < GRIP || t+HOP < r.free) return false;
  r.jump = t;
  g.next = t+HOP;
  return false;
}
