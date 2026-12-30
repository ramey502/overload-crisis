import test from 'node:test';
import assert from 'node:assert/strict';
import { createReward, inRewardGroup } from '../labs/catboat/reward.mjs';

function host() {
  const calls = { created: [], load: 0, show: 0 };
  const load = new Set(), error = new Set(), close = new Set();
  const video = {
    onLoad: (fn) => load.add(fn),
    onError: (fn) => error.add(fn),
    onClose: (fn) => close.add(fn),
    offClose: (fn) => close.delete(fn),
    load() { calls.load++; return Promise.resolve(); },
    show() { calls.show++; return Promise.resolve(); },
  };
  const wx = {
    createRewardedVideoAd(options) {
      calls.created.push(options);
      return video;
    },
  };
  const emit = (listeners) => (event) => {
    for (const fn of [...listeners]) fn(event);
  };
  return {
    wx, video, calls, close,
    loaded: emit(load), failed: emit(error), closed: emit(close),
    reward: createReward(wx, ' adunit-test '),
  };
}

test('empty configuration and unavailable APIs keep the offer disabled', () => {
  const { wx, calls } = host();
  for (const [env, id] of [
    [wx, undefined], [wx, '   '], [null, 'id'], [{}, 'id'],
    [{ createRewardedVideoAd: () => ({}) }, 'id'],
    [{ createRewardedVideoAd() { throw new Error('unavailable'); } }, 'id'],
  ]) {
    const reward = createReward(env, id);
    reward.prepare();
    assert.equal(reward.ready, false);
    const results = [];
    assert.equal(reward.show((ok) => results.push(ok)), false);
    assert.deepEqual(results, [false]);
  }
  assert.equal(calls.created.length, 0);
});

test('only a real onLoad enables an explicitly prepared offer', async () => {
  const { reward, calls, loaded, failed } = host();
  assert.equal(calls.created.length, 0);
  reward.prepare();
  reward.prepare();
  await Promise.resolve();
  assert.deepEqual(calls.created, [{ adUnitId: 'adunit-test', disableFallbackSharePage: true }]);
  assert.equal(calls.load, 1);
  assert.equal(reward.ready, false);
  loaded({ useFallbackSharePage: true });
  assert.equal(reward.ready, false);
  reward.prepare();
  loaded();
  assert.equal(reward.ready, true);
  failed({ errCode: 1004 });
  assert.equal(reward.ready, false);
  assert.equal(calls.show, 0);
});

test('only a completed video grants once, even after double taps and duplicate events', async () => {
  const { reward, calls, loaded, closed, close } = host();
  const results = [];
  reward.prepare();
  loaded();
  assert.equal(reward.show((ok) => results.push(ok)), true);
  assert.equal(reward.ready, false);
  reward.prepare();
  assert.equal(reward.show((ok) => results.push(ok)), false);
  await Promise.resolve();
  assert.deepEqual(results, []);
  assert.equal(calls.show, 1);
  const stale = [...close][0];
  closed({ isEnded: true });
  assert.equal(close.size, 0);
  closed({ isEnded: true });
  assert.deepEqual(results, [true]);

  // WeChat automatically requests the next ad when the user closes one.
  loaded();
  assert.equal(reward.ready, false);
  reward.prepare();
  assert.equal(reward.ready, true);
  reward.show((ok) => results.push(ok));
  stale({ isEnded: true });
  closed({ isEnded: false });
  assert.deepEqual(results, [true, false]);
  assert.equal(calls.created.length, 1);
});

test('early close, missing results and truthy non-booleans never grant', () => {
  const { reward, video, loaded, closed, close } = host();
  delete video.offClose;
  const results = [];
  for (const event of [undefined, {}, { isEnded: 1 }, { isEnded: 'true' }, { isEnded: false }]) {
    reward.prepare();
    loaded();
    reward.show((ok) => results.push(ok));
    closed(event);
    assert.equal(close.size, 1);
  }
  assert.deepEqual(results, [false, false, false, false, false]);
});

test('a display rejection alone finishes the attempt and releases its listener', async () => {
  const { reward, video, loaded, close, failed } = host();
  const results = [];
  video.show = () => Promise.reject(new Error('no ad available'));
  reward.prepare();
  loaded();
  reward.show((ok) => results.push(ok));
  await Promise.resolve();
  assert.deepEqual(results, [false]);
  assert.equal(close.size, 0);
  failed({ errCode: 1004 });
  assert.deepEqual(results, [false]);
  assert.equal(reward.ready, false);
});

test('failed loads and displays recover without rewarding or settling a later request', async () => {
  const { reward, video, loaded, failed, closed, close } = host();
  const results = [];
  const capture = (ok) => results.push(ok);
  video.load = () => Promise.reject(new Error('offline'));
  reward.prepare();
  await Promise.resolve();
  assert.equal(reward.ready, false);

  video.load = () => Promise.resolve();
  video.show = () => { throw new Error('invalid unit'); };
  reward.prepare();
  loaded();
  assert.equal(reward.show(capture), false);
  assert.deepEqual(results, [false]);
  assert.equal(close.size, 0);

  let rejectOld;
  video.show = () => new Promise((_, reject) => { rejectOld = reject; });
  reward.prepare();
  loaded();
  reward.show(capture);
  failed({ errCode: 1004 });
  assert.deepEqual(results, [false, false]);
  video.show = () => Promise.resolve();
  reward.prepare();
  loaded();
  reward.show(capture);
  rejectOld(new Error('late rejection'));
  await Promise.resolve();
  closed({ isEnded: true });
  assert.deepEqual(results, [false, false, true]);
});

test('the optional 10% trial keeps a persistent group and fails closed on unavailable storage', () => {
  const wx = {getStorageSync: () => 9};
  assert.equal(inRewardGroup(wx,10),true);
  assert.equal(inRewardGroup(wx,0),false);
  wx.getStorageSync = () => 10;
  assert.equal(inRewardGroup(wx,10),false);
  assert.equal(inRewardGroup({},100),false);
  let saved, changes = 0;
  wx.getStorageSync = () => saved;
  wx.setStorageSync = (_, n) => { saved = n; changes++; };
  const first = inRewardGroup(wx,10);
  assert.equal(inRewardGroup(wx,10),first);
  assert.equal(changes,1);
  assert.ok(saved >= 0 && saved < 100);
});
