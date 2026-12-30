import { drawCat } from '../catboat/cats.mjs';
import { boat as dryBoat } from '../catboat-crest-feel/boat.mjs';
import { oval, gradient, shape, paw } from '../../src/rescue-ui.mjs';
import { unit } from '../catboat-crest/motion.mjs';

const { sin, cos, PI } = Math;
const ink = '#56291d';
const signs = [-1,1];

function line(c, points, color, thickness) {
  shape(c, points, null, color, thickness);
}

// A rounded transom, long chines and a tapered bow. Each ring is projected
// with the boat's current heading, bank and pitch before drawing the strakes.
const half = [[0,111],[19,102],[39,85],[55,63],[64,38],[68,6],[68,-43],
  [64,-68],[56,-83],[42,-89],[22,-93],[0,-94]];
const ring = [...half, ...half.slice(1,-1).reverse().map(([x,z])=>[-x,z])];

function hull(c,P,time,water,bank) {
  function shell(h, size, fill, edge, weight) {
    shape(c, ring.map(([x,z])=>P(x*size,z*size,h + Math.max(0,z)*.063)), fill, edge, weight);
  }
  shell(-43,.932,gradient(c,10,102,'#337bc9','#10458e','#102c60'),ink,3);
  shell(-24,.96,'#28a9e5','#0d5c99',1.6);
  shell(-20,.975,'#ffbb36','#fffcbd',1.8);
  shell(-16,.984,'#fff1c9','#9b4c20',1.6);
  shell(3,1,'#ec572d','#672d1d',2.3);
  shell(8,1,'#ffb83a','#883420',1.8);
  shell(11,.991,'#ffda72','#ffef9e',1.5);
  shell(10,.905,gradient(c,-65,83,'#b45020','#fdab42','#f68f31'),ink,1.8);
  c.save(); c.clip();
  for (let x=-52; x<60; x+=15) {
    line(c,[P(x,-100,10),P(x,112,10)],'#944622',1.6);
    line(c,[P(x+1,-100,10),P(x+1,112,10)],'#ffcf6a',1);
    for(let z=-78;z<=70;z+=30) {
      line(c,[P(x+7,z,10),P(x+8,z+17,10)],'#ffe49088',1.6);
      line(c,[P(x+3,z,10),P(x+3,z+8,10)],'#a14d2870',1);
    }
  }
  // Keep the water inside the projected gunwales. Its surface moves
  // against the bank, so it rushes towards the submerged rail.
  c.globalAlpha=water;
  c.fillStyle=gradient(c,-36,64,'#89fefb88','#04bad3bb','#047dcade');
  const level=(x)=>-40+sin(time*5+x*.071)*6+cos(time*4-x*.12)*3-bank*x*1.1;
  c.beginPath();
  for(let x=-148;x<=148;x+=4)c.lineTo(x,level(x));
  c.lineTo(148,152);c.lineTo(-148,152);c.closePath();c.fill();
  c.strokeStyle='#cfffff';c.lineWidth=3;c.stroke();
  for(let i=0;i<26;i++) {
    const u=i*37%117-59+sin(time*4+i)*4;
    const v=level(u)+6+(i*21%110);
    oval(c,u,v,2+i%5,1.25,'#d2ffffcf');
  }
  c.restore();
  for (const d of signs) {
    for (const [x,z] of [[59,48],[68,-22],[51,-85]]) {
      const [u,v] = P(x*d,z,10);
      oval(c,u,v,3,2.4,'#ffe262','#843915',1);
      oval(c,u-.4,v-.8,1.3,.65,'white');
    }
  }
  for(const d of signs) {
    const [px,py]=P(34*d,-88,-9);
    oval(c,px,py,6.8,6.3,'#febd37',ink,1.7);
    oval(c,px,py,4.9,4.7,'#1677b5',ink,.9);
    line(c,[[px-2.1,py+.4],[px,py-2.8]],'#b9fcff',1.5);
  }
  const [x,y] = P(0,-93,-11);
  c.save();
  c.translate(x,y);
  const [rx,ry] = P(12,-93,-11);
  c.rotate(Math.atan2(ry-y,rx-x));
  c.scale(.78+.2*(rx-x)/12,.89);
  for(const d of signs) {
    c.beginPath(); c.moveTo(d*10,3); c.quadraticCurveTo(d*27,15,d*44,-5);
    c.lineWidth=3.4; c.strokeStyle=ink; c.stroke();
    c.lineWidth=1.9; c.strokeStyle='#ffbd54'; c.stroke();
  }
  oval(c,0,1,14,14,'#b34621',ink,2);
  oval(c,0,0,12,12,'#0d5385','#ffdb58',3);
  paw(c,0,0,.86,'#ffcd39');
  c.restore();
}

function projection(yaw,roll,pitch) {
  const cy=cos(yaw),sy=sin(yaw),cb=cos(roll),sb=sin(roll),cp=cos(pitch),sp=sin(pitch);
  // World up, port/starboard, and bow/stern projected from a trailing
  // camera. Deck contacts and all fittings share the hull's transform.
  function P(x,z,h) {
    const lateral=x*cb+h*sb, up=h*cb-x*sb;
    const along=z*cp-up*sp, high=up*cp+z*sp;
    const depth=along*cy-lateral*sy;
    const k=350/(350+depth*.74-high*.42);
    return [(lateral*cy+along*sy)*k,(-.585*depth-.82*high)*k];
  }
  return P;
}

const coats=[0,3,1];
const crew=[[1,-34,12,.89],[2,34,12,.89],[0,0,-48,1.06]];
const ease=n=>{const u=unit(n);return u*u*(3-2*u);};

// Cache the three face sheets before play, never on the first splash.
export function prepareCrew(art) {
  const c=art.canvas().getContext('2d');
  for (const coat of coats) drawCat(c,art,{coat});
}

function face(c,art,i,t,scale,options) {
  c.save();c.scale(scale,scale);
  drawCat(c,art,{id:i,coat:coats[i],time:t,fat:i===0,...options});
  c.restore();
}

function ripple(c,x,y,r,a) {
  c.save();c.globalAlpha*=a;
  oval(c,x,y,r,r*.21,'#32e6f4a6','#edffff',2.1);
  c.restore();
}

function droplets(c,t,amount) {
  if (amount<=0) return;
  c.save(); c.globalAlpha=amount;
  for (const d of signs) for(let i=0;i<27;i++){
    const u=(t*1.9+i*.61)%1;
    const r=(1-u)*4.7+.3;
    const x=d*(57+36*u+12*sin(i*1.74));
    const y=(i%9-4)*13+19-4*u*(1-u)*(12+i%4*9);
    oval(c,x,y,r,r*1.4,i%2?'#ddffff':'#57edff');
  }
  c.restore();
}

// Blue underside, gold rubbing strakes and a wooden keel. Reversing the
// order of the shells exposes the bottom as the boat rolls all the way over.
function underside(c,P) {
  function shell(h,size,fill,stroke) {
    shape(c,ring.map(([x,z])=>P(x*size,z*size,h)),fill,stroke,2);
  }
  shell(6,1,'#efa34c',ink);
  shell(-7,1,'#fff3b7',ink);
  shell(-16,.98,'#fcb52e','#994a21');
  shell(-20,.975,'#0b4483','#083872');
  shell(-34,.91,gradient(c,-62,64,'#2383cb','#194f97','#0d3168'),'#082d61');
  for(const d of signs) {
    for(let j=1;j<4;j++) {
      const row=half.map(([x,z])=>P(x*d*.21*j,z*.9,-36));
      line(c,row,'#0c3776',2.4);
      line(c,row.map(([x,y])=>[x,y+1.5]),'#4894c7',1.25);
    }
  }
  line(c,[P(0,-78,-37),P(0,92,-37)],ink,9);
  line(c,[P(0,-78,-37),P(0,92,-37)],'#f5a443',5);
  line(c,[P(-1,-78,-37),P(-1,92,-37)],'#ffdb87',1.5);
}

function wreck(c,art,g,pose) {
  const t=g.time, age=t-g.endedAt;
  const d=Math.sign(g.last.pull);
  const spin=ease(age/.51);
  const yaw=.195+g.yaw*(1-spin);
  const angle=d*PI*spin+pose.roll*(1-spin)+.054*sin(t*3.4);
  const P=projection(yaw,angle,pose.pitch*(1-spin)+.04*cos(t*3));
  const bob=sin(t*4)*3;
  const flip=sin(spin*PI);
  ripple(c,0,34,99,.86);
  c.save(); c.translate(0,bob+18*flip);
  if (spin < .47) hull(c,P,t,1,pose.roll);
  else underside(c,P);
  c.restore();
  droplets(c,t,unit(1.5-age*1.7));
  for(const [i,px,pz,size] of crew){
    const side=Math.sign(px);
    const u=unit((age-(i===0 ? .075 : 0))/.55);
    const air=4*u*(1-u);
    const x=px+(side*109-px)*u-d*air*(i?12:28);
    const y=side ? 38+8*sin(t*3+i*3) : -29+bob;
    c.save();
    c.translate(x,-pz*.64*(1-u)+y*u-air*(i?62:90));
    c.rotate(side*.21*sin(u*PI)+d*.45*air);
    if (side && u===1) {
      ripple(c,0,0,36,.88);
      oval(c,0,-4,28,10,'#ff7849',ink,1.7);
      c.save();c.beginPath();c.rect(-37,-87,74,84);c.clip();
      face(c,art,i,t,size,{look:-side,brace:unit(sin(t*5+i)),waveSide:side});
      c.restore();
      c.beginPath();c.moveTo(-24,-5);c.quadraticCurveTo(0,7,24,-5);
      c.strokeStyle='#ffefbd';c.lineWidth=6;c.stroke();
    } else {
      if (!i && u===1) oval(c,0,0,28,6,'#07274694');
      face(c,art,i,t,size,{jump:air,scared:u<1,asleep:!i&&age>1.07});
    }
    c.restore();
  }
  if(age>1.16){
    c.font='900 14px sans-serif';
    c.lineWidth=3;c.strokeStyle='#163970';c.fillStyle='white';
    c.strokeText('Z',23,-91+bob);c.fillText('Z',23,-91+bob);
  }
}

export function vessel(c,art,g,p,s,pose) {
  const t=g.time;
  const afloat=g.floodedAt===null;
  const saved=afloat && g.savedAt!==null ? t-g.savedAt : Infinity;
  const water=afloat ? 1-ease(saved/.28) : ease((t-g.floodedAt)/.16);
  const lift=sin(PI*unit(saved/.34));
  const y=p.y-(26+53*g.lift-pose.bounce+13*lift)*s;
  if (water===0 && g.endedAt===null) {
    dryBoat(c,g,p.x,y,s,pose);
  } else {
    c.save();
    c.translate(p.x,y+s*(27*water+sin(t*4)*2));c.scale(s,s);
    if(g.endedAt!==null) wreck(c,art,g,pose);
    else {
      const bank=pose.roll+.1*water*sin(5*t);
      const P=projection(g.yaw+.195,bank,pose.pitch-.068*water);
      const immersion=water*pose.grounded;
      // Submerge the transom while the unaltered simulation is on water.
      c.save();
      c.beginPath();c.moveTo(-176,-194);c.lineTo(176,-194);
      for(let u=176;u>=-176;u-=4)c.lineTo(u,132-81*immersion+4*sin(t*6+u*.13));
      c.closePath();c.clip();
      hull(c,P,t,water,bank);
      for (const [i,px,pz,size] of crew) {
        const [u,v]=P(px,pz,12);
        c.save();c.translate(u,v+2);c.rotate(bank*.52);
        face(c,art,i,t,size,{
          scared:!afloat,relief:afloat?1:0,look:g.lean/156,
          lean:bank*.24,impact:pose.tuck*.7,brace:i ? .77 : 0,waveSide:i===1?-1:1,
        });
        c.restore();
      }
      c.restore();
      if (immersion>.7) {
        c.save();c.globalAlpha=unit((immersion-.7)/.3);
        c.beginPath();
        for(let u=-74;u<=74;u+=3)c.lineTo(u,132-81*immersion+4*sin(t*6+u*.13));
        c.lineWidth=3;c.strokeStyle='#f1fffd';c.stroke();
        c.restore();
      }
      droplets(c,t,immersion*.86);
    }
    c.restore();
  }
  if (saved<.46) {
    const u=saved/.46;
    c.save();c.translate(p.x,p.y);c.scale(s,s);c.globalAlpha=1-u;
    for(const d of signs)for(let i=0;i<23;i++){
      const r=(1-u)*5+1;
      const x=d*(42+u*(57+i%6*11));
      const dy=28-4*u*(1-u)*(45+15*(i%5))+i%8*5;
      oval(c,x,dy,r,r*1.5,i%3?'#baffff':'#ffffff');
    }
    c.restore();
  }
}
