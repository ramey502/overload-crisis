import { oval, shine } from '../../src/rescue-ui.mjs';
import { float } from '../catboat/boarding.mjs';
import { dolphinTime } from './bonus.mjs';
import { dolphin } from '../catboat/dolphins.mjs';
import { splash } from '../catboat-grip/rescue-art.mjs';

const {cos,sin,PI}=Math;
const unit=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,u)=>a+(b-a)*u;
const arch=u=>4*u*(1-u);
const ease=u=>u*u*(3-2*u);

// All flights end at the same live plank used when the passenger joins
// the boat. The start stays in world space if the player steers midair.
function hop(ctx,b,i,u,fromX,fromY,height,bend,scale) {
  const {c,art,pose,g,v,angle,y,sizeOf}=ctx;
  const cat=b.cats[i], d=b.side;
  const arc=arch(u), f=ease(u);
  const x1=195+v.scale*(cat.x*cos(angle)+6*sin(angle));
  const y1=y+v.scale*(cat.x*sin(angle)-6*cos(angle));
  const x=mix(fromX,x1,f)+bend*d*arc;
  const cy=mix(fromY,y1,u)-height*v.scale*arc;
  const size=mix(scale,v.scale*sizeOf(g),f);
  if(arc>.05) {
    const w=arc*(b.kind==='litter'?5:3);
    shine(c,x+d*16*size,cy+7*size,w+1,'#ffaf24');
    shine(c,x+d*16*size,cy+7*size,w);
  }
  pose(c,art,cat,g.clock,x,cy,angle*f-d*.31*sin(2*PI*u),
    size,-d,false,false,arc,1,2*u-1,0,{surprise:.75*arc,relief:f});
}

function kittens(ctx,b,age) {
  const {c,v,angle,y,g}=ctx;
  const mama=g.cats.find(cat=>cat.id===b.mother);
  if(!mama)return;
  const x=195+v.scale*(mama.x*cos(angle)+(6+mama.row)*sin(angle));
  const cy=y+v.scale*(mama.x*sin(angle)-(6+mama.row)*cos(angle));
  for(let i=b.cats.length-1;i>=b.landed;i--){
    const start=i*.078;
    if(age<start)continue;
    const u=unit((age-start)/(b.times[i]-start));
    // Fan out from the orange's back. The briefer outer arcs finish first.
    const trail=unit(u*4);
    const ox=mix(x,195+b.side*85*v.scale,trail);
    const oy=mix(cy-23*v.scale,v.water-95*v.scale,trail);
    c.save();
    c.globalAlpha*=unit(u*6);
    hop(ctx,b,i,u,ox,oy,[69,103,131,75][i],[-73,-47,-6,26][i],.50);
    c.restore();
  }
}

function crest(c,x,y,u,d) {
  const a=sin(PI*u);
  c.save();
  c.translate(x,y);
  const z=.58+.82*u;
  c.scale(d*z,z);
  c.globalAlpha*=unit(u*9)*unit((1-u)*5);
  for(const side of [-1,1]){
    c.beginPath();
    c.moveTo(48*side,1);
    c.quadraticCurveTo(34*side,-17*a,24*side,-42*a);
    c.strokeStyle='#c9ffffaf';
    c.lineWidth=2.2;
    c.stroke();
  }
  c.beginPath();
  c.moveTo(-58,0);
  c.bezierCurveTo(-32,-7,-39,-28*a,0,-24*a);
  c.bezierCurveTo(37,-25*a,33,-4,57,0);
  c.quadraticCurveTo(0,22*a,-58,0);
  c.fillStyle='#18b9dc';
  c.fill();
  c.strokeStyle='#c7ffff';
  c.lineWidth=2.7;
  c.stroke();
  for(let i=0;i<13;i++) {
    const k=i-6;
    const top=(1-k*k/42);
    const r=5+3*sin(u*14+i*4.1);
    const h=top*(-22*a+3*sin(i*7+u*9));
    oval(c,k*8,h,r+3,r,'#e6ffff');
    oval(c,k*8,h+4,r+1,r*.62,'#67edff');
    oval(c,k*9,h-r-3-11*sin(i*3.4+u*11)**2,2,3,'#eaffff');
  }
  c.restore();
}

// Split at the waterline so the returning wake passes behind the hull
// before it meets the life ring in the foreground.
export function backwash(c,v,g,front=false) {
  const b=g.bonus;
  if(g.lost || b?.kind!=='wave')return;
  const age=g.time-b.at;
  if(age<0 || age>=.67)return;
  const u=age/.67, d=b.side;
  const depth=v.water-v.horizon;
  const zoom=Math.min(1,depth/185);
  const sx=195+d*(195-78*zoom);
  const sy=v.horizon+.13*depth+39*zoom;
  const x=mix(sx,195+d*133,u)+d*52*arch(u);
  const y=mix(sy,v.water+64,u*(.68+.32*u));
  c.save();
  c.beginPath();
  if(front)c.rect(0,v.water,390,v.h-v.water);
  else c.rect(0,0,390,v.water);
  c.clip();
  crest(c,x,y,u,d);
  c.restore();
}

function wave(ctx,b,age) {
  const {c,v,g,pose,art}=ctx;
  const d=b.side;
  backwash(c,v,g,true);
  const ringX=195+d*133, ringY=v.water+30;
  const entry=unit((g.time-b.started-.48)/.37);
  const kick=unit((age-.43)/.35);
  const out=unit((age-.62)/.34);
  const x=ringX+d*(131*(1-entry)**2+140*out*out);
  const y=ringY+sin(g.clock*7)*2-19*arch(kick)+7*arch(out);
  const roll=d*(.06*cos(g.clock*7)-.18*arch(kick));
  if(entry<=0)return;
  c.save();
  c.translate(x,y);
  c.rotate(roll);
  c.scale(1.76,1.03);
  float(c,{ringX:0,ringY:0,ringTilt:0,f:out},1,d);
  c.restore();
  for(let i=b.landed;i<2;i++) {
    const dx=d*(i?18:-18);
    const start=.485+i*.135;
    if(age<start) {
      const crouch=sin(PI*unit(1+(age-start)/.15));
      pose(c,art,b.cats[i],g.clock,x+dx,y-6+roll*dx,roll,.77,-d,
        false,false,0,1,-1,crouch,{surprise:arch(kick)});
    } else {
      const u=unit((age-start)/(b.times[i]-start));
      hop(ctx,b,i,u,ringX+dx,ringY-(i?25:15),i?78:97,i?16:-10,.77);
      splash(c,ringX+dx,ringY,unit(1.6*u),.69);
    }
  }
}

function assist(ctx,b,age) {
  const {c,v,g}=ctx;
  const d=b.side;
  // Pin the paws to the beak through the lift, then let the kitten
  // continue on its own arc as the dolphin dives back under the rail.
  const contact=.245, release=.422;
  const up=unit((age-contact)/(release-contact));
  const down=unit((age-release)/.325);
  const start=v.water+21+2.5*sin((g.clock-age+contact)*6.4+b.cats[0].id);
  const tipX=195+d*(156-32*up-61*down);
  const tipY=age<contact ? start+390*(contact-age)
    : mix(start,v.water-43,up*(1.45-.45*up))-7*arch(down)+118*down*down;
  if(age>.16 && down<1) {
    c.save();
    c.beginPath();
    c.rect(0,0,390,v.water+37);
    c.clip();
    c.translate(tipX,tipY);
    c.scale(-1.5*d,1.5);
    c.rotate(-1.08+.51*up+2.08*ease(unit(down*1.32)));
    c.translate(-23,-2);
    dolphin(c,up*.46+down*.54);
    c.restore();
  }
  splash(c,195+151*d,v.water+32,unit((age-.18)/.29),1.05);
  splash(c,195+81*d,v.water+34,unit((age-.61)/.26),.92);
  if(age<contact)return;
  const size=Math.min(1.05,v.scale);
  if(age<release){
    ctx.pose(c,ctx.art,b.cats[0],g.clock,tipX,tipY,-.18*d*sin(PI*up),
      size,-d,false,false,0,1,-1,.75*sin(PI*up),{surprise:up});
    return;
  }
  hop(ctx,b,0,unit((age-release)/(dolphinTime-release)),195+d*124,v.water-43,55,0,size);
}

export function drawBonus(c,art,g,v,angle,y,pose,sizeOf) {
  const b=g.bonus;
  if(!b)return;
  const ctx={c,art,g,v,angle,y,pose,sizeOf};
  const age=g.time-b.at;
  if(b.kind==='litter') kittens(ctx,b,age);
  else if(b.kind==='wave') wave(ctx,b,age);
  else assist(ctx,b,age);
}
