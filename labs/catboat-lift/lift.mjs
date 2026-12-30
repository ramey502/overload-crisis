// Positive roll lowers the right rail. Guide only airborne kittens, on
// physics ticks, so their pictured landing and actual weight always agree.
export function rideWave(g,b) {
  const age=g.time-b.at;
  if(age<.48)return;
  for(let i=b.landed;i<b.cats.length;i++) {
    const cat=b.cats[i];
    const left=b.times[i]-age;
    const prediction=g.angle+Math.min(.18,Math.max(0,left))*g.omega;
    const high=-Math.tanh(prediction*8);
    // The inner kitten goes further. Ease off steering the arc near
    // touchdown, even if the player's own pull has already levelled us.
    const target=(i?31:-31)*b.side+high*88;
    cat.x+=(target-cat.x)*Math.min(.145,Math.max(0,left)*1.5);
  }
  if(age+1e-8<b.times[b.landed])return;
  const x=b.cats[b.landed].x;
  const side=Math.sign(g.angle);
  if(x*side>=0)return;
  // A landing tap only while there is roll left to arrest. Cat movement,
  // mass, lean and the player's reversal all use the usual equations.
  const need=Math.max(0,Math.abs(g.angle)*2.2+side*g.omega);
  g.omega-=side*Math.min(need,.34*Math.abs(x)/110);
}

export function liftHull(g,r,draw) {
  const side=r.cat.side;
  if(!r.steered || r.cat.fat || !g.hauls || g.cats.length<2 ||
     !Number.isFinite(g.nextPickup) || g.hauls-(g.lastHelp??-7)<7)return false;
  // A real miss on the dipping rail. Never interrupt a recovery, the
  // empty crossing, a family reveal or the unloading gesture.
  if(side*g.angle<.34 || side*g.omega<.45 || draw%3!==2)return false;
  g.omega=-side*Math.min(.94,Math.abs(g.angle)*1.7);
  g.heave-=112;
  return true;
}
