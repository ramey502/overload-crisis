import { roundBox, text } from '../../minigame/draw.mjs';
import { badge, enamel, gradient, oval, paw, shape } from '../../src/rescue-ui.mjs';

const ink = '#693719', navy = '#103f65', cream = '#fff9df';

// Draw and hit-test both panel heights from the centre of the full viewport.
export function settingsLayout(v, hasTilt) {
  const height = hasTilt ? 238 : 179;
  const y = (v.h - height) / 2;
  return {
    x: 45, y, width: 300, height,
    close: { x: 318, y: y + 26 },
    music: { x: 282, y: y + 85 },
    effects: { x: 282, y: y + 142 },
    slide: hasTilt ? { x: 201, y: y + 199 } : null,
    tilt: hasTilt ? { x: 278, y: y + 199 } : null,
  };
}

export function settingsHit(v, hasTilt, x, y) {
  const box = settingsLayout(v, hasTilt);
  if (x < box.x || x > box.x + box.width || y < box.y || y > box.y + box.height ||
      (Math.abs(x - box.close.x) <= 23 && Math.abs(y - box.close.y) <= 23)) return 'close';
  for (const key of ['music', 'effects', 'slide', 'tilt']) {
    const row = box[key];
    if (!row || Math.abs(row.y - y) > 25) continue;
    if (key === 'music' || key === 'effects' || Math.abs(row.x - x) <= 38.5) return key;
  }
  return null;
}

const teeth = Array.from({ length: 32 }, (_, i) => {
  const angle = (i - .5) * Math.PI / 16;
  const r = i % 4 < 2 ? 11.3 : 8.2;
  return [Math.cos(angle)*r, Math.sin(angle)*r];
});

export function gearButton(c, x, y) {
  c.save();
  c.translate(x, y);
  enamel(c, -17, -17, 34, 34, 'milk', false, 17);
  shape(c, teeth, '#2974a2', '#153d5d', 1.5);
  oval(c, 0, 0, 4.1, 4.1, '#fff4cf', '#123955', 1.6);
  c.restore();
}

function toggle(c, { x, y }, on) {
  roundBox(c, x - 33, y - 15, 66, 30, 15, on
    ? gradient(c, y - 15, y + 15, '#11999c', '#22c7ac', '#0dada6')
    : '#91a4ae', on ? '#075c73' : '#5b7080', 2);
  const knob = x + (on ? 18 : -18);
  oval(c, knob, y + 1, 13, 13, '#122e4c63');
  oval(c, knob, y, 12, 12, '#fffbee', '#fffefa', 1.5);
  paw(c, knob, y, .85, on ? '#0a9f95' : '#95a7af');
  if (on) shape(c, [[x-19,y],[x-15,y+4],[x-8,y-4]], null, cream, 3.1);
  else shape(c, [[x+10,y],[x+19,y]], null, cream, 3.1);
}

function controls(c, box, tilt) {
  const y = box.slide.y, left = box.slide.x - 38.5;
  roundBox(c, left, y - 18, 154, 36, 18, navy, '#15557e', 2);
  const active = (tilt ? box.tilt : box.slide).x;
  roundBox(c, active - 37, y - 16, 74, 32, 16,
    gradient(c, y - 16, y + 16, '#fff6aa', '#ffcd4f', '#ff9e2d'), '#fff4cd', 1.5);
  for (const gravity of [false, true]) {
    const { x } = gravity ? box.tilt : box.slide;
    const color = gravity === tilt ? ink : cream;
    c.save();
    c.translate(x - 18, y);
    if (gravity) {
      c.rotate(.27);
      roundBox(c, -5, -8, 10, 16, 2.4, null, color, 1.8);
      oval(c, 0, 5, 1, 1, color);
      for (const d of [-1,1]) shape(c, [[d*8,-3],[d*8,3]], null, color, 1.5);
    } else {
      shape(c, [[-8,0],[8,0]], null, color, 2);
      for (const d of [-1,1]) shape(c, [[d*4,-4],[d*8,0],[d*4,4]], null, color, 2);
    }
    c.restore();
    text(c, gravity ? '重力' : '滑动', x + 10, y + 1, 15, color, 'center');
  }
}

function notes(c, x, y) {
  c.save();
  c.translate(x, y);
  shape(c, [[-6,7],[-6,-8],[10,-11],[10,4]], null, '#126190', 4);
  shape(c, [[-6,-5],[10,-8]], null, '#126190', 3);
  for (const d of [-1,1]) oval(c, d*8, 7 - d*1.5, 5.5, 4.5, '#28b7ce', '#126190', 2);
  c.restore();
}

export function drawSettings(c, art, run, v) {
  const box = settingsLayout(v, !!run.tilt);
  const { x, y, width, height, close, music, effects } = box;
  c.save();
  c.fillStyle = '#06274772';
  c.fillRect(0, 0, 390, v.h);
  enamel(c, x, y, width, height, 'milk', false, 27);
  roundBox(c, x + 5, y + 5, width - 10, height - 10, 22, '#fff7dc', '#ffda8a', 2);
  roundBox(c, x + 5, y + 5, width - 10, 48, 21,
    gradient(c, y, y + 52, '#3dc8e0', '#1f86c0', '#17619b'), navy, 2);
  for (const side of [-1,1]) paw(c, 195 + side*46, y + 29, .9, '#ffdd72');
  text(c, '设置', 195, y + 30, 24, cream, 'center');
  enamel(c, close.x - 16, close.y - 16, 32, 32, 'milk', false, 16);
  for (const d of [-1,1]) shape(c, [[close.x-6,close.y-6*d],[close.x+6,close.y+6*d]], null, ink, 3.3);

  notes(c, x + 32, music.y);
  badge(c, art, 'on', x + 32, effects.y, 29);
  text(c, '音乐', x + 54, music.y + 1, 19, ink);
  text(c, '音效', x + 54, effects.y + 1, 19, ink);
  toggle(c, music, run.sound.musicEnabled);
  toggle(c, effects, run.sound.effectsEnabled);
  for (const row of [effects, box.slide]) {
    if (row) shape(c, [[x+23,row.y-29],[x+width-23,row.y-29]], null, '#ebd5a7', 1.5);
  }
  if (run.tilt) {
    paw(c, x + 32, box.slide.y, 1.45, '#d97826');
    text(c, '操控', x + 54, box.slide.y + 1, 19, ink);
    controls(c, box, run.tilt.enabled);
    if (run.tiltNotice) text(c, '重力不可用，已切回滑动', 195, y + height + 30, 16, cream, 'center', 3);
  }
  c.restore();
}
