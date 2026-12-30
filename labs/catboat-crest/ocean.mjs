import { gradient, oval, shine, paw, shape } from '../../src/rescue-ui.mjs';
import { unit } from './motion.mjs';
const { abs, sin, cos, PI } = Math;

// Water-plane perspective. Near the edge of a phone ease compression in
// gradually, so the recovery crest is still in view after a wide miss.
export function point(v, g, x, z) {
  const k = 5.45 / Math.max(2.5,5.45 + z - g.cz);
  const dx = (x-g.cx)*62*k;
  const safe = abs(dx) <= 111 ? dx : Math.sign(dx)*(111+65*Math.tanh((abs(dx)-111)/65));
  return { x:195+safe, y:v.sky+(v.water-v.sky)*k, k };
}

export function ocean(c, art, v, g) {
  const t = g.time, h=v.sky;
  const parallax = g.cx * 1.45 + 1.3*sin(t*.45);
  c.drawImage(art.harbor, 2, 250, 568, 536, -11-parallax,0,413,h*1.064);
  c.fillStyle = gradient(c,h,h*1.068,'#00c8ff00','#06b8f9');
  c.fillRect(0,h,390,h*.07);
  c.fillStyle = gradient(c,h*1.062,v.h,'#06b8f9','#1cdadd','#0abdcf','#088ac1','#095591');
  c.fillRect(0,h*1.062,390,v.h);
  c.save();
  // Shallow bands of refracted light move with the same water plane.
  for (let i=0;i<56;i++) {
    const dz=(i*5.471+16-g.cz%16)%16-2.65;
    const k=5.45/(5.45+dz);
    const x=195+((i*7.73%13)-6.5-g.cx)*62*k;
    const y=h+(v.water-h)*k;
    const w=(41+i%6*19)*k;
    if(x+w<0 || x-w>390 || y>v.h+35)continue;
    c.fillStyle=i%3?'#86ffef':'#0657b6';
    c.globalAlpha=.09*unit((13.35-dz)*.55);
    c.beginPath();
    c.moveTo(x-w,y);
    c.bezierCurveTo(x-.62*w,y-21*k,x+.4*w,y-4*k,x+w,y+6*k);
    c.bezierCurveTo(x+.7*w,y+14*k,x-.7*w,y+5*k,x-w,y);
    c.fill();
  }
  // Sunlit patches near the horizon.
  for(let i=0;i<41;i++) {
    const x=21+((i*41)%103)+sin(i*4+t)*15;
    const y=h+6+i*.036*i;
    const f=sin(t*2+i*12.1);
    c.globalAlpha = (.45+f*.35)*(1-i/41);
    oval(c,x,y,3+2*f+(.22*i),.45+i*.034,'white');
    if(i%8===0) shine(c,x,y,4+3*f);
  }
  c.globalAlpha=1;
  for (let i=0; i<3; i++) {
    const x=(t*10 + i*53)%520 - 44 - parallax;
    const y=h*(.68+i*.055)+sin(t+i)*4;
    const flap=4*cos(t*3+i);
    c.strokeStyle='#fffcf3';c.lineWidth=1.65;c.beginPath();
    c.moveTo(x-6,y+flap);c.quadraticCurveTo(x-2,y-2,x,y+2);
    c.quadraticCurveTo(x+2,y-2,x+6,y+flap);c.stroke();
  }
  // Anchored ripples and small foam trails pass under the camera.
  const speed=unit(g.speed/15);
  for(let i=0;i<300;i++) {
    const dz=(i*11.721+28-g.cz%28)%28-2.64;
    const k=5.45/(5.45+dz);
    const x=195+(((i*73.7107)%30)-15-g.cx)*62*k;
    const y=h+(v.water-h)*k+1.4*sin(3*t+i);
    if(x<-22||x>412||y>v.h+20) continue;
    const bright=sin(i*31+t*2.6);
    const sweep=k*speed*.072;
    c.globalAlpha=unit((25.36-dz)/5)*(.42+.18*bright);
    c.strokeStyle=i%5?'#d0fffd':'#068cbc';c.lineWidth=.55+k*1.3;
    c.beginPath();c.moveTo(x,y);
    c.quadraticCurveTo(x+6*k,y+2*k,x+(6+4*bright)*k+(x-195)*sweep,y+(y-h)*sweep);
    c.stroke();
    if (i%9===0) shine(c,x,y,6*k*(1+bright));
  }
  c.restore();
}

// Each surfable ridge has a curved lip and a translucent face. Draw
// the amber sun on the active crest at the actual point of contact.
function breaker(c,x,y,k,width,t,active) {
  const w=width*62;
  c.save();
  c.translate(x,y); c.scale(k,k);
  const crest = u => 20*u*u - 5 + 2.9*sin(u*12+t*3) + 1.65*cos(u*32-t*4);
  const green = active ? '#0ae8c9' : '#24ded8';
  oval(c,0,21,w+9,36,'#0083b14a');
  c.beginPath();c.moveTo(-w*1.29,34);
  c.bezierCurveTo(-w*.76,-54,w*.72,-54,w*1.29,34);
  c.bezierCurveTo(w*.92,15,-w*.92,15,-w*1.29,34);
  c.fillStyle=gradient(c,-28,30,'#fffef3','#61f6f2','#05adcd');
  c.fill();
  c.beginPath(); c.moveTo(-w*1.36,34);
  for(let j=-30;j<=30;j++) c.lineTo(j*w/30,crest(j/30));
  c.lineTo(w*1.36,34);
  c.bezierCurveTo(w*.67,7,-w*.67,7,-w*1.36,34);
  c.fillStyle='#1aa4ca';c.fill();
  c.beginPath();
  for(let j=-30;j<=30;j++) c.lineTo(j*w/30,crest(j/30));
  c.bezierCurveTo(w*1.11,21,w*1.19,34,w*1.46,42);
  c.quadraticCurveTo(0,89,-w*1.46,42);
  c.quadraticCurveTo(-w*1.16,34,-w,crest(-1));
  c.fillStyle=gradient(c,-6,64,'#c0ffff',green,'#0abbd9','#068bd865','#07b5de00');
  c.fill();
  c.beginPath();
  for(let j=-33;j<=33;j++) c.lineTo(j*w/30,crest(j/30));
  c.lineWidth=15;c.strokeStyle='#b0fff1';c.stroke();
  c.lineWidth=9;c.strokeStyle='#ffffff';c.stroke();
  for(let j=-21;j<=21;j++){
    const u=j/20;
    const r=3.4+sin(j*37+t*3)*2.3;
    const d=(t*1.28+j*.618+22)%1;
    oval(c,w*u,crest(u)-2,4.7,r+2,'white');
    if(j%2) {
      oval(c,w*u+5*d,crest(u)-6-d*d*22,2.9*(1-d),3*(1-d),'#fbffff');
      c.strokeStyle='#afffff9c';c.lineWidth=1.7;
      c.beginPath();c.moveTo(w*u,crest(u)+9);
      c.quadraticCurveTo(w*u*1.11,crest(u)+10,w*u*1.14,crest(u)+12+r*3.4);c.stroke();
    }
  }
  if(active) {
    oval(c,0,0,w*.9,23,'#ffe99336','#fff9b5',3.4);
    oval(c,0,0,w*.79,18,null,'#ffbb23',4.1);
    const f=sin(t*4);
    shine(c,-w*.77,-20,8+f*4);
    shine(c,w*.7,-16,8-f*5);
    c.translate(0,-30+f*3);
    c.scale(1.33,1.33);
    oval(c,0,0,16,16,'#ed8729','#7d3c22',2.4);
    oval(c,0,-1,14.5,14.5,gradient(c,-14,12,'#ffe87a','#ffad18'),'#fff6c5',2.1);
    paw(c,0,-.5,1.19,'#8e3e17');
  }
  c.restore();
}

export function waves(c,v,g) {
  c.save();
  for(let i=g.waves.length-1;i>=0;i--){
    const w=g.waves[i];
    const dz=w.z-g.cz;
    if(dz < -3 || dz > 27)continue;
    const p=point(v,g,w.x,w.z);
    if(p.y>v.h+80)continue;
    const active = i===g.target;
    c.globalAlpha=unit((27-dz)/10)*(i<g.target && w!==g.flight?.wave ? .66:1);
    breaker(c,p.x,p.y,p.k,w.width,g.time+w.id*1.36,active);
  }
  c.restore();
}

export function wake(c,g,v,p) {
  const speed = unit(g.speed/10), age=g.last?g.time-g.last.at:99;
  const burst = sin(PI*unit(age/.49));
  const skim = unit(1-g.lift*2);
  const t=g.time;
  c.save();
  c.translate(p.x,p.y);
  c.scale(p.k*v.scale,p.k*v.scale);
  oval(c,0,8,75,37,'#00558246');
  if (g.lift) oval(c,0,4,58,40,'#0055824a');
  for(const d of [-1,1]) {
    c.save(); c.scale(d,1);
    const start=38+18*skim;
    const length=100+245*speed;
    c.beginPath();c.moveTo(start,12);
    c.bezierCurveTo(56,58,66,128,107,length);
    c.lineTo(220,length);
    for(let j=12;j>=0;j--) {
      const u=j/12;
      c.lineTo(start+10+138*u+8*sin(t*7+j*2.4),u*length);
    }
    c.fillStyle=gradient(c,12,length,'#f3ffffbf','#86fcff70','#85ecff00');
    c.globalAlpha=unit(skim*.6+speed*.48);
    c.fill();
    for(let i=0;i<52;i++){
      const u=(i*.618+g.z*.145+t*.14)%1;
      const y=u*length;
      const x=start+u*107+sin(i*47)*(.7+u)*23-g.yaw*y*d*.46;
      c.globalAlpha=(1-u)*unit(skim+speed);
      if(i%2) {
        c.beginPath();c.moveTo(x,y);
        c.quadraticCurveTo(x+3,y+6,x+8+u*10,y+10+speed*18);
        c.lineWidth=1+i%5;c.strokeStyle='#d5ffff';c.stroke();
      } else oval(c,x,y,3,4,'#e0ffff');
    }
    c.restore();
  }
  c.restore();
}

export function spray(c,g,v,p) {
  const age=g.last?g.time-g.last.at:99;
  const wet=g.last?.hit?1:1.45;
  if(g.last?.hit && age<.52) {
    const u=age/.52, r=(66+80*u)*p.k*v.scale;
    c.save();
    c.globalAlpha=1-u;
    oval(c,p.x,p.y+14,r,r*.52,null,'#fff9b0',4.8*(1-u));
    for(let i=0;i<12;i++) {
      const a=PI*i/6;
      shine(c,p.x+cos(a)*r,p.y+10+sin(a)*r*.66-46*sin(PI*u), (9+i%3*3)*sin(PI*u),i%2?'#ffdf4a':'#fffdf1');
    }
    c.restore();
  }
  for(const d of [-1,1]) {
    const push = unit(g.roll*d*3.1);
    const lean = unit(1-g.lift*2.4);
    const burst = sin(PI*unit(age/.46));
    if(lean+burst<.04)continue;
    c.save();c.translate(p.x,p.y);c.scale(v.scale*p.k*d,v.scale*p.k);
    for(let j=0;j<26;j++) {
      const life = unit((age-(j%5)*.017)/.39);
      const u = burst>0?life:(g.time*1.72+j*.657)%1;
      const power = burst>0 ? wet : lean*(.21+push*.5);
      const x=49+u*(33+j%7*7)+sin(j*23)*10;
      const y=25+j%9*4-4*u*(1-u)*power*(49+j%8*9);
      const r=(burst>0?burst:lean)*(1-u)*(3+j%5);
      oval(c,x,y,r,r*1.48,j%3?'#ffffff':'#6bf4ff');
    }
    c.restore();
  }
}
