import { oval, shine } from '../../src/rescue-ui.mjs';
const {sin, cos, PI} = Math;
const unit = x => Math.max(0, Math.min(1,x));

export function promptFling(c,g,pad,tilt,label,chevrons) {
  const p=g.transfer;
  if(!p?.fling || g.scoop?.held!=null) return false;
  if(p.launched) return g.time-p.fired<.85 && !g.water;
  const d=p.side;
  const pull = g.aim*d>.38 && g.time-p.start>.18;
  const side=pull?-d:d;
  const verb=tilt ? (pull?'回正':'快往'+(side<0?'左':'右')+'倾！')
    : (pull?'往回拉':'往'+(d<0?'左':'右')+'甩！');
  label(c,verb,195,pad-41,24,'#fff382','#713021',4.2);
  chevrons(c,195+side*68,pad-41,side,g.clock,'#ffdc38');
  return true;
}

// The gold pulse follows the tender, even if it docks during a turn.
export function beacon(c,p) {
  if(!p.fling) return;
  if (p.jumps.length) {
    const last = p.jumps[p.seats-1];
    if (last && p.t>=last.landing && p.t<last.landing+.4) {
      const u=(p.t-last.landing)/.4;
      for(const d of [-1,1]) {
        spray(c,d*36,18,d,u,.44);
        shine(c,d*(43+17*u),-11-22*u,9*sin(PI*u),'#fff394');
      }
    }
    return;
  }
  const beat=(p.t*1.65)%1;
  c.save();
  c.globalAlpha*=1-beat;
  oval(c,0,19,48+beat*19,6+beat*5,null,'#ffdc39',3.2);
  oval(c,0,19,47+beat*19,5+beat*5,null,'#ffffdc',1.4);
  c.restore();
}

export function berth(p,i) {
  const n=p.seats-(p.kitten?1:0);
  const slot=i-(p.kitten && i>p.kittenSlot?1:0);
  const cols=Math.min(6,Math.max(4,Math.ceil(n/2)));
  const row=Math.floor(slot/cols);
  const width=80/cols;
  const x=((Math.min(n-row*cols,cols)-1)*.5-slot%cols)*width;
  return {x, y:-1.4-x*x*.0018-row*width*.73, size:width/54*(p.cats[i]?.fat?1.13:1)};
}

// Fan the parabolas across different lanes. All offsets vanish at the
// endpoints, which belong to the actual rail and moving seat respectively.
export function airborne(c, p, i, u, x0, y0, pos, room, size, tilt) {
  const arch=4*u*(1-u);
  const strength=p.fling.power;
  const lane=(i%3-1);
  const last=i===p.seats-1;
  const height=(last?131:87+lane*31+13*sin(i*3.8))*(.92+.22*strength)*room;
  const x=x0+(pos.x-x0)*u+p.side*arch*(lane*29-19);
  const y=y0+(pos.y-y0)*u-arch*height;
  const stretch=sin(2*PI*u)*.12;
  c.save();
  c.globalAlpha*=arch*.84;
  for(let j=1;j<4;j++) {
    const v=Math.max(0,u-j*.038);
    const dx=x0+(pos.x-x0)*v+p.side*4*v*(1-v)*(lane*29-19);
    const dy=y0+(pos.y-y0)*v-4*v*(1-v)*height;
    if(j===3 && last) shine(c,dx,dy,7*arch,'#fff494');
    else oval(c,dx,dy,5-j,5-j,j===1?'#fffde1':'#ffd34f');
  }
  c.restore();
  c.translate(x,y);
  c.rotate(tilt*(1-u)+p.tilt*u+p.side*(last?-.52:.22+lane*.24)*arch);
  c.scale(size*(1-stretch),size*(1+stretch));
}

function spray(c,x,y,d,f,scale) {
  if(f<=0 || f>=1)return;
  c.save();
  c.translate(x,y);
  c.scale(d*scale,scale);
  c.globalAlpha*=1-f*f;
  for(let i=0;i<16;i++){
    const a=(i*13%17)/17;
    const dx=(32+48*a)*f+sin(i*5)*15;
    const dy=-(22+40*(1-a)+10*cos(i*4))*4*f*(1-f)+i%4*3;
    const r=(1-f*.72)*(2+i%5);
    oval(c,dx,dy,r,r*1.34,i%3?'#8af0ff':'#f4ffff','#eeffff',1.1);
    if(i%3)oval(c,dx-1,dy-r*.49,r*.6,r*.39,'white');
  }
  c.restore();
}

export function wake(c,v,g,angle) {
  const p=g.transfer;
  if(!p?.fling || !p.launched || g.lost)return;
  const t=g.time-p.fired;
  const after=g.time-p.bounce;
  for(const d of [-1,1]) {
    const x=195+d*v.scale*109;
    spray(c,x,v.water+d*angle*30,d,unit(t/.43),.58);
    if(p.bounce==null || after>.74)continue;
    spray(c,x,v.water,d,unit(after/.56),1+.2*p.power);
    const u=unit(after/.74);
    c.save();
    c.globalAlpha*=sin(PI*u)*.84;
    for(let i=0;i<7;i++){
      const s=(u+.19*i)%1;
      const cx=x+d*(7+43*s+12*cos(i*11));
      const cy=v.water+4+112*s*s;
      c.beginPath();
      c.moveTo(cx,cy);
      c.lineTo(cx+d*15,cy+15+32*s);
      c.strokeStyle=i%2?'#cfffff':'#52ebff';
      c.lineWidth=(1-s)*3.8;
      c.stroke();
    }
    c.restore();
  }
}
