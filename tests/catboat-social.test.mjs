import test from 'node:test';
import assert from 'node:assert/strict';
import { branches } from '../labs/catboat/branches.mjs';
import { startWechat } from '../labs/catboat/wechat.mjs';
import { layout, pauseLayout, resultActions, settingsHit, settingsLayout } from '../labs/catboat/view.mjs';
import { logKey, readInvite, shareInfo, dailyRoute, dayNumber } from '../labs/catboat/daily.mjs';
import { passage, seas } from '../labs/catboat/route.mjs';

const noop = () => {};
const gradient = () => ({ addColorStop: noop });
const asQuery = card => Object.fromEntries(new URLSearchParams(card.query));
const titlePattern = new RegExp(seas.map(sea => sea.title).join('|'));

function createCanvas() {
  const ctx = new Proxy({
    globalAlpha: 1,
    roundRect: undefined,
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    measureText: text => ({ width: String(text).length * 9 }),
  }, { get: (target, key) => key in target ? target[key] : noop });
  return {
    getContext: () => ctx,
    toTempFilePath({ success }) { success({ tempFilePath: 'wxfile://catboat.png' }); },
  };
}

// Deliver native callbacks, including timestamps, through the WeChat adapter.
async function launch({ query = {}, storage = new Map(), video, adUnitId, motion, reportEvent, reportUserBehaviorBranchAnalytics, exports } = {}) {
  const hooks = {}, frames = [], shares = [], labels = [], images = [];
  let firstCanvas = true;
  const wx = {
    ...motion,
    createCanvas: () => {
      const canvas = createCanvas();
      if (exports) canvas.toTempFilePath = options => exports.push(options);
      // The screen is created first. Exclude any offscreen share cards and sprites.
      if (firstCanvas) {
        const ctx = canvas.getContext('2d');
        ctx.fillText = text => labels.push(String(text));
        ctx.drawImage = image => images.push(image);
      }
      firstCanvas = false;
      return canvas;
    },
    createImage: () => ({
      width: 1774, height: 887,
      set src(value) { this.path = value; queueMicrotask(() => this.onload()); },
    }),
    getWindowInfo: () => ({
      windowWidth: 390, windowHeight: 844, pixelRatio: 3, safeArea: { top: 47, bottom: 810 },
    }),
    getMenuButtonBoundingClientRect: () => ({ bottom: 83 }),
    getLaunchOptionsSync: () => ({ query }),
    createWebAudioContext() { throw Error('no audio device'); },
    showShareMenu: noop,
    shareAppMessage: card => shares.push(card),
    createRewardedVideoAd: video,
    reportEvent,
    reportUserBehaviorBranchAnalytics,
    vibrateShort: noop,
  };
  if (storage) {
    wx.getStorageSync = key => structuredClone(storage.get(key));
    wx.setStorageSync = (key, value) => storage.set(key, structuredClone(value));
  }
  for (const name of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'Show', 'Hide', 'ShareAppMessage']) {
    wx['on' + name] = fn => { hooks[name] = fn; };
  }
  const game = await startWechat(wx, fn => frames.push(fn), {
    badges: 'badges.png', harbor: 'harbor.png', logo: 'logo.png', cover: 'assets/catboat-cover.jpg',
  }, adUnitId, 100);
  let now = 0;
  function frame() {
    assert.equal(frames.length, 1);
    labels.length = 0;
    images.length = 0;
    frames.shift()(now);
    now += 50;
  }
  function touch(kind, x, y = 650) {
    hooks['Touch' + kind]({ changedTouches: [{ identifier: 7, clientX: x, clientY: y }] });
  }
  function tap(x, y) {
    touch('Start', x, y);
    touch('End', x, y);
  }
  frame();
  return { run: game.run, hooks, touch, tap, frame, shares, storage, labels, images };
}

const nearShore = '第一关·试试水', offshore = '第二关·闯外海';

function checkOpening({ labels, images, run }, ...lines) {
  // Each title character is painted several times for its outline and shading.
  const title = [...new Set(labels.filter(s => s.length === 1))].join('');
  assert.equal(title, '大橘快坐稳!');
  const badge = run.rival ? [] : [run.log.learned ? offshore : nearShore];
  assert.deepEqual(labels.filter(s => s.length !== 1), [...badge, ...lines]);
  assert.ok(!images.some(image => image.path === 'logo.png'));
  // The island itself is a cached 246 x 110 drawing at triple resolution.
  assert.ok(images.some(image => image.width === 246 * 3 && image.height === 110 * 3));
}

function checkRescueOpening({ run, labels }) {
  assert.ok(run.waiting && run.rescue);
  const { target, from } = run.rescue;
  const seconds = (Math.round((target - from) * 10) / 10).toFixed(1);
  const slide = run.g.angle > 0 ? '往左滑，接手！' : '往右滑，接手！';
  const line = run.rival.extra ? '好友多撑了 ' + (run.rival.extra / 10).toFixed(1) + ' 秒，换你了！'
    : '好友翻船前 ' + seconds + ' 秒';
  assert.deepEqual(labels.filter(s => s !== 'Z' && s !== 'z'), [line, run.tilt?.enabled ? '轻触接手' : slide]);
}

function checkRescueResult({ run, labels }) {
  const extra = run.result.extra;
  const seconds = extra ? extra / 10 : run.g.time - run.rescue.from;
  assert.ok(labels.includes((extra ? '多撑了 ' : '撑了 ') + seconds.toFixed(1) + ' 秒'));
  assert.ok(labels.includes('接力成绩单独计算'));
  assert.ok(labels.includes('自己出航'));
  assert.doesNotMatch(labels.join(' '), /只猫|一共|替好友|接到|送回/);
}

function checkNoCounters(labels) {
  assert.deepEqual(labels.filter(text => /^(?:船上|送回|\d+(?:\.\d+)?)$/.test(text)), []);
}

function accelerometer() {
  const listeners = new Set(), starts = [];
  let stops = 0;
  const motion = {
    onAccelerometerChange(cb) { listeners.add(cb); },
    offAccelerometerChange(cb) { listeners.delete(cb); },
    startAccelerometer(opts) { starts.push(opts); },
    stopAccelerometer() { stops++; },
  };
  return { motion, listeners, starts, get stops() { return stops; },
    send(x) { for (const cb of listeners) cb({x}); } };
}

test('the title shows the first stretch with one steering cue, even on an older save without a crossing', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const fresh = await launch();
  checkOpening(fresh, '左右滑动，稳住船');
  assert.ok(fresh.run.g.condition && !fresh.run.log.sailedToday);
  const record = { day: dayNumber() - 1, best: 37, bestSeed: 123, island: 300, bestDelivered: 26, bestClears: 1 };
  const storage = new Map([[logKey, structuredClone(record)]]);
  const returning = await launch({ storage });
  checkOpening(returning, '左右滑动，稳住船');
  assert.equal(returning.run.log.previous.count, 37);
  assert.equal(returning.run.deliveryTarget, 26);
  assert.equal(returning.run.log.bestClears, 1);
  assert.ok(returning.run.shore.flag);
  assert.equal(returning.run.shore.fresh, 0);
  assert.deepEqual(storage.get(logKey), record);
});

test('a menu visit shows the sender’s beach but launches the visitor’s own voyage without touching progress', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const storage = new Map([[logKey, { day: dayNumber(), learned: true, island: 82, keepsakes: 7 }]]);
  const owner = await launch({ storage });
  for (let i=0; i<6; i++) owner.frame();
  const card = owner.hooks.ShareAppMessage();
  assert.equal(card.imageUrl, 'wxfile://catboat.png');
  assert.equal(card.title, '别跳啊啊啊！船要翻啦！');
  const repeat = owner.hooks.ShareAppMessage();
  assert.notEqual(repeat.title, card.title);
  assert.equal(repeat.imageUrl, card.imageUrl);
  assert.equal(repeat.query, card.query);
  const query = asQuery(card);
  assert.deepEqual(Object.keys(query), ['cb','i']);
  assert.equal(query.cb, 'i');
  const stats = collect();
  const visitor = await launch({ ...stats, query });
  const { run, labels } = visitor;
  assert.match([...new Set(labels)].join(''), /好友的猫岛/);
  assert.doesNotMatch(labels.join(''), /第[一二]关/);
  assert.ok(run.visiting.scene.hammock && run.visiting.scene.lamp && run.visiting.scene.driftwood);
  assert.equal(run.log.island, 0);
  assert.equal(run.log.keepsakes, 0);
  assert.ok(!run.rival && !run.waiting && !run.rescue);
  assert.equal(run.g.count, 2);
  assert.equal(run.log.sailedToday, false);
  assert.equal(visitor.hooks.ShareAppMessage().query, undefined);
  assert.equal(visitor.storage.size, 0);
  visitor.touch('Start', 125);
  visitor.frame();
  assert.ok(labels.includes(nearShore));
  assert.ok(run.g.started && run.g.aim === -.5 && run.g.time > 0 && run.log.sailedToday);
  const voyage = run.g;
  visitor.hooks.Show({query});
  assert.equal(run.g, voyage);
  visitor.hooks.Hide();
  assert.deepEqual(stats.ids(), ['cb_menu', 'cb_start']);
});

test('a late island export cannot overwrite the current result, and visiting a duel grants no souvenirs', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-29T12:00:00+08:00'));
  const storage = new Map([[logKey, { day: dayNumber(), learned: false, island: 300, keepsakes: 7, bestClears: 1 }]]);
  const exports = [];
  const host = await launch({ storage, exports });
  for (let i=0; i<6; i++) host.frame();
  assert.equal(exports.length, 1);
  playTo(host, 6);
  for (let i=0; i<20; i++) host.frame();
  assert.equal(exports.length, 2);
  exports[1].success({ tempFilePath: 'wxfile://current.png' });
  exports[0].success({ tempFilePath: 'wxfile://old.png' });
  const card = host.hooks.ShareAppMessage();
  assert.equal(card.imageUrl, 'wxfile://current.png');
  assert.equal(card.title, host.hooks.ShareAppMessage().title);
  const query = asQuery(card);
  assert.ok(query.i && !query.r);
  assert.equal(query.cb, '7');
  const friend = await launch({query});
  assert.equal(friend.run.g.railSeed, host.run.g.railSeed);
  assert.ok(friend.run.visiting.scene.flag && friend.run.visiting.scene.hammock);
  assert.equal(friend.run.log.bestClears, 0);
  assert.equal(friend.run.log.keepsakes, 0);
  assert.equal(friend.run.seed, host.run.seed);
  assert.equal(friend.run.log.island, 0);
  const broken = await launch({query: {...query, i:'bad'}});
  assert.equal(broken.run.visiting, undefined);
  assert.deepEqual(broken.run.g, friend.run.g);
  assert.equal(broken.run.rival.delivered, friend.run.rival.delivered);
});

test('a friend sees the same boat and rescue clock with or without the island', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const storage = new Map([[logKey, { day: dayNumber(), learned: true, island: 361, keepsakes: 7, bestClears: 1 }]]);
  const host = await launch({ storage });
  const query = sendRescue(host);
  assert.ok(query.r && query.i);
  assert.equal(query.cb, '7');
  const visitor = await launch({query});
  assert.equal(visitor.run.g.railSeed, host.run.g.railSeed);
  const plain = await launch({query: {...query, i:undefined}});
  assert.ok(visitor.run.visiting.scene.flag && visitor.run.waiting);
  assert.equal(host.run.result.handoff.side, Math.sign(visitor.run.g.angle));
  assert.equal(host.run.result.handoff.count, visitor.run.g.cats.length);
  const before = structuredClone(visitor.run.g);
  for (let i=0; i<20; i++) visitor.frame();
  assert.deepEqual(visitor.run.g, before);
  assert.deepEqual(visitor.run.g, plain.run.g);
  checkRescueOpening(visitor);
  for (const f of [visitor, plain]) f.touch('Start', 165);
  for (let i=0; i<140; i++) {
    const g = plain.run.g;
    for (const f of [visitor, plain]) f.touch('Move', 195 + 140*(-3.5*g.angle - .56*g.omega));
    visitor.frame();
    plain.frame();
  }
  assert.deepEqual(visitor.run.g, plain.run.g);
  assert.equal(visitor.run.log.island, 0);
  assert.equal(visitor.storage.size, 0);
  tip(visitor);
  assert.ok(!visitor.run.result.isle && !asQuery(visitor.hooks.ShareAppMessage()).i);
});

test('the first landing updates the crew without distracting from steering', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const host = await launch();
  host.touch('Start', 195);
  let direction = false;
  for (let i = 0; i < 62; i++) {
    host.frame();
    const text = host.labels.join(' ');
    assert.equal(host.run.g.cats.length, host.run.g.count);
    checkNoCounters(host.labels);
    assert.doesNotMatch(text, /\d|秒|今日|大橘来了|猫咪岛|送猫回岛|等小船/);
    if (/往左滑/.test(text)) direction = true;
  }
  assert.ok(direction && host.run.g.count === 3);
  assert.ok(!host.run.g.lost);
});

test('an eight-cat spill shows one reason to retry and still saves the score', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-29T13:10:00+08:00'));
  const host = await launch(accelerometer());
  playTo(host, 8);
  // Wait for the island to reappear before counting all result text.
  for (let i = 0; i < 25; i++) host.frame();
  const { run } = host;
  assert.deepEqual(host.labels, [
    '海豚领航员', '送回 4 只猫', '花花喵的妈妈还在等它',
    '再来一局', shareButton(run).text,
  ]);
  assert.equal(run.best, 8);
  assert.equal(run.log.mask, 0);
  assert.equal(run.result.tenths, Math.round(run.g.time * 10));
  assert.equal(readInvite(asQuery(host.hooks.ShareAppMessage())).count, 8);
});

test('a challenge or reply adds only the relevant friend result before sailing', async () => {
  const score = { seed: 126, count: 39, tenths: 620, delivered: 30 };
  const duel = await launch({ query: asQuery(shareInfo(score)) });
  checkOpening(duel, '好友送回 30 只', '左右滑动，稳住船');
  const reply = await launch({ query: asQuery(shareInfo({ ...score, extra: 27 })) });
  checkOpening(reply, '好友多撑了 2.7 秒，换你了！', '左右滑动，稳住船');
});

test('a duel shows the friend score for a distant target and a gap for a close finish', async () => {
  for (const [delivered, count, line] of [
    [30, 39, '好友送回 30 只'], [4, 9, '比好友少送回 4 只'],
    [undefined, 39, '好友接到 39 只'], [undefined, 9, '比好友少接 1 只'],
  ]) {
    const query = asQuery(shareInfo({ seed: 126, count, tenths: 620, delivered }));
    const host = await launch({ query });
    playTo(host, 8);
    assert.deepEqual(host.labels.slice(1), [
      '接到 8 只猫', line, '再来一局', shareButton(host.run).text,
    ]);
  }
});

function checkSound({ run }, music, effects) {
  assert.equal(run.sound.musicEnabled, music);
  assert.equal(run.sound.effectsEnabled, effects);
}

function openSettings(host) {
  host.tap(32, 77);
  host.frame();
  const { run, labels } = host;
  assert.ok(run.settingsOpen);
  for (const text of ['设置', '音乐', '音效']) assert.ok(labels.includes(text));
  for (const mode of ['滑动', '重力']) assert.equal(labels.includes(mode), !!run.tilt);
  assert.doesNotMatch(labels.join(' '), /左右滑动|轻触出航|轻触继续|再来一局|挑战好友|好友翻船前|接手|请好友救船/);
}

function tapSetting(host, key, target = 'center') {
  assert.ok(host.run.settingsOpen);
  const box = settingsLayout(layout(844, 53, 34), !!host.run.tilt);
  const { x, y } = box[key];
  host.tap(target === 'label' ? box.x + 54 : x, y);
  if (key === 'close') assert.equal(host.run.settingsOpen, false);
}

function chooseMode(host, key) {
  openSettings(host);
  tapSetting(host, key);
  tapSetting(host, 'close');
}

test('pause centres the whole prompt on the viewport, including calibration and sensor fallback', () => {
  for (const h of [580, 694, 844, 927.5, 960]) {
    const v = layout(h, 53, 34);
    for (const state of [{}, { tiltPending: true }, { tiltNotice: 2600 }]) {
      const { x, iconY, textY, noticeY } = pauseLayout(v, state);
      const top = state.tiltPending ? textY - 11.5 : iconY - 33;
      const bottom = state.tiltNotice ? noticeY + 8 : textY + 11.5;
      assert.equal(x, 195);
      assert.equal((top + bottom) / 2, h / 2);
    }
  }
});

test('settings stay centred with matching touch targets on short and tall screens', () => {
  for (const h of [580, 694, 844, 927.5, 960]) {
    const v = layout(h, 53, 34);
    for (const hasTilt of [true, false]) {
      const panel = settingsLayout(v, hasTilt);
      assert.equal(panel.x + panel.width / 2, 195);
      assert.equal(panel.y + panel.height / 2, h / 2);
      for (const key of ['close', 'music', 'effects', 'slide', 'tilt']) {
        const target = panel[key];
        if (target) assert.equal(settingsHit(v, hasTilt, target.x, target.y), key);
      }
      assert.equal(settingsHit(v, hasTilt, 195, panel.y - 1), 'close');
    }
  }
});

test('one settings button opens mode and independently saved music and effects switches', async () => {
  const meter = accelerometer();
  const storage = new Map();
  const host = await launch({ ...meter, storage });
  checkSound(host, true, true);
  checkOpening(host, '左右滑动，稳住船');
  openSettings(host);
  // The label end of each sound row also toggles the switch.
  tapSetting(host, 'music', 'label');
  checkSound(host, false, true);
  tapSetting(host, 'effects', 'label');
  checkSound(host, false, false);
  assert.ok(!host.run.tilt.enabled && !host.run.g.started && !host.run.log.sailedToday);
  assert.equal(meter.starts.length, 0);
  tapSetting(host, 'close');
  host.frame();
  assert.ok(!host.run.g.started);
  checkOpening(host, '左右滑动，稳住船');

  const reopened = await launch({ ...accelerometer(), storage });
  checkSound(reopened, false, false);
  openSettings(reopened);
  tapSetting(reopened, 'tilt');
  assert.ok(reopened.run.tilt.enabled);
  tapSetting(reopened, 'music');
  checkSound(reopened, true, false);
  tapSetting(reopened, 'close');
  assert.ok(reopened.run.tilt.enabled && !reopened.run.g.started);
  const musicOnly = await launch({ storage });
  checkSound(musicOnly, true, false);
  openSettings(musicOnly);
  tapSetting(musicOnly, 'effects');
  checkSound(musicOnly, true, true);
});

test('closing settings restores sailing or manual pause, even without storage', async () => {
  const host = await launch({ storage: null });
  const { run, tap, frame, labels } = host;
  tap(195);
  frame();
  const g = run.g, at = g.time;
  assert.ok(at > 0 && !run.paused);
  openSettings(host);
  assert.ok(run.paused);
  tapSetting(host, 'music');
  frame();
  checkSound(host, false, true);
  assert.ok(run.paused && g.time === at);
  tapSetting(host, 'close');
  assert.ok(!run.paused && g.time === at);
  frame();
  frame();
  assert.ok(!run.paused && run.g === g && g.time > at);
  assert.ok(!labels.includes('音乐') && !labels.includes('音效'));

  tap(79, 77);
  frame();
  assert.ok(run.paused);
  const pausedAt = g.time;
  openSettings(host);
  tapSetting(host, 'effects');
  checkSound(host, false, false);
  tapSetting(host, 'close');
  frame();
  assert.deepEqual(labels, ['轻触继续']);
  assert.ok(run.paused && g.time === pausedAt);
});

test('leaving the app with settings open never restarts the voyage in the background', async () => {
  const host = await launch(accelerometer());
  host.tap(195);
  host.frame();
  const { g } = host.run;
  const at = g.time;
  openSettings(host);
  host.hooks.Hide();
  host.hooks.Show();
  host.frame();
  assert.ok(!host.run.settingsOpen && host.run.paused);
  assert.deepEqual(host.labels, ['轻触继续']);
  assert.equal(g.time, at);
  host.tap(195);
  host.frame();
  host.frame();
  assert.ok(host.run.g === g && g.time > at);
});

test('switching to tilt while sailing waits for calibration before restoring the same boat', async () => {
  const meter = accelerometer();
  const host = await launch(meter);
  const { run, frame } = host;
  host.tap(195);
  frame();
  const g = run.g, at = g.time;
  chooseMode(host, 'tilt');
  frame();
  frame();
  assert.ok(run.paused && run.tiltPending && g.time === at);
  assert.equal(meter.listeners.size, 1);
  meter.send(.1);
  frame();
  assert.ok(!run.paused && !run.tiltPending && g.aim === 0);
  meter.send(.34);
  frame();
  assert.ok(run.g === g && g.time > at && g.aim > .45);
  const aim = g.aim;
  openSettings(host);
  assert.equal(meter.listeners.size, 0);
  tapSetting(host, 'slide');
  host.tap(195, 770);
  assert.ok(!run.settingsOpen && !run.paused && !run.tilt.enabled && !g.drag);
  assert.equal(g.aim, aim);
  host.touch('Start', 125);
  assert.equal(g.aim, -.5);
});

test('a denied mid-voyage tilt switch holds the boat still until the next swipe', async () => {
  const meter = accelerometer();
  meter.motion.startAccelerometer = options => options.fail();
  const host = await launch(meter);
  host.tap(195);
  host.frame();
  const { g } = host.run;
  const at = g.time;
  chooseMode(host, 'tilt');
  host.frame();
  assert.ok(!host.run.tilt.enabled && host.run.paused && !host.run.tiltPending);
  assert.equal(meter.listeners.size, 0);
  assert.equal(g.time, at);
  assert.ok(host.labels.some(s => s.includes('切回滑动')));
  host.touch('Start', 265);
  host.frame();
  host.frame();
  assert.ok(!host.run.paused && g.aim === .5 && g.time > at);
});

test('dismissing settings consumes the gesture on the title, results and a rescue', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const host = await launch(accelerometer());
  openSettings(host);
  host.touch('Start', 195, 770);
  host.touch('Move', 285, 770);
  host.touch('End', 285, 770);
  assert.ok(!host.run.settingsOpen && !host.run.g.started && !host.run.log.sailedToday);
  playTo(host, 6);
  const { g, result } = host.run;
  const button = shareButton(host.run);
  for (const target of [button, { x: 20, y: 690 }]) {
    openSettings(host);
    host.tap(target.x, target.y);
    assert.ok(!host.run.settingsOpen && host.run.g === g && host.run.result === result);
    assert.equal(host.shares.length, 0);
  }
  const friend = await launch({ query: sendRescue(await launch()) });
  const frozen = structuredClone(friend.run.g);
  openSettings(friend);
  friend.tap(195, 770);
  friend.frame();
  assert.ok(!friend.run.settingsOpen && friend.run.waiting);
  assert.deepEqual(friend.run.g, frozen);
  checkRescueOpening(friend);
});

test('tilt previews at rest, then exclusively steers until a deliberate switch while paused', async () => {
  const meter = accelerometer();
  const host = await launch(meter);
  const { run, frame, tap, touch, storage, labels } = host;
  const { g } = run;
  checkOpening(host, '左右滑动，稳住船');
  assert.equal(meter.starts.length, 0);
  openSettings(host);
  tapSetting(host, 'tilt');
  tapSetting(host, 'tilt');
  tapSetting(host, 'close');
  assert.equal(meter.starts.length, 1);
  assert.equal(meter.starts[0].interval, 'game');
  assert.equal(meter.listeners.size, 1);
  const stale = [...meter.listeners][0];
  meter.send(.08);
  meter.send(.1);
  frame();
  checkOpening(host, '轻触出航，左右倾斜');
  assert.equal(g.aim, 0);
  assert.equal(g.time, 0);
  assert.equal(run.log.sailedToday, false);
  assert.equal(storage.get('catboat-tilt-v1'), true);
  meter.send(.28);
  frame();
  assert.ok(g.aim > .45);
  assert.equal(g.started, false);
  touch('Start', 60);
  touch('Move', 55);
  touch('End', 55);
  frame();
  assert.ok(g.aim > .5 && g.drag && g.started);
  assert.ok(!labels.includes('重力'));
  // Pause during a real steering warning, while the hull is still tilted.
  for (let i = 0; i < 10 && !labels.includes('往右倾！'); i++) {
    meter.send(-.21);
    frame();
  }
  assert.ok(g.aim < -.5);
  assert.ok(labels.includes('往右倾！'));
  tap(79, 77);
  const at = g.time;
  frame();
  assert.ok(run.paused);
  assert.deepEqual(labels, ['轻触继续']);
  assert.equal(meter.listeners.size, 0);
  assert.equal(meter.stops, 1);
  chooseMode(host, 'slide');
  frame();
  assert.deepEqual(labels, ['轻触继续']);
  assert.equal(g.time, at);
  assert.equal(storage.get('catboat-tilt-v1'), false);
  tap(79, 77);
  assert.ok(!g.drag);
  touch('Start', 265);
  stale({x:-1});
  meter.starts[0].fail();
  frame();
  assert.equal(g.aim, .5);
  assert.equal(run.tiltNotice, 0);
  assert.ok(!run.paused && !run.tilt.enabled);
});

test('a saved mode waits for a fresh center on launch and return, and freezes if samples stop', async () => {
  const meter = accelerometer();
  const storage = new Map([['catboat-tilt-v1', true]]);
  const host = await launch({ ...meter, storage });
  const { run, frame, tap, hooks, labels } = host;
  checkOpening(host, '轻触出航，左右倾斜');
  const { g } = run;
  assert.equal(meter.listeners.size, 0);
  tap(320);
  for (let i = 0; i < 5; i++) frame();
  assert.equal(g.started, false);
  meter.send(-.15);
  frame();
  assert.equal(g.aim, 0);
  assert.ok(g.started);
  meter.send(.15);
  frame();
  assert.ok(g.aim > .7);
  hooks.Hide();
  hooks.Show();
  assert.equal(meter.listeners.size, 0);
  assert.ok(run.paused);
  const at = g.time;
  tap(55);
  frame();
  assert.equal(g.time, at);
  meter.send(.19);
  frame();
  assert.equal(g.aim, 0);
  assert.ok(!run.paused);
  for (let i = 0; i < 16; i++) frame();
  assert.ok(run.paused && !run.tilt.enabled && run.tiltNotice);
  assert.equal(meter.listeners.size, 0);
  assert.equal(storage.get('catboat-tilt-v1'), false);
  tap(125);
  frame();
  assert.equal(g.aim, -.5);
  assert.ok(!labels.some(text => text.includes('切回')));
});

test('a denied, unavailable or silent accelerometer never spends the opening on a failed attempt', async () => {
  const noSensor = await launch({ storage: new Map([['catboat-tilt-v1',true]]) });
  assert.equal(noSensor.run.tilt, null);
  assert.ok(!noSensor.labels.includes('重力'));
  for (const reason of ['reject', 'exception', 'silence']) {
    const meter = accelerometer();
    if (reason === 'reject') meter.motion.startAccelerometer = options => options.fail();
    if (reason === 'exception') meter.motion.startAccelerometer = () => { throw Error('no sensor'); };
    const host = await launch(meter);
    const { run, tap, frame, labels } = host;
    chooseMode(host, 'tilt');
    if (reason === 'silence') {
      tap(195);
      meter.send(NaN);
      for (let i = 0; i < 61; i++) frame();
    }
    frame();
    assert.ok(!run.tilt.enabled && !run.g.started && !run.log.sailedToday);
    assert.ok(labels.some(text => text.includes('重力不可用')));
    assert.equal(meter.stops, 1);
    assert.equal(meter.listeners.size, 0);
    tap(265);
    frame();
    assert.ok(run.g.started && run.g.aim > 0);
    assert.equal(run.tiltNotice, 0);
    assert.ok(!labels.some(text => text.includes('重力不可用')));
  }
});

test('tilt handles a friend’s frozen rescue without touching the snapshot or storing a personal score', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const sender = await launch();
  const meter = accelerometer();
  const host = await launch({ ...meter, query: sendRescue(sender) });
  const { run, frame, tap, labels, storage } = host;
  const g = run.g, initial = structuredClone(g);
  chooseMode(host, 'tilt');
  frame();
  meter.send(0);
  meter.send(-.3);
  frame();
  assert.ok(run.tilt.enabled);
  checkRescueOpening({ run, labels });
  assert.deepEqual(g, initial);
  tap(320);
  assert.ok(!run.waiting && g.aim < -.6);
  for (let i = 0; i < 160 && !g.lost; i++) {
    meter.send(.5);
    frame();
  }
  assert.ok(g.lost && run.result);
  assert.equal(meter.listeners.size, 0);
  assert.equal(storage.has(logKey), false);
  const { x, y } = shareButton(run);
  tap(x, y);
  assert.equal(meter.listeners.size, 0);
  tap(195);
  meter.send(.16);
  frame();
  assert.ok(run.g.started && run.g.aim === 0);
  assert.equal(meter.listeners.size, 1);
  assert.ok(!run.rescue);
});

test('menu invitations reflect the live boat but never send an unfinished rescue', async () => {
  const { run, hooks, touch } = await launch();
  const menu = hooks.ShareAppMessage;
  const first = menu();
  assert.notEqual(first.title, menu().title);
  assert.equal(first.query, undefined);
  touch('Start', 195);
  const g = run.g;
  assert.match(menu().title, /2 只/);
  g.delivered = 2;
  assert.match(menu().title, /2 只/);
  g.cats[0].fat = true;
  g.cats[0].wake = g.time + 1;
  assert.match(menu().title, /大橘/);
  g.water = .4;
  const wet = menu();
  assert.match(wet.title, /水/);
  assert.equal(wet.imageUrl, 'assets/catboat-cover.jpg');
  assert.equal(wet.query, undefined);
});

function boardThrough(host, count, checkFrame = noop) {
  host.touch('Start', 195);
  const { g } = host.run;
  assert.equal(g.started, true);
  for (let i = 0; i < 400 && !g.lost && g.count < count; i++) {
    const aim = -3.5 * g.angle - .56 * g.omega;
    host.touch('Move', 195 + 140 * Math.max(-1, Math.min(1, aim)));
    host.frame();
    checkFrame(g);
  }
  assert.equal(g.lost, false);
  assert.equal(g.count, count);
  return g;
}

function tip(host, checkFrame = noop) {
  const { g } = host.run;
  // Follow the last passenger to the low rail until the ship turns over.
  host.touch('Move', 195 + 140 * (g.cats.at(-1)?.side ?? g.side));
  for (let i = 0; i < 180 && !g.lost; i++) {
    host.frame();
    checkFrame(g);
  }
  host.touch('End', 195);
  assert.equal(g.lost, true);
}

function playTo(host, count, checkFrame = noop) {
  const g = boardThrough(host, count, checkFrame);
  tip(host, checkFrame);
  assert.equal(g.count, count);
}

// Follow the same course until the chosen tenth, then hold the right edge.
// The real boarding and delivery events determine which cat is left aboard.
function spillAt(host, tenths) {
  const { g } = host.run;
  host.touch('Start', 195);
  for (let i = 0; i < tenths + 60 && !g.lost; i++) {
    const aim = i < tenths ? -3.5 * g.angle - .56 * g.omega : 1;
    host.touch('Move', 195 + 140 * Math.max(-1, Math.min(1, aim)));
    host.frame();
    host.frame();
  }
  host.touch('End', 335);
  assert.ok(g.lost);
  return host.run.result;
}

test('the next personal voyage can recover the last hat across midnight without replaying the introduction', async t => {
  let now = 418 * 4294967296 + 1;
  t.mock.method(Date, 'now', () => now);
  const storage = new Map([[logKey, { day: dayNumber(), sailedToday: true }]]);
  const first = await launch({ storage });
  // Keep the boat level through the orange cat's takeoff, then tip it.
  const score = spillAt(first, 57);
  const g = first.run.g;
  const target = Math.round(1000 * (g.time - g.homeAt));
  assert.ok(g.homeAt > 6 && target > 0);
  assert.equal(storage.get(logKey).hat, target);
  now += 86400000;
  const duel = await launch({ storage, query: asQuery(shareInfo({ ...score, rescue: undefined })) });
  assert.equal(duel.run.g.harborSize, 4);
  assert.equal(duel.run.hat, null);
  spillAt(duel, 43);
  assert.equal(storage.get(logKey).hat, target);
  const replay = await launch({ storage });
  const { hat, g: boat } = replay.run;
  assert.equal(boat.harborSize, 0);
  assert.equal(hat.target, target);
  replay.touch('Start', 195);
  for (let i = 0; i < 75; i++) {
    replay.touch('Move', 195 + 140 * (-3.5 * boat.angle - .56 * boat.omega));
    replay.frame();
    if (Math.round(boat.time * 1000) <= target) assert.equal(hat.caughtAt, null);
  }
  assert.ok(hat.caughtAt > target / 1000 && hat.caughtAt <= target / 1000 + .051);
  assert.equal(boat.cats.find(cat => cat.id === hat.id).guest, undefined);
  assert.equal(boat.delivered, 0);
  assert.equal(replay.run.log.hat, target);
});

test('missing the orange cat keeps the introduction and crossing the spill while empty still recovers the hat', async t => {
  t.mock.method(Date, 'now', () => 418 * 4294967296 + 1);
  const storage = new Map([[logKey, { day: dayNumber(), sailedToday: true }]]);
  const first = await launch({ storage });
  assert.equal(spillAt(first, 43).delivered, 3);
  assert.equal(storage.get(logKey).learned, false);
  const retry = await launch({ storage });
  assert.equal(retry.run.g.count, 2);
  assert.ok(retry.labels.includes(nearShore));
  spillAt(retry, 100);
  const { g, hat } = retry.run;
  assert.ok(hat.caughtAt > g.homeAt && hat.caughtAt < g.homeAt + 2);
  assert.equal(storage.get(logKey).learned, true);
});

test('only a real final boarding attempt can miss the last jump', async t => {
  let seed = 1;
  t.mock.method(Date, 'now', () => 418 * 4294967296 + seed);
  for (const [turn, count, delivered, line, route = 1] of [
    [43, 4, 3, '就差大橘最后一跳！'],
    [45, 4, 3, '就差大橘最后一跳！'],
    [57, 5, 4, '今天第一次闯进外海！'],
    [344, 17, 16, '就差最后一只啦！', 4],
    [380, 18, 16, null],
    [390, 19, 16, null],
  ]) {
    seed = route;
    const storage = new Map([[logKey, { day: dayNumber(), sailedToday: true }]]);
    const host = await launch({ storage });
    const score = spillAt(host, turn);
    assert.deepEqual([score.count, score.delivered], [count, delivered]);
    if (line) assert.ok(host.labels.includes(line), host.labels.join(' '));
    else assert.doesNotMatch(host.labels.join(' '), /最后一只|最后一跳/);
    if (count === 5) assert.doesNotMatch(host.hooks.ShareAppMessage().title, /最后一只|纪录/);
  }
});

test('delivery records reflect individual landings through the ninth cat', async t => {
  let seed = 1234;
  t.mock.method(Date, 'now', () => 418 * 4294967296 + seed);
  for (const [bestDelivered, turn, sent, expected, route = 1234] of [
    [0, 125, 4, null],
    [4, 125, 4, '再稳住一趟，就破纪录了！'],
    [8, 125, 4, '纪录是 8 只，再冲一趟！'],
    [8, 212, 9, '单局送达新纪录！', 2],
  ]) {
    seed = route;
    const storage = new Map([[logKey, { day: dayNumber(), island: 50, mask: 127,
      sailedToday: true, learned: true, bestDelivered }]]);
    const host = await launch({ storage });
    const score = spillAt(host, turn);
    assert.equal(score.delivered, sent);
    assert.equal(score.deliveryRecord, bestDelivered > 0 && sent > bestDelivered);
    assert.equal(host.run.log.bestDelivered, Math.max(sent, bestDelivered));
    if (expected) assert.ok(host.labels.includes(expected), host.labels.join(' '));
    assert.doesNotMatch(host.labels.join(' '), /只就破纪录|只就追平/);
    if (!bestDelivered) assert.doesNotMatch(host.hooks.ShareAppMessage().title, /纪录/);
  }
});

test('a tied delivery count reports the real duel tiebreaker', async () => {
  const query = asQuery(shareInfo({ seed: 798199523, condition: 1, count: 10, delivered: 4, tenths: 121 }));
  for (const [turn, line] of [[85, '都送回 4 只，少接 1 只'], [95, '都送回 4 只，少撑 0.4 秒'], [120, '超过好友！']]) {
    const host = await launch({ query });
    assert.equal(spillAt(host, turn).delivered, 4);
    assert.ok(host.labels.includes(line), host.labels.join(' '));
  }
});

function boardGuestAndTip(host) {
  const mask = host.run.log.mask;
  const g = boardThrough(host, host.run.g.nextPickup + 4);
  assert.equal(g.kitten.guest, g.guest);
  assert.equal(host.run.log.mask, mask);
  for (let i=0; i<460 && host.run.reunionAt == null && !g.lost; i++) {
    host.touch('Move', 195 + 140 * (-3.5*g.angle - .56*g.omega));
    host.frame();
    if (host.run.reunionAt == null) assert.equal(host.run.log.mask, mask);
  }
  assert.ok(!g.lost && !g.cats.includes(g.kitten) && host.run.reunionAt != null);
  assert.equal(host.run.log.mask, mask | (1 << g.guest));
  // A quick follower may land after the guest but before the boat capsizes.
  tip(host);
  assert.equal(host.run.result.count, g.count);
}

function retry(host) {
  const before = host.run.g;
  host.tap(195, 375);
  assert.notEqual(host.run.g, before);
  assert.equal(host.run.g.started, true);
  assert.equal(host.run.g.lost, false);
  assert.equal(host.run.g.count, host.run.g.compact ? (host.run.g.short ? 4 : 2) : 5);
}

function shareButton(run) {
  const share = resultActions(run, layout(844, 53, 34)).find(action => action.key === 'share');
  assert.ok(share);
  return share;
}

test('a swipe or the first calibrated tilt interrupts each return to the island on the next frame', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  for (const tilt of [false, true]) {
    const meter = accelerometer();
    const storage = new Map([[logKey, { day: dayNumber(), learned: true, island: 1000 }], ['catboat-tilt-v1', tilt]]);
    const { run, touch, frame, labels, images } = await launch({ ...meter, storage });
    // Launch, restart on the first result frame, during the pan, then immediately again.
    for (const wait of [0, 0, 8, 0]) {
      for (let i = 0; i < wait; i++) frame();
      const before = run.g;
      touch('Start', 195, 375);
      // The first offshore passenger can now approach either rail.
      const side = run.g.side;
      if (tilt) {
        touch('End', 195, 375);
        assert.ok(run.tiltPending && !run.g.started);
        assert.equal(meter.listeners.size, 1);
        meter.send(0);
      } else {
        touch('Move', 195 - 70*side, 375);
        assert.equal(run.g.aim, -.5*side);
      }
      frame();
      const { g } = run;
      if (before.lost) {
        assert.notEqual(g, before);
        assert.ok(!images.some(image => image.width === 246*3 && image.height === 110*3));
      }
      assert.ok(g.started && g.drag && !run.result && !run.waiting && !run.paused);
      assert.ok(labels.includes(offshore) && !labels.includes(nearShore));
      assert.ok(Math.abs(g.time - .05) < 1e-8);
      assert.equal(g.aim, tilt ? 0 : -.5*side);
      assert.ok(!labels.includes('再来一局'));
      // Keep the same contact while reversing, through to the next spill.
      if (!tilt) touch('Move', 195 + 140*side, 375);
      for (let i = 0; i < 100 && !g.lost; i++) {
        if (tilt) meter.send(.35*side);
        frame();
        if (!i) assert.ok(g.aim * side > .8);
      }
      if (!tilt) touch('End', 195 + 140*side, 375);
      assert.ok(g.lost && run.result && labels.includes('再来一局'));
      assert.equal(meter.listeners.size, 0);
    }
  }
});

test('one continuous voyage keeps the highest title after returning to dolphin bay and can restart immediately', async t => {
  t.mock.method(Date, 'now', () => 126);
  const host = await launch();
  const { run, labels } = host;
  const { g } = run;
  const crossings = [];
  host.touch('Start', 195);
  for (let i = 0; i < 1201; i++) {
    const aim = Math.max(-1, Math.min(1, -3.5 * g.angle - .56 * g.omega));
    host.touch('Move', 195 + 140 * aim);
    host.frame();
    assert.equal(run.g, g);
    assert.ok(g.started && !g.lost && !run.paused && !run.result);
    assert.equal(run.log.rounds, 0);
    assert.doesNotMatch(labels.join(''), titlePattern);
    checkNoCounters(labels);
    assert.doesNotMatch(labels.join(' '), /再来一局|秒|今日|驶入|小船来接|还能送回|继续送猫|漂过来/);
    const sea = passage(g.time).area;
    if (sea.id !== 'harbor' && crossings.at(-1) !== sea.name) crossings.push(sea.name);
  }
  assert.ok(g.time > 60);
  assert.deepEqual(crossings, ['海豚湾', '落日海', '月光湾', '风暴海', '晨曦海', '海豚湾']);
  assert.equal(host.storage.has(logKey), false);
  // Sharing while sailing shows the island, never an unfinished score.
  const visit = asQuery(host.hooks.ShareAppMessage());
  assert.deepEqual(Object.keys(visit), ['cb', 'i']);
  assert.ok(readInvite(visit).visit);

  host.touch('Move', 335);
  for (let i = 0; i < 100 && !g.lost; i++) host.frame();
  host.touch('End', 335);
  assert.ok(g.lost);
  assert.match(labels.join(''), /传奇船长/);
  assert.equal(run.log.rounds, 1);
  assert.equal(run.result.count, g.count);
  assert.equal(run.best, g.count);
  assert.deepEqual(resultActions(run, layout(844, 53, 34)).map(action => action.key), ['share']);
  assert.equal(host.shares.length, 0);

  const button = shareButton(run);
  host.tap(button.x, button.y);
  assert.equal(host.shares.length, 1);
  assert.match(host.shares[0].title, /传奇船长/);
  const challenge = readInvite(asQuery(host.shares[0]));
  assert.equal(challenge.seed, dailyRoute(dayNumber()).seed);
  assert.equal(challenge.condition, g.condition);
  assert.equal(challenge.count, g.count);
  assert.equal(challenge.tenths, run.result.tenths);
  assert.equal(run.best, g.count);
  assert.equal(run.log.rounds, 1);
  host.touch('Start', 195);
  host.touch('Move', 125);
  host.frame();
  assert.notEqual(run.g, g);
  assert.equal(run.g.aim, -.5);
  assert.ok(run.g.started && !run.g.lost && run.g.time > 0);
  assert.equal(run.g.count, 4);
  assert.doesNotMatch(labels.join(''), titlePattern);
  assert.ok(!labels.includes('再来一局'));
});

test('opening a long voyage challenge never grants the sender’s title or score', async () => {
  const query = asQuery(shareInfo({ seed: 126, count: 39, tenths: 620 }));
  const host = await launch({ query });
  const { run, labels } = host;
  assert.equal(run.best, 0);
  assert.equal(run.log.rounds, 0);
  checkOpening(host, '好友接到 39 只', '左右滑动，稳住船');
  assert.deepEqual(resultActions(run, layout(844, 53, 34)), []);
  assert.doesNotMatch(labels.join(''), titlePattern);
  playTo(host, 6, g => {
    if (!g.lost) assert.doesNotMatch(labels.join(''), titlePattern);
  });
  assert.ok(run.g.time < 7);
  assert.match(labels.join(''), /见习水手/);
  assert.doesNotMatch(labels.join(''), /传奇船长/);
  assert.equal(run.best, 6);
  assert.equal(run.log.best, 6);
  assert.equal(run.log.rounds, 1);
  assert.deepEqual(resultActions(run, layout(844, 53, 34)).map(action => action.key), ['share']);
  assert.doesNotMatch(host.hooks.ShareAppMessage().title, /传奇船长/);
  assert.equal(Number(asQuery(host.hooks.ShareAppMessage()).n), 6);
  assert.equal(host.shares.length, 0);
});

test('crossing 100 deliveries awards the title without pausing or adding the island population', async t => {
  t.mock.method(Date, 'now', () => 1);
  const storage = new Map([[logKey, { day: dayNumber(), sailedToday: true, island: 300, bestDelivered: 36 }]]);
  const host = await launch({ storage });
  const { run, labels } = host;
  const { g } = run;
  assert.equal(run.deliveryTarget, 36);
  assert.equal(run.log.bestDelivered, 36);
  checkOpening(host, '左右滑动，稳住船');
  host.touch('Start', 195);
  let crossedAt = null;
  for (let i = 0; i < 4100 && !g.lost; i++) {
    host.touch('Move', 195 + 140 * Math.max(-1,Math.min(1,-3.5*g.angle - .56*g.omega)));
    host.frame();
    assert.equal(run.log.bestDelivered, Math.max(36, g.delivered));
    if (g.delivered < 100) {
      assert.ok(!run.delivery?.milestone);
      continue;
    }
    if (!crossedAt) {
      crossedAt = g.time;
      assert.ok(run.delivery.milestone);
      assert.ok(labels.includes('百猫船长！'));
    }
    if (g.time - crossedAt > 5) break;
  }
  assert.ok(crossedAt && g.time - crossedAt > 5);
  assert.equal(run.g, g);
  assert.ok(!run.paused && !run.result && !g.lost);
  tip(host);
  assert.ok(labels.includes('百猫船长'));
  assert.ok(labels.includes('送回 ' + g.delivered + ' 只猫'));
  assert.equal(storage.get(logKey).bestDelivered, g.delivered);
  assert.equal(storage.get(logKey).island, 300 + g.delivered);
  assert.ok(run.result.deliveryRecord);
  const card = host.hooks.ShareAppMessage();
  assert.match(card.title, /百猫船长/);
  assert.equal(readInvite(asQuery(card)).delivered, g.delivered);
  retry(host);
  assert.equal(run.deliveryTarget, g.delivered);
  assert.equal(run.g.delivered, 0);
  assert.equal(run.delivery, null);
  playTo(host, 7);
  assert.equal(run.result.deliveryRecord, false);
  assert.equal(storage.get(logKey).bestDelivered, g.delivered);
});

test('WeChat saves the guest, shares the finished voyage and opens a cold challenge on the same seed', async () => {
  const host = await launch();
  const { run, hooks, storage, shares } = host;
  const { g, seed } = run;
  assert.equal(run.log.mask, 0);
  assert.equal(hooks.ShareAppMessage().imageUrl, 'assets/catboat-cover.jpg');
  boardGuestAndTip(host);
  assert.equal(storage.get(logKey).mask, 1 << g.guest);
  const card = hooks.ShareAppMessage();
  assert.equal(card.imageUrl, 'assets/catboat-cover.jpg');
  assert.match(card.title, new RegExp((g.delivered ? '救回' + g.delivered : g.count) + '只'));
  assert.equal(Number(asQuery(card).d), g.delivered);
  assert.ok(card.query);
  assert.equal(shares.length, 0);
  for (let i = 0; i < 20; i++) host.frame();
  const ready = hooks.ShareAppMessage();
  assert.equal(ready.query, card.query);
  assert.equal(ready.imageUrl, 'wxfile://catboat.png');
  const share = shareButton(run);
  host.tap(share.x, share.y);
  assert.equal(shares.length, 1);
  assert.equal(shares[0].query, card.query);
  assert.equal(shares[0].imageUrl, ready.imageUrl);
  assert.equal(run.g, g);
  assert.equal(g.lost, true);
  retry(host);
  assert.equal(hooks.ShareAppMessage().imageUrl, 'assets/catboat-cover.jpg');
  assert.equal(shares.length, 1);
  assert.equal(run.log.mask, 1 << g.guest);

  const friend = await launch({ query: asQuery(shares[0]) });
  assert.equal(friend.run.rival.count, g.count);
  assert.equal(friend.run.rival.tenths, Number(g.time.toFixed(1)) * 10);
  assert.equal(friend.run.seed, seed);
  assert.equal(friend.run.best, 0);
  assert.equal(friend.run.log.mask, 0);
  const returning = await launch({ storage });
  assert.equal(returning.run.log.mask, 1 << g.guest);
  assert.equal(returning.run.best, g.count);
  checkOpening(returning, '左右滑动，稳住船');
});

test('cancelling or sliding from the share button never sends a challenge', async () => {
  const host = await launch();
  boardGuestAndTip(host);
  const { x, y } = shareButton(host.run);
  host.touch('Start', x, y);
  host.touch('Cancel', x, y);
  assert.equal(host.shares.length, 0);
  assert.equal(host.run.g.lost, true);
  host.touch('Start', x, y);
  host.touch('Move', x + 74, y);
  assert.equal(host.run.g.lost, false);
  assert.equal(host.run.g.started, true);
  assert.ok(host.run.g.aim > 0);
  host.touch('End', x + 74, y);
  assert.equal(host.shares.length, 0);
});

test('a quick WeChat flick uses the release point even without a move event', async () => {
  const host = await launch();
  host.touch('Start', 195);
  host.touch('End', 265);
  const { g } = host.run;
  assert.equal(g.aim, .5);
  assert.equal(g.drag, false);
  host.frame();
  assert.equal(g.aim, .5);
  host.touch('Start', 195);
  host.touch('Cancel', 55);
  assert.equal(g.aim, 0);
  host.hooks.Hide();
  host.hooks.Show();
  assert.ok(host.run.paused);
  host.touch('Start', 125);
  assert.equal(host.run.paused, false);
  assert.equal(g.aim, -.5);
});

test('a short swipe leaving the result button can restart on touch end alone', async () => {
  const host = await launch();
  boardGuestAndTip(host);
  const { x, y } = shareButton(host.run);
  host.touch('Start', x, y);
  host.touch('End', x - 84, y);
  assert.equal(host.shares.length, 0);
  assert.equal(host.run.g.started, true);
  assert.equal(host.run.g.lost, false);
  assert.equal(host.run.g.aim, -.6);
  assert.equal(host.run.g.drag, false);
});

test('a WeChat invitation received in play leaves the active voyage intact and applies on retry', async () => {
  const host = await launch();
  const { run, hooks } = host;
  const { g, seed, rival } = run;
  const target = { seed: (seed + 1) >>> 0, count: 17, tenths: 321 };
  host.tap(195, 650);
  host.frame();
  const elapsed = g.time;
  assert.ok(elapsed > 0);
  hooks.Hide();
  hooks.Show({ query: asQuery(shareInfo(target)) });
  assert.equal(run.g, g);
  assert.equal(g.time, elapsed);
  assert.equal(run.seed, seed);
  assert.equal(run.rival, rival);
  if (run.paused) host.tap(195, 650);
  boardGuestAndTip(host);
  assert.equal(run.seed, seed);
  assert.equal(run.best, g.count);
  retry(host);
  assert.equal(run.seed, target.seed);
  assert.equal(run.rival.count, target.count);
  assert.equal(run.best, g.count);
});

test('WeChat without local storage can still collect a guest, share and restart', async () => {
  const host = await launch({ storage: null });
  boardGuestAndTip(host);
  const { g } = host.run;
  assert.ok(host.labels.includes('本机暂时无法保存进度'));
  assert.doesNotMatch(host.labels.join(' '), /明天|永久解锁/);
  assert.ok(host.hooks.ShareAppMessage().query);
  retry(host);
  assert.equal(host.run.log.mask, 1 << g.guest);
  assert.equal(host.run.best, g.count);
});

test('three rounds before an offer, no automatic show and one optional trial per day', async () => {
  let loaded, closed, shown = 0, requests = 0;
  function video() {
    return {
      onLoad(fn) { loaded = fn; },
      onClose(fn) { closed = fn; },
      onError: noop,
      load() { requests++; loaded(); },
      show() { shown++; },
    };
  }
  const host = await launch({ video, adUnitId: 'adunit-test' });
  const reward = () => resultActions(host.run, layout(844,53,34)).find(a => a.key === 'reward');
  function lose() {
    host.touch('Start', 335);
    const { g } = host.run;
    for (let i = 0; i < 160 && !g.lost; i++) host.frame();
    host.touch('End', 335);
    assert.ok(g.lost);
  }
  lose();
  assert.equal(requests, 0);
  assert.equal(reward(), undefined);
  lose();
  assert.equal(requests, 1);
  assert.equal(reward(), undefined);
  lose();
  assert.equal(shown, 0);
  const button = reward();
  assert.ok(button);
  host.tap(button.x,button.y);
  assert.equal(shown,1);
  assert.equal(host.run.log.stars,false);
  closed({ isEnded: true });
  assert.equal(host.run.log.stars,true);
  assert.equal(host.storage.get(logKey).stars,true);
  assert.equal(reward(), undefined);
  lose();
  assert.equal(reward(), undefined);
  retry(host);
});

test('omitting the ad unit keeps the entire SDK path inactive, even after repeated retries', async () => {
  let attempts = 0;
  const host = await launch({video() { attempts++; }});
  for (let round = 0; round < 5; round++) {
    host.touch('Start', 335);
    for (let i = 0; i < 160 && !host.run.g.lost; i++) host.frame();
    host.touch('End', 335);
    assert.equal(host.run.log.rounds, round + 1);
    assert.equal(host.run.offer, false);
  }
  assert.equal(attempts, 0);
});

test('the first ordinary voyage shares the new daily sea and one extra cat unlocks the rainbow', async t => {
  let now = Date.parse('2026-12-28T09:00:00+08:00');
  t.mock.method(Date, 'now', () => now);
  const yesterday = await launch();
  const { storage } = yesterday;
  const { seed, log: { day } } = yesterday.run;
  playTo(yesterday, 7);
  now += 60000;
  retry(yesterday);
  assert.notEqual(yesterday.run.seed, seed);
  playTo(yesterday, 6);
  assert.equal(yesterday.run.log.best, 7);
  assert.equal(yesterday.run.rainbowAt, null);

  now += 86400000;
  const today = await launch({ storage });
  const { run } = today;
  assert.equal(run.log.previous.day, day);
  assert.equal(run.log.previous.count, 7);
  assert.equal(run.log.previous.seed, seed);
  const other = await launch();
  assert.equal(run.seed, dailyRoute(day + 1).seed);
  assert.equal(run.seed, other.run.seed);
  assert.equal(run.g.condition, other.run.g.condition);
  assert.notEqual(run.seed, seed);
  assert.equal(run.log.best, 0);
  playTo(today, 7, () => assert.equal(run.rainbowAt, null));
  assert.equal(run.result.rainbow, undefined);
  const buttons = resultActions(run, layout(844, 53, 34));
  const tied = await launch({ storage });
  assert.notEqual(tied.run.seed, dailyRoute(day + 1).seed);
  assert.equal(tied.run.g.condition, 0);
  assert.equal(tied.run.rainbowAt, null);
  retry(today);
  assert.notEqual(run.seed, seed);
  assert.equal(run.log.previous.count, 7);
  let first = null;
  playTo(today, 9, g => {
    if (g.count === 8 && first === null) first = g.clock;
    assert.equal(run.rainbowAt, first);
  });
  assert.ok(first > 0);
  assert.equal(run.result.rainbow, true);
  assert.deepEqual(resultActions(run, layout(844, 53, 34)), buttons);
  const challenge = readInvite(asQuery(shareInfo(run.result)));
  assert.equal(challenge.seed, run.seed);
  assert.equal(challenge.count, 9);
  assert.equal(challenge.tenths, run.result.tenths);
  assert.equal(challenge.rescue, run.result.rescue || undefined);
  const reopened = await launch({ storage });
  assert.equal(reopened.run.log.best, 9);
  assert.equal(reopened.run.log.previous.count, 7);
  assert.equal(reopened.run.rainbowAt, -Infinity);
});

test('friend seeds take priority without spending the daily sea or granting a rainbow for an invitation', async t => {
  let now = Date.parse('2026-12-28T11:00:00+08:00');
  t.mock.method(Date, 'now', () => now);
  const yesterday = await launch();
  playTo(yesterday, 7);
  const { seed } = yesterday.run;
  const invite = seed => asQuery(shareInfo({ seed, count: 30, tenths: 520 }));
  now += 86400000;
  const host = await launch({ storage: new Map(yesterday.storage), query: invite(41) });
  const { run } = host;
  assert.equal(run.seed, 41);
  assert.equal(run.log.best, 0);
  assert.equal(run.rainbowAt, null);
  playTo(host, 6);
  host.hooks.Show({ query: invite(42) });
  retry(host);
  assert.equal(run.seed, 42);
  playTo(host, 6);
  assert.equal(run.log.best, 6);
  assert.equal(run.rainbowAt, null);
  retry(host);
  assert.ok(!run.rival);
  assert.equal(run.seed, dailyRoute(run.log.day).seed);
  assert.equal(run.log.previous.count, 7);

  // A real local win during the invitation unlocks the rainbow without consuming the daily sea.
  const winner = await launch({ storage: yesterday.storage, query: invite(43) });
  playTo(winner, 8);
  assert.ok(winner.run.rainbowAt > 0);
  assert.equal(winner.run.log.best, 8);
  retry(winner);
  assert.equal(winner.run.seed, dailyRoute(winner.run.log.day).seed);
  assert.notEqual(winner.run.seed, seed);
  assert.equal(winner.run.rainbowAt, -Infinity);
});

test('a voyage resumed after Beijing midnight finishes on its original day and rolls over on retry', async t => {
  let now = Date.parse('2026-12-31T23:59:59+08:00');
  t.mock.method(Date, 'now', () => now);
  const host = await launch();
  const { run, hooks } = host;
  const { seed, g, log: { day } } = run;
  host.tap(195, 650);
  host.frame();
  hooks.Hide();
  now += 2000;
  hooks.Show({});
  assert.equal(run.g, g);
  assert.equal(run.log.day, day);
  playTo(host, 6);
  assert.equal(run.log.day, day);
  assert.equal(run.log.best, 6);
  retry(host);
  assert.equal(run.log.day, day + 1);
  assert.equal(run.log.best, 0);
  assert.equal(run.log.previous.day, day);
  assert.equal(run.log.previous.count, 6);
  assert.equal(run.seed, dailyRoute(day + 1).seed);
  assert.notEqual(run.seed, seed);
  assert.equal(run.rainbowAt, null);
});

test('an idle title rolls over without starting and hiding on the winning frame saves the rainbow', async t => {
  let now = Date.parse('2026-12-31T23:59:40+08:00');
  t.mock.method(Date, 'now', () => now);
  const first = await launch();
  playTo(first, 6);
  const { storage } = first;
  const { seed, log: { day } } = first.run;
  now += 10000;
  const title = await launch({ storage });
  const { run } = title;
  assert.equal(run.log.day, day);
  now += 15000;
  for (let i = 0; i < 22; i++) title.frame();
  assert.equal(run.log.day, day + 1);
  assert.equal(run.log.previous.count, 6);
  assert.equal(run.seed, dailyRoute(day + 1).seed);
  assert.notEqual(run.seed, seed);
  assert.equal(run.g.started, false);
  assert.equal(run.g.time, 0);
  assert.equal(run.rainbowAt, null);

  const g = boardThrough(title, 7);
  assert.equal(run.rainbowAt, g.clock);
  title.hooks.Hide();
  assert.equal(storage.get(logKey).best, 7);
  assert.equal(storage.get(logKey).rounds, 0);
  const reopened = await launch({ storage });
  assert.equal(reopened.run.log.best, 7);
  assert.equal(reopened.run.best, 7);
  assert.equal(reopened.run.rainbowAt, -Infinity);
  assert.notEqual(reopened.run.seed, seed);
});

test('real deliveries survive backgrounding, restart, a missed day and no duplicate credit on loss', async t => {
  let now = Date.parse('2026-12-27T13:00:00+08:00');
  t.mock.method(Date, 'now', () => now);
  const storage = new Map([[logKey, { day: dayNumber() - 1, island: 6, learned: true, mask: 127 }]]);
  const host = await launch({storage});
  assert.equal(host.run.log.island, 6);
  checkOpening(host, '左右滑动，稳住船');
  const g = boardThrough(host, host.run.g.nextPickup);
  assert.equal(g.delivered, 0);
  assert.equal(host.run.log.island, 6);
  const trip = g.transfer;
  const totals = new Set();
  let inTransit = false;
  for (let i = 0; g.delivered < 4 && i < 81; i++) {
    host.touch('Move', 195 + 140 * (-g.angle * 3.5 - g.omega * .56));
    host.frame();
    checkNoCounters(host.labels);
    assert.equal(g.cats.length, g.count - trip.jumps.length);
    assert.equal(g.delivered, trip.landed);
    assert.equal(host.run.log.island, 6 + trip.landed);
    totals.add(trip.landed);
    if (!g.delivered && trip.jumps.length === 1) inTransit = true;
  }
  assert.ok(inTransit);
  assert.deepEqual([...totals], [0,1,2,3,4]);
  assert.equal(g.delivered, 4);
  assert.equal(host.run.log.island, 10);
  assert.equal(host.run.log.bestDelivered, 4);
  assert.equal(g.cats.length + g.delivered, g.count);
  host.hooks.Hide();
  assert.equal(storage.get(logKey).island, 10);
  assert.equal(storage.get(logKey).bestDelivered, 4);
  host.hooks.Show();
  host.touch('Start', 195);
  tip(host);
  assert.equal(storage.get(logKey).island, 10);
  for (let i = 0; i < 22; i++) host.frame();
  assert.ok(!host.labels.some(s => s.includes('猫咪岛')));
  assert.ok(host.labels.includes('小木屋建好啦！'), host.labels.join(' '));
  retry(host);
  assert.equal(host.run.log.island, 10);
  now += 3 * 86400000;
  const returned = await launch({storage});
  assert.equal(returned.run.log.island, 10);
  assert.equal(returned.run.deliveryTarget, 4);
  checkOpening(returned, '左右滑动，稳住船');
});

test('a verified rescue waits for touch, can be sent back, and never grants progress from the snapshot', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-27T13:10:00+08:00'));
  const sender = await launch();
  sender.tap(195);
  for (let i = 0; i < 300 && !sender.run.g.lost; i++) sender.frame();
  assert.ok(sender.run.result.rescue);
  assert.equal(shareButton(sender.run).text, '请好友救船');
  const share = sender.hooks.ShareAppMessage();
  const query = asQuery(share);
  assert.match(share.title, /快救大橘/);
  const friend = await launch({ query });
  const {run} = friend;
  const g = run.g;
  assert.ok(run.waiting && run.rescue && g.time > 0 && g.count === 3 && g.cats[2].fat);
  checkRescueOpening(friend);
  const initial = structuredClone(g);
  friend.hooks.Hide();
  friend.hooks.Show({ query });
  for (let i = 0; i < 100; i++) friend.frame();
  assert.deepEqual(run.g, initial);
  friend.touch('Start', 195 - Math.sign(g.angle) * 84);
  assert.ok(!run.waiting && g.drag && !run.paused);
  for (let i = 0; i < 300; i++) {
    friend.touch('Move', 195 + 140 * (-g.angle * 3.5 - g.omega * .56));
    friend.frame();
  }
  assert.ok(!g.lost && g.time > sender.run.g.time && g.delivered > 0);
  assert.ok(friend.labels.includes('救回来了！'));
  tip(friend);
  assert.ok(run.result.extra > 0);
  checkRescueResult(friend);
  assert.equal(run.best, 0);
  assert.equal(run.log.best, 0);
  assert.equal(run.log.rounds, 0);
  assert.equal(run.log.island, 0);
  assert.equal(run.log.bestDelivered, 0);
  assert.equal(run.result.deliveryRecord, false);
  assert.equal(run.log.mask, 0);
  assert.equal(run.log.sailedToday, false);
  assert.equal(run.log.harborCleared, false);
  assert.equal(friend.storage.size, 0);
  assert.equal(friend.shares.length, 0);
  const button = shareButton(run);
  friend.tap(button.x, button.y);
  assert.ok(friend.shares[0].title.includes('多撑' + (run.result.extra / 10).toFixed(1) + '秒'));
  retry(friend);
  assert.equal(run.seed, dailyRoute(dayNumber()).seed);
  assert.ok(!run.rival && !run.rescue);
  const warm = await launch();
  warm.hooks.Show({query});
  assert.ok(warm.run.waiting);
  assert.deepEqual(warm.run.g, initial);
  const broken = await launch({ query: { ...query, r: query.r.slice(4) } });
  assert.ok(!broken.run.rescue && !broken.run.waiting);
  assert.equal(broken.run.seed, sender.run.seed);
  assert.equal(broken.run.g.count, 2);
  assert.equal(broken.run.g.time, 0);
});

function collect() {
  const events = [];
  return {
    reportEvent(id, data) { events.push({ id, ...data }); },
    events,
    ids: () => events.map(event => event.id),
    values: id => events.filter(e => e.id === id).map(e => e.expt_data),
  };
}

function sendRescue(host) {
  host.tap(195);
  for (let i = 0; i < 300 && !host.run.g.lost; i++) host.frame();
  const button = shareButton(host.run);
  assert.equal(button.text, '请好友救船');
  host.tap(button.x, button.y);
  return asQuery(host.shares.at(-1));
}

const rescueDay = Date.parse('2026-12-27T13:10:00+08:00');

test('a reply with a rescue shows the gain on a fresh launch and when returning to the sender', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const sender = await launch();
  const query = { ...sendRescue(sender), e: '26' };
  const cold = await launch({ query });
  sender.hooks.Hide();
  sender.hooks.Show({ query });
  sender.frame();
  checkRescueOpening(cold);
  assert.ok(cold.labels.includes('好友多撑了 2.6 秒，换你了！'));
  assert.deepEqual(sender.labels, cold.labels);
  assert.ok(sender.run.waiting);
  assert.deepEqual(sender.run.g, cold.run.g);
});

test('a reply without a rescue is visible before tapping through a personal or relay result', async t => {
  let now = rescueDay;
  t.mock.method(Date, 'now', () => now);
  const sender = await launch();
  const query = sendRescue(sender);
  const overnight = await launch({ query });
  const back = asQuery(shareInfo({ seed: 798199523, count: 10, tenths: 120, condition: 1, delivered: 4, extra: 37 }));
  for (const host of [sender, await launch({ query }), overnight]) {
    if (host !== sender) {
      assert.ok(host.run.waiting);
      host.tap(195);
      for (let i = 0; i < 300 && !host.run.g.lost; i++) host.frame();
      assert.ok(host.run.g.lost);
    }
    host.hooks.Hide();
    if (host === overnight) now += 86400000;
    host.hooks.Show({ query: back });
    host.frame();
    assert.ok(host.labels.includes('好友多撑了 3.7 秒，换你了！'), host.labels.join(' '));
    host.tap(195);
    assert.equal(host.run.rival.extra, 37);
    assert.ok(host.run.g.started && !host.run.g.lost && !host.run.rescue);
  }
});

test('cold handoff counts opening, first touch, actual save and reply once at distinct times', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const a = collect(), b = collect();
  const sender = await launch(a);
  const query = sendRescue(sender);
  const result = sender.run.result;
  const title = sender.shares[0].title;
  assert.ok(title.includes('只剩' + (result.rescueTenths / 10).toFixed(1) + '秒'));
  assert.deepEqual(a.ids(), []); // no bridge calls in a tap or frame
  sender.hooks.Hide();
  assert.deepEqual(a.ids(), ['cb_start','cb_end','cb_cats','cb_first_end','cb_rescue_offer','cb_rescue_share']);
  assert.deepEqual(a.values('cb_end'), [result.tenths]);
  assert.deepEqual(a.values('cb_cats'), [result.count]);

  const friend = await launch({ query, ...b });
  const { g, rescue } = friend.run;
  for (let i = 0; i < 3; i++) {
    friend.hooks.Show({ query });
    friend.frame();
    friend.hooks.Hide();
  }
  assert.deepEqual(b.ids(), ['cb_rescue_open']);
  assert.equal(g.time, rescue.from);
  assert.ok(friend.labels.some(s => s.includes('好友翻船前 ' + (result.rescueTenths / 10).toFixed(1))));
  friend.hooks.Show({ query });
  friend.touch('Start',195);
  for (let i = 0; i < 300; i++) {
    friend.touch('Move', 195 + 140 * (-g.angle * 3.5 - g.omega * .56));
    friend.frame();
  }
  assert.ok(rescue.saved);
  tip(friend);
  const button = shareButton(friend.run);
  friend.tap(button.x,button.y);
  friend.hooks.Hide();
  assert.deepEqual(b.ids(), ['cb_rescue_open','cb_start','cb_rescue_start','cb_saved','cb_end','cb_reply_share']);
  assert.deepEqual(b.values('cb_end'), [Math.round((g.time - rescue.from) * 10)]);
  assert.equal(friend.storage.size, 0);
  const back = asQuery(friend.shares[0]);
  assert.equal(+back.e, friend.run.result.extra);
  const reply = collect();
  const receiver = await launch({ ...reply, query: back });
  assert.equal(receiver.run.rival.extra, friend.run.result.extra);
  if (back.r) checkRescueOpening(receiver);
  else checkOpening(receiver, '好友多撑了 ' + (+back.e / 10).toFixed(1) + ' 秒，换你了！', '左右滑动，稳住船');
  receiver.hooks.Hide();
  assert.deepEqual(reply.ids(), [back.r ? 'cb_rescue_open' : 'cb_duel_open', 'cb_reply_open']);
  for (const event of [...a.events, ...b.events, ...reply.events]) {
    assert.deepEqual(Object.keys(event), ['id','expt_data']);
    assert.ok(Number.isSafeInteger(event.expt_data) && event.expt_data >= 0);
  }
});

test('queued rescue tap previews without costing any time, swipe can take over immediately', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const query = sendRescue(await launch());
  for (const swipe of [false, true]) {
    const stats = collect();
    const host = await launch(stats);
    const { run, hooks } = host;
    host.tap(195);
    host.frame();
    const original = run.g;
    hooks.Hide();
    hooks.Show({query});
    const queued = run.nextRival;
    hooks.Show({query});
    assert.ok(queued.rescue);
    assert.equal(run.nextRival, queued);
    assert.equal(run.g, original);
    host.tap(195);
    for (let i = 0; i < 300 && !run.g.lost; i++) host.frame();
    assert.ok(run.g.lost);
    host.touch('Start',195);
    assert.ok(run.waiting);
    const snapshot = structuredClone(run.g);
    if (!swipe) {
      host.touch('End',195);
      for (let i = 0; i < 40; i++) host.frame();
      assert.deepEqual(run.g,snapshot);
      hooks.Hide();
      assert.deepEqual(stats.values('cb_rescue_open'), [1]);
      assert.deepEqual(stats.values('cb_rescue_start'), []);
      hooks.Show({query});
      host.touch('Start',195);
    }
    host.touch('Move',125);
    assert.equal(run.g.aim,-.5);
    assert.equal(run.waiting,false);
    host.frame();
    tip(host);
    retry(host);
    hooks.Show({query});
    assert.ok(!run.nextRival && !run.rival);
    hooks.Hide();
    assert.deepEqual(stats.values('cb_rescue_start'), [1]);
    assert.deepEqual(stats.values('cb_rescue_open'), [1]);
  }
});

test('a corrupt rescue leaves results intact, counts a same-seed challenge and never a rescue', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const query = sendRescue(await launch());
  query.r = query.r.slice(4);
  const stats = collect(), host = await launch(stats);
  playTo(host,6);
  const before = host.run.result;
  host.hooks.Hide();
  host.hooks.Show({query});
  host.hooks.Show({query});
  assert.equal(host.run.result, before);
  assert.ok(host.run.nextRival && !host.run.nextRival.rescue);
  retry(host);
  assert.equal(host.run.seed, +query.s);
  host.hooks.Hide();
  assert.deepEqual(stats.values('cb_duel_open'), [1]);
  assert.deepEqual(stats.values('cb_duel_start'), [1]);
  assert.ok(!stats.ids().includes('cb_rescue_open'));
  assert.ok(!stats.ids().includes('cb_rescue_start'));
});

test('first replay uses real elapsed time across a cold restart, never pause or swipe cancellation', async t => {
  let now = rescueDay;
  t.mock.method(Date, 'now', () => now);
  for (const wait of [30000,30001,-50]) {
    const stats = collect();
    const host = await launch(stats);
    const { hooks, storage } = host;
    assert.deepEqual(stats.ids(), []);
    playTo(host, 6);
    const {x,y} = shareButton(host.run);
    host.touch('Start',x,y);
    host.touch('Cancel',x,y);
    hooks.Hide();
    now += wait;
    const next = await launch({ ...stats, storage });
    next.tap(195);
    next.hooks.Hide();
    next.hooks.Show();
    next.touch('Start', 335);
    for (let i=0; i<180 && !next.run.g.lost; i++) next.frame();
    next.touch('End', 335);
    assert.ok(next.run.g.lost);
    retry(next);
    next.hooks.Hide();
    assert.deepEqual(stats.values('cb_first_retry'), wait === 30000 ? [1] : []);
    assert.deepEqual(stats.values('cb_first_end'), [1]);
    assert.equal(stats.values('cb_start').length, 3);
    assert.ok(!stats.ids().some(id=>id.endsWith('_share')));
    now = rescueDay;
  }
});

test('a failed or rejected report cannot change the physical voyage, menu or retry', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const baseline = await launch();
  const seen = [];
  const reporting = await launch({ storage: null, reportEvent(id) {
    seen.push(id);
    if (seen.length % 2) throw Error('unavailable');
    return Promise.reject(Error('offline'));
  }});
  for (const host of [baseline, reporting]) {
    host.hooks.ShareAppMessage();
    host.touch('Start', 195);
    for (let i=0; i<130; i++) {
      host.touch('Move', 195 + 25 * Math.sin(i/9));
      host.frame();
    }
    host.touch('End',195);
    for (let i=0; i<300 && !host.run.g.lost; i++) host.frame();
    assert.ok(host.run.g.lost);
    const {x,y} = shareButton(host.run);
    host.touch('Start',x,y);
    host.touch('End',x - 84,y);
    host.hooks.Hide();
  }
  assert.deepEqual(reporting.run.g, baseline.run.g);
  assert.ok(seen.includes('cb_menu') && seen.includes('cb_end'));
  assert.equal(seen.filter(id=>id==='cb_start').length,2);
  assert.ok(!seen.some(id=>id.endsWith('_share')));
  assert.ok(!reporting.shares.length);
});

test('a failed handoff reports no save, reply or personal cats, even on repeated foreground events', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const query = sendRescue(await launch());
  const stats = collect();
  const host = await launch({ query, ...stats });
  const direction = Math.sign(host.run.g.angle) || 1;
  host.touch('Start', 195 + 140 * direction);
  for (let i = 0; i < 100 && !host.run.g.lost; i++) host.frame();
  assert.equal(host.run.result.extra, 0);
  checkRescueResult(host);
  host.hooks.Hide();
  host.hooks.Show({ query });
  host.hooks.Hide();
  assert.deepEqual(stats.values('cb_rescue_open'), [1]);
  assert.deepEqual(stats.values('cb_rescue_start'), [1]);
  assert.deepEqual(stats.values('cb_saved'), []);
  assert.deepEqual(stats.values('cb_cats'), []);
  assert.deepEqual(stats.values('cb_first_end'), []);
  assert.notEqual(shareButton(host.run).text, '发回给好友');
});

test('normal callbacks flush without backgrounding, and menu and button invitations have separate counts', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const stats = collect();
  const host = await launch(stats);
  playTo(host, 6);
  const { x, y, text } = shareButton(host.run);
  assert.equal(text, '挑战好友');
  host.tap(x, y);
  host.hooks.ShareAppMessage();
  assert.deepEqual(stats.events, []);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.deepEqual(stats.values('cb_start'), [1]);
  assert.deepEqual(stats.values('cb_duel_share'), [1, 1]);
  assert.deepEqual(stats.values('cb_menu'), [1]);
  assert.deepEqual(stats.values('cb_rescue_offer'), []);
  const before = stats.events.length;
  host.hooks.Hide();
  assert.equal(stats.events.length, before);
});

test('configured scene IDs match button attribution through a real rescue, reply and fresh challenge', async t => {
  t.mock.method(Date, 'now', () => rescueDay);
  const byId = new Map(Object.entries(branches).map(([key,id]) => [id,key]));
  assert.equal(byId.size, 11);
  const records = [], legacy = [];
  const api = {
    reportEvent(name) { legacy.push(name); },
    reportUserBehaviorBranchAnalytics({ branchId, eventType, branchDim }) {
      records.push([byId.get(branchId),eventType,branchDim].filter(v => v !== undefined));
    },
  };
  const sender = await launch(api);
  const invite = sendRescue(sender);
  assert.equal(invite.wxgamebranchid, branches.share);
  assert.equal(invite.wxgamebranchdim, '1');
  assert.ok(sender.shares[0].query.length <= 1024);
  const menu = asQuery(sender.hooks.ShareAppMessage());
  assert.equal(menu.wxgamebranchid, undefined);
  assert.deepEqual(readInvite(menu), readInvite(invite));
  sender.hooks.Hide();
  assert.deepEqual(records.splice(0).filter(e => ['share','menu'].includes(e[0])), [
    ['share',1,'1'], ['share',2,'1'], ['menu',2,'1'],
  ]);

  const friend = await launch({ query: invite, ...api });
  friend.hooks.Show({ query: invite });
  const { g } = friend.run;
  assert.ok(friend.run.waiting);
  friend.touch('Start',195);
  for (let i=0; i<300; i++) {
    friend.touch('Move',195 + 140 * (-g.angle * 3.5 - g.omega * .56));
    friend.frame();
  }
  tip(friend);
  const { x, y } = shareButton(friend.run);
  friend.tap(x, y);
  friend.hooks.Hide();
  const reply = asQuery(friend.shares[0]);
  assert.equal(reply.wxgamebranchid, branches.share);
  assert.equal(reply.wxgamebranchdim, '2');
  assert.equal(+reply.e, friend.run.result.extra);
  assert.deepEqual(records.splice(0), [
    ['rescue',1], ['voyage',1], ['rescue',2], ['saved',1], ['saved',2], ['voyage',2],
    ['duration',1,String(Math.round(g.time - friend.run.rescue.from))], ['share',1,'2'], ['share',2,'2'],
  ]);

  const receiver = await launch({ query: reply, ...api });
  receiver.tap(195);
  receiver.hooks.Hide();
  assert.deepEqual(records.splice(0).filter(e => e[0] === 'reply'), [['reply',1],['reply',2]]);
  const normal = await launch(api);
  playTo(normal, 6);
  const challenge = shareButton(normal.run);
  normal.tap(challenge.x, challenge.y);
  normal.hooks.Hide();
  assert.equal(asQuery(normal.shares[0]).wxgamebranchdim, '3');
  assert.deepEqual(records.filter(e => e[0] === 'share'), [['share',1,'3'],['share',2,'3']]);
  assert.deepEqual(legacy, []);
});

test('either control clears one introductory skiff once and keeps both old invitation routes', async t => {
  let now = Date.parse('2026-12-29T09:00:00+08:00');
  t.mock.method(Date, 'now', () => now);
  for (const tilt of [false, true]) {
    const meter = accelerometer();
    const host = await launch(meter);
    const { run, storage, labels, frame, touch, hooks } = host;
    const { g } = run;
    assert.equal(g.short, false);
    if (tilt) {
      chooseMode(host, 'tilt');
      meter.send(0);
      frame();
    }
    touch('Start', 195);
    let home = false, charging = false, earned = false, atSea = false;
    assert.equal(g.count, 2);
    for (let i = 0; i < 310 && g.count < 7; i++) {
      const aim = Math.max(-1, Math.min(1, -3.5 * g.angle - .56 * g.omega));
      if (tilt) meter.send(.294 * aim + .026 * Math.sign(aim));
      else touch('Move', 195 + 140 * aim);
      frame();
      assert.ok(run.g === g && g.drag && !g.lost && !run.paused && !run.result);
      if (tilt) assert.equal(meter.listeners.size, 1);
      const trip = g.transfer;
      if (trip?.lesson) {
        assert.equal(g.sweep, null);
        assert.equal(trip.lesson.delay, 0);
        assert.ok(!labels.includes('大橘，该回家啦！'));
        if (trip.lesson.progress < 1) {
          assert.ok(labels.includes('稳住！') && !labels.includes('稳住了！'));
          assert.ok(!trip.lastPose && g.cats.includes(trip.lastCat));
          charging = true;
        } else if (!trip.lastPose) {
          assert.ok(charging && !labels.includes('稳住！'));
          assert.equal(g.delivered, 0);
          assert.equal(run.log.learned, false);
          earned = true;
        }
      }
      if (labels.includes('第一关过啦！')) {
        assert.ok(earned);
        assert.ok(labels.includes('4 只猫都到家啦！'));
        assert.ok(!labels.includes(offshore));
        assert.equal(g.delivered, 4);
        assert.ok(g.homeAt >= 6 && g.homeAt <= 8);
        assert.equal(run.log.rounds, 0);
        home = true;
      }
      if (labels.includes(offshore)) {
        assert.ok(home && g.homeAt != null && g.count > 4);
        assert.ok(!labels.includes('浪来了！'));
        atSea = true;
      }
      assert.equal(run.log.harborCleared, g.homeAt != null);
    }
    assert.ok(home && atSea && g.count === 7 && g.cats.length === 3);
    assert.doesNotMatch(labels.join(''), /第[一二]关/);
    assert.equal(run.log.island, 4);
    assert.equal(run.log.bestClears, 0);
    assert.equal(g.clears, 0);
    assert.equal(run.shore.flag, false);
    assert.equal(storage.has(logKey), false);
    hooks.Hide();
    assert.ok(storage.get(logKey).harborCleared);
    const replay = await launch({ storage });
    assert.equal(replay.run.g.short, true);
    assert.ok(replay.labels.includes(offshore));
    assert.ok(!replay.run.g.teachBalance);
    assert.ok([8,9].includes(replay.run.g.nextPickup));
    assert.equal(replay.run.g.harborSize, 0);
    const full = await launch({ storage, query: asQuery(shareInfo({seed: 42, count: 10, tenths: 117})) });
    assert.equal(full.run.g.short, false);
    assert.equal(full.run.g.harborSize, 12);
    const quick = await launch({ query: asQuery(shareInfo({seed: 42, count: 12, tenths: 150, short: true})) });
    assert.equal(quick.run.g.short, true);
    assert.equal(quick.run.g.harborSize, 9);
    now += 86400000;
    const tomorrow = await launch({ storage });
    assert.equal(tomorrow.run.g.short, true);
    assert.ok(tomorrow.labels.includes(offshore));
    assert.equal(tomorrow.run.log.island, 4);
  }
});

test('a rare offshore clear stays on the same clock and is remembered after the eventual spill', async t => {
  // This route reaches the gold boat after two full sets of individual jumps.
  let now = 418 * 4294967296 + 462;
  t.mock.method(Date, 'now', () => now);
  const storage = new Map([[logKey, { day: dayNumber(), sailedToday: true }]]);
  const host = await launch({ storage });
  const { g } = host.run;
  assert.equal(host.run.seed, 462);
  host.touch('Start', 195);
  let sawStar = false, sawApproach = false;
  for (let i = 0; i < 375; i++) {
    host.touch('Move', 195 + 140 * Math.max(-1, Math.min(1, -3.5*g.angle - .56*g.omega)));
    for (let j = 0; j < 2; j++) {
      host.frame();
      assert.ok(g.drag && !g.lost && host.run.g === g && !host.run.paused && !host.run.result);
      assert.equal(host.run.log.rounds, 0);
      assert.equal(host.run.log.island, g.delivered);
      sawApproach ||= !!g.sweep && host.labels.includes('稳住！');
      if (host.labels.some(s => s.includes('救援之星'))) {
        assert.equal(g.clears, 1);
        assert.ok(g.clearAt != null && Number.isFinite(host.run.rainbowAt));
        sawStar = true;
      }
    }
  }
  assert.ok(sawApproach && sawStar && g.clearAt > 33 && g.cats.length > 0);
  assert.ok(host.run.shore.flag && host.run.shore.lamp);
  assert.ok(host.run.shore.fresh & 8);
  assert.equal(g.delivered, 16);
  assert.equal(host.run.log.bestClears, 1);
  assert.ok(host.labels.includes('全员获救'));
  tip(host);
  assert.ok(host.labels.includes('救援之星'));
  assert.ok(host.labels.some(s => s.includes('全员获救')));
  assert.equal(host.run.result.clears, 1);
  assert.equal(host.run.log.rounds, 1);
  const card = host.hooks.ShareAppMessage();
  assert.match(card.title, /外海全员获救/);
  assert.equal(readInvite(asQuery(card)).clears, undefined);
  assert.equal(storage.get(logKey).bestClears, 1);
  retry(host);
  assert.equal(host.run.g.clears, 0);
  assert.equal(host.run.g.clearAt, null);
  now += 86400000;
  const tomorrow = await launch({ storage });
  assert.equal(tomorrow.run.log.bestClears, 1);
  assert.ok(tomorrow.run.shore.flag && tomorrow.run.shore.lamp);
  assert.equal(tomorrow.run.shore.fresh, 0);
  assert.equal(tomorrow.run.g.clears, 0);
  assert.equal(tomorrow.run.log.harborCleared, false);
});

test('slide and tilt both drive one jump at a time, save landed cats and restart without a detour', async t => {
  t.mock.method(Date, 'now', () => 418 * 4294967296 + 1);
  for (const tilt of [false, true]) {
    const meter = accelerometer();
    const storage = new Map([[logKey, { day:dayNumber(), learned:true, sailedToday:true, island:8 }]]);
    const host = await launch({ ...meter, storage });
    const { run, touch, frame, hooks, labels } = host;
    const g = run.g;
    if (tilt) {
      chooseMode(host, 'tilt');
      meter.send(0);
      frame();
    }
    touch('Start', 195);
    const jumps = new Set();
    for (let i = 0; i < 300 && !g.lost && g.delivered < 4; i++) {
      const aim = Math.max(-1, Math.min(1, -3.5*g.angle - .56*g.omega));
      if (tilt) meter.send(.294 * aim + .026 * Math.sign(aim));
      else touch('Move', 195 + 140 * aim);
      frame();
      for (const label of labels) if (/^×\d$/.test(label)) jumps.add(label);
      assert.equal(run.log.island, 8 + g.delivered);
      assert.equal(run.log.bestDelivered, g.delivered);
      assert.ok(!run.paused && !g.haul && !g.hauled);
    }
    assert.deepEqual([...jumps], ['×1','×2','×3','×4']);
    assert.ok(!g.lost && g.delivered === 4 && g.transfer.landed === 4);
    for (let i = 0; i < 90 && !g.lost; i++) {
      if (tilt) meter.send(.46);
      else touch('Move', 335);
      frame();
    }
    touch('End', 335);
    assert.ok(g.lost && labels.includes('送回 4 只猫'), labels.join(' '));
    const invite = readInvite(asQuery(hooks.ShareAppMessage()));
    assert.equal(invite.chain, true);
    assert.equal(invite.delivered, 4);
    assert.equal(invite.hauled, undefined);
    hooks.Hide();
    assert.equal(storage.get(logKey).island, 12);
    hooks.Show({});
    touch('Start', 195);
    if (tilt) meter.send(0);
    frame();
    assert.ok(run.g !== g && run.g.short && run.g.started && !run.paused);
    assert.equal(run.g.transfer, null);
    assert.equal(run.log.island, 12);
  }
});

test('WeChat keeps a missed kitten and lets only a delivered kitten captain tomorrow’s boat', async t => {
  let now = Date.parse('2026-12-30T13:00:00+08:00');
  t.mock.method(Date, 'now', () => now);
  const newSave = () => new Map([[logKey, { day:dayNumber(), learned:true, island:44, mask:0 }]]);
  const missed = newSave(), saved = newSave();

  async function sail(storage, tiltFrames) {
    const host = await launch({ storage });
    host.touch('Start', 195);
    const g = host.run.g;
    let trip, held = 0, aim = 0;
    for (let i = 0; i < 410 && !g.lost; i++) {
      // Steer at 150 ms intervals. Deliberately oversteer after the first jump.
      if (i % 3 === 0) aim = Math.round(12 * Math.max(-1, Math.min(1, -3.5 * g.angle - .56 * g.omega))) / 12;
      const x = trip?.jumps.length && (held++ < tiltFrames || trip.arrived) ? 1 : aim;
      host.touch('Move', 195 + 140 * x);
      host.frame();
      if (g.transfer?.kitten) trip ||= g.transfer;
    }
    host.hooks.Hide();
    return trip;
  }

  assert.equal((await sail(missed, 14)).landed, 3);
  assert.equal(missed.get(logKey).waitingGuest, 2);
  assert.equal(missed.get(logKey).mask, 0);
  assert.equal((await sail(saved, 0)).landed, 4);
  assert.equal(saved.get(logKey).reunited, 2);
  assert.equal(saved.get(logKey).mask, 4);

  now += 86400000;
  const retry = await launch({ storage:missed });
  assert.equal(retry.run.g.guest, 2);
  assert.equal(retry.run.g.pilot, undefined);
  const helped = await sail(saved, 10);
  assert.equal(helped.pilot.guest, 2);
  assert.ok(helped.turnAt);
  assert.equal(helped.landed, 4);
  assert.equal(saved.get(logKey).waitingGuest, undefined);
  assert.equal(saved.get(logKey).reunited, 3);
  assert.equal(saved.get(logKey).mask, 12);
});
