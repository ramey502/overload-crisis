import { sackGeometry, sackOutline, sackPose } from './soft-freight.mjs';

const circle = (radius) => Array.from({ length: 24 }, (_, index) => {
  const angle = ((index + 0.5) * Math.PI) / 12;
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
});

export const SHAPES = [
  {
    id: 'square',
    name: '标准箱',
    tag: '好摆放',
    width: 62,
    height: 58,
    mass: 2.6,
    value: 12,
    color: '#ddb384',
    tape: '#f0d4a5',
    mark: 'up',
  },
  {
    id: 'flat',
    name: '扁平箱',
    tag: '铺个底',
    width: 108,
    height: 32,
    mass: 2.4,
    value: 16,
    color: '#dbbb91',
    tape: '#f1d6aa',
    mark: 'fragile',
  },
  {
    id: 'long',
    name: '长条箱',
    tag: '横着搭',
    width: 144,
    height: 26,
    mass: 3.2,
    value: 22,
    color: '#d49970',
    tape: '#efc196',
    mark: 'long',
  },
  {
    id: 'tall',
    name: '高个箱',
    tag: '重心高',
    width: 42,
    height: 94,
    mass: 3.6,
    value: 26,
    color: '#c89e76',
    tape: '#e2bf91',
    mark: 'up',
  },
  {
    id: 'heavy',
    name: '加重箱',
    tag: '压得住？',
    width: 76,
    height: 65,
    mass: 8.6,
    value: 38,
    color: '#a7b5a0',
    tape: '#d0d8bd',
    mark: 'weight',
  },
  {
    id: 'small',
    name: '小包裹',
    tag: '轻便件',
    width: 38,
    height: 38,
    mass: 1.2,
    value: 12,
    texture: 'square',
  },
  {
    id: 'foam',
    name: '泡沫包裹',
    tag: '大件很轻',
    width: 120,
    height: 74,
    mass: 0.75,
    value: 18,
    artwork: 'foam',
    restitution: 0.12,
  },
  {
    id: 'toolbox',
    name: '工具箱',
    tag: '小件很沉',
    width: 58,
    height: 38,
    mass: 9.4,
    value: 38,
    artwork: 'toolbox',
    restitution: 0.035,
    friction: 0.75,
  },
  {
    id: 'ballast',
    name: '偏重包裹',
    tag: '加固端更重',
    width: 126,
    height: 35.5,
    mass: 4.8,
    value: 32,
    artwork: 'ballast',
    ballast: { split: 18, fraction: 0.84 },
  },
  {
    id: 'stool',
    name: '木凳',
    tag: '凳腿之间可以搭货',
    width: 98,
    height: 60,
    mass: 2.8,
    value: 28,
    artwork: 'stool',
    geometry: [
      [
        [-49, -30],
        [49, -30],
        [49, -16],
        [-49, -16],
      ],
      [
        [-43, -16],
        [-29, -16],
        [-29, 30],
        [-43, 30],
      ],
      [
        [29, -16],
        [43, -16],
        [43, 30],
        [29, 30],
      ],
    ],
    outline: [
      [-49, -30],
      [49, -30],
      [49, -16],
      [43, -16],
      [43, 30],
      [29, 30],
      [29, -16],
      [-29, -16],
      [-29, 30],
      [-43, 30],
      [-43, -16],
      [-49, -16],
    ],
  },
  {
    id: 'pot',
    name: '陶盆',
    tag: '宽口窄底，倒着放也可以',
    width: 62,
    height: 54.5,
    mass: 4.2,
    value: 30,
    artwork: 'pot',
    geometry: [
      [
        [-31, -27.25],
        [31, -27.25],
        [31, -9],
        [17, 27.25],
        [-17, 27.25],
        [-31, -9],
      ],
    ],
  },
  {
    id: 'basket',
    name: '收纳筐',
    tag: '大件轻巧',
    width: 94,
    height: 43.5,
    mass: 1.8,
    value: 20,
    artwork: 'basket',
    friction: 0.8,
    geometry: [
      [
        [-47, -21.75],
        [47, -21.75],
        [42, 21.75],
        [-42, 21.75],
      ],
    ],
  },
  {
    id: 'fridge',
    name: '小冰箱',
    tag: '高个子很沉',
    width: 48,
    height: 100,
    mass: 10.5,
    value: 46,
    artwork: 'fridge',
    restitution: 0.04,
  },
  {
    id: 'gramophone',
    name: '留声机',
    tag: '高价大单，喇叭口偏重',
    width: 102,
    height: 98,
    mass: 5.8,
    value: 88,
    artwork: 'gramophone',
    rare: true,
    restitution: 0.04,
    geometry: [
      [
        [-49, 20],
        [49, 20],
        [49, 49],
        [-49, 49],
      ],
      [
        [-37, -10],
        [-29, -10],
        [-29, 22],
        [-37, 22],
      ],
      [
        [-33, -8],
        [6, -43],
        [18, -49],
        [36, -43],
        [49, -21],
        [51, -9],
        [45, 8],
        [32, 14],
        [18, 10],
      ],
    ],
  },
  {
    id: 'wedge',
    name: '三角门挡',
    width: 46,
    height: 16,
    mass: 0.85,
    value: 12,
    color: '#dc9146',
    tape: '#ffe0a2',
    friction: 0.95,
    restitution: 0.025,
    geometry: [[[-23, -8], [23, 7], [23, 8], [-23, 8]]],
  },
  {
    id: 'hex',
    name: '六角茶罐',
    width: 38,
    height: 34,
    mass: 1.1,
    value: 15,
    color: '#527b63',
    tape: '#d9e5bc',
    friction: 0.65,
    restitution: 0.07,
    geometry: [[[-11, -17], [11, -17], [19, 0], [11, 17], [-11, 17], [-19, 0]]],
  },
  {
    id: 'hammer',
    name: '橡胶锤',
    width: 88,
    height: 38,
    mass: 2.45,
    value: 24,
    color: '#e3a04e',
    tape: '#f4cca1',
    friction: 0.84,
    restitution: 0.035,
    partDensity: [0.00045, 0.0017],
    geometry: [
      [[-44, -2], [-40, -5], [28, -5], [28, 5], [-40, 5], [-44, 2]],
      [[23, -14], [28, -19], [39, -19], [44, -15], [44, 15], [39, 19], [28, 19], [23, 14]],
    ],
    outline: [
      [-44, -2], [-40, -5], [23, -5], [23, -14], [28, -19], [39, -19], [44, -15],
      [44, 15], [39, 19], [28, 19], [23, 14], [23, 5], [-40, 5], [-44, 2],
    ],
  },
  {
    id: 'spool',
    name: '圆形线轴',
    width: 62,
    height: 62,
    mass: 2.7,
    value: 22,
    color: '#b78349',
    tape: '#f5dba2',
    friction: 0.34,
    restitution: 0.045,
    geometry: [circle(31)],
  },
  {
    id: 'sack', name: '半袋豆子', width: 100, height: 58, mass: 5.6, value: 14,
    color: '#bb915f', tape: '#f2ce91', soft: true,
    geometry: sackGeometry, outline: sackOutline(),
  },
];

export const MIN_FREIGHT = Math.min(...SHAPES.map((s) => s.value));
export const MAX_FREIGHT = Math.max(...SHAPES.map((s) => s.value));

const byId = new Map(SHAPES.map((shape) => [shape.id, shape]));
export const OPENING_VARIANTS = 3;
const basic = ['square', 'flat', 'long'].map((id) => byId.get(id));
const size = ['tall', 'small', 'foam'].map((id) => byId.get(id));
const weight = ['heavy', 'toolbox', 'ballast'].map((id) => byId.get(id));
// Difficulty belongs to the selected vehicle for the complete run, including retries.
// These tiers also preserve the original sequence for daily and friend challenges.
export const FREIGHT_TIERS = [
  { level: 1, pool: basic, safer: basic, special: [] },
  { level: 2, pool: [...basic, ...size], safer: basic, special: size },
  { level: 3, pool: [...basic, ...size, ...weight], safer: [...basic, ...size], special: weight },
];
export const freightTier = (level) =>
  FREIGHT_TIERS.find((tier) => tier.level === level) || FREIGHT_TIERS[0];
export const openingPair = (seed, tier = 1) =>
  (tier === 3
    ? [
        ['flat', 'foam'],
        ['square', 'tall'],
        ['long', 'small'],
      ]
    : [
        ['flat', 'square'],
        ['square', 'long'],
        ['long', 'flat'],
      ])[seed % OPENING_VARIANTS].map((id) => byId.get(id));

// Pair physical roles, rather than presenting two near-equivalent silhouettes.
export const freightRole = (shape) =>
  ({
    square: 'compact',
    small: 'compact',
    flat: 'span',
    long: 'span',
    tall: 'upright',
    foam: 'bulky-light',
    heavy: 'dense',
    toolbox: 'dense',
    ballast: 'offset',
    stool: 'open-support',
    pot: 'tapered',
    basket: 'bulky-light',
    fridge: 'upright',
    gramophone: 'irregular',
  })[shape.id] || shape.id;

export function localPolygons(shape) {
  return (
    shape.geometry || [
      [
        [-shape.width / 2, -shape.height / 2],
        [shape.width / 2, -shape.height / 2],
        [shape.width / 2, shape.height / 2],
        [-shape.width / 2, shape.height / 2],
      ],
    ]
  ).map((points) => points.map(([x, y]) => ({ x, y })));
}

export const partsOf = (body) => (body.parts.length > 1 ? body.parts.slice(1) : [body]);

export function parcelDimensions(shape, angle) {
  const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
  return { width: c * shape.width + s * shape.height, height: s * shape.width + c * shape.height };
}

export const isUpright = ({ width, height }) => height >= width * 1.25;
export const canStand = ({ width, height }) => isUpright({ width, height }) ||
  isUpright({ width: height, height: width });
export const parcelFreight = (parcel) => parcel.shape.value + (parcel.landingBonus ?? 0) + (parcel.fitBonus ?? 0);

// Physics rotates around mass centre; sprites and the held preview use the outline centre.
export function parcelPose(parcel) {
  if (parcel.soft) return sackPose(parcel.soft);
  const { body } = parcel,
    offset = body.plugin.artOffset || { x: 0, y: 0 };
  const c = Math.cos(body.angle),
    s = Math.sin(body.angle);
  return {
    x: body.position.x + offset.x * c - offset.y * s,
    y: body.position.y + offset.x * s + offset.y * c,
    angle: body.angle,
  };
}

export const parcelParts = (parcel) => parcel.soft?.nodes ?? partsOf(parcel.body);

export function parcelBounds(parcel) {
  if (!parcel.soft) return parcel.body.bounds;
  const nodes = parcel.soft.nodes;
  return {
    min: { x: Math.min(...nodes.map(b => b.bounds.min.x)), y: Math.min(...nodes.map(b => b.bounds.min.y)) },
    max: { x: Math.max(...nodes.map(b => b.bounds.max.x)), y: Math.max(...nodes.map(b => b.bounds.max.y)) },
  };
}
export function createParcelBody(Matter, shape, x, y, angle) {
  const { Bodies, Body } = Matter;
  const options = {
    friction: shape.friction ?? 0.65,
    frictionStatic: 1.1,
    frictionAir: 0.006,
    restitution: shape.restitution ?? (shape.id === 'heavy' ? 0.06 : 0.13),
    sleepThreshold: 55,
    label: 'parcel',
  };
  const pieces = shape.geometry?.map((points, index) => {
    const vertices = points.map(([x, y]) => ({ x, y })),
      centre = Matter.Vertices.centre(vertices);
    const piece = Bodies.fromVertices(centre.x, centre.y, [vertices], options);
    if (shape.partDensity) Body.setDensity(piece, shape.partDensity[index]);
    return piece;
  });
  const body = pieces
    ? pieces.length === 1
      ? pieces[0]
      : Body.create({ ...options, parts: pieces })
    : Bodies.rectangle(0, 0, shape.width, shape.height, {
        ...options,
        chamfer: { radius: 2 },
      });
  Body.setMass(body, shape.mass);
  if (shape.ballast) {
    // One rectangular hull, with actual uneven contents inside. No sideways forces.
    const { split, fraction } = shape.ballast;
    const leftWidth = split + shape.width / 2,
      rightWidth = shape.width / 2 - split;
    const leftX = -shape.width / 2 + leftWidth / 2,
      rightX = split + rightWidth / 2;
    const centreX = leftX * (1 - fraction) + rightX * fraction;
    const moment = (width, x) =>
      (width * width + shape.height * shape.height) / 12 + (x - centreX) ** 2;
    const weightedMoment =
      (1 - fraction) * moment(leftWidth, leftX) + fraction * moment(rightWidth, rightX);
    const uniformMoment = (shape.width ** 2 + shape.height ** 2) / 12;
    Body.setCentre(body, { x: centreX, y: 0 });
    // Keep Matter's existing inertia scale; only change the mass distribution.
    Body.setInertia(body, (body.inertia * weightedMoment) / uniformMoment);
  }
  const offset = { x: -body.position.x, y: -body.position.y };
  body.plugin.artOffset = offset;
  Body.setAngle(body, angle);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  Body.setPosition(body, {
    x: x - offset.x * c + offset.y * s,
    y: y - offset.x * s - offset.y * c,
  });
  return body;
}

// First contact during a vertical fall against the actual tilted parcel surfaces.
// Use each real convex part, so a stool can straddle a small parcel through its open legs.
function firstContact(moving, obstacle) {
  let enter = -Infinity, exit = Infinity;
  let normalX, normalY, plane;
  for (const polygon of [moving, obstacle])
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length];
      const nx = -(b.y - a.y), ny = b.x - a.x;
      const projection = vertices => vertices.map(v => v.x * nx + v.y * ny);
      const p = projection(moving), q = projection(obstacle);
      const qMin = Math.min(...q), qMax = Math.max(...q);
      const low = qMin - Math.max(...p), high = qMax - Math.min(...p);
      if (Math.abs(ny) < 1e-8) {
        if (low >= -1e-7 || high <= 1e-7) return null;
        continue;
      }
      const t1 = low / ny, t2 = high / ny;
      const time = Math.min(t1, t2);
      if (time > enter) {
        enter = time;
        normalX = nx;
        normalY = ny;
        plane = ny > 0 ? qMin : qMax;
      }
      exit = Math.min(exit, Math.max(t1, t2));
      if (enter > exit) return null;
    }
  return { y: enter, normalX, normalY, plane, moving, obstacle };
}

function contactEdge({ y, normalX, normalY, plane, moving, obstacle }) {
  // The axis that stops the descent can be at the handle of an overhanging hammer.
  const tolerance = 1e-6 * Math.hypot(normalX, normalY);
  const face = (vertices, lift) => vertices
    .filter(v => Math.abs(v.x * normalX + (v.y + lift) * normalY - plane) <= tolerance)
    .map(v => v.x);
  const a = face(moving, y), b = face(obstacle, 0);
  const left = Math.max(Math.min(...a), Math.min(...b));
  const right = Math.min(Math.max(...a), Math.max(...b));
  const x = (left + right) / 2;
  return { x, y: (plane - normalX * x) / normalY };
}

export function landingGeometry(shape, x, angle, obstacles) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const polygons = localPolygons(shape).map(vertices =>
    vertices.map(({ x: px, y: py }) => ({ x: x + px * c - py * s, y: px * s + py * c })),
  );
  let contact = null;
  let bottom = -Infinity;
  for (const vertices of polygons) {
    for (const vertex of vertices) {
      bottom = Math.max(bottom, vertex.y);
    }
    for (const obstacle of obstacles) {
      const candidate = firstContact(vertices, obstacle.vertices);
      if (candidate && (!contact || candidate.y < contact.y)) contact = candidate;
    }
  }
  return { landing: contact?.y ?? Infinity, edge: contact && contactEdge(contact), bottom };
}
