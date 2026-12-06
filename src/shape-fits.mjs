import { parcelBounds, parcelPose } from './shapes.mjs';

const join = { kind: 'join', prize: 26 };
const lock = { kind: 'lock', prize: 30 };
const reel = { kind: 'reel', prize: 34 };
export const SACK_FIT_PRIZE = 18;

const horizontal = (angle) => Math.abs(Math.sin(angle)) < 0.15;
const opposites = (a, b) => horizontal(a) && horizontal(b) && Math.cos(a - b) < -0.98;

export function previewJoin(game, shape, placement, angle) {
  if (!game.geometryFreight || shape.id !== 'wedge') return false;
  return game.cargo.some((parcel) => {
    if (parcel.shape.id !== 'wedge') return false;
    const other = parcelPose(parcel);
    return opposites(angle, other.angle) && Math.abs(placement.x - other.x) <= 12 &&
      Math.abs(placement.landingY - other.y) <= 10;
  });
}

export function floorLockTarget(game, shape, angle) {
  if (!game.geometryFreight || shape.id !== 'hex' || !horizontal(angle)) return null;
  const cargo = game.cargo;
  const wedge = cargo[0];
  if (cargo.length !== 1 || wedge.shape.id !== 'wedge') return null;
  const { x, angle: wedgeAngle } = parcelPose(wedge);
  const deck = game.deck.bounds;
  if (Math.cos(wedgeAngle) < 0.99 || Math.abs(wedge.body.bounds.max.y - deck.min.y) > 3) return null;
  // The tea tin's left bottom corner sits just inside the foot of the ramp.
  const target = x + wedge.shape.width / 2 + shape.width * 0.23;
  return target <= deck.max.x - 8 ? target : null;
}

export function shapeFit(game, parcel) {
  if (parcel.soft && !parcel.lost) return tuckedSack(game, parcel);
  if (!game.geometryFreight || parcel.lost) return null;
  const { shape, body } = parcel;
  if (shape.id !== 'wedge' && shape.id !== 'hex' && shape.id !== 'spool') return null;

  const supports = new Set();
  const slopes = new Set();
  for (const pair of game.engine.pairs.list) {
    if (!pair.isActive) continue;
    const a = pair.bodyA.parent, b = pair.bodyB.parent;
    const other = a === body ? b : b === body ? a : null;
    if (!other || other.position.y < body.position.y + 3) continue;
    const vertical = Math.abs(pair.collision.normal.y);
    if (vertical < 0.3) continue;
    supports.add(other);
    if (vertical < 0.96 && other.plugin.parcel?.shape.id === 'wedge') slopes.add(other);
  }

  if (shape.id === 'hex' || shape.id === 'spool')
    return slopes.size > 0 && supports.size >= 2 ? (shape.id === 'hex' ? lock : reel) : null;

  const pose = parcelPose(parcel);
  for (const support of slopes) {
    const other = parcelPose(support.plugin.parcel);
    if (opposites(pose.angle, other.angle) && Math.abs(pose.x - other.x) <= 12 &&
      Math.abs(pose.y - other.y) <= 10) return join;
  }
  return null;
}

function tuckedSack(game, parcel) {
  const { x, y } = parcelPose(parcel);
  let left = null, right = null;
  for (const pair of game.engine.pairs.list) {
    if (!pair.isActive) continue;
    const a = pair.bodyA.parent.plugin.parcel, b = pair.bodyB.parent.plugin.parcel;
    const other = a === parcel ? b : b === parcel ? a : null;
    if (!other || other.lost || parcelBounds(other).min.y >= y - 8) continue;
    const dx = parcelPose(other).x - x;
    if (dx < -12) left = other;
    if (dx > 12) right = other;
  }
  return left && right ? { kind: 'tuck', prize: SACK_FIT_PRIZE } : null;
}

export function shapeFitHint(game, selection) {
  if (!game.geometryFreight || game.phase !== 'ready') return '';
  if (selection?.shape.id === 'hammer') return '锤头更重，试试转向再摆';
  if (selection?.shape.id === 'spool') return '线轴会滚，卡在斜面和另一处支撑之间';
  if (game.placed > 2) return '';
  if (!game.placed) return '两只三角门挡能拼成平台';
  if (!game.cargo.some(({ shape }) => shape.id === 'wedge'))
    return game.placed === 1 ? '装一个门挡，可以为下一罐茶留斜面' : '';
  if (game.placed === 2 && game.cargo.some(p => p.shape.id === 'wedge' && p.fitBonus))
    return '平台拼好了，试着往上装';
  if (game.placed === 2 || selection?.shape.id === 'hex')
    return `茶罐同时贴住斜面和另一处支撑 +¥${lock.prize}`;
  return `把第二只门挡转两次，斜面对齐 +¥${join.prize}`;
}
