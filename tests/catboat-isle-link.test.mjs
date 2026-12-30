import test from 'node:test';
import assert from 'node:assert/strict';
import { homeScene } from '../labs/catboat/harbour.mjs';
import { decodeIsland, encodeIsland, snapshotIsland } from '../labs/catboat/isle-link.mjs';

test('a postcard freezes only local artwork and the link discloses just the visible stage', () => {
  const log = { island: 86, learned: true, day: 20, mask: 31, keepsakes: 7, hat: 5250 };
  const scene = { ...homeScene(log, 3, 0), other: 'local' };
  const card = snapshotIsland(log, scene);
  log.island = 300;
  scene.lamp = false;
  assert.deepEqual(card, { total: 86, learned: true, scene: {
    hammock: true, lamp: true, driftwood: true, flag: false, night: false, routine: 2, fresh: 4,
  } });
  const code = encodeIsland(card);
  assert.equal(code, encodeIsland({ ...card, total: 50, scene: { ...card.scene, fresh: 0 } }));
  const visitor = decodeIsland(code);
  assert.deepEqual(visitor, { ...card, total: 50, scene: { ...card.scene, fresh: 0 } });
  visitor.scene.lamp = false;
  assert.equal(decodeIsland(code).scene.lamp, true);
  assert.equal(card.scene.lamp, true);
});

test('all island appearances round trip within four query-safe characters', () => {
  const seen = new Set();
  for (const total of [1, 2, 10, 50, 100, 300, 1000]) {
    for (let routine = 0; routine < 3; routine++) {
      for (let bits = 0; bits < 64; bits++) {
        const log = { island: total, learned: !!(bits & 32), keepsakes: bits & 15, day: 4 };
        const scene = { ...homeScene(log, log.keepsakes, 0), night: !!(bits & 16), routine };
        const card = snapshotIsland(log, scene);
        const code = encodeIsland(card);
        assert.match(code, /^1[A-Za-z0-9_-]{3}$/);
        assert.ok(!seen.has(code));
        seen.add(code);
        assert.deepEqual(decodeIsland(code), card);
      }
    }
  }
});

test('island stages never reveal partial progress towards the next landmark', () => {
  const scene = homeScene({ day: 20, island: 3, keepsakes: 0 });
  for (const [total, stage] of [[3,2],[9,2],[49,10],[99,50],[299,100],[999,300],[Number.MAX_SAFE_INTEGER,1000]]) {
    assert.equal(decodeIsland(encodeIsland({ total, learned: false, scene })).total, stage);
  }
});

test('empty, malformed, damaged or unsupported island data is safely omitted', () => {
  const log = { island: 5, learned: true, day: 20, keepsakes: 5 };
  const scene = homeScene(log);
  const card = snapshotIsland(log, scene);
  for (const total of [undefined, null, 0, -1, '5', 1.1, Infinity, Number.MAX_SAFE_INTEGER+1]) {
    assert.equal(snapshotIsland({ ...log, island: total }, scene), undefined);
    assert.equal(encodeIsland({ ...card, total }), '');
  }
  for (const bad of [null, {}, { ...scene, routine: 3 }, { ...scene, flag: 'true' }]) {
    assert.equal(snapshotIsland(log, bad), undefined);
    assert.equal(encodeIsland({ ...card, scene: bad }), '');
  }
  const code = encodeIsland(card);
  for (const bad of [null, undefined, 1, {}, [code], '', 'i=' + code, code.slice(1), code + 'a', '1?__',
    'a'.repeat(100000), '1VAU']) assert.equal(decodeIsland(bad), undefined);
  for (let i = 0; i < code.length; i++) {
    const wrong = code[i] === 'B' ? 'A' : 'B';
    assert.equal(decodeIsland(code.slice(0, i) + wrong + code.slice(i + 1)), undefined);
  }
});
