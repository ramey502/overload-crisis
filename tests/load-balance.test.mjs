import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { createLoadingGame } from '../src/transport-orders.mjs';
import {
  balanceNotice,
  createLoadBalance,
  loadMoment,
  rotatePoint,
  tiltPose,
} from '../src/load-balance.mjs';
import { createGame } from '../src/physics.mjs';

function settle(game) {
  for (let i = 0; i < 1600 && !['ready', 'finished'].includes(game.phase); i++) game.step();
  assert.equal(game.phase, 'ready');
}

test('actual loaded mass creates a directional moment and a counterweight eases it', () => {
  const game = createLoadingGame(Matter, 0, { vehicle: 'trolley', supplyVersion: 2 });
  assert.ok(game.drop('square', 250, 350));
  assert.equal(loadMoment(game, Matter.Query), 0, 'airborne cargo is not yet supported');
  settle(game);
  const before = loadMoment(game, Matter.Query);
  assert.ok(before > 0.61);
  game.drainEvents();
  assert.ok(game.drop('long', 180, 300));
  settle(game);
  const after = loadMoment(game, Matter.Query);
  assert.ok(after > 0 && after < before * 0.6);
  assert.equal(game.score, 34);
  assert.equal(game.lost, 0);
  assert.ok(game.drainEvents().some(({ type, closeCall }) => type === 'stable' && closeCall));
  game.destroy();
});

test('same weight and offset gives a smaller moment on a wider deck; paths respect body mass', () => {
  const moments = ['trolley', 'flatbed'].map((vehicle) => {
    const game = createLoadingGame(Matter, 0, { vehicle, supplyVersion: 2 });
    assert.ok(game.drop('square', 228, 350));
    settle(game);
    const parcel = game.cargo[0];
    const outcome = loadMoment(game, Matter.Query);
    // Price is presentation only, and the queried model is read-only.
    const bodyValues = [parcel.body.position.x, parcel.body.position.y, parcel.body.angle];
    parcel.shape = { ...parcel.shape, value: 999 };
    assert.equal(loadMoment(game, Matter.Query), outcome);
    assert.deepEqual(
      [parcel.body.position.x, parcel.body.position.y, parcel.body.angle],
      bodyValues,
    );
    game.destroy();
    return outcome;
  });
  assert.ok(moments[0] > moments[1] && moments[1] > 0);
  const frozen = createGame(Matter, 0, { vehicle: 'trolley', roundLimit: 6 });
  assert.equal(frozen.loadBalance, undefined);
  frozen.destroy();
});

test('tilt has distinct bounded states and its projection is invertible around the grounded wheel', () => {
  const tilt = createLoadBalance();
  const advance = (value, reduced = false) => {
    let result;
    for (let i = 0; i < 60; i++) result = tilt.advance(value, 1 / 60, reduced);
    return result;
  };
  assert.equal(advance(0).level, 'level');
  const right = advance(0.4);
  assert.equal(right.level, 'leaning');
  assert.match(balanceNotice(right.level, right.angle).lines[0], /偏右/);
  assert.equal(advance(0.72).level, 'critical');
  assert.equal(advance(0.57).level, 'critical', 'small fluctuations do not flash between states');
  const left = advance(-2);
  const full = advance(-2).angle;
  assert.equal(left.level, 'critical');
  assert.ok(full < 0 && Math.abs(full) <= (8 * Math.PI) / 180);
  assert.ok(Math.abs(advance(-2, true).angle) < Math.abs(full));
  assert.equal(advance(0).level, 'level');
  const vehicle = { id: 'trolley' };
  const pose = tiltPose(vehicle, right.angle);
  const point = { x: 150, y: 302 };
  const inverse = rotatePoint(rotatePoint(point, pose), pose, true);
  assert.ok(Math.hypot(inverse.x - point.x, inverse.y - point.y) < 1e-7);
  assert.deepEqual(rotatePoint(pose, pose), { x: pose.x, y: pose.y });
  const opposite = tiltPose(vehicle, -right.angle);
  assert.ok(opposite.x > pose.x);
});

test('both tire bottoms stay grounded and only the loaded tread compresses', () => {
  for (const id of ['trolley', 'flatbed', 'tricycle', 'shortbed']) {
    const vehicle = { id };
    const neutral = tiltPose(vehicle, 0);
    assert.equal(neutral.tireScale, 1);
    for (const response of [-0.14, -0.04, 0.04, 0.14]) {
      const pose = tiltPose(vehicle, response);
      const loadedX = tiltPose(vehicle, -response).x;
      assert.equal(pose.loadedRight, response > 0);
      assert.ok(pose.tireScale > 0.2 && pose.tireScale < 1);
      const treadY = pose.cut + (pose.y - pose.cut) * pose.tireScale;
      assert.ok(Math.abs(rotatePoint({ x: loadedX, y: treadY }, pose).y - pose.y) < 1e-8);
      assert.equal(rotatePoint({ x: pose.x, y: pose.y }, pose).y, pose.y);
      assert.ok(rotatePoint({ x: loadedX, y: pose.cut }, pose).y > pose.cut);
    }
  }
});
