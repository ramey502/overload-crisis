import { roundBox, text } from '../minigame/draw.mjs';
import { drawParcel, drawVehicle, vehiclePreview, vehicleFloor } from './art.mjs';
import { DECK_Y, parcelPose } from './physics.mjs';
import { kitten, cargo } from './rescue-art.mjs';
import {
  enamel,
  star,
  oval,
  gradient,
  shape,
  shine,
  control,
  ribbon,
  lock,
  ink,
  cream,
} from './rescue-ui.mjs';
import { tiltPose } from './load-balance.mjs';

const shortNames = {
  trolley: '经典推车',
  flatbed: '宽板车',
  tricycle: '小三轮',
  shortbed: '长货台',
};
const themes = {
  trolley: '浪花号 · 两边配平，过弯更稳',
  flatbed: '珍珠号 · 宽平车板，两边都能叠',
  tricycle: '海邮号 · 高护栏挡住滚动的河豚',
  shortbed: '寻宝号 · 加长货台，隔开两组货',
};

function shadow(c, x, y, w) {
  for (let i = 0; i < 5; i++)
    oval(c, x, y, w * (0.51 - i * 0.048), w * (0.046 - i * 0.007), '#5322181c');
}

export function showVehicle(c, art, vehicle, appearance, x, y, zoom, time) {
  const v = vehiclePreview(vehicle);
  c.save();
  c.translate(x, y);
  c.scale(zoom, zoom);
  shadow(c, 0, 0, v.width);
  c.translate(-v.center, -DECK_Y - vehicleFloor(vehicle));
  drawVehicle(c, vehicle, appearance);
  // Sun glints travel across the brass deck lip, with a pause between passes.
  const phase = (time % 4.8) / 1.5;
  if (phase < 1) {
    const x = 180 + (phase - .5) * (vehicle.deckWidth - 20);
    const pulse = Math.sin(Math.PI * phase);
    shine(c, x, DECK_Y + 3, 7 * pulse);
    shine(c, x - 9, DECK_Y + 4, 2.8 * pulse, '#ffedab');
  }
  const flat = vehicle.id === 'flatbed',
    shelf = vehicle.id === 'shortbed';
  const catX = shelf ? 150 : 147;
  if (!flat) drawParcel(c, { id: 'flat', width: 72, height: 30 }, catX, 399);
  cargo(c, art, 'fish', flat ? 190 : shelf ? 236 : 185, 364, 62, 50);
  c.save();
  c.translate(catX, flat ? 383 : 353);
  c.translate(0, 31);
  c.scale(1, 1 + Math.sin(time * 3) * 0.015);
  c.translate(0, -31);
  kitten(c, art, 'idle', time);
  c.restore();
  const flash = Math.sin(time * 3);
  shine(c, catX + 42, flat ? 339 : 315, 7 + flash * 2);
  shine(c, catX + 49, flat ? 348 : 324, 3.5 - flash);
  c.restore();
}

// The same vehicle anchors are used for the carousel, garage and in-game deck.
function card(c, item, x, y, garage, hit, inventory, index) {
  const { vehicle: v, owned } = item;
  const selected = v === garage.vehicle;
  const down = garage.pressed === v.name;
  const dy = y + (down ? 3 : 0) + (selected ? -5 : 0);
  enamel(c, x, dy - (down ? 3 : 0), 76, 76, selected ? 'gold' : 'milk', down, 14);
  const view = vehiclePreview(v);
  const zoom = Math.min(68 / view.width, 39 / view.height);
  c.save();
  c.translate(x + 38, dy + 46);
  c.scale(zoom, zoom);
  c.translate(-view.center, -DECK_Y - vehicleFloor(v));
  drawVehicle(c, v, inventory.equipped(v.id));
  c.restore();
  text(c, shortNames[v.id], x + 38, dy + 61, 13, ink, 'center');
  if (!owned) {
    oval(c, x + 65, dy + 10, 11, 11, '#ffebc0', '#94512a');
    c.save();
    c.translate(x + 65, dy + 10);
    c.scale(0.73, 0.73);
    lock(c, 0, 0);
    c.restore();
  } else if (garage.active === v.id) {
    oval(c, x + 65, dy + 10, 11, 11, '#23b091', '#174842', 1.8);
    shape(
      c,
      [
        [x + 60, dy + 10],
        [x + 64, dy + 14],
        [x + 70, dy + 6],
      ],
      null,
      '#fffbea',
      2.7,
    );
  }
  if (item.trial > 0) {
    oval(c, x + 11, dy + 10, 11, 11, '#89401d', '#ffcb46', 1.5);
    text(c, item.trial + '/3', x + 11, dy + 10, 10, '#fff6c9', 'center');
  }
  hit(v.name, x, y - 6, 76, 86, () => garage.browse(index));
}
function panel(c, x, y, w, h) {
  roundBox(c, x, y + 6, w, h, 21, '#73382077');
  roundBox(c, x, y + 3, w, h, 21, '#ca793a', ink, 2.4);
  roundBox(c, x, y, w, h, 21, gradient(c, y, y + h, '#fffbe4', '#ffebbe', '#ffd288'), ink, 2.2);
  roundBox(c, x + 3, y + 3, w - 6, h - 6, 18, null, '#fffbea', 2);
}
function arrow(c, garage, hit, x, y, label, direction, action) {
  const down = garage.pressed === label;
  enamel(c, x - 21, y - 21, 42, 42, 'milk', down, 21);
  y += down ? 3 : 0;
  const d = direction * 4;
  shape(
    c,
    [
      [x - d, y - 8],
      [x + d, y],
      [x - d, y + 8],
    ],
    null,
    ink,
    4,
  );
  hit(label, x - 23, y - 23, 46, 49, action);
}
function medals(c, art, x, y, size, n) {
  for (let i = 0; i < 3; i++)
    star(c, art, x + size * 2.25 * (i - 1), y, size, i < n, 0.14 * (i - 1));
}
function header(c, art, m, { top, hit, side }) {
  const g = m.garage;
  const edge = Math.min(360, Math.max(0, side - 12));
  arrow(c, g, hit, 34 - edge, top + 24, g.trial ? '返回车库' : '返回', -1, g.back);
  ribbon(
    c,
    art,
    g.trial ? '试驾 · ' + shortNames[g.vehicle.id] : '海港车库',
    top + 27,
    g.trial ? 184 : 159,
  );
  if (g.trial) {
    control(
      c,
      art,
      g,
      hit,
      '重新试驾',
      'retry',
      304 + edge,
      top + 3,
      43,
      42,
      g.startTrial,
      'milk',
      false,
    );
  } else {
    const x = 290 + edge;
    roundBox(c, x, top + 7, 60, 34, 17, '#633929f5', '#ffc56e', 2);
    star(c, art, x + 15, top + 23, 13);
    text(c, m.stars, x + 41, top + 25, 18, '#fff8d7', 'center');
  }
}

export function drawGarage(c, art, m, viewport, inventory) {
  const { top, bottom, side } = viewport,
    g = m.garage;
  c.lineCap = c.lineJoin = 'round';
  if (g.trial) {
    trialView(c, art, g, viewport, inventory);
    header(c, art, m, viewport);
    return;
  }
  const v = g.vehicle,
    row = m.list[g.index],
    active = g.active === v.id;
  const h = bottom - top;
  const split = side >= 216;
  const spread = Math.min(side + 180, 600);
  const shift = split ? spread - 210 : 0;
  const center = split ? -30 : 180;
  const buttons = split ? top + h * 0.52 + 111 : bottom - 78;
  const tabs = buttons - 105;
  const info = tabs - 132;
  const floor = split ? top + h * 0.704 : Math.min(info - 34, top + h * 0.555);
  const half = split ? spread - 257 : 147 + Math.min(125, side * 0.57);
  const zoom = Math.min(
    (half * 2 - (split ? 66 : 12)) / vehiclePreview(v).width,
    (floor - top - 90) / 161,
    split ? 2.65 : 2.1,
  );
  showVehicle(c, art, v, inventory.equipped(v.id), center + g.offset, floor, zoom, g.time);
  header(c, art, m, viewport);
  for (const d of [-1, 1]) {
    arrow(
      c,
      g,
      viewport.hit,
      center + d * half,
      floor - zoom * (split ? 64 : 105),
      d < 0 ? '上一辆' : '下一辆',
      d,
      () => g.shift(d),
    );
  }
  c.save();
  c.translate(shift, 0);
  const hit = (label, x, ...args) => viewport.hit(label, x + shift, ...args);
  panel(c, 15, info, 330, 105);
  const status = active ? '使用中' : row.owned ? '已拥有' : '待解锁';
  roundBox(c, 35, info + 15, 66, 25, 12, active ? '#147b72' : row.owned ? '#267297' : '#915331');
  text(c, status, 68, info + 28, 14, cream, 'center');
  text(c, v.name, 112, info + 28, 22, ink, 'left', false, 155);
  text(c, String(g.index + 1) + ' / ' + m.list.length, 324, info + 28, 14, '#955633', 'right');
  text(c, themes[v.id], 180, info + 57, 16, ink, 'center');
  if (row.owned) {
    text(c, '试驾闯关', 33, info + 83, 13, '#854221');
    medals(c, art, 125, info + 82, 10, g.best);
    const tip = m.fromRun
      ? '救援共用标准车板'
      : row.stackBest
        ? '叠箱最佳 ¥' + row.stackBest
        : row.best ? '搬运最佳 ¥' + row.best : '叠箱 · 等你启航';
    text(c, tip, 325, info + 83, 13, '#256157', 'right', false, 145);
  } else {
    text(
      c,
      '救援 ' + m.stars + ' / ' + v.rescueGoal + ' 星',
      90,
      info + 83,
      14,
      '#8c4520',
      'center',
    );
    text(c, '或', 165, info + 83, 12, '#99613c', 'center');
    text(c, '运费 ¥' + m.total + ' / ' + v.unlockAt, 255, info + 83, 14, '#8c4520', 'center');
  }
  m.list.forEach((item, i) => card(c, item, 16 + i * 84, tabs, g, hit, inventory, i));
  control(c, art, g, hit, '试驾', 'paw', 16, buttons, 125, 54, g.startTrial, 'sea');
  const action = row.owned
    ? active
      ? m.fromRun
        ? '继续救援'
        : '返回大厅'
      : '使用这辆车'
    : '去攒星';
  control(
    c,
    art,
    g,
    hit,
    action,
    'next',
    152,
    buttons,
    192,
    54,
    row.owned ? g.equip : g.earn,
    'gold',
  );
  c.restore();
}

const slots = ['放左边', '放中间', '放右边'];
const strategies = ['直接冲', '首坎刹车', '次坎刹车'];
// A suspended preview shows the actual size of the next parcel. Leave the
// target unobstructed when the load is high or the viewport is short.
function crane(c, s, x, top, base, z, t) {
  const h = s.height * z;
  const slack = base - top - h - 73;
  if (slack < 18) return;
  roundBox(
    c,
    69,
    top - 8,
    222,
    12,
    5,
    gradient(c, top - 8, top + 4, '#ffeeb6', '#efa73a', '#843e1e'),
    ink,
    1.8,
  );
  roundBox(c, x - 13, top - 3, 26, 11, 4, '#8f4827', ink, 1.7);
  const y = top + slack * 0.6 + 6;
  const swing = Math.sin(t * 2.6) * 0.047;
  c.save();
  c.translate(x, top);
  c.rotate(swing);
  const drop = y - top;
  for (const side of [-1, 1]) {
    const offset = side * 5;
    shape(
      c,
      [
        [offset, 0],
        [offset, drop],
      ],
      null,
      '#4e2b23',
      3.4,
    );
    shape(
      c,
      [
        [offset - 0.5, 0],
        [offset - 0.5, drop],
      ],
      null,
      '#ffe29e',
      1.2,
    );
    const sling = [
      [0, drop + 10],
      [side * s.width * z * 0.36, drop + 39],
    ];
    shape(c, sling, null, '#402128', 4.8);
    shape(c, sling, null, '#ffaa29', 2.2);
  }
  roundBox(
    c,
    -17,
    drop,
    34,
    15,
    5,
    gradient(c, drop, drop + 15, '#fffcaa', '#ffbe12', '#d46a0d'),
    ink,
    2,
  );
  for (const i of [-1, 0, 1])
    shape(
      c,
      [
        [i * 9 + 2, drop + 3],
        [i * 9 - 2, drop + 11],
      ],
      null,
      '#59382a',
      3.8,
    );
  drawParcel(c, s, 0, drop + 33 + h / 2, 0, z);
  c.restore();
}
function trialView(c, art, g, { top, bottom, hit, side }, inventory) {
  const test = g.trial,
    game = test.game,
    v = g.vehicle;
  const drive = game.placed === 3;
  const road = game.roadProgress;
  const ready = game.phase === 'ready';
  const buttons = bottom - 76;
  const y = bottom - 208;
  const z = Math.min(
    (328 + Math.min(180, side)) / vehiclePreview(v).width,
    1.15,
    (y - top - 152) / 253,
  );
  const cx = 180 - (vehiclePreview(v).center - 180) * z;
  const lift = road == null ? 0 : Math.abs(game.roadTilt) * 65;
  const previewIndex = slots.includes(g.pressed)
    ? slots.indexOf(g.pressed)
    : ['落点1', '落点2', '落点3'].indexOf(g.pressed);
  const preview = previewIndex < 0 ? null : test.preview(previewIndex);
  const stop = ['日班', '晚班', '夜班'][test.stage];
  const heading = test.done
    ? test.passed
      ? test.stage === 2
        ? '三站全通！'
        : '顺利到站！'
      : '再试个摆法'
    : stop +
      '  ' +
      (test.stage + 1) +
      '/3  ·  ' +
      (drive ? (test.stage === 2 ? '无刹车挑战' : '颠簸路段') : '送齐三件货');
  text(c, heading, 180, top + 84, 22, cream, 'center', 4);
  const dy = Math.max(top + 195, y - (DECK_Y - game.top + 65) * z);
  if (ready && !drive && !preview) crane(c, test.items[game.placed], cx, top + 167, dy, z, g.time);
  test.items.forEach((s, i) => {
    const x = 180 + (i - 1) * 78;
    const next = game.placed === i;
    enamel(c, x - 33, top + 110, 66, 56, next ? 'gold' : 'milk', false, 14);
    drawParcel(c, s, x, top + 138, 0, Math.min(53 / s.width, 42 / s.height));
    if (i < game.placed) {
      const gone = game.parcels[i]?.lost;
      oval(c, x + 26, top + 116, 10, 10, gone ? '#d04c31' : '#1a9275', ink);
      if (gone) text(c, '×', x + 26, top + 115, 18, cream, 'center');
      else
        shape(
          c,
          [
            [x + 21, top + 116],
            [x + 25, top + 120],
            [x + 31, top + 112],
          ],
          null,
          cream,
          2.6,
        );
    }
  });
  shadow(c, 180, y + vehicleFloor(v) * z, vehiclePreview(v).width * z);
  if (road != null) {
    const ground = y + vehicleFloor(v) * z;
    for (let i = -3; i <= 3; i++) {
      const x = 180 + i * 144 - ((road * 960) % 144);
      shape(
        c,
        [
          [x, ground + 14],
          [x + 59, ground + 14],
        ],
        null,
        '#fff2c198',
        4,
      );
    }
  }
  c.save();
  c.translate(cx, y - lift);
  c.scale(z, z);
  const pose = tiltPose(v, game.deckSlope * 0.42 + (road == null ? 0 : game.roadTilt));
  c.translate(pose.x - 180, pose.y - DECK_Y);
  c.rotate(pose.angle);
  c.translate(-pose.x, -pose.y);
  drawVehicle(c, v, inventory.equipped(v.id), pose, game.cargoBed);
  for (const p of game.cargo) {
    const { x, y, angle } = parcelPose(p);
    drawParcel(c, p.shape, x, y, angle);
  }
  if (preview) {
    const { x, landingY, shape: s } = preview;
    drawParcel(c, s, x, landingY, 0, 1, 0.76, true);
    const end = landingY - s.height / 2;
    for (let p = end - 8; p > Math.max(end - 106, DECK_Y - (y - top - 184) / z); p -= 12) {
      oval(c, x, p, 2.6, 2.6, '#fffbdb', '#5b301d', 1);
    }
  }
  c.restore();
  if (ready && !drive) {
    test.positions.forEach((point, i) => {
      const x = cx + (point - 180) * z;
      const yy = dy + Math.sin(g.time * 4 + i * 0.5) * 3;
      const color = '#ffdb52';
      if (!preview) {
        oval(c, x, yy, 17, 17, '#673323b5', '#fff6da', 1.6);
        shape(
          c,
          [
            [x - 9, yy - 4],
            [x + 9, yy - 4],
            [x, yy + 6],
          ],
          color,
          ink,
          1.8,
        );
      }
      hit('落点' + (i + 1), x - 25, dy - 27, 50, 54, () => test.place(i));
    });
  }
  const msgY = buttons - 41;
  if (test.done) {
    const n = game.delivered;
    if (!test.passed) {
      const tip = game.roadLost
        ? test.stage === 2
          ? '夜班不能刹车，试着把货摊开'
          : test.brake === 0
            ? '颠簸时掉货了，换个摆法试试'
            : '颠簸时掉货了，试试首坎刹车'
        : '装车时就掉货了，换个落点试试';
      text(c, tip, 180, top + 199, 15, cream, 'center', 3.2);
    }
    panel(c, 22, msgY - 33, 316, 61);
    medals(c, art, 86, msgY - 3, 14, n);
    text(
      c,
      n === 3 ? (test.stage === 2 ? '试驾全通！' : '完好送达！') : '送达 ' + n + ' / 3 件',
      227,
      msgY - 13,
      18,
      ink,
      'center',
    );
    text(
      c,
      test.saved ? '已过 ' + g.best + ' / 3 站 · 不计运费' : '暂未保存 · 不计运费',
      227,
      msgY + 8,
      12,
      '#864b31',
      'center',
    );
    const next = test.passed && test.stage < 2;
    control(
      c,
      art,
      g,
      hit,
      next ? '重试' : '看车',
      next ? 'retry' : 'undo',
      14,
      buttons,
      133,
      51,
      next ? g.startTrial : g.back,
    );
    control(
      c,
      art,
      g,
      hit,
      next ? '下一站' : '再试一次',
      next ? 'next' : 'retry',
      157,
      buttons,
      189,
      51,
      next ? g.nextStop : g.startTrial,
      'gold',
    );
    return;
  }
  const line = preview
    ? '松手放货，滑开取消'
    : drive
      ? test.stage === 2
        ? '夜班不能刹车，三件都要保住'
        : game.roadWarning || '只能刹一次，选好时机就发车'
      : game.placed
        ? test.tip
        : '按住预看落点，松手装货';
  roundBox(c, 24, msgY - 19, 312, 38, 19, '#522d24e8', '#ffdd93', 1.8);
  const bump = game.route?.bumps?.findIndex(
    (b) => game.phaseTime >= b.start && game.phaseTime < b.start + 0.66,
  );
  const crossing =
    bump >= 0
      ? ['第一道坎', '第二道坎'][bump] +
        (game.brakedBump === bump ? ' · 刹车减速！' : ' · 抓稳了！')
      : '在车上 ' + game.cargo.length + ' / 3 件';
  text(c, road != null ? crossing : line, 180, msgY + 1, 16, cream, 'center', false, 298);
  if (game.phase === 'closing') {
    roundBox(c, 41, buttons + 14, 278, 19, 10, ink, '#fff1cb');
    const progress = road ?? 1;
    roundBox(c, 44, buttons + 17, Math.max(4, 272 * progress), 13, 7, '#45dfb1');
    game.route?.bumps.forEach((b, i) => {
      const x = 44 + (272 * b.hit) / game.route.duration;
      star(c, art, x, buttons + 23, 13, progress >= b.hit / game.route.duration);
    });
    return;
  }
  if (drive && test.stage === 2 && ready) {
    control(
      c,
      art,
      g,
      hit,
      '全速出发',
      'next',
      71,
      buttons,
      218,
      51,
      () => test.depart(-1),
      'gold',
    );
    return;
  }
  (drive ? strategies : slots).forEach((label, i) => {
    const x = 14 + i * 113,
      down = g.pressed === label;
    enamel(c, x, buttons, 105, 50, ready ? (drive && i ? 'sea' : 'gold') : 'stone', down, 17);
    text(
      c,
      label,
      x + 52.5,
      buttons + 25 + (down ? 3 : 0),
      18,
      ready && drive && i ? cream : ink,
      'center',
      ready && drive && i ? 2.2 : 0,
    );
    if (ready) hit(label, x, buttons, 105, 54, () => (drive ? test.depart(i - 1) : test.place(i)));
  });
}
