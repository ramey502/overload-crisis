import test from 'node:test';
import assert from 'node:assert/strict';
import { createMetrics } from '../labs/catboat/metrics.mjs';

// Synthetic IDs stay in the test suite. A missing production ID never falls
// back to these, another branch, or an experiment event.
const ids = {
  voyage: 'TestBranch00000000001a', first: '12', rescue: '13', saved: '14', reply: '15', duel: '16',
  share: 'TestBranch00000000002B', menu: '18', cats: '19', duration: '20', delivered: '21',
};
function host(config = ids) {
  const events = [], old = [], storage = new Map();
  const wx = {
    reportUserBehaviorBranchAnalytics(data) { events.push(data); },
    reportEvent(...args) { old.push(args); },
    setStorageSync(k,v) { storage.set(k,v); },
    getStorageSync(k) { return storage.get(k); },
  };
  return { events, old, storage, wx, metrics: createMetrics(wx, config) };
}
function event(key, eventType, dim) {
  const e = { branchId: ids[key], eventType };
  if (dim !== undefined) e.branchDim = dim;
  return e;
}

test('the scene bridge reports one first retry, paired rounds and capped duration and cat buckets', t => {
  let now = 10000;
  t.mock.method(Date, 'now', () => now);
  const { metrics, events, old, wx } = host();
  metrics.started(false, false, false);
  metrics.finished(3.48, 9, null);
  assert.deepEqual(events, []);
  metrics.flush();
  now += 30000;
  const next = createMetrics(wx, ids);
  next.started(false, false, false);
  next.finished(102.8, 190, null);
  next.started(false, false, false);
  next.flush();
  next.flush();
  assert.deepEqual(events, [
    event('voyage', 1), event('voyage', 2), event('cats', 1, '9'), event('first', 1),
    event('duration', 1, '3'), event('voyage', 1), event('first', 2),
    event('voyage', 2), event('cats', 1, '100'), event('duration', 1, '100'),
    event('voyage', 1),
  ]);
  assert.deepEqual(old, []);
});

test('rescue, save and reply include only bounded aggregate codes, never inherited cat counts', () => {
  const { metrics, events, old, storage } = host();
  const reply = { extra: 14, rescue: 'private-snapshot', count: 35, delivered: 26 };
  metrics.opened(true, true);
  metrics.started(true, true, true);
  metrics.saved();
  metrics.finished(6.5, null, reply);
  metrics.share(reply, false);
  metrics.share(reply, true);
  metrics.flush();
  assert.deepEqual(events, [
    event('rescue', 1), event('reply', 1), event('voyage', 1), event('rescue', 2),
    event('saved', 1), event('reply', 2), event('saved', 2), event('voyage', 2),
    event('duration', 1, '7'), event('share', 1, '2'), event('share', 2, '2'),
    event('menu', 2, '2'),
  ]);
  assert.deepEqual(old, []);
  assert.equal(storage.size, 0);
});

test('delivery distribution separates empty voyages and hundred-cat runs from boarding and handoffs', () => {
  const { metrics, events } = host();
  for (const delivered of [0, 2, 6, 99, 100, 103]) {
    metrics.finished(160, delivered + 7, null, delivered);
  }
  metrics.finished(4, null, { delivered: 103, extra: 8 }, 103);
  metrics.flush();
  assert.deepEqual(events.filter(e => e.branchId === ids.delivered),
    ['1','2','6','99','100','100'].map(dim => event('delivered',1,dim)));
});

test('a duel may be a reply, menu and button use distinct branches for all invitation types', async () => {
  const { metrics, events, old } = host();
  metrics.share(null, true);
  metrics.opened(false, true);
  metrics.started(false, true, true);
  const card = { rescue: 'token' };
  metrics.finished(.1, 5, card);
  metrics.share(card, true);
  metrics.share(card, false);
  metrics.started(false, false, false);
  metrics.finished(12.3, 10, {});
  metrics.share({}, false);
  metrics.share({}, true);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.deepEqual(events.slice(0, 6), [
    event('menu', 2, '4'), event('duel', 1), event('reply', 1),
    event('voyage', 1), event('duel', 2), event('reply', 2),
  ]);
  assert.deepEqual(events.filter(e=>e.branchDim && e.branchId !== ids.cats), [
    event('menu', 2, '4'), event('duration', 1, '1'), event('share', 1, '1'),
    event('menu', 2, '1'), event('share', 2, '1'), event('duration', 1, '12'),
    event('share', 1, '3'), event('share', 2, '3'), event('menu', 2, '3'),
  ]);
  assert.deepEqual(old, []);
});

test('unconfigured branch IDs are omitted, reporting failures cannot break or duplicate later events', async () => {
  const { metrics, events, old, storage, wx } = host({
    voyage: ids.voyage, share: '', duration: '  ', menu: 'n/a', cats: 100,
  });
  metrics.opened(true, false);
  metrics.started(true, true, false);
  metrics.finished(70, 35, { rescue: 'private' });
  metrics.share({}, true);
  metrics.share({}, false);
  metrics.flush();
  assert.deepEqual(events, [event('voyage', 1), event('voyage', 2)]);
  assert.equal(storage.size, 0);
  let calls = 0;
  wx.reportUserBehaviorBranchAnalytics = () => {
    calls++;
    if (calls === 1) throw Error('unavailable');
    return Promise.reject(Error('offline'));
  };
  metrics.started(false, false, false);
  metrics.finished(12, 11, null);
  metrics.flush();
  await new Promise(resolve => setTimeout(resolve, 1));
  assert.equal(calls, 2);
  assert.deepEqual(old, []);
  assert.equal(createMetrics({}), undefined);
});
