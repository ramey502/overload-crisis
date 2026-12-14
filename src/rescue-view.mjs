import { roundBox, text, contain } from '../minigame/draw.mjs';
import { RESCUES } from './rescue-levels.mjs';
import { VEHICLES } from './routes.mjs';
import {
  kitten,
  cargo,
  rescueDeck,
  rescuePiece,
  spotlight,
  trajectory,
  burst,
} from './rescue-art.mjs';
import {
  ink,
  cream,
  oval,
  gradient,
  shape,
  control,
  star,
  shine,
  ribbon,
  badge,
  enamel,
  lock,
} from './rescue-ui.mjs';

const names = {
  box: '纸箱',
  cat: '小橘',
  fish: '鱼箱',
  pair: '红绳箱',
  left: '左弹力箱',
  right: '右弹力箱',
  pin: '固定支架',
  bar: '钢板',
  wheel: '滚筒',
};
const clamp = (v) => Math.max(0, Math.min(1, v));

export function playLayout(level, top, bottom, vehicle = VEHICLES[0]) {
  const compact = bottom - top < 655;
  const titleY = top + (compact ? 72 : 85);
  const matY = bottom - 111;
  const maxTop = titleY + (compact ? 77 : 97);
  const cab = vehicle.id === 'tricycle';
  const z = Math.min(cab ? 1.01 : 1.18, (matY - maxTop - 15) / (level.cat[1] + 150));
  const deckY =
    matY - 70 * z - 13 - Math.max(0, matY - 70 * z - 13 - maxTop - z * (level.cat[1] + 78)) * 0.36;
  return { titleY, matY, deckY, z, compact, origin: 180 - (cab ? 43 * z : 0) };
}

function map(c, art, run, top, bottom, hit, side) {
  const { book } = run,
    perfect = book.total === RESCUES.length * 3,
    full = book.progress.every((n) => n > 0);
  const h = Math.min(634, bottom - top - 25),
    y = (top + bottom - h) / 2;
  c.fillStyle = '#11284490';
  c.fillRect(-side - 500, -500, 1360 + side * 2, bottom + 1000);
  enamel(c, 17, y + 14, 326, h - 16, 'milk', false, 23);
  const sy = y + 79,
    sh = h - 155;
  roundBox(c, 26, sy, 308, sh, 16, '#1bbbc2');
  c.save();
  c.clip();
  c.drawImage(art.route, 26, sy, 308, sh);
  c.restore();
  roundBox(c, 26, sy, 308, sh, 16, null, '#9f511f', 2.2);
  ribbon(c, art, '小橘别翻车', y + 17, 205);
  const msg = perfect
    ? '全关三星，小橘到家啦！'
    : full
      ? '已到家，再试试三星吧'
      : '保住鱼箱，少走几步';
  text(c, msg, 41, y + 58, 14, ink);
  star(c, art, 230, y + 57, 11);
  text(c, book.total + ' / ' + RESCUES.length * 3, 305, y + 58, 15, ink, 'right');
  const row = (sh - 90) / 4;
  const nodes = RESCUES.map((_, i) => {
    const k = Math.floor(i / 3),
      j = k % 2 ? 2 - (i % 3) : i % 3;
    return [90 + j * 90 + Math.sin(k * 2.8) * 9, sy + 44 + row * k + (j === 1 ? -6 : 3)];
  });
  for (let i = 1; i < nodes.length; i++) {
    const [x, y] = nodes[i - 1],
      [u, v] = nodes[i];
    for (let s = 1; s < 10; s++) {
      const a = s / 10,
        bend = Math.sin(Math.PI * a) * 11;
      oval(
        c,
        x + (u - x) * a + ((v - y) * bend) / 87,
        y + (v - y) * a - ((u - x) * bend) / 87,
        2.9,
        2.9,
        i <= book.unlocked ? '#fff4b5' : '#cdffff',
        '#256675',
        1,
      );
    }
  }
  nodes.forEach(([x, cy], i) => {
    const open = i <= book.unlocked,
      active = i === run.index;
    const label = '第' + (i + 1) + '关 ' + RESCUES[i].name;
    const stars = book.progress[i],
      r = active ? 24 : 21;
    if (active) oval(c, x, cy, 30, 30, '#fff5a495', '#fffbbe', 2.5);
    enamel(
      c,
      x - r,
      cy - r,
      2 * r,
      2 * r,
      active ? 'coral' : !open ? 'stone' : stars ? 'gold' : 'sea',
      run.pressed === label,
      r,
    );
    const yy = cy + (run.pressed === label ? 3 : 0);
    if (open) {
      text(
        c,
        i + 1,
        x,
        yy,
        21,
        active || !stars ? cream : ink,
        'center',
        active || !stars ? 2.5 : 0,
      );
      for (let j = 0; j < 3; j++)
        star(
          c,
          art,
          x + (j - 1) * 15,
          yy + 21 - (j === 1 ? 3 : 0),
          j === 1 ? 9 : 8,
          stars > j,
          (j - 1) * 0.15,
        );
      hit(label, x - 30, cy - 27, 60, 58, () => run.start(i));
    } else lock(c, x, yy);
  });
  control(c, art, run, hit, '继续', 'next', 96, y + h - 62, 168, 46, run.select, 'gold');
}

function weather(c, t, top, bottom, chapter) {
  const night = chapter === 2;
  const h = bottom - top;
  for (let i = 0; i < 19; i++) {
    const phase = t * (0.8 + (i % 4) * 0.2) + i * 2.1;
    const x = (i * 113 + 13 * Math.sin(phase * 0.6) + 20) % 360;
    const y = top + h * (0.18 + ((i * 31) % 60) * 0.01) + 11 * Math.cos(phase * 0.47);
    const v = Math.pow(Math.max(0, Math.sin(phase)), 4);
    if (night && v > 0.05) oval(c, x, y, 4, 4, '#ffb23221');
    shine(c, x, y, v * (night ? 3.7 : 2.6), night ? '#ffd975' : '#fff7cb');
  }
  if (night) return;
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate(
      410 - ((t * 10 + 67) % 505) + i * 17,
      top + h * 0.32 + Math.sin(t * 0.54 + i) * 8 - i * 4,
    );
    c.scale(0.8 - i * 0.12, 0.8 - i * 0.12);
    c.strokeStyle = '#ffffffde';
    c.lineWidth = 2.3;
    const dy = Math.sin(t * 3.65 + i) * 4;
    c.beginPath();
    c.moveTo(-8, dy);
    c.quadraticCurveTo(-3, -3, 0, 2);
    c.quadraticCurveTo(3, -3, 8, dy);
    c.stroke();
    c.restore();
  }
}
function confetti(c, t, deckY) {
  if (t > 1.85) return;
  c.save();
  c.globalAlpha = clamp(2.1 * (1.85 - t));
  for (let i = 0; i < 66; i++) {
    const k = t - (i % 4) * 0.036;
    if (k < 0) continue;
    c.save();
    const dir = i % 2 ? -1 : 1;
    c.translate(
      180 + dir * (-144 + (25 + ((i * 137) % 208)) * k),
      deckY - 24 - (215 + ((i * 61) % 400)) * k + 365 * k * k,
    );
    c.rotate(i + k * 7);
    const color = ['#ff4970', '#ffee79', '#6fffe6', '#ffad37', '#96f163', '#fffef0'][i % 6];
    if (i % 5 === 0) shine(c, 0, 0, 9, color);
    else roundBox(c, -3, -5, 3 + 3 * Math.cos(k * 6 + i), 9, 1, color);
    c.restore();
  }
  c.restore();
}
function callout(c, s, y, pointAt, marked) {
  const w = Math.min(328, 33 + s.length * 14.5),
    x = 180 - w / 2;
  const edge = marked ? '#672723' : '#713922';
  const fill = marked ? '#ffeb9c' : '#fffae5';
  const tip = Math.max(x + 27, Math.min(x + w - 27, pointAt));
  roundBox(c, x, y - 14, w, 34, 17, '#3c25434d');
  roundBox(c, x, y - 17, w, 34, 17, fill, edge, 1.9);
  shape(
    c,
    [
      [tip - 7, y + 16],
      [tip, y + 24],
      [tip + 7, y + 16],
    ],
    fill,
  );
  shape(
    c,
    [
      [tip - 7, y + 17],
      [tip, y + 24],
      [tip + 7, y + 17],
    ],
    null,
    edge,
    1.9,
  );
  text(c, s, 180, y, 14.5, ink, 'center', false, w - 17);
}
function playfield(c, art, run, layout, hit) {
  const { z, deckY, origin } = layout,
    g = run.game,
    t = run.time;
  const won = g.mode === 'won';
  const cat = g.cat.body;
  c.save();
  c.translate(origin, deckY);
  c.scale(z, z);
  rescueDeck(c, g.level.mat, t, won, run.vehicle ?? VEHICLES[0]);
  if (g.mode === 'moving') {
    for (const p of run.trail) {
      const k = 1 - p.age / 0.18;
      oval(c, p.x, p.y, 13 * k, 13 * k, '#fff5a948');
      shine(c, p.x + 15, p.y, 4 * k);
    }
    for (const i of [-1, 1]) {
      const k = run.impact;
      if (k > 0.02)
        oval(
          c,
          cat.position.x + i * (35 + (1 - k) * 19),
          cat.position.y + 25,
          13 * k,
          7 * k,
          '#fff3c6bb',
        );
    }
  }
  const selected = (p) => run.target === p || (p.kind === 'pair' && run.target?.kind === 'pair');
  const happy = won || run.purr > 0 || run.pressed === '小橘 ' + g.cat.id;
  const worried =
    !g.canTap && (g.mode !== 'moving' || Math.abs(cat.angle) > 0.3 || cat.speed > 1.8);
  const sleepy = g.canTap && !run.pressed && t - run.activeAt > 9 && (t - run.activeAt) % 7 > 4.4;
  const mood = happy ? 'won' : worried ? 'scared' : sleepy ? 'nap' : 'idle';
  for (const p of g.pieces) {
    if (p.kind === 'cat' && g.mode === 'fell') continue;
    rescuePiece(c, art, p, t, mood, run.preview && selected(p));
    if (g.canTap) {
      const { position, angle } = p.body,
        w = p.w * z,
        h = p.h * z;
      const ears = p.kind === 'cat' ? 14 * z : 0;
      hit(
        names[p.kind] + ' ' + p.id,
        origin + position.x * z - w / 2,
        deckY + position.y * z - h / 2 - ears,
        w,
        h + ears,
        () => run.choose(p),
        angle,
      );
    }
  }
  for (const p of g.pieces) {
    if (selected(p)) spotlight(c, p, t, true);
    else if (!run.target && run.mark === p.id) spotlight(c, p, t, false);
  }
  if (run.preview) trajectory(c, run);
  for (const b of run.bursts) burst(c, b);
  if (run.purr > 0 || won) {
    const age = won ? run.endTime : 1 - run.purr;
    for (let i = 0; i < 3; i++) {
      const u = age - i * 0.17;
      if (u < 0 || u > 1) continue;
      c.save();
      c.globalAlpha = clamp((1 - u) * 4);
      text(
        c,
        '♥',
        cat.position.x + (i % 2 ? 1 : -1) * (33 + 6 * u),
        cat.position.y - 31 - u * 40,
        19 - i * 2,
        '#ff5549',
        'center',
        2.3,
      );
      c.restore();
    }
  }
  c.restore();
}
function results(c, art, run, top, layout, hit) {
  const g = run.game,
    won = g.mode === 'won',
    l = g.level,
    t = run.endTime;
  const titles = {
    won:
      run.index === RESCUES.length - 1
        ? '小橘到家啦！'
        : g.stars === 3
          ? '完美着陆！'
          : '小橘到站啦',
    missed: '差一点点！',
    fell: '小橘跳走了',
    turned: '箱子翻倒了',
    stuck: '卡住啦',
  };
  const hints = {
    missed:
      g.cat.body.position.x > l.mat[0] ? '落在了右边，下次往左一点' : '落在了左边，下次往右一点',
    fell: '换个顺序，让小橘留在车上',
    turned: '让猫箱正着落在绿垫上',
    stuck: '撤回一步，给小橘留一条路',
  };
  const line = won
    ? !run.book.saved
      ? '成绩暂存本次游戏'
      : g.stars === 3
        ? g.moves + ' 步到站，小鱼也保住了！'
        : !g.fish
          ? '留住蓝色鱼箱，还能多一星'
          : '再少用 ' + (g.moves - l.par) + ' 步就满星啦'
    : hints[g.mode];
  const cy = top + Math.min(209, Math.max(131, (layout.deckY - top) * 0.364));
  c.save();
  c.translate(180, cy);
  const zoom = 1 - 0.085 * Math.cos(14 * t) * Math.exp(-t * 8);
  c.scale(zoom, zoom);
  c.translate(-180, 0);
  for (let i = 0; i < 14 && won; i++) {
    c.save();
    c.translate(180, 0);
    c.rotate((i * Math.PI) / 7 + t * 0.14);
    shape(
      c,
      [
        [-4, 0],
        [-19, 155],
        [19, 155],
        [4, 0],
      ],
      gradient(c, 0, 155, '#fff49388', '#fff8cc00'),
    );
    c.restore();
  }
  enamel(c, 49, -54, 262, won ? 157 : 142, 'milk', false, 23);
  ribbon(c, art, titles[g.mode], -51, 210, won ? 'coral' : 'sea');
  if (won) {
    for (let i = 0; i < 3; i++) {
      const earned = [true, g.fish, g.moves <= l.par][i];
      const age = clamp((t - 0.115 - i * 0.13) / 0.23),
        filled = earned && age > 0;
      const r = (i === 1 ? 32 : 25) * (filled ? 1 + 0.13 * Math.sin(age * Math.PI) : 1);
      const x = 180 + 75 * (i - 1),
        y = i === 1 ? 10 : 13;
      star(c, art, x, y, r, filled, (i - 1) * 0.18);
      if (filled) shine(c, x - 9, y - 17, Math.sin(age * Math.PI) * 11);
      text(c, ['着陆', '鱼箱', l.par + ' 步内'][i], x, 55, 13, earned ? ink : '#a13523', 'center');
    }
  } else {
    c.save();
    c.translate(180, 20);
    c.scale(0.85, 0.85);
    kitten(c, art, 'scared');
    c.restore();
  }
  if (run.unlockedCar && won && run.book.saved) {
    const label = '查看新车 · ' + run.unlockedCar.name;
    const down = run.pressed === label;
    enamel(c, 70, 66, 220, 28, 'gold', down, 14);
    text(
      c,
      '解锁' + run.unlockedCar.name + '，去看看 ›',
      180,
      80 + (down ? 3 : 0),
      14,
      ink,
      'center',
      false,
      205,
    );
    hit(label, 70, cy + 61, 220, 41, run.garage);
  } else text(c, line, 180, won ? 82 : 65, 14, won ? '#176141' : ink, 'center', false, 240);
  c.restore();
}
function footer(c, art, run, matY, hit, exit) {
  const g = run.game,
    won = g.mode === 'won',
    lost = !g.canTap && g.mode !== 'moving' && !won;
  const par = g.level.par,
    y = matY + 45;
  roundBox(c, 35, matY + 1, 290, 34, 17, '#48212973');
  roundBox(
    c,
    35,
    matY - 2,
    290,
    34,
    17,
    gradient(c, matY, matY + 33, '#fffee9', '#ffe2a9'),
    ink,
    1.9,
  );
  roundBox(c, 37, matY, 286, 30, 15, null, '#fffad8', 1.5);
  cargo(c, art, 'fish', 44, matY + 3, 31, 24);
  const green = '#146344',
    red = '#b43622';
  text(c, g.fish ? '鱼箱完好' : '鱼箱丢了', 78, matY + 15, 13, g.fish ? green : red);
  roundBox(c, 141, matY + 6, 1.4, 18, 0.7, '#bd815c');
  badge(c, art, 'paw', 161, matY + 15, 21);
  text(c, '已用 ' + g.moves + ' 步', 177, matY + 15, 13, ink);
  text(c, '目标 ' + par + ' 步', 310, matY + 15, 13, g.moves <= par ? green : red, 'right');
  control(c, art, run, hit, '大厅', 'home', 22, y, 52, 49, exit, 'milk', false);
  control(
    c,
    art,
    run,
    hit,
    '重来',
    'retry',
    286,
    y,
    52,
    49,
    () => run.start(run.index),
    'milk',
    false,
  );
  if (won) {
    const last = run.index === RESCUES.length - 1;
    control(
      c,
      art,
      run,
      hit,
      last ? '查看成绩' : '下一关',
      'next',
      91,
      y - 2,
      178,
      52,
      last ? run.select : () => run.start(run.index + 1),
      'gold',
    );
  } else if (g.moves)
    control(
      c,
      art,
      run,
      hit,
      lost ? '撤回这步' : '上一步',
      'undo',
      91,
      y - 2,
      178,
      52,
      run.undo,
      lost ? 'gold' : 'sea',
    );
  else control(c, art, run, hit, '小提示', 'hint', 91, y - 2, 178, 52, run.hint, 'gold');
}
export function drawRescue(c, art, run, { top, bottom, hit, exit, side = 0 }) {
  c.lineJoin = c.lineCap = 'round';
  if (run.map) return map(c, art, run, top, bottom, hit, side);
  const g = run.game,
    won = g.mode === 'won',
    done = !g.canTap && g.mode !== 'moving';
  const inset = Math.min(375, Math.max(0, side - 12));
  const layout = playLayout(g.level, side >= 140 ? top - 48 : top, bottom, run.vehicle);
  const { titleY, matY, deckY, z, compact } = layout;
  weather(c, run.time, top, bottom, Math.floor(run.index / 5));
  contain(c, art.logo, { x: 10 - inset, y: top + 1, width: inset > 48 ? 153 : 119, height: 46 });
  const x = 136 + inset,
    down = run.pressed === '换车';
  enamel(c, x, top + 1, 55, 40, run.unlockedCar ? 'gold' : 'milk', down, 17);
  text(c, '换车', x + 27.5, top + 21 + (down ? 3 : 0), 15, ink, 'center');
  hit('换车', x, top + 1, 55, 44, run.garage);
  control(c, art, run, hit, '选关', 'map', 201 + inset, top + 1, 84, 40, run.select);
  control(
    c,
    art,
    run,
    hit,
    run.sound ? '声音开' : '声音关',
    run.sound ? 'on' : 'off',
    298 + inset,
    top + 1,
    44,
    40,
    () => run.mute(),
    'milk',
    false,
  );
  if (!done) {
    ribbon(
      c,
      art,
      '第 ' + (run.index + 1) + ' 关  ·  ' + g.level.name,
      titleY,
      run.index > 8 ? 247 : 228,
    );
    const tip = !g.fish
      ? '鱼箱丢了，撤回就能救它'
      : g.moves === 1 && run.index === 0
        ? '留住蓝色鱼箱，能多得一星'
        : g.level.tip;
    const message = run.preview ? '松手拆箱，滑开取消' : run.message || tip;
    const bubbleY = titleY + (compact ? 47 : 54);
    callout(
      c,
      message,
      bubbleY,
      layout.origin + g.level.cat[0] * z,
      !!run.message || !!run.preview,
    );
  }
  playfield(c, art, run, layout, hit);
  if (won) confetti(c, run.endTime, deckY);
  if (done) results(c, art, run, top, layout, hit);
  if (g.canTap && !g.moves && !run.message && !run.pressed && run.index < 3) {
    text(
      c,
      '按住预看走势，滑开取消',
      180,
      (deckY + 55 * z + matY) / 2,
      13,
      '#fffde9',
      'center',
      3.1,
    );
  }
  footer(c, art, run, matY, hit, exit);
}
