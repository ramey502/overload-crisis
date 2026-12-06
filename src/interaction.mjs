import { localPolygons, parcelPose } from './shapes.mjs';
import { DECK_Y } from './physics.mjs';

export const ROTATION_HELP_KEY = 'one-more-rotation-learned-v1';

export function grabDivider(game, renderer, x, y) {
  const point = renderer.worldPoint(x, y);
  if (!game.dividerAt(point)) return null;
  const anchor = game.divider.position.x;
  return { offset: anchor - point.x, x: anchor };
}

export function grabCargo(game, renderer, x, y) {
  const cargo = game.cargoAt(renderer.worldPoint(x, y));
  if (!cargo) return null;
  const pose = parcelPose(cargo);
  const anchor = renderer.screenPoint(pose.x, pose.y);
  return {
    ...pose, cargo, shape: cargo.shape, visualAngle: pose.angle, age: 1, dragging: false,
    grabOffset: { x: anchor.x - x, y: anchor.y - y },
  };
}
export function rotationHelp(storage) {
  let learned = false;
  try {
    learned = Number(storage.read()) === 1;
  } catch {}
  return {
    get needed() {
      return !learned;
    },
    learn() {
      learned = true;
      try {
        storage.write(1);
      } catch {}
    },
  };
}

// Only empty playfield counts. Cargo, its preview, the cart and UI are not shortcuts.
export function emptyPlayfield(Matter, game, selected, point) {
  if (!selected || point.y >= DECK_Y) return false;
  if (Matter.Query.point([...game.supports, ...game.cargo.flatMap(p => p.soft?.nodes ?? [p.body])], point).length)
    return false;
  const pos = game.placement(selected.shape, selected.x, selected.y, selected.angle);
  const c = Math.cos(-selected.angle),
    s = Math.sin(-selected.angle);
  const dx = point.x - pos.x,
    dy = point.y - pos.y;
  const local = { x: dx * c - dy * s, y: dx * s + dy * c };
  return !localPolygons(selected.shape).some((polygon) => Matter.Vertices.contains(polygon, local));
}

export function isRotationTap(gesture, now) {
  return (
    !!gesture &&
    !gesture.fromCard &&
    gesture.blank &&
    !gesture.moved &&
    now - gesture.started <= 0.35
  );
}

// Finite, small spring response; the physical cargo never uses this curve.
export function arrival(age, duration = 0.38) {
  const t = Math.max(0, age) / duration;
  return t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(8 * t);
}
