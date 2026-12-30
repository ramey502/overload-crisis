import test from 'node:test';
import assert from 'node:assert/strict';
import { startRun, control, update } from '../labs/catboat-crest-rescue/run.mjs';
import { ideal, voyage, steer, advance } from '../labs/catboat-crest/motion.mjs';

function release(g, hit = true) {
  control(g, 'start', 195 + (hit ? 1 : -1) * ideal(g));
  control(g, 'end');
}

function land(g, fps = 60) {
  const n = g.attempts;
  for (let i = 0; i < fps && g.attempts === n; i++) update(g, 1 / fps);
  assert.equal(g.attempts, n + 1);
}

test('成绩只在踩中浪头后增加，进水不丢分，无自救倒计时', () => {
  const g = startRun();
  release(g);
  assert.equal(g.hits, 0);
  land(g);
  for (let i = 1; i <= 6; i++) {
    release(g, false);
    assert.equal(g.floodedAt, null);
    land(g);
    assert.equal(g.hits, i);
    assert.equal(g.floodedAt, g.last.at);
    for (let j = 0; j < 300; j++) update(g, .1);
    assert.equal(g.endedAt, null);
    release(g);
    assert.notEqual(g.floodedAt, null);
    land(g);
    assert.equal(g.savedAt, g.last.at);
    assert.equal(g.floodedAt, null);
    assert.equal(g.hits, i + 1);
    assert.equal(g.streak, 1);
  }
});

test('擦边也能自救，取消拖动不算踩空', () => {
  const g = startRun();
  release(g, false);
  land(g);
  control(g, 'start', 345);
  control(g, 'cancel');
  update(g, .1);
  assert.equal(g.attempts, 1);
  const pull = ideal(g);
  control(g, 'start', 195 + pull + Math.sign(pull) * 20);
  control(g, 'end');
  land(g);
  assert.ok(g.last.error >= .6 && g.last.error <= 1);
  assert.equal(g.hits, 1);
  assert.equal(g.floodedAt, null);
});

test('连续两次踩空才翻船，空中预输入不能触发第三跳或误重开', () => {
  for (const fps of [20, 30, 59, 60, 90, 120, 144]) {
    const g = startRun();
    release(g, false);
    release(g, false);
    land(g, fps);
    assert.ok(g.flight);
    release(g);
    assert.ok(g.queued);
    assert.equal(g.endedAt, null);
    land(g, fps);
    assert.equal(g.endedAt, g.last.at);
    assert.deepEqual(g.events, ['capsize']);
    assert.equal(g.queued, null);
    assert.equal(g.flight, null);
    control(g, 'end');
    for (let i = 0; i < fps; i++) update(g, 1 / fps);
    assert.equal(g.attempts, 2);
    assert.equal(g.hits, 0);
    assert.equal(g.retry, false);
  }
});

test('翻船当帧直接起手，第一划能起跳，新局清分并恢复初始航道', () => {
  const g = startRun();
  for (const hit of [true, false, false]) {
    release(g, hit);
    land(g);
  }
  assert.equal(g.hits, 1);
  const now = g.time;
  control(g, 'start', 195);
  control(g, 'move', 266);
  control(g, 'end');
  assert.equal(g.time, now);
  assert.ok(g.flight.hit);
  assert.equal(g.hits, 0);
  assert.equal(g.attempts, 0);
  assert.equal(g.floodedAt, null);
  assert.equal(g.endedAt, null);
  assert.deepEqual(g.events, ['retry', 'lift']);
  land(g);
  assert.equal(g.hits, 1);
});

test('翻船时手指仍在屏幕上，轻微抖动不重开，接着滑无需抬手', () => {
  const g = startRun();
  release(g, false);
  land(g);
  release(g, false);
  control(g, 'start', 195);
  land(g);
  control(g, 'move', 198);
  assert.notEqual(g.endedAt, null);
  control(g, 'move', 266);
  control(g, 'end');
  assert.equal(g.endedAt, null);
  land(g);
  assert.equal(g.hits, 1);
});

for (const fps of [30, 60, 120]) {
  test('空中连划、自救与旧版轨迹逐帧一致 @' + fps + 'Hz', () => {
    const g = startRun(), old = voyage();
    for (const ok of [true, false, true, true, false, true, false, true]) {
      const x = 195 + (ok ? 1 : -1) * ideal(old);
      steer(old, x);
      steer(old, 195);
      release(g, ok);
      do {
        advance(old, 1 / fps);
        update(g, 1 / fps);
        for (const key of Object.keys(old)) assert.deepEqual(g[key], old[key], key);
      } while (old.queued);
    }
    land(g, fps);
    assert.equal(g.hits, 5);
    assert.equal(g.floodedAt, null);
  });
}
