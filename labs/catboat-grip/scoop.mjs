// All physics and eligibility still come from the previous preview. These
// samples are presentation only. Never draw from the course's random stream.
import { boardingDue as previous, HOP } from '../catboat-scoop/scoop.mjs';
export { samplePull } from '../catboat-scoop/scoop.mjs';
const unit = x => Math.max(0,Math.min(1,x));

export function boardingDue(g, previewCat, exitTime) {
  const r = g.scoop;
  const land = previous(g,previewCat,exitTime);
  if (!r) return land;
  if (land) {
    g.touchdown = {id:r.cat.id, side:r.cat.side, at:g.time, fast:r.flick, fat:r.cat.fat};
    return true;
  }
  const d = r.cat.side;
  const aim = g.aim*d;
  // A decaying high-water mark measures how far the finger has come back
  // within about 90 ms. An immediate reversal never has to wait for a timer.
  const dt = g.time-(r.sampleAt ?? g.time);
  r.sampleAt = g.time;
  r.trail = Math.max(aim,r.trail ?? aim);
  if (r.held===null) {
    r.trail += (aim-r.trail)*(1-Math.exp(-dt*11));
    return false;
  }
  if (r.jump==null || r.jump===g.time) {
    const velocity = Math.max(0,r.trail-aim);
    r.flick = Math.max(r.flick||0, unit((velocity-.12)/.72));
    r.trail += (aim-r.trail)*(1-Math.exp(-dt*11));
    const effort = unit((r.peak-aim)/Math.max(.42,r.peak+.26));
    r.lift = Math.max(r.lift||0,effort);
    // A real dip toward the passenger can cost one paw. At most one in
    // six rescues; never during the two guided pickups or after launch.
    if (r.jump===null && r.slip==null && g.scooped>=2 &&
        g.scooped-(g.lastSlip ?? -6)>=6 && g.angle*d>.35 && g.omega*d>0) {
      r.slip=g.time;
      g.lastSlip=g.scooped;
    }
  }
  return false;
}

export function contact(g) {
  const r=g.scoop;
  if (!r || r.held==null || g.lost) return 0;
  const age=g.time-r.held;
  return Math.sin(age*35)*Math.exp(-age*13)*(r.cat.fat ? 1.35 : 1);
}

export function response(g) {
  const r=g.scoop;
  const age=g.time-r.held;
  const f=r.jump===null ? 0 : unit((g.time-r.jump)/HOP);
  const fast=r.flick||0;
  const slipAge=r.slip==null ? Infinity : g.time-r.slip;
  const slip=unit(slipAge/.056)*unit((.48-slipAge)/.13)*unit(1-f*4);
  // Transfer weight to the arms on the very first inward sample. The
  // remaining climb is driven by roll, independently of the hop timing.
  const lift=unit((r.lift||0)*.67+unit((r.reach-r.cat.side*g.angle)/r.reach)*.33);
  return {age, f, fast, lift, slip};
}
