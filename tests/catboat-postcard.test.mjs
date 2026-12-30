import assert from 'node:assert/strict';
import test from 'node:test';
import { readInvite, shareInfo } from '../labs/catboat/daily.mjs';
import { drawIslandCard, drawPostcard } from '../labs/catboat/postcard.mjs';
import { islandMenuCopy } from '../labs/catboat/share-hooks.mjs';

const score = { seed: 42, count: 14, tenths: 192, condition: 2 };
const rescue = { ...score, rescue: 'frame_1', rescueTenths: 24 };
const fields = score => Object.fromEntries(new URLSearchParams(shareInfo(score).query));

// Keep the game renderer, recording only the text on the final card.
function lettering(score, menuCaption) {
  const words = [];
  const c = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: s => ({ width: s.length * 40 }),
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const art = { canvas: () => ({ getContext: () => c }) };
  const screen = new Proxy(c, {
    get: (target, key) => key === 'fillText' ? s => words.push(s) : target[key],
  });
  if (menuCaption) drawIslandCard(screen, art, score.isle, menuCaption);
  else drawPostcard(screen, art, score);
  return words;
}

test('island artwork keeps one hook and only the appropriate trip statistic', () => {
  const scene = { hammock:true, lamp:true, driftwood:true, flag:true, night:true, routine:2, fresh:0 };
  const isle = { total:1000, scene, learned:true };
  const finish = { ...score, isle, copyIndex:1, delivered:4 };
  const handoff = { ...finish, ...rescue };
  const reply = { ...handoff, extra:26 };
  const original = structuredClone(isle);
  assert.deepEqual(lettering(finish, islandMenuCopy(isle).caption), ['等等我！']);
  assert.deepEqual(lettering(finish), ['救回','4','只']);
  assert.deepEqual(lettering(handoff), ['只剩','2.4','秒']);
  assert.deepEqual(lettering(reply), ['多撑','2.6','秒']);
  assert.deepEqual(isle, original);
});

test('rescue cards use the time left, not the voyage duration, and keep the original challenge query', () => {
  assert.equal(shareInfo(rescue).title, '快翻了！往哪滑？');
  assert.deepEqual(lettering(rescue), ['只剩', '2.4', '秒']);
  assert.deepEqual(readInvite(fields(rescue)), { ...score, rescue: rescue.rescue });
  assert.equal(shareInfo(rescue).query, 'cb=1&s=42&n=14&t=192&w=2&r=frame_1');
  const legacy = { ...rescue, rescueTenths: undefined };
  assert.doesNotMatch(shareInfo(legacy).title, /倒回|秒/);
  assert.deepEqual(lettering(legacy), ['接到', '14', '只']);
  assert.deepEqual(lettering(score), ['接到', '14', '只']);
});

test('a reply highlights the actual gain even when it offers another rescue', () => {
  for (const base of [score, rescue]) {
    const reply = { ...base, extra: 30 };
    const { title } = shareInfo(reply);
    assert.equal(title, base.rescue ? '救回来了，换你救我！' : '我撑住了！再比一局？');
    assert.doesNotMatch(title, /2[.]4|倒回/);
    assert.deepEqual(lettering(reply), ['多撑', '3.0', '秒']);
    assert.equal(fields(reply).e, '30');
    assert.deepEqual(readInvite(fields(reply)), { ...readInvite(fields(base)), extra: 30 });
  }
  const largest = { seed: 0xffffffff, count: 9999, tenths: 300000, condition: 3, rescue: 'r'.repeat(960), extra: 299999 };
  assert.ok(shareInfo(largest).query.length < 1024);
  assert.deepEqual(readInvite(fields(largest)), largest);
});

test('the title varies but only the handoff or reply clock is painted on the card', () => {
  const finish = { ...rescue, copyIndex: 0, sleepingOrange: true, flooded: true };
  const wet = { ...finish, copyIndex: 1 };
  assert.equal(shareInfo(finish).title, '快救大橘！');
  assert.equal(shareInfo(wet).title, '进水了！往哪滑？');
  assert.deepEqual(lettering(finish), ['只剩', '2.4', '秒']);
  assert.deepEqual(lettering(wet), lettering(finish));
  assert.deepEqual(lettering({ ...finish, extra: 30 }), ['多撑', '3.0', '秒']);
});

test('invalid gains never replace a valid invitation or appear as a success', () => {
  const query = fields(rescue);
  for (const e of ['0', '-1', '02', '1.2', '1e1', '192', '193', 'Infinity', '9007199254740992', null, ['1'], 1])
    assert.deepEqual(readInvite({ ...query, e }), readInvite(query));
  for (const extra of [0, -1, 192, 193, 2.3, Infinity, NaN, '10'])
    assert.deepEqual(shareInfo({ ...rescue, extra }), shareInfo(rescue));
  assert.equal(readInvite({ ...query, e: '1' }).extra, 1);
});
