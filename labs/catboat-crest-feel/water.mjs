import { gradient, oval, paw, shine } from '../../src/rescue-ui.mjs';
import { point, waves } from '../catboat-crest/ocean.mjs';
import { unit, clamp, ridge } from '../catboat-crest/motion.mjs';

const { abs, sin, cos, PI } = Math;

// Keep the familiar wave art. Give the foam a consistent world width so
// a forgiving far crest never looks nearer than a narrower close one.
export function drawRidges(c,v,g,first) {
  const t=g.time;
  for (let i=0; i<8; i++) {
    const z=Math.floor(g.cz/2)*2+2*i;
    const p=point(v,g,0,z);
    if (p.y>v.h || p.k<.28) continue;
    c.save();
    c.globalAlpha=.26*unit((p.k-.28)*3);
    c.lineWidth=.8+p.k;
    for(let j=0;j<7;j++) {
      const x=((j*73+z*53)%461)-33-g.cx*5;
      const y=p.y+sin(j*4+t)*4;
      const w=(21+11*sin(j+t))*p.k;
      c.strokeStyle='#ccffff';
      c.beginPath(); c.moveTo(x-w,y); c.quadraticCurveTo(x,y+4*p.k,x+w,y); c.stroke();
    }
    c.restore();
  }
  if(first) return waves(c,v,g);

  // The paw always identifies the destination. Its size follows perspective,
  // and no aim, hit or landing data is consulted when drawing it.
  const rows=g.waves.map(w => {
    const k=point(v,g,w.x,w.z).k;
    return {x:w.x,z:w.z,id:w.id,width:clamp(1.02+k*1.12,1.2,2)};
  });
  waves(c,v,{waves:rows, target:-1, time:t, cx:g.cx, cz:g.cz});
  const w=ridge(g);
  const p=point(v,g,w.x,w.z);
  const k=clamp(p.k*1.76,.76,1.44);
  c.save();
  c.translate(p.x,p.y-16*k+sin(t*4)*1.6);
  c.scale(k,k);
  shine(c,-19,-4,4+sin(t*4)*2);
  shine(c,18,3,4-sin(t*4)*2);
  oval(c,0,1,14,14,'#d5671c','#7d3c22',2.1);
  oval(c,0,-1,12.8,12.8,gradient(c,-11,11,'#fff285','#ffab19'),'#fff4c1',1.7);
  paw(c,0,-.6,1.02,'#8e3c14');
  c.restore();
}

export function sternWash(c,g,p,s,pose) {
  const load=pose.load;
  if(load<.03) return;
  const angle=g.yaw+.195;
  c.save();
  c.globalAlpha=.9*load;
  c.translate(p.x-98*sin(angle)*s, p.y+(73*cos(angle)+14*load-22)*s);
  c.rotate(angle*.52+pose.roll*.63);
  c.scale(s,s);
  for(const d of [-1,1]) {
    c.save(); c.scale(d,1);
    for(let j=0;j<19;j++){
      const u=(g.time*1.85+j*.61)%1;
      const x=22+j%8*5+u*(18+26*load);
      const y=9+u*(13+19*load)-sin(u*PI)*load*(14+4*(j%6))-x*.12;
      const r=(1-u*.87)*(1.6+3*load);
      oval(c,x,y,r,r*1.36,j%3?'#fcffff':'#82eeff');
    }
    c.restore();
  }
  c.restore();
}

// These splashes are consequences of contact, never release signals.
// Too short breaks in front of the bow. Overshooting throws water back on
// the deck. A wrong turn or a glancing catch kicks a single rail up.
export function impact(c,g,p,s,pose) {
  if (!g.last || pose.age>.43 || pose.kind==='clean') return;
  const {age,kind}=pose;
  const u=age/.43;
  const heading=g.yaw+.195;
  const high=kind==='long', low=kind==='short';
  const side=high||low?0:Math.sign(g.last.pull);
  const x=side ? 64*side : 69*sin(heading);
  const y=side ? -6 : -62*cos(heading);
  c.save();
  c.translate(p.x+s*x,p.y+s*y);
  c.scale(s,s);
  c.globalAlpha=1-u;
  for(let i=0;i<29;i++){
    const v=unit(u*1.22-i%4*.04);
    const height=high ? 75 : low ? 35 : 44;
    const dx=sin(i*7.3)*(12+v*55);
    const dy=v*(high?98:low?-46:37)-4*v*(1-v)*height*(.38+.62*(i%7)/6);
    const r=(1-v*.94)*(3+i%5);
    oval(c,dx,dy,r,r*1.48,i%3?'#eaffff':'#80efff');
  }
  c.restore();
}
