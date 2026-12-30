import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, steer, voyage } from '../labs/catboat/boat.mjs';
import {
  compareScores, inviteDelivered, menuTitle, readInvite, scoreFor, shareCopy, shareInfo,
  skiffDelivered, totalDelivered,
} from '../labs/catboat/daily.mjs';
import { capture, createRecorder, findRescue, restoreRescue } from '../labs/catboat/rescue.mjs';

const fields = score => Object.fromEntries(new URLSearchParams(shareInfo(score).query));
const short = { seed: 42, count: 6, tenths: 52, short: true, compact: true, mixed: true, delivered: 0 };

test('legacy v5 water rescues still display before the first skiff without increasing boardings or removing passengers', () => {
  const g = voyage(short.seed, 0, true, false, true, true, false);
  assert.ok(!('hauled' in scoreFor(g, short.seed)));
  for (let i = 0; i < short.tenths; i++) {
    steer(g, -3.5*g.angle - .56*g.omega);
    advance(g, .1);
  }
  const score = { ...scoreFor(g, short.seed), delivered: g.delivered, hauled: 3 };
  assert.deepEqual(score, { ...short, hauled: 3 });
  const q = fields(score);
  assert.deepEqual([q.cb, q.n, q.d, q.b], ['5', '6', '0', '3']);
  const rival = readInvite(q);
  assert.deepEqual(rival, score);
  assert.equal(totalDelivered(score), 3);
  assert.equal(inviteDelivered(rival), 3);
  assert.equal(skiffDelivered(rival), 0);
  assert.equal(rival.count - skiffDelivered(rival), g.cats.length);
  assert.deepEqual(shareCopy(rival).headline, ['救回', '3', '只']);
  assert.match(menuTitle(g), /6 只/);
  assert.ok(compareScores(rival, { ...short, count: 7 }) > 0);
  const afterHarbor = { ...short, short: undefined, count: 8, tenths: 157, delivered: 4, hauled: 3 };
  assert.equal(inviteDelivered(readInvite(fields(afterHarbor))), 7);
  assert.equal(skiffDelivered(afterHarbor), 4);
});

test('missing or inconsistent bonus metadata leaves existing challenges intact', () => {
  const q = fields(short);
  assert.ok(!('b' in q));
  for (const b of [null, 1, ['2'], '-1', '0', '1.5', '01', '4', '9999999999'])
    assert.deepEqual(readInvite({ ...q, b }), short);
  for (const patch of [{ cb:'1' }, { cb:'4' }, { h:undefined, n:'4', d:'4' },
    { d:undefined }, { d:'3' }, { e:'8' }]) {
    const base = { ...q, ...patch };
    assert.deepEqual(readInvite({ ...base, b:'1' }), readInvite(base));
  }
  const largest = { ...short, seed: 0xffffffff, count: 9999, tenths: 300000,
    condition: 3, delivered: 9996, hauled: 3000, rescue: 'r'.repeat(960) };
  assert.ok(shareInfo(largest).query.length <= 1024);
  assert.deepEqual(readInvite(fields(largest)), largest);
  assert.equal(inviteDelivered(largest), 12996);
});

test('a shared total includes the haul but a playable rescue inherits only the skiff manifest', () => {
  const seed = 42;
  const g = voyage(seed, 2, true, false, true, true, false);
  while (g.time < 4 && !g.lost) {
    steer(g, -3.5*g.angle - .56*g.omega);
    advance(g, .1);
  }
  g.angle = .21;
  g.omega = 0;
  const recorder = createRecorder();
  capture(recorder, g);
  const score = { ...scoreFor(g,seed), delivered:g.delivered, hauled:2 };
  score.tenths += 21;
  score.rescue = findRescue(recorder, score);
  assert.ok(score.rescue);
  const rival = readInvite(fields(score));
  const relay = restoreRescue(rival.rescue, rival);
  assert.ok(relay);
  assert.equal(inviteDelivered(rival), g.delivered + 2);
  assert.equal(totalDelivered(relay), g.delivered);
  assert.equal(relay.cats.length, g.cats.length);
  assert.equal(relay.nextPickup, g.nextPickup);
  assert.ok(!('hauled' in scoreFor(relay, seed)));
});
