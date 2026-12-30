import { HOP } from '../catboat-scoop/scoop.mjs';

// All times use the old 120 Hz simulation clock. "at" is the single
// crossing of the rail. A clean landing finishes on the next plank.
export const LAND=.135;
export const FALL=.245;
export const unit=x=>Math.max(0,Math.min(1,x));
const clamp=(x,low,high)=>Math.max(low,Math.min(high,x));
const offshore=g=>g.scoopMode && (g.short || g.homeAt!=null);

function plan(g,previewCat,exitTime) {
  const t=g.time,trip=g.transfer;
  if(g.sweep && !g.sweep.resolved || trip?.finale && !trip.arrived)return;
  const free=trip && g.count+1===g.nextPickup ? trip.start+exitTime(trip)+.02 : 0;
  const cat=previewCat(g);
  if(!cat.fat && cat.guest==null && g.missed)cat.coat=(cat.coat+g.missed)%5;
  // A missed guest may reappear later, never as a second copy next to
  // its own departing ring.
  const empty=!g.cats.length;
  const light=cat.coat===2 || cat.coat===4;
  // Independent timing draws keep wind and family routes reproducible.
  const i=g.attempts||0;
  const variation=((Math.imul(g.railSeed+i*317,2654435761)>>>16)&255)/255;
  const fly=cat.fat ? .405 : light ? .48 : .44;
  const lead=fly+.56+.16*variation;
  const gap=clamp(g.next-t,1.23,2.55);
  const rhythm=g.retryFloat ? 1.28 : g.quick ? 1.25 : 1.27+.39*(gap-1.23)+.09*variation;
  const separate=cat.guest!=null && g.drift?.cat.guest===cat.guest ? g.drift.at+FALL+.32+lead+LAND : 0;
  const due=Math.max(free,separate,t+Math.max(lead+LAND,i===0?1.29:rhythm));
  const at=due-LAND;
  const reach=empty ? .066 : cat.fat ? .168 : light ? .104 : .131;
  g.scoop={air:true,cat,reach,empty,fly,start:at-lead,launch:at-fly,at,
    dockAt:due,held:null,jump:null,kind:'approach',lastAim:g.aim*cat.side,stroke:-Infinity,
    trail:g.aim*cat.side,lift:0,flick:0};
  g.next=due;
  g.retryFloat=false;
}

// Only geometry at contact decides the result. No reward for crossing the
// screen centre repeatedly. An upward or diving rail has less room to land.
export function grade(r,angle,omega) {
  const d=r.cat.side;
  const tilt=angle*d;
  const speed=omega*d;
  // In the last tenth of a second the paws need a patch of reachable
  // wood. A rail rushing upwards past the paws will knock the cat back.
  const lead=clamp(speed*.04,-.04,.04);
  const sweep=r.entry==null ? 0 : tilt-r.entry;
  if(sweep<-.074 || sweep>.109 || speed < -.56 || speed > .79)return 'miss';
  const err=tilt+lead-r.reach;
  const low=r.empty ? -.053 : r.cat.fat ? -.081 : -.074;
  const high=r.empty ? .104 : r.cat.fat ? .119 : .128;
  if(tilt>.015 && tilt<.314 && speed>-.46 && speed<.68 && tilt-speed*.095>-.009 && err>=low && err<=high)return 'clean';
  if(tilt>=-.007 && tilt<.379 && err>low-.049 && err<high+.112)return 'edge';
  return 'miss';
}

// TouchEnd can carry a flick between two drawing frames. A reversal is an
// edge, not a continuously renewed signal while a finger stays at rest.
export function samplePull(g) {
  const r=g.scoop;
  if(!r || !g.drag || r.jump!==null || r.kind==='clean')return;
  const a=g.aim*r.cat.side;
  const delta=r.lastAim-a;
  r.lastAim=a;
  if(g.time>=r.launch-.2 && Math.abs(a)>.065)r.steered=true;
  if(g.time<r.at-.105)return;
  if(delta<-.005){r.inward=0;r.stroke=-Infinity;}
  if(delta>0) {
    r.inward=(r.inward||0)+delta;
    if(r.inward>=.19 && a<.26)r.stroke=g.time;
  }
}

function land(g,r) {
  g.touchdown={id:r.cat.id,side:r.cat.side,at:g.time,coat:r.cat.coat,
    fast:r.kind==='clean'?0:r.flick,fat:r.cat.fat};
  if(r.kind==='clean')g.clean=(g.clean||0)+1;
  g.scooped=(g.scooped||0)+1;
  g.scoopedAt=g.time;
  g.scoopedSide=r.cat.side;
  g.scoop=null;
  return true;
}

function missed(g,r) {
  // Keep the departing ring separate, so a miss cannot stall the next
  // approach. It never occupies a seat, creates a boarding or spends a guest.
  g.drift={cat:r.cat,at:g.time,fromRail:r.held!=null,angle:g.angle,
    offset:g.rock+g.draft+9*g.water,bob:Math.sin(g.clock*3.1)*3.6,reach:r.reach};
  g.scoop=null;
  g.missed=(g.missed||0)+1;
  g.retryFloat=true;
  g.side=-r.cat.side;
  g.fat=g.quick=false;
  g.next=g.time+1.28;
  return false;
}

export function boardingDue(g,previewCat,exitTime) {
  const t=g.time;
  if(!offshore(g))return t>=g.next;
  if(g.drift && t>=g.drift.at+FALL && !g.drift.splash) {
    g.drift.splash=true;
    g.events.push({type:'ring'});
  }
  if(g.drift && t>=g.drift.at+FALL+.45)g.drift=null;
  if(!g.scoop)plan(g,previewCat,exitTime);
  const r=g.scoop;
  if(!r)return false;
  if(r.kind==='clean' || r.jump!=null)return t>=g.next && land(g,r);
  const d=r.cat.side;
  const a=d*g.aim;
  r.trail=Math.max(a,r.trail+(a-r.trail)*.088);
  if(g.drag && t>=r.launch-.2 && Math.abs(a)>.065)r.steered=true;
  if(t<r.at){
    if(t>=r.at-.135 && r.entry==null)r.entry=g.angle*d;
    return false;
  }
  if(r.kind==='approach'){
    g.attempts=(g.attempts||0)+1;
    r.kind=r.steered ? grade(r,g.angle,g.omega) : 'miss';
    if(r.kind==='miss')return missed(g,r);
    if(r.kind==='clean'){
      r.jump=t;
      return false;
    }
    r.held=t;
    r.deadline=t+(g.attempts<=2 ? .58 : .46);
    g.events.push({type:'grip'});
    if(d*g.angle>.35 && g.scooped>=2 && g.scooped-(g.lastSlip??-6)>=6){
      r.slip=t;g.lastSlip=g.scooped;
    }
  }
  if(t>r.deadline)return missed(g,r);
  r.flick=Math.max(r.flick,unit((r.trail-a-.12)/.72));
  r.lift=Math.max(r.lift,unit((r.inward||0)*1.6));
  if(r.stroke>=r.held-.085 && t-r.stroke<=.16){
    // Start climbing on the first corrective movement, never wait for
    // the ship to stop or force a completed return to centre.
    r.jump=t;
  }
  g.next=r.dockAt=t+HOP;
  return false;
}
