import { parcelParts } from './shapes.mjs';

const MAX_TILT = (8 * Math.PI) / 180;
const BASE_MASS = 1.2;
const CONTACT_MARGIN = 0.7;

// Wheel centers, tread baseline and first rubber row below the rim in the rendered artwork.
// The cab on the tricycle extends beyond the collision deck.
const tireGeometry = {
  trolley: { left: 129, right: 231, floor: 462, cut: 451 },
  flatbed: { left: 103, right: 248, floor: 457, cut: 450 },
  tricycle: { left: 108, right: 369, floor: 463, cut: 458 },
  shortbed: { left: 77, right: 277, floor: 470, cut: 461 },
};

export function loadMoment(game, Query, cargo = game.cargo) {
  if (!cargo.length) return 0;
  const touching = new Map();
  const loaded = new Set();
  const parents = new Map();
  for (const parcel of cargo) {
    touching.set(parcel, []);
    for (const part of parcelParts(parcel)) parents.set(part, parcel);
  }
  const parts = [...parents.keys()];
  for (const support of game.supports) {
    for (const { bodyA, bodyB, normal } of Query.collides(support, parts)) {
      // The deck carries vertical force. A rail can also hold a load sideways.
      if (support === game.deck && Math.abs(normal.y) < CONTACT_MARGIN) continue;
      const body = parents.get(bodyA) ?? parents.get(bodyB);
      if (body) loaded.add(body);
    }
  }
  for (const pair of game.engine.pairs.list) {
    const a = parents.get(pair.bodyA), b = parents.get(pair.bodyB);
    if (pair.isActive || (pair.bodyA.parent.isSleeping && pair.bodyB.parent.isSleeping)) {
      if (a && b && a !== b) {
        touching.get(a).push(b);
        touching.get(b).push(a);
      }
    }
  }
  // Walking the contact chain includes supported stacks and excludes cargo
  // still flying toward the cart, or falling clear of it.
  let mass = BASE_MASS;
  let moment = 0;
  const { min, max } = game.deck.bounds;
  const center = (max.x + min.x) / 2;
  for (const parcel of loaded) {
    for (const neighbor of touching.get(parcel)) loaded.add(neighbor);
    for (const body of parcel.soft?.nodes ?? [parcel.body]) {
      mass += body.mass;
      moment += body.mass * (body.position.x - center);
    }
  }
  return moment / ((mass * (max.x - min.x)) / 2);
}

export function tiltPose(vehicle, angle) {
  const { left, right, floor, cut } = tireGeometry[vehicle.id];
  const loadedRight = angle > 0;
  const response = Math.min(1, Math.abs(angle) / MAX_TILT);
  const compression = 0.76 * response * (1.6 - 0.6 * response);
  const depth = (floor - cut) * compression;
  // Rotate the rigid deck about the unloaded contact. Compress the loaded
  // tread by wheelbase * tan(pitch) so its bottom stays on that same floor.
  const pitch = Math.sign(angle) * Math.atan(depth / (right - left));
  return {
    x: loadedRight ? left : right, y: floor, angle: pitch,
    loadedRight, split: Math.round((left + right) / 2), cut,
    tireScale: 1 - compression,
  };
}

export function rotatePoint({ x, y }, pose, inverse = false) {
  const angle = inverse ? -pose.angle : pose.angle;
  const dx = x - pose.x,
    dy = y - pose.y;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return { x: pose.x + dx * c - dy * s, y: pose.y + dx * s + dy * c };
}

export function createLoadBalance() {
  let filtered = 0;
  let level = 'level';
  return {
    reset() {
      filtered = 0;
      level = 'level';
    },
    advance(moment, dt, reduced) {
      filtered += (Math.max(-1, Math.min(1, moment)) - filtered) * (1 - Math.exp(-dt * 7));
      const bias = Math.abs(filtered);
      const critical = level === 'critical' ? 0.53 : 0.61;
      const leaning = level === 'level' ? 0.28 : 0.21;
      level = bias >= critical ? 'critical' : bias >= leaning ? 'leaning' : 'level';
      return {
        angle:
          Math.sign(filtered) *
          Math.min(1, Math.max(0, bias - 0.08) / 0.72) *
          MAX_TILT *
          (reduced ? 0.65 : 1),
        level,
      };
    },
  };
}

export function balanceNotice(level, angle) {
  if (level === 'level') return null;
  const side = angle < 0 ? '左' : '右';
  return level === 'critical'
    ? {
        kind: 'lean-critical',
        lines: [`载荷明显偏${side}`, '可以收工，或调整下一件'],
      }
    : { kind: 'leaning', lines: [`载荷偏${side}`] };
}
