// Two staggered rows of overlapping grains/cloth contact points. The springs keep
// the sack together while letting its middle bend down independently of the ends.
const beads = [
  [-36, -7, 13], [-13, -13, 15], [12, -11, 16], [36, -5, 13],
  [-35, 10, 14], [-12, 12, 16], [12, 12, 16], [35, 11, 14],
];
const rim = [0, 1, 2, 3, 7, 6, 5, 4];
const weight = [0.07, 0.12, 0.12, 0.07, 0.10, 0.21, 0.21, 0.10];

export const sackGeometry = beads.map(([x, y, r]) => Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6;
  return [x + Math.cos(a) * r, y + Math.sin(a) * r];
}));

export function sackOutline(nodes) {
  const positions = nodes ? nodes.map(node => node.position) : beads.map(([x, y]) => ({ x, y }));
  return rim.map((i, index) => {
    const a = positions[rim[(index + rim.length - 1) % rim.length]];
    const b = positions[rim[(index + 1) % rim.length]];
    const x = b.x - a.x, y = b.y - a.y;
    const reach = beads[i][2] / (Math.hypot(x, y) || 1);
    return [positions[i].x + y * reach, positions[i].y - x * reach];
  });
}

export function createSack(Matter, shape, x, y, angle) {
  const { Bodies, Body, Constraint } = Matter;
  const group = Body.nextGroup(true);
  const c = Math.cos(angle), s = Math.sin(angle);
  const nodes = beads.map(([dx, dy, radius], i) => Bodies.circle(
    x + dx * c - dy * s, y + dx * s + dy * c, radius,
    {
      collisionFilter: { group }, friction: 0.47, frictionStatic: 1.15,
      restitution: 0.015, frictionAir: 0.038, sleepThreshold: 48,
      inertia: Infinity, mass: shape.mass * weight[i], label: 'sack',
    }, 12,
  ));
  const constraints = [];
  const link = (a, b, stiffness) => constraints.push(Constraint.create({
    bodyA: nodes[a], bodyB: nodes[b], stiffness, damping: 0.18,
  }));
  for (let i = 0; i < 4; i++) {
    link(i, i + 4, 0.026);
    if (i === 3) continue;
    link(i, i + 1, 0.054);
    link(i + 4, i + 5, 0.054);
    link(i, i + 5, 0.012);
    link(i + 4, i + 1, 0.012);
  }
  return { nodes, constraints };
}

export function sackPose({ nodes }) {
  const x = nodes.reduce((sum, node) => sum + node.position.x, 0) / nodes.length;
  const y = nodes.reduce((sum, node) => sum + node.position.y, 0) / nodes.length;
  const a = nodes[4].position, b = nodes[7].position;
  return { x, y, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}
