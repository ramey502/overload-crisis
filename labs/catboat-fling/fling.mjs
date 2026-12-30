import { boardingDue as catchCat } from '../catboat-catch/catch.mjs';

export const offshore = g => g.scoopMode && (g.short || g.homeAt != null);
const unit = x => Math.max(0, Math.min(1, x));
const limit = 12;

export function boardingDue(g, preview, exitTime) {
  if (!offshore(g)) return catchCat(g, preview, exitTime);
  if (g.hauls == null) {
    g.hauls = 0;
    // The repeat voyage already has four passengers.
    g.nextPickup = g.count + (g.short ? 3 : 5);
  }
  const p = g.transfer;
  if (p?.fling && !g.scoop) {
    if (!p.launched && g.cats.length >= limit) {
      g.next = Infinity;
      return false;
    }
    if (!p.launched && g.time < p.start + .93) return false;
    if (p.launched && g.time < p.fired + .59) return false;
  }
  return catchCat(g, preview, exitTime);
}

export function dock(g, side) {
  g.transfer = {
    fling:true, start:g.time, side, riders:[], cats:[], jumps:[], landed:0,
    closed:true, arrived:false, launched:false, departure:Infinity, samples:[],
    pilot:g.pilot, kitten:g.cats.includes(g.kitten) ? g.kitten : null,
  };
  g.nextPickup = Infinity;
  g.next = g.time + 2.3;
  resetStroke(g);
}

// Only a continuous movement can throw. Holding, the auto-return on release,
// a new finger, and a paused gesture must never count as a fast swipe.
function resetStroke(g) {
  const p = g.transfer;
  if (!p?.fling || p.launched || p.pending != null) return;
  p.samples.length = 0;
  p.samples.push({ t:g.time, x:g.aim*p.side });
}

export function stroke(g, newTouch) {
  const p = g.transfer;
  if (!p?.fling || p.launched || p.pending != null) return;
  const r = g.scoop;
  if (newTouch || r?.held != null) {
    resetStroke(g);
    return;
  }
  const t = g.time, x = g.aim*p.side, samples = p.samples;
  const window = g.byTilt ? .32 : .235;
  const min = g.byTilt ? .46 : .59;
  // Preserve a stationary baseline at the start of a new stroke, even
  // when the platform sends no move events for a held finger.
  while (samples.length > 1 && samples[1].t < t-window) samples.shift();
  let from = x, start = t;
  for (const sample of samples) {
    if (sample.x < from) { from = sample.x; start = sample.t; }
  }

  if (x >= .10 && x-from >= min) {
    p.pending = unit((x-from-min)*1.2 + Math.max(0,-from)*.59 + .47*unit(1-(t-start)/window));
    return;
  }
  if (samples[samples.length-1]?.x !== x) samples.push({t,x});
}

function fire(g, p) {
  p.launched = true;
  p.fired = g.time;
  p.power = p.pending;
  p.samples.length = 0;
  // Free the top tier first. A big orange brings up the rear.
  p.riders = g.cats.slice().sort((a,b)=>a.fat-b.fat || b.row-a.row || p.side*(b.x-a.x));
  p.span = Math.min(.46, .07 + .043*p.riders.length);
  p.flight = .49 + .055*p.power;
  p.departure = p.fired - p.start + p.span + p.flight + .40;
  g.hauls++;
  g.unloadedAt = g.count;
  g.nextPickup = g.count + (g.hauls%2 ? 7 : 6);
  // Existing airborne arrivals keep their original landing and become the
  // first passenger of the next load. A waiting ring stays on the water.
  const r = g.scoop;
  if (r && g.time < r.launch-.25) {
    const delay = Math.max(0, g.time+1.05-r.launch);
    r.launch += delay;
    r.at += delay;
    r.dockAt += delay;
    r.empty = true;
    r.reach = .066;
    g.next = r.dockAt;
  } else if (!r) g.next = g.time + 1.92;
  g.heave += 145 + p.power*64;
  g.events.push({type:'fling', count:p.riders.length});
}

export function volley(g, p, pose, deliver) {
  if (!p.launched) {
    if (p.pending == null) return;
    fire(g,p);
  }
  const age = g.time-p.fired, t = g.time-p.start;
  const n = p.riders.length;
  // Stagger only the takeoffs. Each cat stays a physical passenger up to
  // its own takeoff and is scored on its own landing by the original ferry.
  while (p.cats.length < n) {
    const i = p.cats.length;
    const u = i/(n-1);
    if (age + 1e-8 < p.span*u) break;
    const cat = p.riders[i];
    p.jumps.push({...pose(g), at:t, landing:t+p.flight+(i===n-1 ? .055 : 0)});
    p.cats.push(cat);
    g.cats.splice(g.cats.indexOf(cat),1);
    if (i === n-1) {
      g.heave -= 372 + 85*p.power + 7*n;
      p.bounce = g.time;
      g.events.push({type:'spring'});
    }
  }
  if (p.landed < p.jumps.length && t >= p.jumps[p.landed].landing) {
    deliver(g,p.landed+1);
    g.events.push({type:'pop', index:p.landed, last:p.landed===n});
  }
  if (t >= p.departure) p.arrived = true;
  if (t >= p.departure+.86) g.transfer = null;
}
