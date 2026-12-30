import { gradient, oval, shape, shine } from '../../src/rescue-ui.mjs';
import { drawCat } from './cats.mjs';
import { skiffDelivered, shareCopy, shareTimes } from './daily.mjs';
import { drawHull } from './hull.mjs';
import { drawShore } from './island.mjs';
import { medal } from './honors.mjs';
import { drawRainbow } from './rainbow.mjs';
import { drawSeaCard } from './sea.mjs';
import { passage } from './route.mjs';

// A wider crop than the game camera. Leave its full-height sea cache intact.
function harbor(c, image) {
  c.fillStyle = gradient(c, 300, 480, '#199edd', '#14cfdc', '#0478ba');
  c.fillRect(0, 0, 600, 480);
  c.drawImage(image, 0, 0, 750, 170, 0, 0, 600, 102);
  c.drawImage(image, 0, 170, 680, 180, 0, 102, 600, 28);
  c.drawImage(image, 0, 350, 586, 450, 0, 130, 600, 207);
  c.fillStyle = gradient(c, 313, 337, 'rgba(33,181,224,0)', '#1ab5db');
  c.fillRect(0, 313, 600, 24);
  c.globalAlpha = 0.3;
  c.drawImage(image, 0, 769, 582, 32, 0, 337, 600, 54);
  c.globalAlpha = 1;
  oval(c, 343, 391, 216, 16, 'rgba(5,69,112,.28)');
}

function passenger(c, art, id, x, y, coat, scale, tilt, pose = {}) {
  const fat = id === 0;
  if (y > -30) oval(c, x, y, scale * 21, 3, 'rgba(73,24,21,.55)');
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(scale, scale);
  drawCat(c, art, { id, coat, fat, time: 1, look: -.86, speed: pose.scared ? 0 : -.55, ...pose });
  c.restore();
}

function voyage(c, art, { count, sleepingOrange }) {
  c.save();
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(600, 0);
  for (let x = 600; x >= 0; x -= 5) c.lineTo(x, 389 + Math.sin(x * .094) * 3);
  c.clip();
  c.translate(288, 309);
  c.rotate(.217);
  c.scale(1.57, 1.57);
  drawHull(c, art, 0);
  // Stagger the rear feet so each face is visible even at chat-thumbnail size.
  if (count >= 8) passenger(c, art, 7, -33, -42, 3, .88, -.16);
  if (count >= 7) passenger(c, art, 6, 39, -49, 1, 1.01, -.03, { scared:true });
  if (count >= 6) passenger(c, art, 5, 92, -49, 0, .91, .1);
  passenger(c, art, 1, -101, -9, 1, .99, -.21);
  passenger(c, art, 2, -52, -6, 4, .93, -.07, { scared:true });
  passenger(c, art, 3, 120, -12, 2, 1, .09, { scared:true });
  passenger(c, art, 4, 69, -8, 3, .98, .02);
  passenger(c, art, 0, 3, -6, 0, 1.21, -.05, { asleep:sleepingOrange });
  oval(c, -142, 0, 16, 14, 'rgba(255,50,26,.33)');
  oval(c, -142, 0, 9, 9, '#ff142f', '#fff8e5', 2);
  oval(c, -144, -2, 3.8, 3.4, '#fffcca');
  c.restore();

  for (const [x, z] of [[188, -.63], [505, 1]]) {
    c.save();
    c.translate(x, 388);
    c.scale(z, Math.abs(z));
    for (let i = 0; i < 10; i++) {
      const a = Math.sin(i * 2.3);
      oval(c, i * 14 - 65, a * 5, 21, 9 + a * 4, '#9af8ff');
      oval(c, i * 14 - 65, a * 6 - 5, 14, 8 - a * 4, '#f0ffff');
    }
    for (let i = 0; i < 7; i++) {
      const a = Math.abs(Math.cos(i * 5.07));
      oval(c, i * 10 + 18, -17 - a * 32, 2 + a * 2, 3 + a * 3, '#ecffff');
    }
    c.restore();
  }
  for (const x of [0, 20]) {
    const y = 191 + x;
    shape(c, [[509 + x * .6, y + 25], [515 + x, y - 7], [530 + x, y + 1]],
      '#ffec4b', '#863516', 3);
  }
}

const font = size => '900 ' + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';

function lettering(c, value, x, y, size, gold, edge) {
  c.font = font(size);
  c.lineWidth = size * .16;
  c.strokeStyle = edge;
  c.strokeText(value, x, y + 4);
  c.strokeText(value, x, y);
  c.fillStyle = gradient(c, y - size * .35, y + size * .38,
    ...(gold ? ['#fffdbc', '#ffdf35', '#ff9511'] : ['#fff', '#fffcec', '#ffe5ac']));
  c.fillText(value, x, y);
}

function headline(c, [lead, digits, unit], y) {
  c.save();
  c.font = font(65);
  const left = c.measureText(lead).width, right = c.measureText(unit).width;
  c.font = font(110);
  const span = c.measureText(digits).width;
  const gap = 15;
  const fit = Math.min(1, 508 / (left + right + span + 2 * gap));
  c.translate(300, y);
  c.scale(fit, fit);
  lettering(c, lead, -gap - (span + right) / 2, 4, 65, false, '#6e2a1a');
  lettering(c, digits, (left - right) / 2, 0, 110, true, '#6e2a1a');
  lettering(c, unit, gap + (span + left) / 2, 4, 65, false, '#6e2a1a');
  c.restore();
}

function scoreLine(c, score, y) {
  headline(c, shareCopy(score).headline, y);
  if (score.clears) {
    for (const x of [52,548]) medal(c, x, y, 23);
  }
}

// The island invitation is a vignette, never a replay or a made-up score.
// Use the same beach as the visitor sees and freeze a leap off its edge.
function crowdedBoat(c, art) {
  c.save();
  c.beginPath();
  c.rect(0, 0, 600, 426);
  c.clip();
  c.translate(282, 348);
  c.rotate(.305);
  c.scale(1.64, 1.64);
  drawHull(c, art, 0);
  // Stagger the back row and turn the two nearest faces towards the jump.
  passenger(c, art, 7, -49, -48, 1, .93, -.21, { look:1, scared:true });
  passenger(c, art, 6, 7, -44, 4, .96, -.29, { look:1, surprise:.65 });
  passenger(c, art, 5, 67, -47, 2, .95, -.22, { relief:.9 });
  passenger(c, art, 1, -115, -9, 2, 1.08, -.12, { look:1, scared:true, brace:.85, waveSide:-1 });
  passenger(c, art, 2, -60, -7, 3, 1.04, -.18, { look:1, surprise:1 });
  passenger(c, art, 3, -4, -7, 1, 1.06, -.4, { look:.65, scared:true });
  passenger(c, art, 4, 51, -7, 4, 1.04, -.09, { scared:true });
  passenger(c, art, 8, 109, -10, 0, 1.27, -.03, { asleep:true });
  c.restore();
  c.save();
  c.translate(-29, 9);
  wake(c);
  c.restore();
  // A fan of foam at the rail that's going under.
  for (let i=0; i<7; i++) {
    const x = 500 + 13*i, y = 423 + 7*Math.sin(i*1.7);
    oval(c,x,y,17,10,'#79e9ff');
    oval(c,x,y-6,14,6,'#fff');
    oval(c,x+1,y-23-15*Math.cos(i*2.3),3,5,'#fff');
  }
  shape(c,[[70,197],[32,174],[45,161]],'#ffe140','#76301e',4);
  shape(c,[[81,185],[59,147],[79,142]],'#ffe140','#76301e',4);
}

function oneMore(c, art, caption) {
  // The strokes follow the arc from the sand, behind the leaping cat.
  for (const [x,y,tx,ty,w] of [[327,80,428,176,8],[347,107,416,179,5],[357,136,403,185,3]]) {
    c.beginPath();
    c.moveTo(x,y);
    c.quadraticCurveTo(x+(tx-x)*.68,y+9,tx,ty);
    c.quadraticCurveTo(x+(tx-x)*.56-w,y+16,x,y+w);
    c.closePath();
    c.strokeStyle = '#116caf66';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#fffde9';
    c.fill();
  }
  shine(c,366,61,12,'#fff589');
  shine(c,387,76,6);
  c.save();
  c.translate(323,158);
  c.rotate(-.42);
  c.scale(1.88,1.88);
  drawCat(c, art, { id:9, coat:0, time:1, look:-1, jump:1, flight:-.26, wave:1, waveSide:-1 });
  c.restore();
  // A short speech bubble stays legible at chat thumbnail size.
  c.save();
  c.translate(119,70);
  c.rotate(-.08);
  c.font = font(40);
  const half = Math.min(101, c.measureText(caption).width / 2 + 18);
  c.beginPath();
  c.moveTo(half-35, 38);
  c.quadraticCurveTo(half, 38, half, 0);
  c.quadraticCurveTo(half, -38, half-35, -38);
  c.lineTo(35-half, -38);
  c.quadraticCurveTo(-half, -38, -half, 0);
  c.quadraticCurveTo(-half, 38, 35-half, 38);
  c.lineTo(19, 38);
  c.quadraticCurveTo(33, 58, 64, 61);
  c.quadraticCurveTo(49, 48, 47, 38);
  c.closePath();
  c.fillStyle = '#fff9df';
  c.strokeStyle = '#642c1a';
  c.lineWidth = 6;
  c.fill();
  c.stroke();
  c.fillStyle = '#632415';
  c.fillText(caption, 6, 1, 166);
  c.restore();
}

function wake(c) {
  oval(c,350,420,217,9,'#00396d59');
  for (let i = 0; i < 9; i++) {
    const x = 169 + 18*i, y = 416 + 3*Math.sin(i*1.6);
    oval(c,x,y,18,5,'#6ce6ff');
    oval(c,x,y-3,12,3,'#e6ffff');
  }
  for (let i = 0; i < 13; i++) {
    const x = 319 + 20*i, y = 418 + 5*Math.sin(i*2);
    oval(c,x,y,21,11,'#9af8ff');
    oval(c,x,y-6,16,7,'#fff');
    if (i%2) oval(c,x+5,y-19-13*Math.cos(i),3,5,'#eafbff');
  }
}

// Cats pulled out of the water never occupied a spot on this deck.
const aboard = score => score.handoff?.count ?? score.count - (skiffDelivered(score) || 0);

// A rescue needs a visible boat in trouble. Keep it below the beach so it
// never hides the owner's cats or the souvenirs earned on earlier voyages.
function stranded(c, art, score) {
  const count = aboard(score);
  if (count < 1) return;
  c.save();
  c.beginPath();
  c.rect(0, 0, 600, 417);
  c.clip();
  c.translate(336, 351);
  c.rotate(.265);
  c.scale(1.43, 1.43);
  drawHull(c, art, 0);
  const asleep = score.handoff?.sleeping ?? score.sleepingOrange;
  const onDeck = !score.isle?.learned && count >= 3;
  // Stage the passengers along the low rail, keeping their faces readable
  // when WeChat shrinks the picture to the width of a chat bubble.
  const n = Math.min(4, count);
  for (let i = 0; i < n; i++) {
    const orange = (onDeck || asleep) && i === n-1;
    passenger(c, art, orange && onDeck ? 0 : i+1, 101 - 72*(n-1-i), -8,
      orange ? 0 : [2, 3, 1, 4][i], 1.24, -.07, { scared:!orange, asleep:orange && asleep });
  }
  c.restore();
  wake(c);
  shape(c,[[511,286],[529,239],[547,251]],'#ffe459','#863516',5);
  shape(c,[[525,295],[568,266],[575,283]],'#ffe459','#863516',5);
}

// The same beach is visible on the menu card and on the receiving phone.
// Only a finished voyage may put a score or rescue timer on the card.
export function drawIslandCard(c, art, isle, caption, score) {
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const { total, learned, scene } = isle;
  const wide = total >= 50 || scene.flag;
  const rescue = !!score && !!shareTimes(score).left;
  const menu = !score;
  const port = rescue && score.handoff?.side < 0;
  // Frame the beach opposite the bow. A result without a rescue gets
  // the whole beach, with no extra passenger or countdown.
  const [x, y, scale, crop] = menu ? [451, 227, wide ? 1.21 : 1.34, 224]
    : rescue ? [port ? 424 : 176, 250, wide ? 1.38 : 1.62, 145]
    : [300, 387, wide ? 2.42 : 2.83, 0];
  const seconds = score ? score.sailed ?? score.tenths / 10 : scene.night ? 27 : 0;
  c.save();
  if (crop) {
    c.translate(0,-crop);
    c.scale(1,1 + crop/480);
  }
  drawSeaCard(c, art, seconds, score?.rainbow);
  if (score?.rainbow) {
    c.scale(600 / 390, 1);
    drawRainbow(c, art, 326, 1, Infinity);
  }
  c.restore();
  c.save();
  c.translate(x - scale * (wide ? 98 : 80), y);
  c.scale(scale, scale);
  drawShore(c, art, total, .62, 0, false, undefined, learned, scene);
  c.restore();
  if (rescue) {
    c.save();
    if (port) {
      c.translate(600, 0);
      c.scale(-1, 1);
    }
    stranded(c, art, score);
    c.restore();
  }
  if (score) scoreLine(c, score, rescue ? 67 : 88);
  else {
    crowdedBoat(c, art);
    oneMore(c, art, caption);
  }
  c.restore();
}

export function drawPostcard(c, art, score) {
  if (score.isle) return drawIslandCard(c, art, score.isle, null, score);
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const seconds = score.sailed ?? score.tenths / 10;
  if (passage(seconds).area.id === 'harbor') harbor(c, art.harbor);
  else drawSeaCard(c, art, seconds, score.rainbow);
  if (score.rainbow) {
    c.save();
    c.scale(600 / 390, 1);
    drawRainbow(c, art, 326, 1, Infinity);
    c.restore();
  }
  c.save();
  if (score.handoff?.side < 0) {
    c.translate(600, 0);
    c.scale(-1, 1);
  }
  const count = aboard(score);
  if (count > 0 && count < 5) stranded(c, art, score);
  else {
    c.translate(0, 29);
    voyage(c, art, { count, sleepingOrange: score.handoff?.sleeping ?? score.sleepingOrange });
  }
  c.restore();
  scoreLine(c, score, 85);
  for (const x of [57,543]) shine(c,x,149,11);
  c.restore();
}
