import { lag as at } from './pack.mjs';
import { float } from '../catboat/boarding.mjs';

const {sin, cos, PI}=Math;
const unit=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,u)=>a+(b-a)*u;
const ease=u=>u*u*(3-2*u);
const flight=.325;
// The inner edge of the wider ring must start outside the viewport.
export const travel=p=>p ? 85+40*p.friends.length : 85;

// The whole group shares a widened life ring. On a miss it drifts away
// with the lead cat. Until a real catch the others just watch and crouch.
function party(c,art,g,v,angle,y,pose,sizeOf,p,miss) {
  if(!p || g.time<p.start)return;
  const t=g.time, d=p.cat.side, n=p.friends.length;
  const elapsed=miss ? t-miss.at : 0;
  const exit=miss ? unit((elapsed-.245)/.45) : 0;
  const enter=unit((t-p.start)/.30);
  const bob=(time)=>v.water+21+sin(time*6.4+p.cat.id)*2.5;
  const board = !!(g.pack===p || (g.scoop?.pack===p && g.scoop.jump!=null));
  const lift=board ? t-p.dockAt : -10;
  const kicked=unit((lift-at[n-1]+flight)/.315);
  const off=travel(p)*((1-enter)**2+exit*exit);
  const center=156-18*n;
  const bottom=bob(g.clock)+4+sin(PI*unit((t-p.launch)/.20))*3;
  const toss=sin(PI*kicked);
  const pitch=sin(g.clock*6.4)*.05-d*.12*toss;
  c.save();
  c.translate(195+d*(center+off+kicked*travel(p)),bottom+3+4*toss);
  c.rotate(pitch);
  c.scale(1.31+.52*n,1.02);
  float(c,{ringX:0,ringY:0,ringTilt:0,f:kicked},1,d);
  c.restore();
  for(let i=n-1;i>=p.landed;i--) {
    const cat=p.friends[i];
    const dt=lift-at[i]+flight;
    const u=unit(dt/flight);
    const x=156-36*(i+1);
    const dx=195+d*(x+off);
    const dy=bob(g.clock-Math.max(0,dt))+4+d*(x-center)*pitch;
    const arc=4*u*(1-u);
    const crouch=sin(PI*unit((dt+.13)/.13));
    const size=v.scale*sizeOf(g);
    const endX=195+(cat.x*cos(angle)+6*sin(angle))*v.scale;
    const endY=y+(cat.x*sin(angle)-6*cos(angle))*v.scale;
    const px=mix(dx,endX,ease(u))-d*arc*(i?-20:27);
    const py=mix(dy,endY,u)-arc*(i?73:69)*v.scale;
    pose(c,art,cat,g.clock,px,py,mix(pitch,angle,u)-d*.24*sin(2*PI*u),
      mix(.72,size,ease(u)),-d,false,false,arc,1,2*u-1,crouch*1.5,
      {look:-d,surprise:arc*.62,waveSide:-d,wave:!board && !miss ? .34+.30*sin(g.clock*9+i) : 0});
  }
}

export function drawPack(c,art,g,v,angle,y,pose,sizeOf) {
  party(c,art,g,v,angle,y,pose,sizeOf,g.drift?.pack,g.drift);
  party(c,art,g,v,angle,y,pose,sizeOf,g.pack || g.scoop?.pack);
}
