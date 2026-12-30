import { float } from '../catboat/boarding.mjs';
import { oval, shine, gradient } from '../../src/rescue-ui.mjs';
import { ENTER, GRIP, HOP } from './scoop.mjs';

const unit = n => Math.max(0,Math.min(1,n));
const mix = (a,b,u) => a+(b-a)*u;
const ease = u => u*u*(3-2*u);
const {sin,cos,PI} = Math;

function spray(c,x,y,u,d) {
  if (u<=0 || u>=1) return;
  c.save();
  c.globalAlpha *= 1-u*u;
  for (let i=0;i<13;i++) {
    const v = u*(.63+.37*(i%4)/3);
    const dx = d*((i%2 ? -1 : 1)*(9+v*(14+5*(i%6)))-10*v);
    const dy = -4*v*(1-v)*(12+8*(i%5))+u*11;
    oval(c,x+dx,y+dy,2.1,3.3,i%3?'#d2ffff':'#70dffb','#197ba9',.7);
  }
  c.restore();
}

// Both paws share a point on the actual rotating gunwale, including heave.
// The float, however, drifts away on the water as soon as the cat hangs on.
function paws(c,x,y,s,angle,t) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.scale(s,s);
  for (const d of [-1,1]) {
    const px=d*9;
    oval(c,px,3,7,4,'#5b313855');
    oval(c,px,0,6.4,5.4,'#fff8dc','#682c24',1.6);
    oval(c,px-2,1.5,1.1,1.6,'#f3b18d');
    oval(c,px+2,1.5,1.1,1.6,'#f3b18d');
  }
  if (t<.32) {
    const k=sin(PI*t/.32);
    for(const d of [-1,1]) shine(c,d*21,-6,10*k);
  }
  c.restore();
}

function gotOne(c,g,v,angle,y) {
  const u = (g.time-g.scoopedAt)/.56;
  if (!(u>=0 && u<1)) return;
  const cat = g.cats[g.cats.length-1];
  if (!cat || cat.id!==g.count-1) return;
  const h = 69*(cat.fat ? 1.27 : 1)+cat.row;
  const x = 195+(cat.x*cos(angle)+h*sin(angle))*v.scale;
  const top = y+(cat.x*sin(angle)-h*cos(angle))*v.scale;
  c.save();
  c.translate(mix(x,195+g.scoopedSide*97,u*.8),top-31*u);
  const z=sin(PI*unit(u*2.6)*.5)*(1+.16*sin(PI*u*2));
  c.scale(z,z);
  c.globalAlpha *= unit((1-u)*4);
  c.beginPath();
  c.moveTo(0,9);
  c.bezierCurveTo(-22,-5,-7,-16,0,-7);
  c.bezierCurveTo(7,-16,22,-5,0,9);
  c.fillStyle=gradient(c,-10,8,'#ff9d86','#fe335a');
  c.fill();
  c.strokeStyle='#fff4c9';c.lineWidth=2;c.stroke();
  oval(c,-4.6,-5,2,1.5,'#fff9f1');
  for(const d of [-1,1]) shine(c,18*d,-1+5*d,6*sin(u*PI));
  c.restore();
}

export function drawScoop(c,art,g,v,angle,y,catPose,sizeOf) {
  if (!g.scoopMode || !g.started || g.lost || (!g.short && g.homeAt==null)) return false;
  gotOne(c,g,v,angle,y);
  const r=g.scoop;
  if (!r) return true;
  const t=g.clock, cat=r.cat, d=cat.side;
  const age=g.time-r.start;
  const entered=ease(unit(age/ENTER));
  const hold=r.held==null ? 0 : g.time-r.held;
  const grip=ease(unit(hold/GRIP));
  const f=r.jump==null ? 0 : unit((g.time-r.jump)/HOP);
  const jump=4*f*(1-f), track=ease(f);
  const scale=v.scale*sizeOf(g)*(cat.fat ? 1.31 : 1);
  const s=mix(Math.min(.96,scale),scale,track);
  const bob=sin(t*6.4+cat.id);
  const water=v.water+21+2.6*bob;
  const rim=195+d*156;
  const startX=rim+d*(1-entered)*84;
  const detach=unit(hold/.42);
  float(c,{ringX:startX+d*detach*62, ringY:water+6+sin(detach*PI)*6,
    ringTilt:.05*bob-d*.28*sin(detach*PI),f:detach},Math.min(s,1),d);
  const edgeX=195+(d*147*cos(angle)+4*sin(angle))*v.scale;
  const edgeY=y+(d*147*sin(angle)-4*cos(angle))*v.scale;
  const deckX=195+(cat.x*cos(angle)+6*sin(angle))*v.scale;
  const deckY=y+(cat.x*sin(angle)-6*cos(angle))*v.scale;
  const x=mix(mix(startX,edgeX+d*5*s,grip),deckX,track);
  const hangY=Math.min(edgeY+17*s,water+4);
  const py=mix(mix(water,hangY,grip),deckY,track)-jump*40*v.scale;
  const bank=mix(.065*bob-d*.09,angle*.36-d*.16,grip);
  const rot=mix(bank,angle,track)-d*.46*jump*(1-1.3*f);
  const pose = r.held==null ? {wave:.74+.25*sin(t*8),waveSide:-d} :
    {surprise:1-track,relief:jump*.96,brace:grip*(1-track),waveSide:-d};
  catPose(c,art,cat,t,x,py,rot,s,-d,false,false,jump,1,f*2-1,0,pose);
  if (grip && f<.17) paws(c,edgeX,Math.min(edgeY,water-13*s),s*grip*(1-f/.17),angle,hold);
  spray(c,rim,water+4,hold/.39,d);
  spray(c,edgeX,hangY,f,d);
  return true;
}

// Reuse the existing strip of coaching text. Never cover the water meter
// or ask for conflicting gestures. Fade out the tutorial after two catches.
export function scoopHint(c,g,pad,tilt,label,chevrons) {
  if (!g.scoopMode || (!g.short && g.homeAt==null)) return false;
  const r=g.scoop;
  const age=g.time-g.scoopedAt;
  if (!r || r.jump!=null) return (age<.6 || !!r) && Math.abs(g.angle)<.32;
  const d=r.cat.side, held=r.held!==null;
  const danger=Math.abs(g.angle)>.32;
  if (danger && (!held || g.angle*d<0)) return false;
  const howLong=g.time-(r.held??r.start);
  const teach=!(g.scooped>=2) || howLong>1.15;
  if (held && r.pulled && g.angle*d<.15) return true;
  if (teach || (held && danger)) {
    const dir=held?-d:d;
    const side=dir<0?'左':'右';
    const words=held ? '往'+side+(tilt?'倾！':'拉！') : '往'+side+'捞';
    label(c,words,195,pad-41,23,held?'#ffe863':'#fffde9',held?'#872f24':'#103f65',4.6);
    chevrons(c,195+dir*67,pad-41,dir,g.clock,'#ffdb43');
  }
  return true;
}
