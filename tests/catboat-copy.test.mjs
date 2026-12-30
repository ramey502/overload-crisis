import assert from 'node:assert/strict';
import test from 'node:test';
import { compareScores, fleetGoal, readInvite, shareCopy, shareInfo } from '../labs/catboat/daily.mjs';
import { createMetrics } from '../labs/catboat/metrics.mjs';
import { islandMenuCopy } from '../labs/catboat/share-hooks.mjs';
import { drawPostcard } from '../labs/catboat/postcard.mjs';

const score = { seed: 42, count: 14, tenths: 192, sailed: 19.2, copyIndex: 0 };
const rescue = { ...score, rescue: 'frame_1', rescueTenths: 24 };
const fields = query => Object.fromEntries(new URLSearchParams(query));

function cardText(result) {
  const words = [];
  const c = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: text.length * 40 }),
  }, { get: (target, key) => target[key] ?? (() => {}) });
  drawPostcard(new Proxy(c, {
    get: (target, key) => key === 'fillText' ? text => words.push(text) : target[key],
  }), { canvas: () => ({ getContext: () => c }) }, result);
  return words;
}

test('repeat finishes vary the challenge, handoff and reply while each result stays stable', () => {
  for (const base of [score, rescue, { ...rescue, extra: 30 }, { ...score, extra: 30 }]) {
    const titles = new Set();
    for (let copyIndex = 0; copyIndex < 3; copyIndex++) {
      const result = Object.freeze({ ...base, copyIndex });
      const { title, query } = shareInfo(result);
      titles.add(title);
      assert.equal(shareCopy(result).title, title);
      assert.deepEqual(shareInfo(result), { title, query });
      assert.equal(query, shareInfo(base).query);
      assert.doesNotMatch(title, /%|转发|分享/);
      assert.ok(title.length <= 12);
      assert.doesNotMatch(title, /2[.]4|3[.]0/);
      assert.deepEqual(shareCopy(result).headline, base.extra ? ['多撑','3.0','秒']
        : base.rescue ? ['只剩','2.4','秒'] : ['接到','14','只']);
      if (!base.extra && !base.rescue) assert.doesNotMatch(title, /翻船前|接手/);
    }
    assert.equal(titles.size, 3);
  }
});

test('the near miss uses the unrounded crossing time and the handoff uses the replay clock', () => {
  const almost = { ...rescue, sailed: 43.98, tenths: 440 };
  assert.match(shareInfo({ ...almost, rescue: null }).title, /差0[.]1秒到晨曦海/);
  assert.equal(shareInfo(almost).title, '能撑到晨曦海吗？');
  assert.deepEqual(shareCopy(almost).headline, ['只剩','2.4','秒']);
  assert.doesNotMatch(shareInfo({ ...almost, sailed: 44.01 }).title, /晨曦海/);
});

test('only local finish facts add a story and they do not change the replay or challenge', () => {
  const contexts = [
    [{ sleepingOrange: true }, /大橘/],
    [{ flooded: true }, /水/],
    [{ record: true }, /纪录/],
  ];
  for (const base of [score, rescue]) {
    const together = Object.assign({}, base, ...contexts.map(([fact]) => fact));
    for (const [i, [facts, phrase]] of contexts.entries()) {
      const result = { ...base, ...facts };
      const { title, headline } = shareCopy(result);
      assert.match(title, phrase);
      assert.deepEqual(headline, shareCopy(base).headline);
      assert.ok(title.length <= 12);
      assert.equal(shareInfo({ ...together, copyIndex: i }).title, title);
      assert.equal(shareInfo(result).query, shareInfo(base).query);
    }
    assert.doesNotMatch(shareInfo({ ...base, delivered: 0 }).title, /大橘|排水|送回|纪录/);
  }
  const reply = { ...rescue, extra: 30, delivered: 6, flooded: true, sleepingOrange: true };
  const { title, query } = shareInfo(reply);
  assert.equal(title, '救回来了，换你救我！');
  assert.equal(shareInfo(reply, false).title, '多撑3.0秒，换你！');
  assert.deepEqual(readInvite(fields(query)),
    { seed: 42, count: 14, tenths: 192, rescue: 'frame_1', extra: 30, delivered: 6 });
});

test('new invites carry deliveries including zero, without breaking legacy or malformed invitations', () => {
  const old = shareInfo(rescue);
  const query = fields(old.query);
  const base = readInvite(query);
  assert.ok(!('delivered' in base));
  for (const delivered of [0, 2, 11, 12]) {
    const next = shareInfo({ ...rescue, delivered });
    assert.equal(next.query, old.query + '&d=' + delivered);
    assert.deepEqual(readInvite(fields(next.query)), { ...base, delivered });
  }
  for (const d of ['-1', '00', '03', '1.5', '13', '14', '9999', 'Infinity', 3, null, ['2']])
    assert.deepEqual(readInvite({ ...query, d }), base);
  for (const delivered of [13, -1, 1.5, NaN, '3', Infinity])
    assert.deepEqual(shareInfo({ ...rescue, delivered }), old);
});

test('delivery count outranks boarding count and then duration, only when both players have it', () => {
  const a = { ...score, delivered: 2 };
  const b = { ...score, count: 15, tenths: 200, delivered: 0 };
  assert.ok(compareScores(a, b) > 0);
  assert.ok(compareScores(b, a) < 0);
  assert.ok(compareScores(score, b) < 0);
  assert.ok(compareScores(a, { ...b, delivered: undefined }) < 0);
  assert.ok(compareScores(a, { ...b, delivered: 2, tenths: 160 }) < 0);
  assert.ok(compareScores(a, { ...a, tenths: 191 }) > 0);
  assert.equal(compareScores(a, { ...a }), 0);
});

test('delivery records are local, zero never appears as a goal, and rescue clocks stay primary', () => {
  const result = { ...score, delivered: 6, deliveryRecord: true, sleepingOrange: true, record: true };
  for (const copyIndex of [0, 1, 2]) {
    const next = { ...result, copyIndex };
    assert.match(shareInfo(next).title, /纪录/);
    assert.deepEqual(cardText(next), ['救回', '6', '只']);
    assert.equal(shareInfo(next).query, shareInfo({ ...score, delivered: 6 }).query);
    const empty = { ...next, delivered: 0 };
    assert.doesNotMatch(shareInfo(empty).title + cardText(empty).join(''), /0\s*只/);
    assert.equal(cardText(empty)[0], '接到');
  }
  const invite = { ...rescue, delivered: 6, deliveryRecord: true };
  assert.deepEqual(cardText(invite), ['只剩', '2.4', '秒']);
  assert.match(shareInfo(invite).title, /纪录/);
  const reply = { ...invite, extra: 30 };
  assert.deepEqual(cardText(reply), ['多撑', '3.0', '秒']);
  assert.doesNotMatch(shareInfo(reply).title, /纪录|2[.]4/);
  for (const copyIndex of [0, 1, 2]) {
    const ordinary = { ...rescue, delivered: 6, copyIndex };
    assert.deepEqual(cardText(ordinary), ['只剩','2.4','秒']);
    assert.match(shareInfo(ordinary, false).title, /2[.]4秒/);
    assert.equal(shareInfo(ordinary, false).query, shareInfo(ordinary).query);
  }
});

test('the hundred-cat title is earned by deliveries, never by time, boardings or a friend’s rescue', () => {
  const captain = { ...score, count: fleetGoal + 3, tenths: 1800, sailed: 180, delivered: fleetGoal };
  for (const deliveryRecord of [false, true]) {
    const finish = { ...captain, deliveryRecord };
    assert.match(shareInfo(finish).title, /百猫船长/);
    assert.doesNotMatch(shareInfo(finish).title, /传奇船长/);
    const almost = shareInfo({ ...finish, delivered: fleetGoal - 1 });
    assert.match(almost.title, /传奇船长/);
    assert.doesNotMatch(almost.title, /百猫船长/);
    assert.doesNotMatch(shareInfo({ ...finish, extra: 20 }).title, /百猫船长|传奇船长/);
    const failed = shareInfo({ ...finish, extra: 0, rescue: 'frame_1', rescueTenths: 24 });
    assert.match(failed.title, /救命|接手/);
    assert.doesNotMatch(failed.title, /百猫船长|传奇船长|纪录|救回来了/);
  }
});

test('largest accepted invite and a full 20-passenger replay with attribution fit a 1024-byte query', () => {
  const largest = { seed: 0xffffffff, count: 9999, tenths: 300000, condition: 3,
    rescue: 'r'.repeat(960), extra: 299999, delivered: 9996 };
  const { query } = shareInfo(largest);
  assert.ok(Buffer.byteLength(query) <= 1024);
  assert.deepEqual(readInvite(fields(query)), largest);
  const full = { ...largest, rescue: 'r'.repeat(892) };
  const metrics = createMetrics({ reportUserBehaviorBranchAnalytics() {} });
  const tagged = shareInfo(full).query + '&' + metrics.shareTag(full);
  assert.ok(Buffer.byteLength(tagged) <= 1024);
  assert.deepEqual(readInvite(fields(tagged)), full);
});

test('a gold-star finish gets a short hook without crediting the invited captain', () => {
  const local = { seed: 506960, count: 30, delivered: 25, tenths: 532, clears: 1, copyIndex: 0 };
  for (const result of [local, { ...local, rescue: 'frame', rescueTenths: 32 }]) {
    const card = shareInfo(result);
    assert.match(card.title, /外海全员获救/);
    assert.deepEqual(cardText(result), result.rescue ? ['只剩','3.2','秒'] : ['救回','25','只']);
    assert.equal(shareInfo({ ...result, clears: 2 }).title, '全员获救2次！');
    assert.equal(readInvite(fields(card.query)).clears, undefined);
    assert.equal(shareInfo({ ...result, clears: 0 }).query, card.query);
  }
  for (const delivered of [23, 24]) {
    const card = shareInfo({ seed: 37, count: 25, delivered, tenths: 475 });
    assert.equal(readInvite(fields(card.query)).delivered, delivered);
    assert.doesNotMatch(card.title, /全员获救/);
  }
});

test('an island challenge varies by finish, keeps one hook per card and only rewinds a real rescue', () => {
  const isle = { total: 86, learned: true, scene: {
    hammock: true, lamp: true, driftwood: true, flag: false, night: true, routine: 0, fresh: 1,
  }};
  for (const base of [score, rescue]) {
    const hooks = new Set();
    for (let copyIndex=0; copyIndex<9; copyIndex++) {
      const finish = { ...base, isle, copyIndex, delivered: 4 };
      const card = shareInfo(finish);
      assert.deepEqual(shareInfo(finish), card);
      hooks.add(card.title);
      assert.doesNotMatch(card.title, /[！？]。|undefined|NaN/);
      assert.ok(card.title.length <= 12);
      const linked = readInvite(fields(card.query));
      assert.equal(linked.isle.total, 50);
      assert.equal(linked.isle.scene.fresh, 0);
      assert.equal(linked.rescue, base.rescue);
      assert.deepEqual(shareCopy(finish).headline, base.rescue ? ['只剩','2.4','秒'] : ['救回','4','只']);
      if (!base.rescue) assert.doesNotMatch(card.title, /翻船前|倒回|接手/);
      const { isle: _, ...replay } = linked;
      assert.deepEqual(replay, readInvite(fields(shareInfo({ ...base, delivered: 4 }).query)));
    }
    assert.ok(hooks.size >= 3);
  }
  const rescueCard = { ...rescue, delivered:4, isle, handoff:{ count:7, sleeping:true } };
  assert.equal(shareInfo(rescueCard).title, '快救大橘！');
  assert.equal(shareInfo(rescueCard, false).title, '只剩2.4秒，快救大橘！');
  assert.doesNotMatch(shareInfo({ ...rescueCard, sleepingOrange:true, handoff:{count:7, sleeping:false} }).title, /大橘/);
  assert.match(shareInfo({ ...rescueCard, copyIndex:1 }).title, /救这7只猫/);
  const old = { seed:4294967295, count:9999, delivered:9996, tenths:300000, rescue:'a'.repeat(960),
    short:true, compact:true, condition:3, extra:299999 };
  const long = shareInfo({ ...old, isle });
  assert.ok(long.query.length <= 1024);
  assert.deepEqual(readInvite(fields(long.query)), old);
  assert.equal(readInvite({ cb:'i', i:'broken' }), null);
});

test('every island opens with the overloaded boat and keeps the jumping cat’s bubble on repeat shares', () => {
  const first = { title:'别跳啊啊啊！船要翻啦！', caption:'等等我！' };
  for (const total of [1, 2, 4, 10, 50, 100, 300, 1000]) {
    for (let bits=0; bits<16; bits++) for (let routine=0; routine<3; routine++) {
      const scene = {routine, hammock:!!(bits&1), lamp:!!(bits&2), driftwood:!!(bits&4), flag:!!(bits&8)};
      for (const night of [false, true]) {
        const island = {total, learned:total >= 4, scene:{...scene, night}};
        assert.deepEqual(islandMenuCopy(island), first);
        assert.deepEqual(islandMenuCopy(island, 0), first);
        for (const index of [1, 2]) {
          const repeat = islandMenuCopy(island, index);
          assert.notEqual(repeat.title, first.title);
          assert.equal(repeat.caption, first.caption);
          assert.ok(repeat.title.length > 0 && repeat.title.length <= 12);
          assert.doesNotMatch(repeat.title, /[0-9]|倒计时|救船|接手|纪录/);
        }
      }
    }
  }
});
