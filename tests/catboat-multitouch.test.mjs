import test from 'node:test';
import assert from 'node:assert/strict';
import { startWechat } from '../labs/catboat/wechat.mjs';
import { layout, resultActions, settingsLayout } from '../labs/catboat/view.mjs';

const view = layout(844, 53, 34);
const noop = () => {};
const gradient = () => ({ addColorStop: noop });
function canvas(labels = []) {
  const ctx = new Proxy({
    globalAlpha: 1, createLinearGradient: gradient, createRadialGradient: gradient,
    measureText: text => ({ width: String(text).length * 9 }),
    fillText: text => labels.push(text),
  }, { get: (target, key) => target[key] ?? noop });
  return Object.assign(new EventTarget(), { getContext: () => ctx, dataset: {} });
}

const point = (identifier, clientX, clientY = 650) => ({ identifier, clientX, clientY });
async function wechat(motion) {
  const hooks = {}, shares = [];
  const wx = {
    ...motion,
    createCanvas: () => canvas(),
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, safeArea: { top: 47, bottom: 810 } }),
    shareAppMessage: card => shares.push(card),
  };
  for (const key of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'Hide', 'Show'])
    wx['on' + key] = fn => { hooks[key] = fn; };
  let tick, now = 0;
  const game = await startWechat(wx, fn => { tick = fn; }, {});
  const frame = () => tick(now += 50);
  const send = (key, ...points) => hooks['Touch' + key]({ changedTouches: points });
  frame();
  return { run: game.run, hooks, frame, send, shares };
}

test('WeChat lets a second finger pause a held slide without resuming on stale touches', async () => {
  const { run, frame, send } = await wechat();
  const { g } = run;
  send('Start', point(0, 265));
  frame();
  const at = g.time;
  send('Start', point(1, 79, view.top), point(2, 195));
  assert.ok(run.paused && !run.settingsOpen && !g.drag);
  send('Move', point(0, 55), point(1, 335));
  send('End', point(1, 55), point(2, 55));
  send('Start', point(1, 79, view.top));
  send('End', point(0, 55), point(1, 55));
  frame();
  frame();
  assert.ok(run.paused && !g.drag && g.time === at && g.aim === .5);
  send('Start', point(0, 125));
  assert.ok(!run.paused && g.drag && g.aim === -.5);
});

test('only the second finger can hit settings and neither gesture leaks into the panel', async () => {
  const { run, send, hooks } = await wechat();
  const { g } = run;
  const { music, close } = settingsLayout(view, false);
  send('Start', point(0, 125));
  send('Start', point(1, 32, view.top + 24)); // Just outside the gear.
  send('Move', point(1, 79, view.top));
  send('Start', point(2, 32, view.top));
  assert.ok(!run.paused && !run.settingsOpen && g.aim === -.5);
  send('Cancel', point(1, 335));
  hooks.TouchEnd({ touches: [point(0, 55)] }); // Missing changedTouches for finger 2.
  assert.ok(g.drag && g.aim === -.5);
  send('Move', point(0, 265));
  assert.equal(g.aim, .5);
  // Some hosts send all current fingers. The old contact may not fire again.
  hooks.TouchStart({ touches: [point(0, 79, view.top), point(1, 32, view.top)] });
  assert.ok(run.paused && run.settingsOpen && !g.drag);
  send('End', point(0, 55));
  send('Start', point(2, music.x, music.y), point(3, close.x, close.y));
  send('End', point(2, 195), point(3, 195), point(1, 55));
  assert.ok(run.settingsOpen && run.sound.musicEnabled && g.aim === .5);
  send('Start', point(0, close.x, close.y));
  send('End', point(0, 335));
  assert.ok(!run.settingsOpen && !run.paused && !g.drag && g.aim === .5);
});

test('a spill while still holding the rail cannot turn a secondary tap into a replay or a share', async () => {
  const { run, send, frame, shares } = await wechat();
  const { g } = run;
  send('Start', point(0, 335));
  for (let i = 0; !g.lost && i < 180; i++) frame();
  assert.ok(g.lost);
  const { x, y } = resultActions(run, view).find(button => button.key === 'share');
  for (const other of [point(1, 195), point(1, x, y), point(1, 32, view.top)]) {
    send('Start', other);
    send('End', other);
    assert.ok(run.g === g && !run.settingsOpen && !shares.length);
  }
  send('End', point(0, 335));
  send('Start', point(0, x, y));
  send('Start', point(1, 195));
  send('Move', point(1, 55));
  send('Cancel', point(1, 55));
  send('End', point(0, x, y));
  assert.ok(run.g === g && shares.length === 1);
  send('Start', point(0, 195));
  assert.ok(run.g !== g && run.g.drag);
});

test('WeChat clears captures on hide or global cancellation and accepts reused touch IDs', async () => {
  const { run, hooks, send } = await wechat();
  send('Start', point(0, 125), point(1, 335));
  hooks.Hide();
  hooks.Show();
  send('Move', point(0, 55), point(1, 335));
  assert.ok(run.paused && !run.g.drag && run.g.aim === -.5);
  send('Start', point(1, 265));
  assert.ok(!run.paused && run.g.drag && run.g.aim === .5);
  hooks.TouchCancel();
  assert.ok(!run.g.drag);
  send('Start', point(1, 195));
  assert.ok(run.g.drag && run.g.aim === 0);
});

test('a secondary finger alongside the tilt start gesture cannot steer or pause', async () => {
  let sample;
  const { run, send, frame } = await wechat({
    getStorageSync: key => key === 'catboat-tilt-v1',
    startAccelerometer: noop, stopAccelerometer: noop,
    onAccelerometerChange: fn => { sample = fn; }, offAccelerometerChange: noop,
  });
  send('Start', point(0, 195));
  sample({ x: 0 });
  frame();
  sample({ x: .25 });
  frame();
  const aim = run.g.aim;
  assert.ok(run.tilt.enabled && run.g.drag && aim > .5);
  send('Start', point(1, 79, view.top));
  send('Move', point(1, 55));
  send('End', point(1, 55), point(0, 55));
  assert.ok(!run.paused && run.g.aim === aim);
  send('Start', point(0, 79, view.top));
  assert.ok(run.paused);
});

test('H5 forwards secondary touch controls, rejects orphan pointers and clears captures on blur', async t => {
  const labels = [], screen = canvas(labels);
  const document = Object.assign(new EventTarget(), {
    querySelector: () => screen, createElement: () => canvas(),
  });
  let tick, now = 0;
  const globals = {
    window: new EventTarget(), document, location: { protocol: 'file:', search: '' },
    innerWidth: 780, innerHeight: 1688, devicePixelRatio: 2,
    getComputedStyle: () => ({ paddingTop: '94px', paddingBottom: '68px' }),
    requestAnimationFrame: fn => { tick = fn; },
    Image: class { set src(value) { this.onload(); } },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
    globalThis[key] = value;
  }
  await import('../labs/catboat/web.mjs');
  assert.equal(screen.dataset.ready, 'yes');
  function emit(name, id, clientX, clientY = 650) {
    screen.dispatchEvent(Object.assign(new Event(name), {
      pointerType: 'touch', button: 0, pointerId: id, isPrimary: id === 1,
      clientX: clientX * 2, clientY: clientY * 2,
    }));
  }
  function frame() {
    labels.length = 0;
    tick(now += 50);
    return labels.join('');
  }
  emit('pointerdown', 2, 32, view.top);
  emit('pointerup', 2, 32, view.top);
  assert.doesNotMatch(frame(), /设置/);
  emit('pointerdown', 1, 265);
  emit('pointerdown', 2, 79, view.top);
  emit('pointerup', 1, 55);
  emit('lostpointercapture', 1);
  emit('pointercancel', 2);
  assert.match(frame(), /轻触继续/);
  emit('pointerdown', 1, 125);
  emit('pointerdown', 2, 335);
  window.dispatchEvent(new Event('blur'));
  emit('pointerdown', 1, 195);
  emit('pointerdown', 2, 32, view.top);
  assert.match(frame(), /设置/);
});
