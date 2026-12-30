import { gradient, oval, shape, paw, shine } from '../../src/rescue-ui.mjs';
import { vessel } from './boat.mjs';
import { guidance, posture } from '../catboat-crest-feel/response.mjs';
import { drawRidges, sternWash, impact } from '../catboat-crest-feel/water.mjs';
import { point, ocean, wake, spray } from '../catboat-crest/ocean.mjs';
import { unit, clamp, projectStroke, ideal, ridge } from '../catboat-crest/motion.mjs';
const {sin,PI,abs} = Math;

export function layout(h,top,bottom) {
  const scale=clamp(h/822,.73,1.08);
  return {h,sky:h*.213,water:h*.698,scale,
    pad:h-Math.max(bottom+42,h*.079),dial:Math.min(h*.17,Math.max(top+25,h*.119))};
}

function label(c, text, x, y, size, color='#fffde6', line=4) {
  c.textAlign='center'; c.textBaseline='middle';
  c.font='900 '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
  c.lineWidth=line; c.strokeStyle='#123b60';
  c.strokeText(text,x,y+1.7);c.strokeText(text,x,y);
  c.fillStyle=color;c.fillText(text,x,y);
}

function scoreboard(c,v,g) {
  if (g.endedAt!==null) {
    const u=unit((g.time-g.endedAt)/.27);
    const y=v.h*.34;
    label(c,'踩中 '+g.hits+' 道浪',195,y,32+3*sin(PI*u),gradient(c,y-18,y+15,'#fffef6','#fff7c4','#ffc337'),6);
    label(c,'滑动再来一局',195,y+42,18);
    return;
  }
  const age=g.last ? g.time-g.last.at : 99;
  const pulse = g.last?.hit ? sin(PI*unit(age/.38)):0;
  c.save(); c.translate(195,v.dial);
  const s=(.76+.23*v.scale)*(1+.11*pulse);
  c.scale(s,s);
  const n=String(g.hits);
  const d=12*(n.length-1);
  oval(c,-24-d,1,17,17,'#e67016','#632e20',2);
  oval(c,-24-d,-1,15,15,gradient(c,-15,15,'#fff489','#ff9a11'),'#fffad5',2);
  paw(c,-24-d,-1,1.18,'#87351b');
  label(c,'×',6-d,2,22);
  label(c,n,30,0,37,gradient(c,-15,16,'white','#fff7cc','#ffcb45'),5);
  if(pulse)for(const side of [-1,1])shine(c,side*(d+55),-8,11*pulse);
  c.restore();
}

// Only the very first aim has access to a forecast.
function tutorial(c,v,g,dst) {
  if (!dst) return;
  const start=g.origin;
  const last=point(v,g,dst.x,dst.z);
  const hue=dst.hit?'#fff16a':'#ffffff';
  const n=16;
  for(let i=2;i<n;i++) {
    const u=i/n;
    const p=point(v,g,start.x+(dst.x-start.x)*u,start.z+(dst.z-start.z)*u);
    const y=p.y-4*u*(1-u)*56*p.k;
    oval(c,p.x,y,3.6*p.k,3.6*p.k,hue,'#0b527fa6',1);
  }
  const r=clamp(last.k*33,11,29);
  oval(c,last.x,last.y+(dst.hit?5:0),r+2,(r+2)*.53,'#ffe74038','#14596f',4.8);
  oval(c,last.x,last.y+(dst.hit?5:0),r+2,(r+2)*.53,null,hue,3.1);
  if(dst.hit) {
    shine(c,last.x-r,last.y-6,9+3*sin(g.time*11));
    shine(c,last.x+r,last.y,7);
  } else oval(c,last.x,last.y,3,3,hue,'#035678',1.2);
}

// A short, always-white heading mark. Its length and colour never
// depend on whether the release can reach the crest.
function heading(c,g,p,v) {
  const pull = g.queued?.pull || g.pull;
  if (abs(pull)<24) return;
  const d = Math.sign(pull);
  const s = p.k*v.scale;
  const y = p.y-(26+53*g.lift)*s;
  for(let i=0;i<3;i++){
    const dist = 83+i*10;
    oval(c, p.x+d*dist*.58*s, y-dist*.76*s, (3.5-i*.5)*s,(3.5-i*.5)*s,
      '#fffefa','#126080bb',1.25);
  }
}

function input(c,v,g,down,first,dst) {
  const target=first ? ideal(g) : 0;
  const demo=first&&!down;
  const ready=!!dst?.hit;
  let hint='';
  if(first) {
    hint=target>0?'往右滑，瞄准金爪松手':'往左滑，瞄准金爪松手';
    if(ready)hint='松手，冲！';
    else if (target*g.pull > 0 && abs(g.pull)>abs(target)) hint='收近一点';
  }
  const warning=g.floodedAt!==null && g.endedAt===null && !g.flight;
  if (warning) hint='再踩空就翻啦！';
  if(hint)label(c,hint,195,v.pad-41,18,ready || warning ? '#ffef8d':'#fffde8');
  c.save(); c.translate(195,v.pad);
  c.globalAlpha=first||down?1:.65;
  c.lineWidth=6;c.strokeStyle='#05355ebf';c.beginPath();c.moveTo(-156,0);c.lineTo(156,0);c.stroke();
  c.lineWidth=2;c.strokeStyle='#b3ffffa8';c.stroke();
  if(first){
    const range=ridge(g).depth*13;
    const x=clamp(target,-146,146);
    c.lineWidth=6;c.strokeStyle='#ffe586';c.beginPath();
    c.moveTo(clamp(x-range,-156,156),0);c.lineTo(clamp(x+range,-156,156),0);c.stroke();
  }
  for(const d of [-1,1])
    shape(c,[[d*161,-6],[d*167,0],[d*161,6]],null,'#ffeeba',3);
  oval(c,0,0,9,9,'#147195','#ffffce',2);
  const x=demo ? target*sin(g.time*2)**2 : g.lean;
  const glow=ready?'#ffbd1f':'#fd792d';
  oval(c,x,0,18,18,'#fff2b74a');
  oval(c,x,1,14,14,glow,'#653420',3);
  oval(c,x,0,13,13,glow,'#fff7bd',2);
  paw(c,x,0,1,'#fffef6');
  c.restore();
}

export function draw(c,art,v,g,down) {
  c.save();
  c.lineCap=c.lineJoin='round';
  ocean(c,art,v,g);
  const playing=g.endedAt===null;
  const phase=g.retry ? 'none' : guidance(g);
  const first=phase==='full';
  const dst=first && abs(g.pull)>=24 ? projectStroke(g,g.pull) : null;
  const pose=posture(g);
  if(playing) drawRidges(c,v,g,first);
  const p=point(v,g,g.x,g.z);
  if(playing) wake(c,g,v,p);
  if(first) tutorial(c,v,g,dst);
  else if(phase==='direction') heading(c,g,p,v);
  const s=p.k*v.scale;
  vessel(c,art,g,p,s,pose);
  if(playing) {
    spray(c,g,v,p);
    sternWash(c,g,p,s,pose);
    impact(c,g,p,s,pose);
  }
  scoreboard(c,v,g);
  input(c,v,g,down,first,dst);
  c.restore();
}
