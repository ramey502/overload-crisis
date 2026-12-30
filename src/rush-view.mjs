import { text, contain, roundBox } from '../minigame/draw.mjs';
import { control, cream, enamel, gradient, ink, oval, paw, ribbon, shape, shine, star } from './rescue-ui.mjs';
import { kitten } from './rescue-art.mjs';
import { drawPier } from './rush-pier.mjs';
import { drawBlock, drawFish } from './rush-items.mjs';
import { FULL, BURST } from './rush.mjs';

const clamp = t => Math.min(1, Math.max(0, t));
const tau = Math.PI * 2;
const gold = '#ffdd56';

export function rushLayout({ top, bottom, side }, g) {
  const h = bottom - top;
  const horizon = top + h * .238;
  const ground = top + h * .83;
  const half = 180 + Math.min(42, side * .2);
  // Curve the distant portion of the pier. The road, posts and every
  // obstacle share one projection, with zero displacement at the wheels.
  const bend = Math.sin(g.distance / 67) * 54 + Math.sin(g.distance / 32) * 26;
  return {
    top, bottom, side, ground, horizon, half,
    project(lane, ahead) {
      const z = 9 / (9 + ahead);
      const t = Math.max(0, 1 - z);
      const follow = g.x * Math.max(0, 21 - side);
      return { x: 180 + (lane * half - follow) * z + bend * t * t, y: horizon + (ground - horizon) * z, z };
    },
  };
}

function tire(c, x, roll) {
  roundBox(c, x - 8, -24, 16, 24, 6, '#222037', '#431c20', 1.8);
  roundBox(c, x - 6, -23, 12, 18, 4, '#404466');
  for (let j = 0; j < 4; j++) {
    const y = -21 + j * 5 + roll;
    shape(c, [[x - 5, y], [x, y + 1.8], [x + 5, y]], null, '#1d2439', 2);
  }
}

const paint = {
  trolley: ['#72fff1','#159db5','#165e84'],
  flatbed: ['#fff2aa','#fdb63c','#b4521f'],
  tricycle: ['#ffb373','#f64831','#902431'],
  shortbed: ['#e4befd','#a151d8','#3e3388'],
};

function kart(c, art, run, v) {
  const g = run.game, t = run.time;
  const { x } = v.project(g.x,0);
  const scale = Math.min(1.04, (v.bottom - v.top) / 670);
  const boosted = clamp(g.boost * 3.5);
  const intro = 1 - clamp(g.time * 3);
  const thump = clamp(g.bump / .42);
  const happy = run.effects.some(e => e.type === 'fish' && t - e.start < .14);
  const bob = Math.sin(g.distance * 2.6) * 1.1;
  const sz = scale * (1 + intro * .21 + boosted * .24);
  c.save();
  c.translate(x, v.ground);
  c.scale(sz, sz);
  for (let i = 0; i < 4; i++) oval(c, 0, 0, 62 - i * 5, 11 - i, '#4b121d26');
  if (g.started && !g.done) {
    for (const d of [-1, 1]) {
      const w = boosted ? 13 : 5;
      const dx = d * 34;
      const drift = g.vx * 8;
      const length = boosted ? 165 : 80;
      shape(c, [[dx-w,-4],[dx+w,-4],[dx+w*1.6+dx*.22-drift,length],
        [dx-w*1.6+dx*.22-drift,length]], gradient(c, 0, length,
        boosted ? '#ffffbb' : '#562a1f42', boosted ? '#ffac00aa' : '#64352200', '#ff790000'));
      for (let i = 0; i < 5; i++) {
        const f = (g.distance * .14 + i * .2) % 1;
        c.globalAlpha = (1-f) * .8;
        const px = dx + d * f * 28 - drift * f;
        if (boosted) shine(c, px, f * 100, 6 + i % 3, '#fffc88');
        else oval(c, px, f * 52, 3 + f * 7, 2 + f * 4, '#fff5da');
      }
      c.globalAlpha = 1;
    }
  }
  if (g.shield && !g.boost && !g.done && Math.floor(t * 12) % 2) c.globalAlpha = .68;
  c.translate(0, bob - Math.sin(thump * Math.PI) * 11);
  c.rotate(g.vx * .014 + Math.sin(thump * tau) * thump * .2);
  if (boosted) {
    for (let i = 0; i < 3; i++) {
      const r = 62 + i * 5 + 2 * Math.sin(t * 19);
      oval(c,0,-50,r,r,'#ffda3635',i===0?'#fff891':'#ffb20066',3);
    }
    for (let i = 0; i < 10; i++) {
      const a = i * tau / 10 + t * 2.5;
      shine(c, Math.cos(a)*66,-50+Math.sin(a)*65, 6 + 3*Math.sin(i+t*13), '#fffdae');
    }
  }
  for (const d of [-1,1]) tire(c, d*35, (g.distance * 9) % 5);
  roundBox(c, -47, -32, 94, 21, 9, '#713327', ink, 2);
  c.save();
  c.translate(-2, -61 + Math.sin(t * 4) * 1.1 - (happy ? 2 : 0));
  c.rotate(g.vx * .018);
  c.scale(1.11, 1.11);
  const mood = g.done ? 'nap' : thump ? 'scared' : boosted || happy ? 'won' : 'idle';
  kitten(c, art, mood, t);
  c.restore();
  roundBox(c, -49, -29, 98, 19, 9, gradient(c,-29,-10,...(paint[run.vehicle?.id] ?? paint.trolley)),ink,2);
  roundBox(c, -51, -33, 102, 8, 4, gradient(c,-33,-25,'#fff4a7','#ffb325','#ad4109'),ink,1.8);
  roundBox(c, -43, -16, 86, 5, 2.5, '#ffd164', ink, 1.6);
  for (const d of [-1,1]) {
    oval(c, 37*d,-22,7,6.2,'#ffac33',ink,1.2);
    oval(c, 37*d,-23,4.8,4,'#fffda6','#fffbd2',1);
    if (boosted) shine(c,37*d,-23,13);
  }
  oval(c,0,-22,13,13,'#fa5b25',ink,2);
  oval(c,0,-22,10,10,gold,'#fffeb2',1.5);
  paw(c,0,-22,.79,'#a04814');
  if (boosted) {
    for (const d of [-1,1]) {
      c.save();
      c.scale(d,1);
      shape(c, [[12,-24],[34,-26],[27,-20],[16,-20],[26,-17],[13,-14]], '#ffdb3e', '#8f451c',1.5);
      c.restore();
    }
  }
  c.restore();
}

function objects(c, run, v) {
  const g = run.game;
  for (let i = g.items.length - 1; i >= 0; i--) {
    const b = g.items[i], ahead = b.at - g.distance;
    if (b.taken || ahead > 68 || ahead < -3.5) continue;
    const {x,y,z} = v.project(b.x, ahead);
    const fish = b.kind === 'fish';
    c.save();
    c.globalAlpha = clamp((68 - ahead) / 22);
    oval(c, x, y, (fish ? 18 : 46) * z, (fish ? 5 : 10) * z, '#51242250');
    if (fish) {
      drawFish(c, x, y - 32 * z, z * 1.32, run.time + b.at * .3);
    } else {
      drawBlock(c, x, y, z, run.time);
      if (g.boost > 0 && ahead < 20 && ahead > 0) {
        const k = 6*z;
        shine(c,x-30*z,y-63*z,k+1.5*Math.sin(g.time*12),'#fff38b');
      }
    }
    c.restore();
  }
}

function sparks(c, art, run, v) {
  for (const e of run.effects) {
    const dt = run.time - e.start;
    const collect = e.type === 'fish';
    if (dt > .48 || (!collect && e.type !== 'smash' && e.type !== 'hit')) continue;
    const { x } = v.project(e.x,0);
    const y = v.ground - (collect ? 90 : 45);
    const f = dt / .48;
    c.save();
    c.globalAlpha = 1 - f * f;
    if (collect) {
      for (let i = 0; i < 5; i++) {
        const angle = i * tau / 5;
        shine(c,x + Math.cos(angle)*(23+f*25),y+Math.sin(angle)*26-f*44,7*(1-f),i%2?gold:cream);
      }
    } else {
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4;
        const k = 20 + (i % 4 * 32 + 76) * f;
        const px = x + Math.cos(a)*k, py = y + Math.sin(a)*k - 115*f + 133*f*f;
        if (i % 3 === 0) star(c,art,px,py,(1-f)*15,true,a+f*5);
        else {
          c.save();
          c.translate(px,py);
          c.rotate(a+f*7);
          roundBox(c,-6,-4,12,8,2,i%2?'#eb4731':'#ffb545','#833921',1);
          c.restore();
        }
      }
    }
    c.restore();
  }
}

function heart(c, x, y, on) {
  c.save();
  c.translate(x,y);
  c.beginPath();
  c.moveTo(0,9);
  c.bezierCurveTo(-19,-3,-7,-15,0,-6);
  c.bezierCurveTo(7,-15,19,-3,0,9);
  c.fillStyle=on ? gradient(c,-8,9,'#ffb49a','#ff4643','#e20b33'):'#836066';
  c.fill();
  c.strokeStyle=on?'#9f1624':'#412229';
  c.lineWidth=1.5;
  c.stroke();
  if(on) oval(c,-4,-5,2.4,1.4,cream);
  c.restore();
}

function hud(c, art, run, v, hit) {
  const g = run.game;
  const y = v.top + 23;
  const extra = Math.min(240, v.side * .75);
  if (!g.started) {
    control(c,art,run,hit,'返回大厅','home',12-extra,v.top+2,40,40,run.leave,'milk',false);
    control(c,art,run,hit,run.audio?'关闭声音':'开启声音',run.audio?'on':'off',
      308+extra,v.top+2,40,40,run.mute,'milk',false);
    contain(c,art.logo,{x:62,y:v.top+2,width:236,height:76});
    if (run.best) text(c,'最远 '+run.best+' 米',180,v.top+90,16,cream,'center',3.8);
    const cy = v.ground + (v.bottom-v.ground) * .40;
    roundBox(c, 68, cy-21, 224, 43, 22, '#44201df1', '#ffda80', 2);
    for (const d of [-1,1]) {
      const x=180+d*(76+4*Math.sin(run.time*5));
      for (const i of [0,1]) shape(c, [[x+d*i*10,cy-7],[x+d*(7+i*10),cy],[x+d*i*10,cy+7]], null, gold,3);
    }
    text(c,'左右滑动开跑',180,cy,20,cream,'center');
    text(c,'吃金鱼，躲红箱',180,cy+36,16,cream,'center',3.5);
    return;
  }
  enamel(c,12-extra,y-21,42,40,'milk',run.pressed==='暂停',16);
  for(const d of [-1,1])roundBox(c,30-extra+d*5,y-10,6,18,2,ink);
  hit('暂停',8-extra,v.top,50,48,run.pause);
  const meters = Math.floor(g.distance);
  text(c,meters+' 米',180,y,30,cream,'center',5,157);
  roundBox(c,261+extra,y-18,87,35,18,'#462332e8','#ffd575',1.7);
  for(let i=0;i<3;i++)heart(c,280+extra+i*24,y, i<g.lives);
  if (run.previous) text(c,'最远 '+Math.max(meters,run.previous),83-extra*.65,y,12,'#fff2bd','center',3,50);
  const fy = y + 41;
  roundBox(c,106,fy-9,162,19,10,'#4b2531f4','#ffd876',1.6);
  if (g.boost > 0) {
    roundBox(c,111,fy-5,Math.max(1,153*g.boost/BURST),11,5,gradient(c,fy-5,fy+6,'#fff584','#ff9c18'));
    text(c,'超载冲刺',185,fy+1,15,'#fffbc8','center',3.3);
  } else {
    for(let i=0;i<FULL;i++) roundBox(c,112+i*22,fy-5,19,11,4,
      i<g.charge ? gradient(c,fy-5,fy+6,'#fff75e','#ffac18') : '#957071');
  }
  drawFish(c,100,fy,.83,run.time);
  const last = run.effects.filter(e=>e.type==='record'||e.type==='boost'||e.type==='smash').at(-1);
  if(last) {
    const t = run.time-last.start;
    const label = last.type==='record' ? '新纪录！' : last.type==='boost' ? '冲！撞飞红箱'
      : last.count===1 ? '撞飞啦！' : last.count+' 连撞！';
    c.save();
    c.globalAlpha=clamp((.86-t)*5);
    text(c,label,180,fy+36-4*t,21+4*Math.sin(Math.min(1,t*6)*Math.PI),gold,'center',4);
    c.restore();
  }
}

function sheet(c, art, run, v, hit) {
  const g = run.game;
  const end = g.done;
  const cy = (v.top+v.bottom)/2;
  const y = cy-143;
  c.fillStyle='#12224572';
  c.fillRect(-v.side-8,v.top-180,376+2*v.side,v.bottom+360);
  enamel(c,27,y,306,290,'milk',false,27);
  ribbon(c,art,end ? run.crossed?'刷新纪录！':'小橘歇会儿':'休息一下',y+4,208);
  if(end){
    text(c,Math.floor(g.distance)+' 米',180,y+66,36,'#b53d15','center');
    text(c,'吃到 '+g.fish+' 条鱼    撞飞 '+g.smashes+' 箱',180,y+108,17,ink,'center');
    text(c,run.saved?'最远  '+run.best+' 米':'本次最远  '+run.best+' 米',180,y+139,15,'#0a7865','center');
    control(c,art,run,hit,'再跑一次','retry',51,y+168,258,53,run.again,'gold');
    text(c,'返回大厅',180,y+255,17,ink,'center');
    hit('返回大厅',86,y+230,188,48,run.leave);
  }else{
    text(c,'手指左右滑，吃金鱼躲红箱',180,y+64,17,ink,'center');
    text(c,'能量满了，直接撞飞红箱！',180,y+94,16,'#a04b24','center');
    control(c,art,run,hit,'继续跑','next',50,y+124,260,51,run.back,'gold');
    control(c,art,run,hit,'返回大厅','home',49,y+198,127,51,run.leave,'milk');
    control(c,art,run,hit,run.audio?'关闭声音':'开启声音',run.audio?'on':'off',185,y+198,127,51,run.mute,'milk');
  }
}

export function drawRush(c, art, run, viewport) {
  const g=run.game;
  const v=rushLayout(viewport,g);
  const {hit} = viewport;
  const overlay=run.paused||g.done;
  c.save();
  c.lineJoin=c.lineCap='round';
  drawPier(c,art,v,g);
  objects(c,run,v);
  if (g.boost) {
    c.save();
    for (let i=0;i<22;i++) {
      const d=(i%2?1:-1);
      const a=(i*1.375 + run.time*2.8)%1;
      const x=180+d*(95+v.side*.67+(i*19)%72);
      const y=v.horizon+(v.ground-v.horizon)*a;
      c.globalAlpha=.68*Math.sin(Math.PI*a);
      shape(c,[[x,y],[x+(x-180)*.12,y+50]],null,i%3?cream:gold,2);
    }
    c.restore();
  }
  kart(c,art,run,v);
  sparks(c,art,run,v);
  hud(c,art,run,v,overlay?()=>{}:hit);
  if(!overlay) hit('左右滑动',-v.side,v.top+52,360+2*v.side,v.bottom-v.top-52,()=>run.steer(0));
  else if(run.paused||run.time-run.ended>.42) sheet(c,art,run,v,hit);
  c.restore();
  return v;
}
