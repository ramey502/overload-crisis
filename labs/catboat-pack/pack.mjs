import { boardingDue, dock, offshore } from '../catboat-fling/fling.mjs';

// Keep the original pickup counts. Split the trip into a few gestures,
// without taking random draws away from weather, roll or a missed float.
const loads = {
  7: [[2,2,3], [3,1,3], [3,2,2], [2,3,2]],
  6: [[2,1,3], [3,1,2], [2,2,2]],
  5: [[2,1,2]],
  3: [[2,1]],
};
function groupSize(g) {
  const remaining = g.nextPickup-g.count;
  if (!Number.isFinite(remaining)) return 1;
  const total = g.nextPickup-(g.unloadedAt ?? (g.short ? 4 : g.harborSize));
  const patterns=loads[total];
  if (!patterns) return 1;
  const chosen = patterns[((g.railSeed>>>12)+Math.floor(g.hauls/2))%patterns.length];
  let tail=total;
  for(const size of chosen) {
    if(remaining===tail) return size;
    tail-=size;
  }
  // A late flick can leave an already airborne single in the next boat.
  return Math.min(2, remaining);
}

export const lag = [.19, .355];
function companions(g,r,n,preview) {
  const friends=[];
  for(let k=0;k<n-1;k++) {
    const cat=preview({...g,count:g.count+k+1,side:r.cat.side,fat:false});
    if(cat.guest==null && g.missed) cat.coat=(cat.coat+g.missed)%5;
    cat.x=r.cat.side*(k===0 ? 66 : 104);
    friends.push(cat);
  }
  r.pack={cat:r.cat, friends, landed:0, start:r.start, launch:r.launch, dockAt:r.dockAt};
}

function follow(g,p) {
  const i=p.landed;
  if (g.time+1e-8 < p.dockAt+lag[i]) return;
  const cat=p.friends[i];
  cat.landed=cat.wake=g.time;
  if (cat.guest!=null) g.kitten=cat;
  g.cats.push(cat);
  g.count++;
  g.scooped++;
  // A soft vertical tap, never a second full sideways impact. The sibling
  // has normal mass and responds to the light the moment its paws land.
  g.heave+=53;
  g.events.push({type:'board',cat,follow:++p.landed});
  if(p.landed===p.friends.length) {
    g.pack=null;
    g.scoopedAt=g.time;
    if(g.count===g.nextPickup) dock(g,-cat.side);
  }
}

export function groupDue(g,preview,exitTime) {
  if (!offshore(g)) return boardingDue(g,preview,exitTime);
  if (g.pack) {
    follow(g,g.pack);
    return false;
  }
  const before=g.scoop;
  let size;
  const landed=boardingDue(g,state=>{
    // The side sequencer was designed for single arrivals. A pair counts
    // as one decision here, so avoid three waves on the same rail.
    if(state.side===state.lastSide && state.repeatSide) state.side=-state.side;
    state.repeatSide=state.side===state.lastSide;
    state.lastSide=state.side;
    size=groupSize(state);
    // A solo orange punctuates the lighter groups. Its original approach,
    // weight and impact are unchanged. A retry is always an easy kitten.
    // Following a triple the old wake rule would leave a 3.6-mass
    // sleeper at the rail. Use a light solo there, saving orange for
    // the slot after a pair or the well-supported starting crew.
    const afterPair=state.count-(state.unloadedAt ?? (state.short?4:state.harborSize))===2;
    state.fat=size===1 && afterPair && Number.isFinite(state.nextPickup) && !state.retryFloat;
    return preview(state);
  },exitTime);
  const r=g.scoop;
  if(r && !before && size>1) companions(g,r,size,preview);
  const p=before?.pack;
  if(p) {
    p.dockAt=before.dockAt;
    if(landed) {
      p.dockAt=g.time;
      g.pack=p;
      g.scoopedAt=-1;
    } else if(!r && g.drift) {
      g.drift.pack=p;
    }
  }
  return landed;
}

// Keep the skiff approaching the same side until the last paws touch.
// Its rendezvous belongs to the group, not just to the lead kitten.
export function groupApproach(g) {
  const p=g.pack || g.scoop?.pack;
  if(!p || p.cat.id+1+p.friends.length!==g.nextPickup) return null;
  const end=p.dockAt+lag[p.friends.length-1];
  return {side:-p.cat.side,until:end-g.time,duration:Math.max(.1,end-p.start)};
}
