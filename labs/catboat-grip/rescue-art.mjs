import { float } from '../catboat/boarding.mjs';
import { atlas,drawCat } from '../catboat/cats.mjs';
import { oval,shine,gradient } from '../../src/rescue-ui.mjs';
import { contact,response } from './scoop.mjs';
import { ENTER } from '../catboat-scoop/scoop.mjs';
export { scoopHint } from '../catboat-scoop/rescue-art.mjs';

const {sin,cos,PI}=Math;
const unit=n=>Math.min(1,Math.max(n,0));
const mix=(a,b,u)=>a+(b-a)*u;
function ease(t) {const u=unit(t);return u*u*(3-2*u);}
const sides=[-1,1];
export const boatDip=g=>contact(g)*6;

// Same coat sheets as the rest of the deck. Stretch just the arm between
// the shoulder and the paw, so there is no sliding along the gunwale.
function limb(c,s,x,y,px,py,w) {
  c.save();
  c.translate(x,y);
  c.rotate(Math.atan2(py-y,px-x));
  c.scale(Math.max(.1,Math.hypot(px-x,py-y)/20),w);
  s.arm(c);
  c.restore();
}

function splash(c,x,y,u,power=1) {
  if (u<=0 || u>=1) return;
  c.save();
  c.translate(x,y);
  c.scale(power,power);
  c.globalAlpha*=1-u*u;
  for(let i=0;i<16;i++) {
    const p=u*(.72+.28*(i%5)/4);
    const a=(i%2?1:-1)*(6+(16+i%7*6)*p);
    const b=-4*p*(1-p)*(10+i%6*6)+u*9;
    oval(c,a,b,2.4-u,4-1.6*u,i%3?'#edffff':'#68edff','#1673a9',.76);
  }
  c.restore();
}

function clasp(c,s,x,y,strength,turn,opened) {
  c.save(); c.translate(x,y); c.rotate(turn);
  if (opened) {
    c.scale(1.25,1.35);s.pads(c);
  } else {
    oval(c,0,4,9.5,5,'#5924158c');
    c.scale(1.45+strength*.26,1.48-strength*.18);
    s.foot(c);
    for(const i of [-1,1]) {
      c.strokeStyle='#a56643';c.lineWidth=.8;
      c.beginPath();c.moveTo(i*2,4);c.lineTo(i*1.7,2);c.stroke();
    }
  }
  c.restore();
}

// A short impact flare at the two points of contact. Its full shape is
// visible on frame one, even for an already-buffered reversal.
function strike(c,t,d) {
  if(t>.245)return;
  const u=unit(t/.245);
  c.save(); c.globalAlpha*=1-u*u;
  for(const side of sides) {
    const x=side*14;
    for(let i=0;i<3;i++) {
      const a=(i-1)*.64;
      const v=12+u*14;
      const dx=side*cos(a),dy=sin(a);
      const length=8*(1-u)+4;
      c.beginPath();c.moveTo(x+dx*v,dy*v);
      c.lineTo(x+dx*(v+length),dy*(v+length));
      c.strokeStyle='#8f440c';c.lineWidth=5.2*(1-u)+1;c.stroke();
      c.strokeStyle='#fff080';c.lineWidth=3.6*(1-u)+.6;c.stroke();
    }
  }
  shine(c,-d*(32+16*u),-11,10*(1-u),'#ffffcd');
  c.restore();
}

function climbing(c,art,cat,t,state) {
  const {f,age,lift,slip}=state;
  const d=cat.side,s=atlas(art,cat.coat);
  const stretch=sin(PI*unit(age/.23));
  const pull=lift*(1-ease(f/.45));
  const climb=ease(f/.38);
  const kick=sin(age*31);
  const hang=1-climb;
  const armLoad=(1-ease(age/.16))*.7;
  const offset=d*(4+slip*9+hang*1.4*sin(age*13)-pull*4)*hang;
  const shoulders=(1.5+slip*6+stretch*3-pull*12)*hang-23*climb;
  const belly=shoulders+23+stretch*3+pull*5+7*(1-ease(age/.085));
  c.save();
  c.translate(offset,belly);
  c.scale(-d*(cat.fat?1.12:1),1);
  c.save();c.translate(11,-9);c.rotate(-.51+sin(age*13)*.42);s.tail(c);c.restore();
  for(const b of sides) {
    const x=b*(10+3*sin(age*25+b));
    const y=hang*(5+kick*b*6);
    limb(c,s,b*8,-10,x,y,.8);
    c.save();c.translate(x,y);c.rotate(b*.33+.38*kick);
    if(kick*b>0) s.pads(c);else s.foot(c);
    c.restore();
  }
  c.scale(1,(belly-shoulders)/23);s.body(c);
  c.restore();
  // Face location is independent of kicking, clipping and the stretching torso.
  c.save();
  c.translate(offset*.82,shoulders-19);
  c.rotate(-d*(.07+slip*.31+lift*.10)*hang);
  c.translate(0,38.6);
  drawCat(c,art,{...cat,time:t,faceOnly:true,look:-d,scared:slip>.1,
    surprise:.75*hang,relief:climb*.9});
  c.restore();
  // A small piece of the rounded lip crosses the chest, behind the paws.
  // This makes the difference between dangling and standing visible in silhouette.
  if(f<.26) {
    c.save();
    c.globalAlpha*=1-ease((f-.13)/.13);
    c.beginPath(); c.moveTo(-21,1); c.quadraticCurveTo(0,2,21,1);
    for(const [ink,width] of [['#612813',7],['#ffab30',4.6],['#fff2a2',1.6]]) {
      c.strokeStyle=ink; c.lineWidth=width; c.stroke();
    }
    c.restore();
  }
  for (const b of sides) {
    const outside=b===d;
    const free=outside?slip:0;
    const release=ease((f-(outside ? .145 : .215))/.16);
    const px=mix(b*14+free*d*(7+6*sin(age*37)),offset+b*12,release);
    const py=mix(-free*(13+9*sin(age*35)),shoulders+8,release);
    limb(c,s,offset+b*11,shoulders+9,px,py,1);
    clasp(c,s,px,py,armLoad,b*release*.42+free*sin(age*27),free>.24);
  }
  strike(c,age,d);
}

function tumble(f,fast) {
  // A committed flick carries the kitten in a compact forward roll.
  // A slow pull brings the belly across first, with a small rock on landing.
  if(fast>.57) return 2*PI*ease((f-.31)/.75);
  return (.36+.47*fast)*sin(PI*unit((f-.33)/.8));
}

export function landingPose(c,g,cat,s) {
  const hit=g.touchdown;
  if(!hit)return;
  const t=g.time-hit.at;
  if(t<0||t>.56)return;
  const heavy=hit.fat;
  if(cat.id!==hit.id) {
    // The neighbours lean away without moving their paws or their weight.
    const dx=cat.x-hit.side*(heavy?106:121);
    const n=unit(1-Math.abs(dx)/103);
    const a=sin(PI*unit((t-.02)/.24))*n;
    if(a>0) {
      c.translate(cat.x,-6-cat.row);
      c.rotate((Math.sign(dx)||-hit.side)*a*(heavy ? .39 : .20));
      c.translate(-cat.x,6+cat.row);
    }
    return;
  }
  const wash=unit((t-.09)/.34);
  const rock=sin(PI*wash)*sin(wash*PI*4.5);
  const roll=tumble(1+t/.285,hit.fast);
  const push=sin(PI*unit(t/.24))*(heavy?10:6);
  const pivot=-6-cat.row-25*s;
  c.translate(cat.x-hit.side*push,pivot);
  c.rotate(-hit.side*roll+rock*.135);
  c.translate(-cat.x,-pivot);
  if(wash>0 && wash<1) {
    c.save();c.translate(cat.x,-6-cat.row);c.scale(s,s);
    for (const b of sides) for(let i=0;i<5;i++){
      const u=unit((wash-i*.075)/.62);
      if(u>0 && u<1) oval(c,b*(18+u*(23+7*i)),-36-4*u*(1-u)*(14+3*i)+27*u,2.1-u,3.5-1.7*u,'#d6ffff','#318db1',.8);
    }
    c.restore();
  }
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
  const t=g.clock,cat=r.cat,d=cat.side;
  const entered=ease((g.time-r.start)/ENTER);
  const scale=v.scale*sizeOf(g)*(cat.fat?1.31:1);
  const bob=sin(t*6.4+cat.id);
  const water=v.water+21+2.6*bob;
  const x0=195+d*(156+(1-entered)*84);
  const hold=r.held==null ? 0 : g.time-r.held;
  const detach=unit(hold/.33);
  const size=Math.min(1.02,scale);
  if(detach<1) float(c,{ringX:x0+d*detach*69,ringY:water+6+sin(detach*PI)*6,
    ringTilt:.05*bob-d*.31*sin(detach*PI),f:detach},size,d);
  // The rail anchor is in deck coordinates, right up to the point at
  // which the kitten releases. The camera always stays level.
  const edgeX=195+(d*139*cos(angle)+3*sin(angle))*v.scale;
  const edgeY=y+(d*139*sin(angle)-3*cos(angle))*v.scale;
  if (r.held==null) {
    const reach=ease((d*g.angle/r.reach-.27)/.73)*entered*unit(d*g.aim*4);
    // Lead the contact by the rail's actual motion. A stationary, barely
    // tilted boat leaves the rider on its ring, never suspended in mid-air.
    const outward=Math.max(0,d*g.omega);
    const eta=(r.reach-d*g.angle)/Math.max(.015,outward);
    const spring=ease(1-eta/.105)*unit(outward/.24)*unit(d*g.aim*4)
      *ease((g.time-r.start-.06)/.1);
    const lift=mix(water-3*reach,edgeY+25*size,spring);
    splash(c,x0,water+5,spring*.61,.59);
    catPose(c,art,cat,t,mix(x0,edgeX,reach*.28+spring*.66),lift,
      mix(.065*bob-d*.09,angle,spring),size,-d,false,false,spring*.54,1,-1,0,
      {wave:(.74+.25*sin(t*8)+reach*.4)*(1-spring),waveSide:-d});
    return true;
  }
  const state=response(g);
  const {f,fast,age,slip}=state;
  const deckX=195+(cat.x*cos(angle)+6*sin(angle))*v.scale;
  const deckY=y+(cat.x*sin(angle)-6*cos(angle))*v.scale;
  if(f<.38) {
    c.save();
    // Feet disappear into the water when the rail dips. Keep the face
    // readable even during a deep roll.
    const surface=Math.max(v.water+13,edgeY+6);
    c.beginPath(); c.rect(0,0,390,surface); c.clip();
    c.translate(edgeX,edgeY);
    c.rotate(angle);c.scale(size,size);
    climbing(c,art,cat,t,state);
    c.restore();
    if(edgeY+34*size>surface && f<.18) {
      oval(c,edgeX,surface,17,2,'#c2fffa','#f3ffff',1.4);
      splash(c,edgeX,surface,(age*4)%1,.44);
    }
    if(slip>0) splash(c,edgeX+d*12,surface,(age*5)%1,.58);
  } else {
    const u=unit((f-.38)/.62);
    const track=ease(u);
    const leap=4*u*(1-u);
    const s=mix(size,scale,track);
    const px=mix(edgeX,deckX,track);
    const py=mix(edgeY,deckY,track)-leap*v.scale*(9+fast*32);
    const rotation=angle-d*tumble(f,fast);
    c.save();
    c.translate(px+sin(angle)*25*s,py-cos(angle)*25*s);
    c.rotate(rotation);
    catPose(c,art,cat,t,0,25*s,0,s,-d,false,false,leap*.72,1,2*u-1,
      leap*.7,{relief:1-track,surprise:0});
    c.restore();
  }
  splash(c,edgeX,Math.min(water,v.water+9),Math.min(1,age/.32+.13),cat.fat?1.14:.88);
  splash(c,edgeX,edgeY+12,f,.50+fast*.42);
  return true;
}
