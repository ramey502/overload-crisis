import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { testDrive, trialScores } from '../src/fleet.mjs';
import { VEHICLES } from '../src/routes.mjs';

// 0, 1 and 2 denote left, middle and right. The first two stops allow
// cruising or braking once. The last stop must be completed without brakes.
function run(vehicle, stage, sequence, brake) {
  const scores = trialScores({ read() {}, write() {} });
  const t = testDrive(Matter, vehicle, { play() {} }, scores, stage);
  function settle() {
    for (let i = 0; i < 500 && !t.done && t.game.phase !== 'ready'; i++) t.frame(0.05);
    assert.ok(t.done || t.game.phase === 'ready', vehicle.id + ' ' + stage + ' ' + sequence);
  }
  try {
    for (const slot of sequence) {
      const count = t.game.placed;
      assert.ok(t.preview(+slot));
      t.place(+slot);
      assert.equal(t.game.placed, count + 1);
      settle();
    }
    t.depart(brake);
    settle();
    assert.ok(t.done);
    assert.equal(scores.best(vehicle.id), t.passed ? stage + 1 : 0);
    return t.passed;
  } finally {
    t.game.destroy();
  }
}
let count = 0;
const all = Array.from({ length: 27 }, (_, i) => i.toString(3).padStart(3, '0'));
let common = all;
for (const vehicle of VEHICLES) {
  for (let stage = 0; stage < 3; stage++) {
    const routes = stage === 2 ? [-1] : [-1, 0, 1];
    const wins = routes.map((brake) =>
      all.filter((seq) => {
        count++;
        return run(vehicle, stage, seq, brake);
      }),
    );
    const solutions = new Set(wins.flat());
    assert.ok(solutions.size > 0 && solutions.size < all.length, vehicle.id + ' ' + stage);
    common = common.filter((seq) => solutions.has(seq));
    console.log(
      vehicle.name,
      ['日班', '晚班', '夜班'][stage],
      solutions.size + '/27',
      '直冲、首坎、次坎',
      wins.map((s) => s.length).join('/'),
    );
  }
}
assert.deepEqual(common, []);
console.log('已完成', count, '种决策组合。没有一套摆法能通吃所有试驾关。');
