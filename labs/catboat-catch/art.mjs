import { float } from '../catboat/boarding.mjs';
import { drawScoop as grip, splash, gotOne } from '../catboat-grip/rescue-art.mjs';
import { unit, grade, LAND, FALL } from './catch.mjs';

const {sin,cos,PI,abs}=Math;
const mix=(a,b,u)=>a+(b-a)*u;
const ease=u=>unit(u)**2*(3-2*unit(u));
const arch=u=>4*u*(1-u);
const waterline=(g,v,cat)=>v.water+21+sin(g.clock*6.4+cat.id)*2.5;
const rimX=(d,angle)=>d*139*cos(angle)+3*sin(angle);
const rimY=(d,angle)=>d*139*sin(angle)-3*cos(angle);

function ring(c,x,y,s,d,t,bounce,tilt=0) {
  float(c,{ringX:x,ringY:y+5*s+bounce,ringTilt:.056*sin(t*6.4)+tilt*d,f:0},s,d);
}

// The outgoing ring has no effect on the incoming float or the next slot.
// Its position and trajectory are snapshots, not tied to subsequent steering.
function drift(c,art,g,v,pose,sizeOf) {
  const b=g.drift;
  if(!b)return;
  const age=g.time-b.at;
  const cat=b.cat,d=cat.side,s=Math.min(1.05,v.scale*sizeOf(g)*(cat.fat?1.31:1));
  const u=unit(age/FALL),away=unit((age-FALL)/.45);
  const water=waterline(g,v,cat);
  const x=195+d*(156+90*away*away);
  const kick=sin(PI*unit((age-FALL)/.18));
  ring(c,x,water,s,d,g.clock,7*kick,-.25*kick);
  const startY=b.fromRail ? v.water-v.scale*(56-b.offset-rimY(d,b.angle))+b.bob+22*s
    : v.water-v.scale*(56-139*b.reach);
  const startX=b.fromRail?195+rimX(d,b.angle)*v.scale:195+d*145*v.scale;
  const px=mix(startX,x,u);
  const py=mix(startY,water,u)-arch(u)*(b.fromRail?8:13)+7*kick;
  pose(c,art,cat,g.clock,px,py,d*(.43*arch(u)-.21*kick),s,-d,u<1,false,arch(u)*.7,
    u<1?1:age-FALL,u,0,{surprise:1-away});
  splash(c,x,water+4,unit((age-FALL)/.29),.93);
}

// Jump with the float, then follow a world-space arc. Only the last part
// of the descent reaches for the moving rail. The view never rotates.
export function drawScoop(c,art,g,v,angle,y,pose,sizeOf) {
  if(!g.scoopMode || !g.started || g.lost || (!g.short && g.homeAt==null))return false;
  drift(c,art,g,v,pose,sizeOf);
  const r=g.scoop,t=g.time;
  if(!r || t<r.start){gotOne(c,g,v,angle,y);return true;}
  const cat=r.cat,d=cat.side;
  const size=v.scale*sizeOf(g)*(cat.fat?1.31:1);
  const small=Math.min(1.05,size);
  const water=waterline(g,v,cat);
  const x=195+d*(156+85*(1-unit((t-r.start)/.30))**2);
  const airborne=t-r.launch;
  const crouch=sin(PI*unit(1+airborne/.25));
  const recoil=sin(PI*unit(airborne/.19));
  const exit=r.kind==='clean'?unit((t-r.at)/.27):r.jump==null?0:unit((t-r.jump)/.3);
  const bounce=5*crouch+7*recoil;
  ring(c,x+d*exit*83,water,small,d,g.clock,bounce,-.26*recoil);
  if(r.held!==null)return grip(c,art,g,v,angle,y,pose,sizeOf);
  gotOne(c,g,v,angle,y);
  if(airborne<0){
    const wiggle=crouch*sin(airborne*42);
    pose(c,art,cat,g.clock,x+wiggle*2,water+ bounce,.06*sin(g.clock*6.4)-d*.12*crouch,
      small,-d,false,false,0,1,-1,crouch*1.63,
      {lean:wiggle*.12,wave:.8*unit((-airborne-.2)*5),waveSide:-d});
    return true;
  }
  const clean=r.kind==='clean';
  const f=unit(airborne/r.fly);
  const finish=unit((t-r.at)/LAND);
  const u=unit(airborne/(r.fly+LAND));
  const start=v.water+21+2.5*sin((g.clock-airborne)*6.4+cat.id);
  const height=cat.fat?57:cat.coat===2||cat.coat===4?87:72;
  const arc=arch(u);
  const endY=v.water-v.scale*(56-139*r.reach);
  const ex=195+d*145*v.scale;
  const ey=endY;
  const tilt=angle*d;
  // No timing indicators. High jumpers clear more of the rail. A missed
  // jump has no magnetic snap to a plank that is out of reach.
  const result=clean?'clean':r.steered?grade(r,angle,g.omega):'miss';
  const deckX=195+(cat.x*cos(angle)+6*sin(angle))*v.scale;
  const deckY=y+(cat.x*sin(angle)-6*cos(angle))*v.scale;
  const edgeX=195+rimX(d,angle)*v.scale;
  const edgeY=y+rimY(d,angle)*v.scale;
  const aim=ease((f-.65)/.35);
  const tx=clean?mix(edgeX,deckX,ease(finish)):result==='miss'?ex:edgeX;
  const ty=result==='miss'?ey:result==='edge'?edgeY+22*small:mix(edgeY-13*v.scale,deckY,finish);
  const px=mix(mix(x,ex,ease(f)),tx,aim);
  const py=mix(start,ey,f)-height*v.scale*arch(f)+aim*(ty-ey)-
    (clean?arch(finish)*2*v.scale:0);
  const s=mix(small,size,ease(finish));
  const bank=-d*.34*sin(2*PI*u)+angle*aim*unit(1.3-abs(tilt))
    -d*.36*arch(finish);
  splash(c,x,water+3,unit(airborne/.29),cat.fat ? .92 : .68);
  pose(c,art,cat,g.clock,px,py,bank,s,-d,false,false,arc,1,2*u-1,0,
    {surprise:.32*arc,relief:clean?sin(PI*finish):0});
  return true;
}

export function scoopHint(c,g,pad,tilt,label,chevrons) {
  if(!g.scoopMode || (!g.short && g.homeAt==null))return false;
  const r=g.scoop;
  if(!r || r.jump!=null || g.time<r.start)return Math.abs(g.angle)<.22;
  const caught=r.held!=null;
  const d=caught?-r.cat.side:r.cat.side;
  if(!caught && (Math.abs(g.angle)>.30 || (g.attempts||0)>=2 || g.time<r.launch-.22))
    return Math.abs(g.angle)<.22;
  const verb=caught?(tilt?'倾！':'拉！'):'接';
  label(c,'往'+(d<0?'左':'右')+verb,195,pad-41,22,caught?'#ffeb80':'#fffde9',caught?'#862b21':'#103f65',4.3);
  chevrons(c,195+d*67,pad-41,d,g.clock,'#ffdb43');
  return true;
}
