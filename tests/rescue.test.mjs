import { test } from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createRescue, previewRemoval, rescueBook, SAVE_KEY, removable } from '../src/rescue.mjs';
import { rescuePlay } from '../src/rescue-play.mjs';
import { RESCUES, CLUES } from '../src/rescue-levels.mjs';

const solutions = [
  '53',
  '31',
  '3',
  '134',
  '12',
  '3',
  '541',
  '43',
  '34',
  '741',
  '32',
  '543',
  '342',
  '324',
  '5234',
];
const sound = { unlock() {}, play() {}, toggle() {} };
function gameFor(t, n) {
  const g = createRescue(Matter, RESCUES[n - 1]);
  t.after(() => g.destroy());
  return g;
}
function play(g, path) {
  for (const step of path) {
    assert.ok(g.tap(Number(step)), 'legal choice ' + step + ' in ' + g.level.name);
    assert.equal(g.mode, 'moving');
    assert.equal(g.tap(g.pieces[0].id), false);
    for (let i = 0; i < 480 && g.mode === 'moving'; i++) g.step();
    assert.notEqual(g.mode, 'moving');
  }
  return g.mode;
}

test('every puzzle can earn all three stars from the hinted first move', (t) => {
  assert.equal(solutions.length, RESCUES.length);
  assert.equal(solutions.length, CLUES.length);
  for (const [i, path] of solutions.entries()) {
    const g = gameFor(t, i + 1);
    assert.equal(+path[0], CLUES[i][0]);
    assert.equal(play(g, path), 'won', g.level.name);
    assert.equal(g.stars, 3, g.level.name);
    assert.equal(g.moves, g.level.par);
    assert.equal(g.fish, true);
    assert.ok(Math.abs(g.cat.body.position.x - g.level.mat[0]) <= g.level.mat[1] / 2);
  }
});
test('opening allows a safe three-move descent, a two-move shortcut and a failed topple', (t) => {
  const g = gameFor(t, 1);
  const initial = g.snapshot();
  assert.equal(play(g, '3'), 'fell');
  assert.ok(g.undo());
  assert.deepEqual(g.snapshot(), initial);
  assert.equal(play(g, '543'), 'won');
  assert.equal(g.stars, 2);
  g.reset();
  assert.equal(play(g, '53'), 'won');
  assert.equal(g.stars, 3);
  assert.equal(g.undo(), true);
  assert.equal(g.moves, 1);
  assert.equal(g.stars, 0);
});
test('undo during motion restores linked boxes, cargo poses and deterministic outcomes', (t) => {
  const g = gameFor(t, 15);
  const initial = g.snapshot();
  assert.ok(g.tap(5));
  assert.equal(g.pieces.filter((x) => x.kind === 'pair').length, 0);
  for (let i = 0; i < 23; i++) g.step();
  assert.ok(g.undo());
  assert.deepEqual(g.snapshot(), initial);
  assert.equal(g.undo(), false);
  assert.equal(play(g, '5234'), 'won');
  const final = g.snapshot();
  assert.ok(g.undo());
  assert.ok(g.undo());
  assert.equal(play(g, '34'), 'won');
  assert.deepEqual(g.snapshot(), final);
});
test('fixed, rolling and metal cargo and the kitten are never tappable boxes', (t) => {
  for (const i of [6, 8, 12, 14]) {
    const g = gameFor(t, i);
    const initial = g.snapshot();
    for (const p of g.pieces.filter((p) => !removable(p))) assert.equal(g.tap(p.id), false);
    assert.equal(g.tap(999), false);
    assert.deepEqual(g.snapshot(), initial);
    assert.equal(g.moves, 0);
  }
});
test('an early spring can land outside the mat and the fish is worth its own star', (t) => {
  const g = gameFor(t, 9);
  assert.equal(play(g, '43'), 'missed');
  g.reset();
  assert.equal(play(g, '314'), 'won');
  assert.equal(g.fish, false);
  assert.equal(g.stars, 1);
});
test('stars unlock levels in order, keep the best result and tolerate broken storage', () => {
  const old = 'one-more-career-v1';
  const entries = new Map([
    [old, 'unrelated'],
    [SAVE_KEY, '[1,2,99,3]'],
  ]);
  const storage = { read: (k) => entries.get(k), write: (k, v) => entries.set(k, v) };
  const book = rescueBook(storage, 15);
  assert.equal(book.unlocked, 2);
  assert.equal(book.total, 3);
  book.record(9, 3);
  book.record(1, 1);
  book.record(1, 4);
  book.record(-1, 1);
  assert.equal(book.total, 3);
  book.record(2, 3);
  assert.equal(rescueBook(storage, 15).total, 6);
  assert.equal(entries.get(old), 'unrelated');
  const temporary = rescueBook(
    {
      read() {
        throw Error();
      },
      write() {
        throw Error();
      },
    },
    15,
  );
  temporary.record(0, 3);
  assert.equal(temporary.saved, false);
  assert.equal(temporary.unlocked, 1);
});
test('opening level map pauses movement and a completed level is recorded exactly once', (t) => {
  let writes = 0;
  const run = rescuePlay(
    Matter,
    {
      read() {
        return null;
      },
      write() {
        writes++;
      },
    },
    sound,
  );
  t.after(run.destroy);
  run.start(14);
  assert.equal(run.index, 0);
  run.hint();
  assert.equal(run.mark, 5);
  run.choose(run.game.pieces[4]);
  run.frame(80);
  run.frame(108);
  const frame = run.game.snapshot();
  run.select();
  run.frame(4900);
  assert.deepEqual(run.game.snapshot(), frame);
  run.select();
  for (let i = 0; i < 160; i++) run.frame(5000 + i * 30);
  run.choose(run.game.pieces.find((p) => p.id === 3));
  for (let i = 0; i < 160; i++) run.frame(10000 + i * 30);
  assert.equal(writes, 1);
  assert.equal(run.book.unlocked, 1);
  assert.equal(run.book.total, 3);
});
test('half-second forecasts follow the real first and later moves without consuming them', (t) => {
  for (const [i, path] of solutions.entries()) {
    const g = gameFor(t, i + 1);
    for (const n of path) {
      const before = g.snapshot(),
        eventCount = g.events.length,
        moves = g.moves;
      const { path: arc } = previewRemoval(Matter, g, Number(n));
      assert.ok(arc.length <= 60 && arc.length > 0);
      assert.deepEqual(g.snapshot(), before);
      assert.equal(g.events.length, eventCount);
      assert.equal(g.moves, moves);
      assert.equal(g.mode, 'idle');
      assert.ok(g.tap(Number(n)));
      assert.equal(previewRemoval(Matter, g, 1), null);
      for (const point of arc) {
        g.step();
        assert.deepEqual(g.cat.body.position, point);
      }
      for (let k = 0; k < 480 && g.mode === 'moving'; k++) g.step();
    }
    assert.equal(g.stars, 3);
  }
});
test('a hold can be cancelled or cleared by the map, and a tap still has one undo', (t) => {
  const run = rescuePlay(
    Matter,
    { read: () => null, write: () => assert.fail('unexpected save') },
    sound,
  );
  t.after(run.destroy);
  run.frame(0);
  run.press('纸箱 3');
  for (let i = 1; i <= 3; i++) run.frame(i * 70);
  assert.equal(run.preview, null);
  run.frame(300);
  assert.ok(run.preview.shifts.length);
  run.press();
  assert.equal(run.preview, null);
  assert.equal(run.game.moves, 0);
  run.press('纸箱 5');
  for (let i = 1; i <= 6; i++) run.frame(300 + i * 70);
  assert.ok(run.preview);
  run.select();
  assert.equal(run.preview, null);
  assert.equal(run.pressed, '');
  run.choose(run.game.pieces[4]);
  assert.equal(run.game.moves, 0);
  run.select();
  run.choose(run.game.pieces[4]);
  assert.equal(run.game.moves, 1);
  run.undo();
  assert.equal(run.game.moves, 0);
  assert.equal(run.game.undo(), false);
  assert.equal(run.book.total, 0);
});
test('the playable stack stays between the speech bubble and controls at supported insets', async () => {
  const { playLayout } = await import('../src/rescue-view.mjs');
  for (const [top, bottom] of [
    [8, 595],
    [8, 640],
    [8, 657],
    [8, 780],
    [86, 747],
    [8, 1000],
  ]) {
    for (const level of RESCUES) {
      const { deckY, titleY, matY, z, compact } = playLayout(level, top, bottom);
      const bubbleBottom = titleY + (compact ? 47 : 54) + 24;
      assert.ok(deckY - (level.cat[1] + 78.5) * z > bubbleBottom, level.name);
      assert.ok(deckY + 62 * z < matY - 5, level.name);
      assert.ok(154 * z <= 183, level.name);
    }
  }
});
