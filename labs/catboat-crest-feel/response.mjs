import { unit, clamp } from '../catboat-crest/motion.mjs';

// The finger in mid-air controls the NEXT jump. Never count successes here:
// a miss, a broken streak or a buffered release must not restore the guide.
export function guidance(g) {
  const launched = g.attempts + (g.flight ? 1 : 0);
  return launched === 0 ? 'full' : launched === 1 ? 'direction' : 'none';
}

// Diagnose the landing in terms of the two things a player can change.
// The diagonal edge of a crest can reject a forward overshoot even when
// the lateral component of the ellipse test was what pushed it over 1.
export function landing(f) {
  if (!f) return null;
  if (f.hit) return f.error >= .60 ? 'edge' : 'clean';
  if ((f.wave.x - f.sx) * f.pull < 0) return 'side';
  return f.z < f.wave.z ? 'short' : 'long';
}

// Draw only from current input and completed contacts. The active target,
// its tolerance and the forecast result are intentionally unavailable here.
export function posture(g) {
  const age = g.last ? g.time-g.last.at : 10;
  const kind = landing(g.last);
  const after = Math.sin(Math.PI * unit(age/.38));
  const shock = Math.sin(Math.PI * unit(age/.21));
  const grounded = unit(1-g.lift*1.35);
  const effort = unit(Math.abs(g.queued?.pull || g.pull)/156);
  const load = effort * grounded;
  const pitch = .206 * load ** 1.45;
  const wobble = Math.sin(age*25)*after*Math.sign(g.last?.pull || 1);
  let bounce = 0, bank = 0, dive = 0;
  if (kind === 'short') {
    bounce = 9*shock;
    dive = .25*shock;
  } else if (kind === 'long') {
    bounce = 14*shock;
    dive = -.17*shock;
  } else if (kind === 'edge') {
    bounce = 8*shock;
    bank = wobble*.21;
  } else if (kind === 'side') {
    bank = wobble*.11;
  } else if (kind === 'clean') {
    bounce = -6*after;
  }
  return {
    age, kind, load, effort, grounded, bounce,
    pitch:clamp(g.pitch+pitch+dive,-.47,.36),
    roll:clamp(g.roll+bank,-.59,.59),
    tuck:effort*(.38+.62*grounded),
    jolt:kind==='edge' ? after : 0,
  };
}
