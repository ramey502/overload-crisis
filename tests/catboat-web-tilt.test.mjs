import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebTilt } from '../labs/catboat/web-tilt.mjs';

function phone(requestPermission) {
  const store = new Map();
  const win = Object.assign(new EventTarget(), {
    navigator: { maxTouchPoints: 5 }, isSecureContext: true,
    screen: { orientation: { angle: 0 } },
    DeviceOrientationEvent: { requestPermission },
    localStorage: { getItem: k => store.get(k), setItem: (k,v) => store.set(k,v) },
  });
  const emit = (type, fields) => win.dispatchEvent(Object.assign(new Event(type), fields));
  const sample = (beta, gamma) => emit('deviceorientation', { beta, gamma });
  const lift = (isPrimary = true) => emit('pointerup', { isPrimary });
  return { win, emit, lift, sample };
}

test('H5 only offers tilt on secure touch devices that expose orientation', () => {
  const { win } = phone();
  for (const props of [{navigator:{maxTouchPoints:0}}, {isSecureContext:false},
    {DeviceOrientationEvent:undefined}, {matchMedia:()=>({matches:true})}]) {
    assert.equal(createWebTilt({...win, ...props}), undefined);
  }
  const tilt = createWebTilt(win);
  assert.equal(tilt.read(), false);
  tilt.write(true);
  assert.equal(createWebTilt(win).read(), true);
  tilt.write(false);
  assert.equal(tilt.read(), false);
  Object.defineProperty(win,'localStorage',{get(){throw Error('private browsing');}});
  tilt.write(true);
  assert.equal(tilt.read(), false);
});

test('H5 sends signed screen gravity for portrait, tilted, landscape and inverted devices', () => {
  const { win, sample } = phone();
  const samples = [];
  const off = createWebTilt(win).start(x => samples.push(x), assert.fail);
  sample(null, 20);
  sample(12, NaN);
  sample(0, 15);
  sample(0, -15);
  sample(60, 30);
  sample(120, -30);
  win.screen.orientation.angle = 90;
  sample(30, 0);
  win.screen.orientation.angle = 270;
  sample(30, 0);
  win.screen.orientation.angle = 180;
  sample(0, 30);
  off();
  sample(0, 10);
  assert.deepEqual(samples.map(x=>Math.round(x*1000)), [259,-259,250,250,500,-500,-500]);
});

test('iOS requests permission on first primary release only, and does not listen before grant', async () => {
  let asked = 0;
  const { win, lift, sample } = phone(async () => { asked++; return 'granted'; });
  const tilt = createWebTilt(win);
  let count = 0;
  const start = () => tilt.start(() => count++, assert.fail);
  const first = start();
  lift(false);
  sample(0, 10);
  assert.equal(asked, 0);
  lift();
  sample(0, 10);
  assert.equal(asked, 1);
  assert.equal(count, 0);
  await Promise.resolve();
  sample(0, 10);
  first();
  const second = start();
  sample(0, 10);
  lift();
  second();
  assert.equal(asked, 1);
  assert.equal(count, 2);
});

test('a cancelled, denied or obsolete permission request never leaves tilt active', async () => {
  for (const outcome of ['cancel','denied','rejected','stop','grant-after-stop']) {
    let failed = 0, asked = 0;
    const { win, emit, lift, sample } = phone(async () => {
      asked++;
      if (outcome === 'rejected') throw Error('permission denied');
      return outcome === 'grant-after-stop' ? 'granted' : 'denied';
    });
    const tilt = createWebTilt(win);
    const off = tilt.start(assert.fail, () => failed++);
    if (outcome === 'stop') off();
    if (outcome === 'cancel') emit('pointercancel', { isPrimary: true });
    lift();
    if (outcome === 'grant-after-stop') off();
    await Promise.resolve();
    assert.equal(tilt.permissionPending, false);
    sample(0, 12);
    assert.equal(asked, ['stop','cancel'].includes(outcome) ? 0 : 1);
    assert.equal(failed, outcome.includes('stop') ? 0 : 1);
  }
});

test('H5 suspends the sensor timeout only while the current permission prompt is open', async () => {
  const prompts = [];
  const { win, lift, sample } = phone(() => new Promise(resolve => prompts.push(resolve)));
  const tilt = createWebTilt(win);
  const old = tilt.start(assert.fail, assert.fail);
  assert.equal(tilt.permissionPending, false);
  lift();
  assert.equal(tilt.permissionPending, true);
  old();
  assert.equal(tilt.permissionPending, false);
  let received = 0;
  const off = tilt.start(() => received++, assert.fail);
  lift();
  prompts[0]('granted');
  await Promise.resolve();
  assert.equal(tilt.permissionPending, true);
  sample(0, 15);
  assert.equal(received, 0);
  prompts[1]('granted');
  await Promise.resolve();
  assert.equal(tilt.permissionPending, false);
  sample(0, 15);
  assert.equal(received, 1);
  off();
});

test('a browser reporting unavailable orientation fails once and releases its listener', () => {
  const { win, sample } = phone();
  let failures = 0;
  const off = createWebTilt(win).start(assert.fail, () => failures++);
  sample(null, null);
  sample(null, null);
  sample(0, 15);
  off();
  assert.equal(failures, 1);
});
