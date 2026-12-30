import { dock, offshore, volley } from '../catboat-fling/fling.mjs';
import { groupDue } from '../catboat-pack/pack.mjs';

// Independent of the wind, steering, daily guest and contact random draws.
// Spread four litters and three wave returns through 20 loads. Show both
// early, with a quiet gap in between. Each route gets its own order.
function roll(g, index) {
  let n=(g.railSeed ^ Math.imul(index+1, 0x9e3779b9))>>>0;
  n=Math.imul(n^(n>>>16),0x7feb352d);
  return (n^(n>>>15))>>>0;
}
export function surprise(g) {
  const i=g.hauls-1;
  const first=Math.floor(i/20)*20;
  const slot=i-first;
  const reverse=roll(g,first)%2;
  if(slot===roll(g,first+1)%2) return reverse?'litter':'wave';
  if(slot===3) return reverse?'wave':'litter';
  if(slot>=5) {
    const k=Math.floor((slot-5)/3);
    if((slot-5)%3===roll(g,first+2+k)%2) return (k+reverse)%2 && k<4?'wave':'litter';
  }
  return null;
}

export const familyTimes=[.335,.445,.555,.665];
export const dolphinTime=.79;
export const returnTimes=[.94,1.105];

function guests(g,preview,base,side,slots) {
  return slots.map((x,i)=>{
    const cat=preview({...g,count:base+i,side,fat:false});
    cat.x=side*x;
    return cat;
  });
}

export function cast(g,trip,pose,deliver,preview) {
  const fired=trip.launched;
  volley(g,trip,pose,deliver);
  if(!fired && trip.launched) {
    g.treat=g.scoop || g.drift ? null : surprise(g);
    g.stumbles=0;
    if(g.treat==='wave') {
      // Reserve the first two slots of the new load. No collision with a
      // waiting/airborne float if the player chose to throw late.
      const side=trip.side;
      g.bonus={kind:'wave',side,landed:0,at:Infinity,started:g.time,
        times:returnTimes,cats:guests(g,preview,g.count,side,[-18,45])};
    }
  }
  const b=g.bonus;
  if(b?.kind==='wave' && b.at===Infinity && trip.landed===trip.riders.length) {
    // Start only on the real last impact, even at 30 Hz.
    b.at=g.time;
    g.next=b.at+returnTimes[1]+2.1;
    g.events.push({type:'wave'});
  }
}

function litter(g,r,preview) {
  const side=r.cat.side;
  const cats=guests(g,preview,g.count+1,side,[-80,-14,62,106]);
  g.bonus={kind:'litter',side,landed:0,at:g.time,started:r.start,
    times:familyTimes,cats,mother:r.cat.id};
  g.nextPickup=g.count+5;
  g.scoopedAt=-1;
  g.events.push({type:'litter'});
}

// Let the cat miss, splash and return on the dolphin. Retain its real id,
// coat and guest status. No free rescues from setting the phone down.
function offerHelp(g,r) {
  if(!r.steered || !Number.isFinite(g.nextPickup) || g.treat || !g.hauls || r.cat.fat) return;
  g.stumbles=(g.stumbles||0)+1;
  // Do not turn an empty boat (which cannot capsize) into a live
  // load while the player is recovering from bad weather.
  if(g.cats.length<2 || g.water || Math.abs(g.angle)>.205)return;
  if(g.stumbles<2 || g.hauls-(g.lastHelp??-7)<7 || roll(g,g.attempts+80)%3!==2)return;
  g.lastHelp=g.hauls;
  g.treat='dolphin';
  g.drift.rescue=true;
  g.bonus={kind:'dolphin',at:g.time,side:r.cat.side,landed:0,
    times:[dolphinTime],cats:[{...r.cat,x:r.cat.side*12}]};
  g.events.push({type:'dolphin'});
}

function landBonus(g,b) {
  const age=g.time-b.at;
  if(b.kind==='dolphin' && g.drift && age>=.245 && !g.drift.splash) {
    g.drift.splash=true;
    g.events.push({type:'ring'});
  }
  if(age+1e-8 < b.times[b.landed])return;
  const cat=b.cats[b.landed++];
  cat.landed=cat.wake=g.time;
  g.cats.push(cat);
  if(cat.guest!=null)g.kitten=cat;
  g.count++;
  g.scooped++;
  g.heave+=b.kind==='litter'?35:53;
  g.events.push({type:'board',cat,follow:b.landed});
  if(b.landed<b.cats.length)return;
  g.bonus=null;
  g.scoopedAt=g.time;
  g.scoopedSide=b.side;
  if(b.kind==='dolphin')g.drift=null;
  if(g.count===g.nextPickup)dock(g,-b.side);
}

export function boardingDue(g,preview,exitTime) {
  if(!offshore(g))return groupDue(g,preview,exitTime);
  if(g.bonus) {
    landBonus(g,g.bonus);
    return false;
  }
  const r=g.scoop;
  const board=groupDue(g,preview,exitTime);
  if(board) {
    g.stumbles=0;
    if(r?.litter)litter(g,r,preview);
  } else if(r && !g.scoop && g.drift?.at===g.time) {
    if(r.litter)g.treat='spent';
    offerHelp(g,r);
  }
  return board;
}

export function approachFamily(g) {
  const b=g.bonus;
  const r=g.scoop;
  const end=(b?b.at:r.dockAt)+familyTimes[3];
  return {side:-(b?b.side:r.cat.side),until:Math.max(.001,end-g.time),
    duration:Math.max(.1,end-(b?b.started:r.start))};
}
