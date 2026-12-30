import { gradient, oval, paw, shape, shine } from '../../src/rescue-ui.mjs';
import { drawCat } from './cats.mjs';

const { sin, cos } = Math;
const unit = t => Math.max(0, Math.min(1, t));
const shores = new WeakMap();
// The home screen crops the left bank at x=0. Keep the full beach in
// the same cache so that the island can also sit out on the horizon.
const bank = 24, width = 222 + bank;
const wood = '#83432a', leaf = '#247653', reef = '#426478', cream = '#fff8d3';

function curve(c, fill, edge, width, x, y, ...points) {
  c.beginPath();
  c.moveTo(x, y);
  for (const p of points) {
    if (p.length === 2) c.lineTo(...p);
    else if (p.length === 4) c.quadraticCurveTo(...p);
    else c.bezierCurveTo(...p);
  }
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.stroke();
  }
}

function rock(c, x, y, w, h) {
  c.save();
  c.translate(x, y);
  c.scale(w / 20, h / 15);
  shape(c, [[-10,-1],[-8,-9],[-3,-14],[4,-15],[10,-8],[9,0],[1,2]],
    gradient(c,-14,1,'#aed1cb','#718dad','#486983'), reef, 1);
  shape(c, [[-10,-1],[-8,-9],[-3,-14],[4,-15],[0,-10],[-5,-9]], '#ffe3ac');
  shape(c, [[0,-10],[4,-15],[10,-8],[9,0],[4,-1]], '#536889');
  shape(c, [[-7,-2],[-4,-8],[0,-9],[-2,-6]], '#b9ccd6');
  c.restore();
}

function bush(c, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s,s);
  curve(c, gradient(c,-13,0,'#ddf453','#6dc437','#1d9053'),leaf,.9,-15,0,
    [-17,-8,-9,-8],[-7,-15,2,-11],[10,-14,10,-7],[16,-8,15,0],[0,2]);
  curve(c, null,'#e9ff83',1.2,-9,-7,[-5,-13,0,-10],[5,-13,8,-9]);
  for (const dx of [-9, 0, 8]) {
    oval(c, dx,-4,1.8,1.7,'#e96337');
    oval(c, dx-.4,-4.5,1,1,'#ffe062');
  }
  c.restore();
}

function palm(c, x, y, z, dir) {
  c.save();
  c.translate(x,y);
  c.scale(dir*z,z);
  curve(c, gradient(c,-45,0,'#ffc254','#a8662c'),wood,1.3,-5,0,
    [6,-20,4,-33,-7,-48],[-3,-49],[9,-37,11,-16,5,-1]);
  for (let i=0; i<6; i++) {
    const dx = 2.6 - .4*(i-2)*(i-2);
    curve(c,null,'#854624',1.3,dx,-5-i*6,[dx+4,-3-i*6,dx+6,-5-i*6]);
  }
  c.translate(-5,-46);
  for (const [d, a, s] of [[1,-.56,.87],[-1,-.48,.95],[-1,.14,1.1],[1,.2,1.15],[-1,.83,.82],[1,.93,.8]]) {
    c.save();
    c.scale(d*s,s);
    c.rotate(a);
    curve(c,gradient(c,-7,6,'#dafa55','#60bd2a','#087f4b'),leaf,.9,0,0,
      [8,-11,24,-10,28,6],[20,1],[18,-3],[18,1],[12,0],[10,-3],[10,0],[3,2]);
    curve(c,null,'#f5fc80',1.1,1,-1,[14,-10,25,2]);
    c.restore();
  }
  for (const [u,v] of [[-3,3],[4,3],[0,7]]) {
    oval(c,u,v,3.3,3.4,gradient(c,v-3,v+3,'#e99736','#783420'),wood,.75);
    oval(c,u-1,v-1,1.3,1,'#ffdc7c');
  }
  c.restore();
}

function sign(c) {
  c.save();
  c.translate(46,-18);
  c.rotate(-.12);
  shape(c,[[-2,0],[-2,-19],[2,-19],[2,0]],'#b9672b',wood,.9);
  shape(c,[[-11,-21],[7,-21],[13,-14],[7,-7],[-11,-7]],gradient(c,-21,-7,'#ffe498','#be682b'),wood,1.3);
  shape(c,[[-10,-20],[7,-20],[11,-15]],null,cream,1.2);
  paw(c,0,-14,.62,wood);
  oval(c,-8,-13,.9,.9,wood);
  c.restore();
}

function fish(c, x, y, a, z = 1) {
  c.save();
  c.translate(x,y);
  c.rotate(a);
  c.scale(z,z);
  shape(c,[[2,0],[9,-4],[8,0],[9,4]],'#ffbe3c',wood,1);
  oval(c,-1,0,6.5,3.9,'#5bcfdb','#235681',1);
  curve(c,'#fffece',null,0,-7,0,[-2,1,5,0],[0,6,-7,0]);
  oval(c,-4,-.8,1.2,1.2,'#162f53');
  c.restore();
}

function dryingRack(c) {
  for (const x of [51,98]) {
    shape(c,[[x,-17],[x,-48]],null,wood,3.5);
    shape(c,[[x-.5,-18],[x-.5,-47]],null,'#ffce6a',1.4);
  }
  curve(c,null,wood,2,51,-45,[74,-38,98,-45]);
  for (let i=0; i<3; i++) {
    const x = 61 + i*13, y = i===1 ? -41 : -42;
    fish(c,x,y+8,-1.57+.19*(i-1));
    shape(c,[[x,y-3],[x,y+2]],null,cream,2);
  }
}

// Only the front lip is painted over the sleeping cat.
function box(c) {
  oval(c,26,-5,24,4,'#79421c66');
  shape(c,[[5,-15],[47,-15],[44,-4],[8,-4]],
    gradient(c,-15,-4,'#ffd789','#d37b32'),wood,1.6);
  shape(c,[[6,-15],[0,-10],[20,-9],[26,-15],[32,-9],[52,-11],[46,-15]],
    '#ffdd83',wood,1.1);
  paw(c,26,-9,.49,'#ab5027');
}

function bungalow(c, x, y, z, blue = false) {
  c.save();
  c.translate(x,y);
  c.scale(z,z);
  const line = blue ? '#30507d' : '#963123';
  const roof = blue ? ['#78fafa','#238ddc','#3c50a7'] : ['#ffb53a','#ff542c','#c92f22'];
  shape(c,[[6,-28],[6,-42],[12,-42],[12,-28]],'#ffcc72',wood,1.2);
  shape(c,[[5,-42],[13,-42],[13,-39],[5,-39]],'#de6a36',wood,1);
  shape(c,[[-22,0],[-22,-20],[-8,-36],[22,-25],[22,-2],[6,1]],
    gradient(c,-26,1,'#bd602f','#ffe39c','#e69141'),wood,1.3);
  shape(c,[[6,-21],[22,-23],[22,-2],[6,1]],'#b95c2d');
  for (let i=0; i<4; i++)
    shape(c,[[-21,-4-i*4],[6,-3-i*4],[21,-5-i*4]],null,'#8e421d88',.95);
  shape(c,[[-26,-18],[-8,-39],[13,-37],[27,-20],[8,-17],[-8,-32]],
    gradient(c,-39,-17,...roof),line,1.6);
  shape(c,[[-24,-20],[-8,-38],[13,-36]],null,'#ffef99',1.7);
  for (let i=0;i<3;i++)
    shape(c,[[-2+i*6,-35],[10+i*6,-20]],null,'#fff8cb77',1);
  curve(c,'#75402e',wood,1.4,-14,0,[-14,-11],[-14,-20,-2,-20,-2,-11],[-2,0]);
  oval(c,-5,-7,1,1,'#ffdc43');
  paw(c,-8,-23,.5,wood);
  shape(c,[[10,-15],[18,-16],[18,-7],[10,-6]],'#ffc537',wood,1.2);
  shape(c,[[14,-15],[14,-7]],null,cream,1);
  shape(c,[[10,-10],[18,-11]],null,cream,1);
  c.restore();
}

function palace(c) {
  c.save();
  c.translate(0,-5);
  c.scale(1,.84);
  for (const x of [60,102]) {
    shape(c,[[x-7,-32],[x-7,-60],[x+7,-60],[x+7,-32]],'#fff0ae',wood,1.1);
    shape(c,[[x+3,-32],[x+3,-60],[x+7,-60],[x+7,-32]],'#ee9e56');
    shape(c,[[x-10,-59],[x,-78],[x+10,-59]],gradient(c,-78,-59,'#e9c3fb','#a34dc8','#6c2da6'),'#622b71',1.3);
    oval(c,x,-78,2,2,'#ffd452',wood,.8);
    oval(c,x,-53,1.7,3.7,'#8d5263');
    shape(c,[[x-9,-61],[x+9,-61]],null,'#ffdf54',2.3);
  }
  shape(c,[[63,-30],[63,-65],[70,-65],[70,-59],[77,-59],[77,-65],[85,-65],
    [85,-59],[92,-59],[92,-65],[99,-65],[99,-30]],gradient(c,-64,-30,'#fffde8','#ffdc93','#ef994b'),wood,1.1);
  curve(c,'#85415c',wood,1,74,-31,[74,-43],[74,-55,88,-55,88,-43],[88,-31]);
  shape(c,[[63,-54],[99,-54]],null,'#c37236',2);
  shape(c,[[69,-81],[76,-75],[81,-87],[87,-75],[94,-81],[91,-65],[71,-65]],
    gradient(c,-85,-65,'#fffec9','#ffe74c','#fb9312'),wood,1.4);
  for (const [x,y] of [[69,-81],[81,-87],[94,-81]]) oval(c,x,y,2.3,2.3,'#ffe761',wood,.9);
  paw(c,81,-71,.62,'#c33942');
  c.restore();
}

function lighthouse(c) {
  c.save();
  c.translate(149,-26);
  c.scale(1,.84);
  shape(c,[[-12,0],[-6,-40],[6,-40],[12,0]],'#fffcdf',reef,1.3);
  for (const d of [1,3]) {
    const w = 6+1.5*d, y = d*10-40;
    shape(c,[[-w,y],[w,y],[w+1.5,y+10],[-w-1.5,y+10]],'#ee3d25');
  }
  shape(c,[[1,-40],[6,-40],[12,0],[5,0]],'#48346544');
  oval(c,0,-15,2,3,'#46384f');
  shape(c,[[-8,-43],[-8,-54],[8,-54],[8,-43]],'#ffdc55',reef,1.5);
  shape(c,[[-12,-43],[12,-43],[10,-39],[-10,-39]],'#356b9d','#2d4869',1.1);
  shape(c,[[-11,-54],[0,-64],[11,-54]],gradient(c,-65,-53,'#ffbc40','#ed3222'),wood,1.1);
  oval(c,0,-64,1.8,1.8,'#ffcc3e',wood,.8);
  c.restore();
}

function pier(c) {
  for (const x of [152,177,201]) {
    const y = (x-152)*.16;
    oval(c,x,y+2,9,2,'#0b718066');
    shape(c,[[x-2,y+2],[x-2,y-17],[x+2,y-17],[x+2,y+2]],'#a94c28',wood,1.3);
  }
  shape(c,[[133,-16],[201,-6],[212,-13],[140,-24],[133,-20]],'#a5542f',wood,1.4);
  shape(c,[[128,-20],[202,-10],[212,-16],[141,-26]],gradient(c,-26,-10,'#ffe999','#e78836'),wood,1.2);
  for(let i=1; i<10; i++) {
    const x = 141+i*7.2, y = -26+i;
    shape(c,[[x,y],[x-11,y+6]],null,wood,.85);
  }
  shape(c,[[130,-20],[202,-10],[211,-16]],null,cream,1.4);
  for (const x of [152,177,201]) {
    const y = -23 + (x-152)*.14;
    shape(c,[[x-3,y+9],[x-3,y],[x+3,y],[x+3,y+9]],'#d67a33',wood,1);
    oval(c,x,y,3.1,1.6,'#ffdf8a',wood,.9);
    if(x<200) {
      curve(c,null,wood,2.6,x,y+3,[x+10,y+16,x+24,y+6]);
      curve(c,null,cream,1.3,x,y+3,[x+10,y+16,x+24,y+6]);
    }
  }
}

function paintShore(c, n) {
  c.lineJoin = c.lineCap = 'round';
  oval(c,80,0,104,10,'#086f8466');
  oval(c,80,-2,104,7,'#a1ffe4');
  oval(c,85,-4,94,7,'#f2fff6');
  for (const [x,y,w,h] of [[4,-7,38,27],[28,-10,35,20],[124,-11,40,26],[147,-8,31,29],[164,-4,20,18]])
    rock(c,x,y,w,h);
  curve(c,gradient(c,-36,1,'#ffe383','#fff2ae','#eb9637'),'#c47c32',1,-13,-12,
    [-8,-31,62,-34,97,-31],[145,-30,153,-20,162,-8],[158,-1,130,-2,121,-1],
    [85,5,45,0,34,-3],[9,-1,-4,-4,-13,-12]);
  curve(c,null,'#fffbe3',2.1,-8,-7,[6,-1,27,-4,35,-4],[73,1,95,3,123,-2],[155,-3,160,-9]);
  curve(c,gradient(c,-40,-21,'#d5f64c','#92ce28','#4d9834'),leaf,1,-6,-22,
    [-1,-46,57,-38,99,-37],[161,-43,160,-29,162,-22],[134,-19,118,-24],
    [95,-19,70,-23],[34,-15,-6,-22]);
  for (const [x,y,z] of [[13,-28,1],[36,-31,.86],[50,-30,.62],[79,-32,.83],[112,-32,1.2],[154,-24,.86]]) bush(c,x,y,z);
  if(n>=300) {
    bungalow(c,48,-30,.68,true);
    bungalow(c,117,-32,.73,true);
  }
  if(n>=1000) palace(c);
  else if(n>=10) bungalow(c,80,-28,1);
  if(n>=100) lighthouse(c);
  else palm(c,136,-28,.65,-1);
  palm(c,18,-21,.96,1);
  for (const x of [7,24,108,150]) bush(c,x,-22,.65);
  if (n < 2) sign(c);
  else if (n < 10) dryingRack(c);
  for(let i=0; i<25; i++) {
    const x = i*53%141+9, y = -7-(i*7%12);
    oval(c,x,y,i%3+.6,.65,i%2?'#edab4b':'#fffadd');
  }
  rock(c,3,-1,30,15);
  rock(c,18,-2,13,9);
  rock(c,163,-4,19,11);
  if(n>=50) pier(c);
}

// Keep a single transparent layer per game. Only a new landmark needs a repaint.
function shore(art, n) {
  let state = shores.get(art);
  if (!state) {
    const canvas = art.canvas();
    canvas.width = width * 3;
    canvas.height = 110 * 3;
    shores.set(art,state = {canvas});
  }
  if (state.n !== n) {
    const c = state.canvas.getContext('2d');
    c.clearRect(0,0,state.canvas.width,state.canvas.height);
    c.save();
    c.scale(3,3);
    c.translate(bank,96);
    paintShore(c,n);
    c.restore();
    state.n = n;
  }
  return state.canvas;
}

// The skiff and beach share the same moving landing points. Times are
// relative to the first delivery, independent of how often we draw.
export const firstLandings = [
  { start:.25, end:.59, x:116, y:-10, z:.54, height:11 },
  { start:.13, end:.50, x:72,  y:-18, z:.34, height:37, inland:true },
  { start:.55, end:.99, x:26,  y:-15, z:.64, height:40 },
  { start:.06, end:.39, x:138, y:-23, z:.34, height:22, inland:true },
];

export function nearShorePose(v, total, age) {
  const show = unit((age+1.2)/1.25) * unit((1.94-age)/.95);
  const zoom = Math.min(1, (v.water-v.horizon)/205) * (.46+.44*show);
  return { x:195-(total>=50 ? 94 : 80)*zoom, y:v.horizon+4*show, zoom, show };
}

// Population unlocks scenery. Only the residents with an activity on
// this stretch of beach are in view, even after thousands of deliveries.
function residents(c, art, total, t, cheer, away, age, hasOrange) {
  function kitten(id,coat,x,y,z,look,wave=0,speed=0) {
    const jump = cheer * (.77 + .23*sin(t*12+id));
    c.save();
    c.translate(x,y);
    c.scale(z,z);
    oval(c,0,0,24,4,'#88433066');
    c.translate(0,-8*jump);
    drawCat(c,art,{ id,coat,time:t,speed,jump,look,wave });
    c.restore();
  }
  // The little white cat goes to work on the skiff. A grey tabby
  // watches the boat come in from the beach in its place.
  const white = firstLandings[0], orange = firstLandings[2];
  if (age >= white.end) {
    cheer *= unit((age-white.end)/.13);
    kitten(1,away ? 2 : 4,white.x,white.y,white.z,.68*sin(t*1.85),Math.max(cheer,sin(t*2.4)));
  }
  if (total < 2) return;
  oval(c,26,-15,21,6,'#83432a','#ffde88',1.6);
  if (age >= orange.end) {
    c.save();
    c.translate(orange.x,orange.y+8*unit((age-orange.end)/.14));
    c.scale(orange.z,orange.z);
    drawCat(c,art,{id:2,coat:hasOrange ? 0 : 1,time:t,asleep:hasOrange,fat:hasOrange});
    c.restore();
  }
  box(c);
  if (total >= 10) {
    const step = t*1.23;
    kitten(3,3,73+7*sin(step),-7,.42,cos(step),0,.7*cos(step));
  }
  if (total >= 50) {
    const u = t % 4.2;
    const leap = u < 1 ? sin(u*Math.PI) : 0;
    kitten(4,1,187,-16,.43,leap || -.6,Math.max(cheer,leap));
    if (leap) {
      const x = 219-13*u;
      fish(c,x,7-20*leap,(.5-u)*2,.78);
      oval(c,x,8,3+7*leap,1.7,null,'#efffff',1.1);
    }
  }
}

function beam(c,t) {
  const d = sin(t*1.8);
  c.save();
  c.translate(149,-66);
  c.scale(d,1);
  const ray = c.createLinearGradient(0,0,73,0);
  ray.addColorStop(0,'#fff695b0');
  ray.addColorStop(1,'#fffebb00');
  shape(c,[[0,-3],[73,-11],[73,8],[0,3]],ray);
  c.restore();
  oval(c,149,-66,6,6,'#fffdd488');
  shine(c,149,-66,5+3*cos(t*3.6),'#fff');
}

// Close-ups use the same cached shore as the crossing. Everything below
// follows the display clock and leaves the voyage's random sequence alone.
function nap(c,art,t,orange,hammock,routine) {
  const x = hammock ? 25 + 2.6*sin(t*1.7) : 26;
  const y = hammock ? -12 + .75*cos(t*3.4) : -7;
  if (hammock) {
    oval(c,25,-4,24,3,'#94482b55');
    for (const [u,side] of [[-4,-1],[54,1]]) {
      shape(c,[[u,-7],[u+side*4,-34]],null,wood,4);
      shape(c,[[u,-7],[u+side*4,-34]],null,'#ffbc54',1.7);
      oval(c,u+side*3.6,-31,3,2,cream,wood,.8);
    }
    curve(c,'#c33923',wood,1.6,-8,-31,[x,y+5,58,-31],[x,y+33,-8,-31]);
  } else oval(c,26,-15,21,6,'#83432a','#ffde88',1.6);
  const yawning = (t+9+routine*3)%10;
  const yawn = yawning < 1.55 ? sin(Math.PI*yawning/1.55) : 0;
  c.save();
  c.translate(x,y);
  c.scale(.63,.63);
  drawCat(c,art,{id:2,coat:orange ? 0 : 1,time:t,asleep:orange && !yawn,fat:orange,
    yawn,look:sin(t),bubble:orange ? .44+.3*cos(2.5*t) : 0});
  c.restore();
  if (!hammock) return box(c);
  curve(c,gradient(c,-24,-4,'#ffd04c','#ff7e21','#df3021'),wood,1.4,-8,-31,
    [x,y+16,58,-31],[x,y+33,-8,-31]);
  curve(c,null,cream,1.6,-7,-30,[x,y+17,57,-30]);
  curve(c,null,'#ffd56b',1.15,0,-20,[x,y+11,50,-20]);
}

function starLantern(c,t,night) {
  c.save();
  c.translate(18,-64);
  curve(c,null,wood,1.5,0,0,[16,-6,27,-20]);
  c.translate(27,-20);
  oval(c,0,0,1.6,1.6,cream,wood,.8);
  c.rotate(.14*sin(2.1*t));
  shape(c,[[0,0],[0,8]],null,wood,1.25);
  c.translate(0,16);
  const glow = sin(t*3);
  if (night) oval(c,0,0,19+glow,19+glow,'#ffed7644');
  oval(c,0,0,12+glow,12+glow,'#ffdc5377');
  const points=[];
  for (let i=0;i<10;i++) {
    const a = i*Math.PI/5, r = i%2 ? 5.3 : 10;
    points.push([sin(a)*r,-cos(a)*r]);
  }
  shape(c,points,gradient(c,-8,9,'#fffdd5','#ffec42','#ff9416'),wood,1.3);
  shine(c,0,0,4+glow,'#fff');
  c.restore();
}

function pennant(c,t) {
  shape(c,[[164,-16],[164,-75]],null,wood,3.6);
  shape(c,[[164,-16],[164,-75]],null,'#ffd572',1.4);
  const wind = 2*sin(t*3.4);
  curve(c,gradient(c,-70,-47,'#fffc8a','#ffce11','#ff8507'),wood,1.5,164,-71,
    [180,-77-wind,188,-65+wind,202,-71+wind],[196,-60+wind],[202,-50+wind],
    [189,-45+wind,180,-56-wind,164,-50]);
  curve(c,null,cream,1.5,166,-69,[180,-74-wind,187,-63+wind,198,-68+wind]);
  paw(c,178,-61-.4*wind,1.04,'#b63319');
  oval(c,164,-75,3,3,'#ffe55d',wood,1.15);
}

function driftwood(c,x,y,angle) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  curve(c,gradient(c,-4,4,'#ffe09a','#d98a43','#a94c25'),wood,1,-16,-3,
    [-7,-3],[-3,-7],[0,-6],[-2,-3],[16,-4],[16,3],[-15,4]);
  oval(c,-15,0,2.5,3.6,'#ffe7aa',wood,1);
  curve(c,null,'#98522e',1,-10,1,[-5,-1,0,2,8,0]);
  for(const u of [7,10]) shape(c,[[u,-4],[u+1,3]],null,cream,1.6);
  c.restore();
}

// The little raft is moored along the wet sand. Its shadow and ripples
// remain on the tide line while the logs float up and down together.
function raft(c,t) {
  const y=3+.8*sin(t*2.1);
  oval(c,115,7,18,3,'#0c738e88');
  curve(c,null,wood,1.25,89,-4,[93,5,104,y]);
  oval(c,89,-4,1.8,1.8,cream,wood,1.1);
  c.save();
  c.translate(115,y);
  c.rotate(.12+.028*sin(t*2));
  c.scale(.92,.68);
  for(const dy of [-6,0,6]) driftwood(c,dy*.3,dy,0);
  shape(c,[[-10,-9],[-7,9]],null,cream,2);
  c.restore();
  oval(c,116,11,8,.8,'#e4ffff');
}

function fishing(c,t,x,y) {
  const u = t%4.8;
  const tug = u < 1.3 ? sin(Math.PI*u/1.3) : 0;
  const hook = x+34-5*tug, lift = 6-22*tug;
  const tip = y-26-8*tug;
  curve(c,null,wood,2.3,x+5,y-2,[x+26,tip-6,hook,tip]);
  curve(c,null,'#ffe990',.9,x+5,y-2,[x+26,tip-6,hook,tip]);
  curve(c,null,'#506884',.9,hook,tip,[hook+3,tip*.4,hook,lift]);
  oval(c,x+34,7,5+5*tug,1.5,null,'#ccffff',1.15);
  if (tug) fish(c,hook,lift,sin(u*10)*.9+1,.86);
  else oval(c,hook,lift-1,2.4,2.8,'#ff5436',cream,1.1);
}

function homeLife(c,art,total,t,away,orange,scene,cheer) {
  const {routine,hammock,lamp,flag,night,fresh} = scene;
  if (flag) pennant(c,t);
  if (lamp) starLantern(c,t,night);
  if (scene.driftwood) raft(c,t);
  if (night) {
    if (total>=10) {
      oval(c,94,-39,15,15,'#ffe36244');
      oval(c,94,-39,7,7,'#fffc8555');
    }
    for (let i=0;i<5;i++) {
      const x=16+i*34+4*sin(t+i), y=-45+8*cos(t*1.3+i*4);
      shine(c,x,y,2+sin(t*3+i),'#ffffac');
    }
  }
  if (total>=2) nap(c,art,t,orange,hammock,routine);
  function cat(id,coat,x,y,z,pose) {
    c.save();
    c.translate(x,y);
    c.scale(z,z);
    oval(c,0,0,24,4,'#88433066');
    drawCat(c,art,{id,coat,time:t,...pose});
    c.restore();
  }
  const pilot=away ? 2 : 4;
  // The pilot greets a returning crew with the free paw. Ease back into
  // fishing or watching the rack without moving either foot.
  const greet=away ? 0 : unit(cheer);
  const wave=unit(greet*1.35);
  const step=t*1.5;
  const dock=total>=50;
  // One familiar family takes the place of the residents by the shore.
  if (scene.mother && total) {
    const { coat, guest } = scene.mother;
    const hug = scene.together ? .5 + .5 * Math.sin(t*3) : 0;
    cat(5,coat,119,-9,.69, { guest, look:scene.together ? -.8 : Math.cos(step),
      waveSide:-1, wave:scene.together ? 0 : .68 + .32*sin(t*5), lean:-.16*hug, relief:hug });
    if (scene.together) {
      cat(3,coat,89+2*hug,-7,.48, {guest, look:1, lean:.15*hug, relief:hug});
      const y = -50-4*hug;
      curve(c, '#ff5671', cream, 1.5, 95,y+5,[84,y-3,91,y-7],[94,y-8,95,y-5],
        [99,y-11,105,y-4],[105,y-2,95,y+5]);
    }
  } else if (total) {
    if (routine===2 && !dock) {
      cat(1,pilot,143,-9,.58,{look:.9-1.5*greet,lean:.08*sin(step),wave,waveSide:-1});
      fishing(c,t,143,-9);
    } else if (routine===0 && total<10) {
      // A paw reaches towards the last fish, then retreats innocently.
      const reach=unit(.5+.72*cos(step));
      const lean=reach*(1-greet);
      cat(1,pilot,122-15*reach,-9,.57,{look:-lean,wave:Math.max(wave,reach),waveSide:-1,lean:-.24*lean});
    } else {
      const hello=Math.max(wave,unit(sin(t*1.6)*2-1));
      cat(1,pilot,119,-9,.59,{look:cos(step)*(1-greet),wave:hello});
      if (total<10 && routine===1) driftwood(c,107,-17,-.12+.04*cos(step));
    }
  }
  if (total>=10 && !scene.together) {
    const x=78+6*sin(step);
    cat(3,3,x,-6,.44,{look:cos(step),speed:.7*cos(step)});
    if (routine===1) driftwood(c,x,-12,.1*cos(step));
    else if (!routine) fish(c,x+3*cos(step),-19,.2*cos(step),.82);
  }
  if (dock) {
    cat(4,1,180,-15,.49,{look:.8,lean:.07*sin(t*3)});
    fishing(c,t,180,-15);
  }
  if (fresh & 1) shine(c,51,-19,4+sin(t*6));
  if (fresh & 2) shine(c,54,-76,4+cos(t*6));
  if (fresh & 4) shine(c,127,-2,4+sin(t*6));
  if (fresh & 8) shine(c,195,-72,5+cos(t*6));
}

export function drawShore(c, art, total, time, cheer = 0, away = false, arrivalAge = Infinity, hasOrange = true, scene) {
  const n = total>=1000 ? 1000 : total>=300 ? 300 : total>=100 ? 100
    : total>=50 ? 50 : total>=10 ? 10 : total>=2 ? 2 : 0;
  c.drawImage(shore(art,n),-bank,-96,width,110);
  if (n>=10 && n<1000) {
    const light = 1 + .22*sin(time*3.3);
    oval(c,94,-39,10*light,9*light,'#ffdc403d');
    shine(c,94,-39,4*light,'#fffde3');
  }
  if (n>=100) beam(c,time);
  if (scene) homeLife(c,art,total,time,away,hasOrange,scene,cheer);
  else if (total) residents(c,art,total,time,cheer,away,arrivalAge,hasOrange);
  for (let i=0;i<13;i++) {
    const phase = time*2.7+i*5;
    oval(c,8+i*14+3*sin(phase),4+4*sin(i*12.27)+sin(phase),4+3*cos(phase),.68,'#dcffffcc');
  }
}

export function drawIsland(c, art, v, total, time, departure = 0, away = false, hasOrange = true) {
  if (departure >= 1) return;
  // Allow for the captain's hat when the jetty reaches the centre on tall phones.
  const clearance = Math.max(0, Math.min(14, (v.water - v.horizon - 175) * .34));
  const bottom = v.water - 136*v.scale - clearance;
  const z = Math.max(.62,Math.min(.98,(bottom - v.horizon + 12) / 82));
  const scale = z*(1-.29*departure);
  c.save();
  c.translate(-225*z*departure,bottom - departure*(bottom - v.horizon)*.57);
  c.scale(scale,scale);
  drawShore(c, art, total, time, 0, away, undefined, hasOrange);
  c.restore();
}
