import { oval, gradient, shape, paw, shine } from '../../src/rescue-ui.mjs';
import { clamp, unit } from '../catboat-crest/motion.mjs';

const { sin, cos, PI, abs } = Math;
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

function hull(c,P) {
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

const fur = [
  ['#fff198','#ffac30','#dc6319','#b84117','#e94223'],
  ['#fffee9','#ffe1bd','#ec9863','#ac4624','#0dc3c6'],
  ['#889fc1','#445270','#293251','#192039','#ff697a'],
];

function kitty(c, i, t, motion, look, drop, brace) {
  const [light,base,dark,mark,kerchief] = fur[i];
  const coat = gradient(c,-47,0,light,base,dark);
  const side = i===1 ? -1 : 1;
  c.save();
  // The rear paws stay planted as the kittens fold down for take-off.
  c.scale(1+drop*.11+brace*.11,1-drop*.14-brace*.26);
  for(const d of signs) oval(c,d*10,-3,7,4,'#fff4d3',ink,1.4);
  oval(c,0,-13,17,14,coat,ink,1.8);
  for(let j=0;j<3;j++) {
    const x = -13+j*11;
    shape(c,[[x,-22],[x+4,-12],[x+6,-21]],dark);
  }
  const wag = sin(4.7*t+i*3) * 3;
  c.beginPath();
  c.moveTo(-2, -4);
  c.bezierCurveTo(6*side,4, (28+wag)*side,2,(23+wag)*side,-10-6*motion);
  for(const [color,size] of [[ink,10],[base,7]]) {
    c.strokeStyle=color; c.lineWidth=size; c.stroke();
  }
  oval(c,(23+wag)*side,-10-6*motion,3.5,3.9,'#fff2d2');
  line(c,[[side*14,-1],[side*15,2]],mark,2.8);
  const flap = -21-6*motion-4*brace+sin(t*6+i)*2;
  shape(c,[[8,-18],[25+7*motion,flap],[20,-14],[25,-10],[13,-12]],kerchief,ink,1.4);
  oval(c,0,-19,16.5,5,kerchief,ink,1.6);
  c.translate(look*3,-35 - 2*motion + sin(t*3+i)*.65);
  c.rotate(.095*look);
  for (const d of signs) {
    c.save();c.scale(d,1);
    c.rotate(.09*sin(3*t+i+2*d)+motion*.15);
    c.beginPath();c.moveTo(3,-10);
    c.quadraticCurveTo(15,-25,19,-22);
    c.quadraticCurveTo(22,-15,18,-2);
    c.fillStyle=base;c.strokeStyle=ink;c.lineWidth=2;
    c.fill();c.stroke();
    shape(c,[[10,-11],[17,-19],[17,-11]],'#f3846e');
    c.restore();
  }
  oval(c,0,0,21.3,16.6,gradient(c,-16,16,light,base,base,dark),ink,1.9);
  if (i===1) {
    oval(c,-10,-7,8.8,6.2,'#e68442');
    oval(c,5,-10,3.6,2.7,'#e68442');
  } else {
    for(const d of [-1,0,1]) {
      const x=8*d,y=-15+abs(d)*2;
      c.beginPath();c.moveTo(x-3,y+1);
      c.quadraticCurveTo(x+d*2,y+19-abs(d)*4,x+3,y+1);
      c.fillStyle=mark;c.fill();
    }
    for(const d of signs) {
      shape(c,[[19*d,-5],[11*d,-3],[20*d,-1]],mark);
      shape(c,[[20*d,2],[13*d,3],[19*d,6]],mark);
    }
  }
  if (abs(look) > .35) {
    c.save();
    c.scale(Math.sign(look),1);
    c.globalAlpha = unit((abs(look)-.35)*2.5);
    oval(c,17,5,4.6,4,'#fff2d2');
    oval(c,18,0,2.8,4.4,'#341b24','#fff1b6',1);
    oval(c,18.6,-1.5,1.1,1.1,'white');
    c.restore();
  }
  if (!i) {
    c.translate(0,-14-5*motion);
    c.rotate(-.12+.18*motion-.13*brace);
    const gold = gradient(c,-11,2,'#fff889','#ffdd38','#ff8e1c');
    shape(c,[[-9,0],[-13,-10],[-5,-6],[0,-14],[6,-6],[13,-10],[9,0]],gold,ink,1.5);
    oval(c,0,-1,10,2.6,'#ffca18',ink,1.1);
    oval(c,0,-6,2.6,2.8,'#16dffd',ink,1.1);
    shine(c,9,-9,2.9+sin(t*6));
  }
  c.restore();
}

export function boat(c, g, x, y, scale, pose) {
  const t=g.time, yaw=g.yaw+.195, roll=pose.roll+.015*sin(t*3.2), pitch=pose.pitch+.012*cos(3.7*t);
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
  c.save();
  c.translate(x,y+sin(t*4)*1.4*scale);
  c.scale(scale,scale);
  hull(c,P);
  const age = pose.age;
  const squash = sin(PI*unit(age/.16));
  const splash = g.last && !g.last.hit ? sin(PI*unit(age/.42)) : pose.jolt*.75;
  const drive = unit(g.lift/1.2);
  const cats=[[1,-30,4,.91],[2,30,4,.91],[0,0,-37,1.08]];
  for(const [i,px,pz,s] of cats) {
    const brace = pose.tuck*(i===0 ? .97 : .84);
    const [u,v]=P(px,pz-5*brace,11);
    oval(c,u,v,19*s,5*s,'#53211b63');
    c.save();
    c.translate(u,v-splash*(i?11:6)-drive*(i?4:2));
    c.rotate(roll*.64+sy*.11+Math.sign(px)*splash*.33-roll*brace*.35);
    c.scale(s,s);
    kitty(c,i,t,drive,clamp(g.yaw*1.3+splash*(i===1?-1:1),-1,1),squash,brace);
    c.restore();
  }
  c.restore();
}
