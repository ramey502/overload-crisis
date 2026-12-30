import { createCargoBed } from './cargo-bed.mjs';

export const STACK_TYPES = ['小鸭', '青蛙', '鲸鱼', '章鱼', '企鹅', '皇冠小橘'];
export const PORTS = [
  { name: '小橘港', types: STACK_TYPES, tip: '章鱼能吞 3 号箱，直接变成企鹅' },
  {
    name: '珊瑚湾',
    types: ['河豚', '螃蟹', '海龟', '海豹', '六角龙', '皇冠海龙'],
    tip: '海豹留在车上，过弯甩力减半',
  },
  {
    name: '椰林岛',
    types: ['鹦鹉', '海獭', '水豚', '火烈鸟', '熊猫', '船长虎'],
    tip: '火烈鸟可以免费移箱，反复挪位',
  },
];
export const SIZES = [44, 52, 62, 72, 82, 94];
export const PEARL = -1;
export const cargoSize = (level) => (level === PEARL ? 42 : SIZES[level]);
export const cargoName = ({ port, level }) =>
  level === PEARL ? '万能珍珠' : PORTS[port].types[level];
export const speciesBit = (port, level) => (level === PEARL ? 0 : 1 << (6 * port + level));

export function speciesCount(bits) {
  let count = 0;
  for (; bits; bits &= bits - 1) count++;
  return count;
}
export const freeLift = (box) => box.port === 2 && box.level === 3;
export const isSeal = (box) => box.port === 1 && box.level === 3;
const isOctopus = (box) => box.port === 0 && box.level === 3;

export function boxSize(port, level, vertical = false) {
  if (level === PEARL) return { w: 42, h: 42, round: true };
  if (port === 2 && level === 1)
    return { w: vertical ? 38 : 64, h: vertical ? 64 : 38, round: false };
  return { w: SIZES[level], h: SIZES[level], round: port === 1 && level === 0 };
}
export const STACK_LIMIT = 30;
export const SET_BONUS = 120;
export const CEILING = -260;
export const RELEASE_Y = -307;
export const STACK_DT = 1000 / 120;
const BEND_TIME = 0.4;
const HANDOFF_TIME = 0.13;
const mergePay = [0, 4, 9, 18, 38, 80];
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

// Each ten hands draw from all three islands. Reserve the two unusual shapes
// for the opening and space the wild pearls apart, even after a retry.
export function stackManifest(seed, port = 0, batch = 0, dynamic = false) {
  let n = (seed + Math.imul(batch, 0x9e3779b9)) >>> 0;
  const next = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Deal companions independently so existing seeds keep their primary cargo.
  let side = Math.imul(seed ^ 0x85ebca6b, 0xc2b2ae35) >>> 0;
  const coin = () => (side = (Math.imul(side, 1664525) + 1013904223) >>> 0) >>> 31;
  const queue = [];
  const shuffle = (bag) => {
    for (let j = bag.length - 1; j > 0; j--) {
      const k = Math.floor(next() * (j + 1));
      [bag[k], bag[j]] = [bag[j], bag[k]];
    }
    return bag;
  };
  // Only the open-ended voyage refills. Rotate the mix of sizes, not just
  // their order. A double hook is one queue entry, including across swaps.
  if (batch > 0) {
    const groups = shuffle([[0, 1, 2], [1, 2, 3], [next() < 0.5 ? 0 : 2, 3, 4]]);
    for (const levels of groups) {
      const bag = shuffle(PORTS.flatMap((_, i) => levels.map(level => ({ level, port: i }))));
      const [low, mid, high] = levels;
      const take = level => bag.splice(bag.findIndex(b => b.level === level), 1)[0];
      const addSide = box => {
        box.partner = { level: box.level + 1, port: (box.port + 1 + Math.floor(next() * 2)) % 3 };
        return box;
      };
      // Sometimes let players lay a base, sometimes open with a pair,
      // sometimes send two in succession. The lower rank can grow into
      // its neighbour. No state from the board is used to deal the queue.
      const pattern = Math.floor(next() * 3);
      if (pattern === 0) {
        queue.push(take(high), take(low), addSide(take(low)));
      } else if (pattern === 1) {
        queue.push(addSide(take(low)), take(mid), take(high));
      } else {
        queue.push(take(high), addSide(take(low)), addSide(take(low)));
      }
      bag.unshift({ level: PEARL, port: -1 });
      if (pattern !== 2) {
        const b = take(low);
        bag.splice(3 + Math.floor(next() * 3), 0, b);
        addSide(b);
      }
      const at = 1 + Math.floor(next() * 3);
      [bag[0], bag[at]] = [bag[at], bag[0]];
      queue.push(...bag);
    }
    return queue;
  }
  for (const levels of [
    [0, 1, 2],
    [0, 1, 3],
    [0, 2, 4],
  ]) {
    const bag = PORTS.flatMap((_, i) => levels.map((level) => ({ level, port: i })));
    if (!queue.length) {
      const reserve = (p, l) => {
        const i = bag.findIndex((b) => b.port === p && b.level === l);
        if (i >= 0) queue.push(...bag.splice(i, 1));
      };
      reserve(port, seed & 8 ? 1 : 0);
      reserve(2, 1);
      reserve(1, 0);
    }
    queue.push(...shuffle(bag));
    queue.splice(queue.length - 4, 0, { level: PEARL, port: -1 });
    if (dynamic) {
      // Let the player see the next pair while there is still time to build
      // a landing for it. The supplies never depend on the player's board.
      const base = queue.length - 10;
      const pair = i => {
        const crate = queue[base + i];
        const level = crate.level === 0 ? 1 : crate.level - 1;
        crate.partner = { level, port: (crate.port + 1 + coin()) % PORTS.length };
      };
      pair((base ? 0 : 2) + coin());
      if (base) pair(3 + coin());
      pair(6 + coin() + coin());
    }
  }
  return queue;
}

// The moving crate determines the upgrade family. A pearl copies its partner.
// Resolve both the landing guide and real contacts with the same rule.
export function fusion(moving, target, powers = true) {
  if (!moving || !target || moving.level >= 5 || target.level >= 5) return null;
  if (
    powers &&
    ((isOctopus(moving) && target.level === 2) || (isOctopus(target) && moving.level === 2))
  )
    return { port: 0, level: 4, twins: false, grab: true };
  const animal = moving.level === PEARL ? target : moving;
  if (animal.level === PEARL) return null;
  if (target.level !== PEARL && moving.level !== PEARL && moving.level !== target.level)
    return null;
  return { port: animal.port, level: animal.level + 1, twins: moving.port === target.port };
}

// Bodies, vertices and active contacts share references. Restoring only
// positions loses the impulses and shapes of merged boxes. This small Matter
// world contains plain data, also on native runtimes without structuredClone.
function snapshotWorld(engine, boxes, supports, deck) {
  const copies = new Map();
  function copy(value) {
    if (value === null || typeof value !== 'object') return value;
    if (copies.has(value)) return copies.get(value);
    const target = Array.isArray(value) ? [] : {};
    copies.set(value, target);
    for (const key of Object.keys(value)) target[key] = copy(value[key]);
    return target;
  }
  return copy({ engine, boxes, supports, deck });
}

export function createStack(Matter, vehicle, seed, lastHook = false, port = 0, mode = 'endless') {
  if (lastHook) port = 0;
  const dynamic = !lastHook && mode === 'dynamic';
  const endless = dynamic || (!lastHook && mode === 'endless');
  const { Engine, Bodies, Body, Composite } = Matter;
  // Expand the loading decks for the animal crates. Drawing and collisions
  // share this geometry without changing the separate freight contracts.
  if (vehicle.id === 'flatbed') vehicle = { ...vehicle, deckWidth: 252 };
  if (vehicle.id === 'trolley')
    vehicle = {
      ...vehicle,
      deckWidth: lastHook ? 210 : 224,
      railWidth: 8,
      railHeight: lastHook ? 10 : 16,
    };
  let engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
  engine.gravity.scale = 0.0024;
  let { deck, supports } = createCargoBed(Bodies, vehicle, vehicle.cargoBed, 0);
  Composite.add(engine.world, supports);
  const events = [];
  let lastTurn = null,
    age = 0,
    quiet = 0,
    restPose = [],
    freeze = 0,
    growth = 0,
    growing = null,
    attracted = null;
  let shifted = false;
  let turning = false,
    bendAt = 0,
    bendForce = 0,
    falling = null,
    other = null,
    impact = false;
  const game = {
    vehicle,
    port,
    endless,
    dynamic,
    queueOffset: 0,
    sets: 0,
    crowns: [],
    shipped: 0,
    seen: 0,
    highestPort: port,
    vertical: false,
    ring: false,
    usedRing: false,
    canLift(box) {
      return game.ready && !game.held && (game.lifts > 0 || freeLift(box));
    },
    get sheltered() {
      return game.boxes.some(isSeal);
    },
    get balance() {
      return load();
    },
    get canRotate() {
      return game.ready && (!!game.cargo?.partner || (game.cargo?.port === 2 && game.current === 1));
    },
    get shape() {
      return boxSize(game.cargo.port, game.current, game.vertical);
    },
    rotate() {
      if (!game.canRotate) return false;
      if (game.cargo.partner) {
        const { level, port, partner } = game.cargo;
        game.queue[game.moves - game.queueOffset] = { ...partner, partner: { level, port } };
      } else game.vertical = !game.vertical;
      return true;
    },
    seed,
    events,
    boxes: [],
    queue: lastHook
      ? [...Array(16), ...[1, 0, 0, 1].map((level) => ({ port: 0, level }))]
      : stackManifest(seed, port, 0, dynamic),
    phase: 'ready',
    moves: 0,
    lost: 0,
    score: 0,
    streak: 0,
    streakBonus: 0,
    chain: 0,
    maxChain: 0,
    highest: 2,
    merges: 0,
    lifts: 1,
    held: null,
    undoLeft: 1,
    aimX: 180,
    lean: 0,
    earnings: 0,
    reason: '',
    get descending() {
      return game.busy && !impact && falling != null;
    },
    get cargo() {
      return game.held ?? game.queue[game.moves - game.queueOffset];
    },
    get current() {
      return game.cargo?.level;
    },
    get next() {
      return game.queue[game.moves - game.queueOffset + (game.held ? 0 : 1)];
    },
    get remaining() {
      return endless ? Infinity : game.queue.length - game.moves;
    },
    get bendIn() {
      return 5 - (game.moves % 5);
    },
    get direction() {
      const turn = Math.floor((game.moves - (dynamic && turning ? 1 : 0)) / 5);
      return ((seed >>> 6) + turn) % 2 ? 1 : -1;
    },
    get ready() {
      return game.phase === 'ready';
    },
    get done() {
      return game.phase === 'done';
    },
    get canSwap() {
      return (
        game.ready &&
        !game.held &&
        game.next != null &&
        (game.current !== game.next.level || game.cargo.port !== game.next.port ||
          game.cargo.partner?.level !== game.next.partner?.level ||
          game.cargo.partner?.port !== game.next.partner?.port)
      );
    },
    get canUndo() {
      return (game.ready || game.canRescue) && !game.held && !!game.undoLeft && !!lastTurn;
    },
    get canRescue() {
      return game.phase === 'rescue';
    },
    acceptLoss() {
      if (!game.canRescue) return;
      lastTurn = null;
      finish('lost');
    },
    get canBank() {
      return (
        game.ready &&
        !game.held &&
        (endless ? game.moves > 0 || game.score > 0 : game.highest >= 3 && game.moves >= 5)
      );
    },
    get stars() {
      return lastHook ? Math.max(0, game.highest - 2) : game.sets ? 3 : game.crowns.length;
    },
    get busy() {
      return game.phase === 'falling' || game.phase === 'landed';
    },
    get bump() {
      // sin(PI) is slightly positive, which would keep resetting the quiet timer.
      if (!turning || age - bendAt >= BEND_TIME) return 0;
      return Math.sin(Math.PI * (age - bendAt) / BEND_TIME);
    },
    get drift() {
      return turning ? (dynamic ? game.direction : -game.direction) : 0;
    },
    aim(x) {
      if (!game.ready || !Number.isFinite(x)) return;
      game.aimX = limit(x);
    },
    preview,
    // A short, disposable simulation of taking the support away. No new
    // parcel is present yet, so only show an initial direction of motion.
    unsupported() {
      if (!dynamic || !game.held) return [];
      const copy = snapshotWorld(engine, game.boxes, supports, deck);
      const index = game.boxes.indexOf(game.held);
      Composite.remove(copy.engine.world, copy.boxes[index].body);
      for (let i = 0; i < 22; i++) Engine.update(copy.engine, STACK_DT);
      const paths = [];
      for (const [i, box] of copy.boxes.entries()) {
        if (i === index) continue;
        const { x, y } = box.body.position;
        const { position } = game.boxes[i].body;
        if (y - position.y > 6 || Math.abs(x - position.x) > 6)
          paths.push({ box: game.boxes[i], x, y });
      }
      return paths;
    },
    drop,
    undo,
    step,
    lift(box) {
      if (!game.boxes.includes(box) || !game.canLift(box)) return false;
      game.held = box;
      game.vertical = false;
      game.aim(box.body.position.x);
      return true;
    },
    cancelLift() {
      game.held = null;
      game.vertical = false;
      game.aimX = limit(game.aimX);
    },
    bank() {
      if (!game.canBank) return false;
      finish('bank');
      return true;
    },
    swap() {
      if (!game.canSwap) return false;
      const i = game.moves - game.queueOffset;
      [game.queue[i], game.queue[i + 1]] = [game.queue[i + 1], game.queue[i]];
      game.vertical = false;
      game.aimX = limit(game.aimX);
      return true;
    },
    destroy() {
      lastTurn = null;
      Composite.clear(engine.world, false);
      Engine.clear(engine);
      events.length = 0;
    },
  };
  function limit(x) {
    const partner = game.cargo?.partner;
    if (partner) {
      const half = (game.shape.w + boxSize(partner.port, partner.level).w + 3) / 2;
      return clamp(x, deck.bounds.min.x + half - 5, deck.bounds.max.x - half + 5);
    }
    return clamp(x, deck.bounds.min.x - 5, deck.bounds.max.x + 5);
  }
  // Directional offset is signed in half-deck widths. Use the centre of
  // mass above the plank, not the single highest corner. A tall tower has
  // more leverage in a turn; a loose crate in the air cannot tilt the bed.
  function load() {
    let mass = 0, moment = 0, rise = 0;
    for (const b of game.boxes) {
      const { position: p, mass: m } = b.body;
      if ((released(b) && !b.touched) || p.y > 0) continue;
      mass += m;
      moment += (p.x - 180) * m;
      rise += -p.y * m;
    }
    return {
      bias: clamp(moment / ((mass + 2.4) * vehicle.deckWidth / 2), -1, 1),
      height: mass ? rise / mass : 0,
    };
  }
  // Aim at the centre of the spreader. Projection and release share the
  // same offsets, even when one side carries the long otter or a pearl.
  function hook(x) {
    const { level, port, partner } = game.cargo;
    const left = { x: limit(x), level, port, ...game.shape };
    if (!partner) return left;
    const right = { ...partner, ...boxSize(partner.port, partner.level) };
    right.x = left.x + (left.w + 3) / 2;
    left.x -= (right.w + 3) / 2;
    left.partner = right;
    return left;
  }
  function create(level, x, y, angle = 0, origin = port, startSize = cargoSize(level)) {
    const { w, h, round } = boxSize(origin, level);
    const ratio = startSize / cargoSize(level);
    const options = {
      angle,
      ...(round ? {} : { chamfer: { radius: Math.max(3, 0.11 * startSize), quality: 4 } }),
      density: 0.001,
      friction: round ? 0.18 : 0.58,
      frictionStatic: 1.16,
      restitution: round ? 0.17 : 0.045,
      frictionAir: 0.013,
      label: 'crate',
    };
    const body = round
      ? Bodies.circle(x, y, w / 2, options, 32)
      : Bodies.rectangle(x, y, w * ratio, h * ratio, options);
    game.seen |= speciesBit(origin, level);
    const box = { level, port: origin, body, size: startSize, w: w * ratio, h: h * ratio, round };
    body.plugin.crate = box;
    Composite.add(engine.world, body);
    game.boxes.push(box);
    return box;
  }
  function remove(box) {
    Composite.remove(engine.world, box.body);
    game.boxes.splice(game.boxes.indexOf(box), 1);
  }
  function start() {
    if (lastHook) {
      // Resting layout from move 16 of the trolley run with seed 3136.
      // Snap the supports level so no residual velocity carries into the puzzle.
      Object.assign(game, {
        moves: 16,
        lost: 2,
        score: 204,
        highest: 4,
        merges: 13,
        maxChain: 3,
        aimX: 234,
      });
      create(4, 237, -41);
      create(0, 175, -22);
      create(0, 120, -94);
      create(3, 118, -36);
      create(3, 234, -118);
      return;
    }
    const side = seed & 1 ? 1 : -1;
    const center = vehicle.id === 'shortbed' ? 162 : 180;
    const dir = vehicle.id === 'shortbed' ? -1 : side;
    const gap = vehicle.id === 'flatbed' ? 78 : vehicle.id === 'trolley' ? (port === 1 ? 60 : 64) : 70;
    const flank = center + dir * gap;
    const first = game.current,
      onSide = !!(seed & 16);
    if (dynamic) {
      // Both tops match. On one side the new crate grows into its support.
      // On the other it stays available to catch the next matching drop.
      const span = vehicle.id === 'trolley' ? 67.5 : vehicle.id === 'flatbed' ? 78 : 69;
      const near = center + dir * span;
      const far = vehicle.id === 'shortbed' ? 269 : center - dir * span;
      const chain = onSide ? near : far;
      const twin = onSide ? far : near;
      const tower = (x, base, under, animal) => {
        const h = boxSize(under, base).h;
        create(base, x, -h / 2, 0, under);
        create(first, x, -h - boxSize(animal, first).h / 2, 0, animal);
      };
      // A 4 under a 3 must not be an octopus, which would eat the 3.
      const highPort = first ? (port === 1 ? 2 : 1) : port;
      tower(chain, first + 1, port, (port + 1) % PORTS.length);
      tower(twin, first + 2, highPort, port);
      const extra = first ? 0 : 1;
      const sparePort = (port + 2) % PORTS.length;
      create(extra, center, -boxSize(sparePort, extra).h / 2, 0, sparePort);
      game.highest = first + 2;
      game.highestPort = highPort;
      game.aimX = seed & 4 ? chain : twin;
      return;
    }
    game.aimX = onSide ? flank : center;
    const base = first + 1,
      adjacent = first ? 0 : 2;
    const baseHeight = boxSize(port, base).h;
    create(base, game.aimX, -baseHeight / 2);
    create(first, game.aimX, -baseHeight - boxSize(port, first).h / 2);
    const leftPort = (port + 1) % PORTS.length;
    const rightPort = (port + 2) % PORTS.length;
    create(
      adjacent,
      onSide ? center : flank,
      -boxSize(leftPort, adjacent).h / 2,
      0,
      leftPort,
    );
    const x = vehicle.id === 'shortbed' ? 269 : center - dir * gap;
    const extra = first ? 1 : (seed >>> 1) % 3 === 1 ? (onSide && gap < SIZES[2] ? 1 : 2) : 0;
    create(extra, x, -boxSize(rightPort, extra).h / 2, 0, rightPort);
  }
  start();

  // Find the first supporting edge under the full width of a square. Using
  // vertices rather than centres keeps the guide usable on tilted stacks.
  function preview(x = game.aimX) {
    if (!game.ready) return null;
    const p = hook(x);
    forecast(p);
    if (p.partner) {
      forecast(p.partner);
      // A single supporting crate can be consumed only once. Mark just the
      // earlier match when both aim lines would advertise the same target.
      if (p.match && p.partner.match && p.target === p.partner.target) {
        const later = p.y < p.partner.y ? p.partner : p;
        later.result = null;
        later.match = false;
      }
    }
    return p;
  }
  function forecast(p) {
    const { x, w, h, round } = p;
    const half = w / 2;
    let y = Infinity,
      target = null;
    const candidates = [
      ...supports,
      ...game.boxes.filter((b) => b !== game.held).map((b) => b.body),
    ];
    for (const body of candidates) {
      const l = x - half + 3,
        r = x + half - 3;
      if (body.bounds.min.x >= r || body.bounds.max.x <= l) continue;
      const pts = body.vertices;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i],
          b = pts[(i + 1) % pts.length];
        if (Math.min(a.x, b.x) > r || Math.max(a.x, b.x) < l) continue;
        const low = a.y < b.y ? a : b,
          high = low === a ? b : a;
        const t = low.x === high.x ? 0 : (clamp(low.x, l, r) - low.x) / (high.x - low.x);
        let v = low.y + (high.y - low.y) * t;
        if (round) {
          // Below the ball the support point may be well away from its centre.
          const dx = high.x - low.x,
            dy = high.y - low.y;
          const near = dx ? x - (Math.sign(dx) * half * dy) / Math.hypot(dx, dy) : low.x;
          const u = clamp(near, Math.max(l, Math.min(a.x, b.x)), Math.min(r, Math.max(a.x, b.x)));
          v =
            low.y +
            (dx ? ((u - low.x) / dx) * dy : 0) +
            half -
            Math.sqrt(Math.max(0, half * half - (x - u) ** 2));
        }
        if (v < y) {
          y = v;
          target = body.plugin.crate ?? null;
        }
      }
    }
    p.y = y - h / 2;
    p.target = target;
    p.result = fusion(p, target, !lastHook);
    p.match = !!p.result;
  }
  function drop(x = game.aimX) {
    if (!game.ready || !Number.isFinite(x)) return false;
    game.aim(x);
    lastTurn = {
      world: snapshotWorld(engine, game.boxes, supports, deck),
      values: {
        moves: game.moves,
        ring: game.ring,
        usedRing: game.usedRing,
        vertical: game.vertical && !game.held,
        lifts: game.lifts,
        lost: game.lost,
        score: game.score,
        streak: game.streak,
        streakBonus: game.streakBonus,
        highest: game.highest,
        highestPort: game.highestPort,
        crowns: [...game.crowns],
        sets: game.sets,
        queueOffset: game.queueOffset,
        shipped: game.shipped,
        maxChain: game.maxChain,
        merges: game.merges,
        aimX: game.aimX,
        queue: [...game.queue],
        lean: game.lean,
      },
    };
    const cargo = hook(game.aimX);
    shifted = !!game.held;
    if (shifted) {
      remove(game.held);
      if (!freeLift(game.held)) game.lifts--;
      game.held = null;
    }
    const release = ({ level, x, port }) => {
      const box = create(level, x, RELEASE_Y, game.vertical ? Math.PI / 2 : 0, port);
      Body.setVelocity(box.body, { x: 0, y: 5.4 });
      return box;
    };
    falling = release(cargo);
    other = cargo.partner ? release(cargo.partner) : null;
    game.vertical = false;
    if (!shifted) {
      // A miss breaks the streak. The first merge of this drop restores
      // progress from the snapshot, once per hand regardless of cascades.
      game.streak = 0;
      game.moves++;
      // Retain the last unplayed box, including swaps, while refilling the
      // preview. A long run and its undo snapshot each store at most 31 boxes.
      if (endless && game.moves - game.queueOffset === game.queue.length - 1) {
        const batch = (game.moves + 1) / STACK_LIMIT;
        game.queue = [game.cargo, ...stackManifest(seed, port, batch, dynamic)];
        game.queueOffset = game.moves;
      }
    }
    game.chain = 0;
    game.phase = 'falling';
    age = quiet = freeze = growth = bendAt = 0;
    growing = attracted = null;
    turning = impact = false;
    events.push({ type: 'drop', level: cargo.level });
    return true;
  }
  function undo() {
    if (!game.canUndo) return false;
    ({ engine, supports, deck } = lastTurn.world);
    game.boxes = lastTurn.world.boxes;
    game.held = null;
    Object.assign(game, lastTurn.values);
    game.reason = '';
    game.earnings = 0;
    game.phase = 'ready';
    turning = false;
    falling = other = null;
    // The restored hook can be wider than the crate we just lifted.
    game.aimX = limit(game.aimX);
    game.chain = 0;
    game.undoLeft--;
    lastTurn = null;
    events.length = 0;
    return true;
  }
  function merge(a, b, result) {
    const { level: lv, port: origin, twins } = result;
    const low = a.body.position.y > b.body.position.y ? a : b;
    const dx = Math.abs(a.body.position.x - b.body.position.x);
    const vertical = dx < SIZES[lv - 1] * 0.6;
    const x = vertical ? low.body.position.x : (a.body.position.x + b.body.position.x) / 2;
    const start = SIZES[lv - 1];
    const bottom = Math.min(0, low.body.bounds.max.y);
    const y = bottom - (boxSize(origin, lv).h * start) / SIZES[lv] / 2;
    const from = [a, b].map((box) => ({
      level: box.level,
      port: box.port,
      ...box.body.position,
      angle: box.body.angle,
    }));
    remove(a);
    remove(b);
    const ship = lv === 5 && !lastHook;
    const firstCrown = ship && !game.crowns.includes(origin);
    const comeback = endless && game.lost === 2 && (firstCrown || game.chain === 2);
    const heal = comeback || (firstCrown && game.lost > 0 && game.lost < 3);
    if (heal) game.lost--;
    if (ship) {
      // Leave the gap immediately. Anything balanced on the pair can now chain.
      game.seen |= speciesBit(origin, lv);
      game.shipped++;
      if (firstCrown) game.crowns.push(origin);
    } else {
      growing = create(lv, x, y, 0, origin, start);
      growth = 0.115;
    }
    // Keep assisted cascades for legacy replays. In the live game the
    // growth of a crate, gravity and contact must do the work themselves.
    const pull = other || game.lost === 2 || (game.moves > STACK_LIMIT && game.chain > 0);
    attracted = !ship && endless && !dynamic && pull ? nearby(growing) : null;
    freeze = ship ? 0.23 : 0.085;
    quiet = 0;
    const double = twins && !lastHook;
    const complete = endless && game.crowns.length === PORTS.length;
    if (complete) {
      game.sets++;
      game.crowns = [];
      game.undoLeft = 1;
      game.usedRing = false;
    }
    if (endless && !dynamic && !shifted && game.chain === 0) game.streak = lastTurn.values.streak + 1;
    const boosted = !shifted && game.streak > 0 && game.streak % 3 === 0;
    const fare =
      mergePay[lv] * (double ? 2 : 1) +
      Math.round(mergePay[lv] * game.chain * 0.5);
    const bonus = boosted ? fare : 0;
    const prize = fare + bonus + (complete ? SET_BONUS : 0);
    game.streakBonus += bonus;
    game.score += prize;
    game.chain++;
    if (game.chain === 2) game.lifts = Math.min(2, game.lifts + 1);
    if (game.chain === 3 && !game.usedRing && !lastHook) game.ring = true;
    game.merges++;
    game.maxChain = Math.max(game.chain, game.maxChain);
    const unlock = lv > game.highest;
    if (unlock) game.highestPort = origin;
    game.highest = Math.max(lv, game.highest);
    events.push({
      type: 'merge',
      boosted,
      chain: game.chain,
      level: lv,
      port: origin,
      ship,
      firstCrown,
      complete,
      heal,
      comeback,
      pull: attracted && { ...attracted.body.position },
      double,
      grab: !!result.grab,
      x,
      y,
      from,
      prize,
      total: game.score - lastTurn.values.score,
      unlock,
    });
  }
  function nearby(source) {
    const a = source.body.position;
    let best = null, distance = cargoSize(source.level) * 2.4;
    for (const b of game.boxes) {
      if (source === b || b.level !== source.level) continue;
      const q = b.body.position;
      const d = Math.hypot(q.x - a.x, q.y - a.y);
      if (d >= distance || q.y > 0) continue;
      const obstacles = [...supports,
        ...game.boxes.filter(x => x !== b && x !== source).map(x => x.body)];
      if (Matter.Query.ray(obstacles, a, q, source.size * 0.68).length) continue;
      best = b;
      distance = d;
    }
    return best;
  }
  function released(box) {
    return box === falling || (other !== null && box === other);
  }
  function contacts() {
    let pair = null;
    for (const p of engine.pairs.list) {
      if (!p.isActive) continue;
      const a = p.bodyA.plugin.crate,
        b = p.bodyB.plugin.crate;
      if (dynamic) {
        if (released(a) && !released(b)) a.touched = true;
        if (released(b) && !released(a)) b.touched = true;
      }
      if (!impact && (released(a) || released(b))) {
        const hit = released(a) ? a : b;
        impact = true;
        events.push({ type: 'impact', ...hit.body.position, level: hit.level });
      }
      if (!a || !b || p.collision.depth < 0.001) continue;
      if (a.body.position.y > 0 || b.body.position.y > 0) continue;
      const first = released(a) || (!released(b) && a.body.position.y < b.body.position.y);
      const result = first ? fusion(a, b, !lastHook) : fusion(b, a, !lastHook);
      if (result && (!pair || released(a) || released(b))) pair = [a, b, result];
    }
    if (pair && !growing) merge(...pair);
  }
  function lose(box, reason) {
    if (game.ring) {
      game.ring = false;
      game.usedRing = true;
      events.push({ type: 'save', ...box.body.position, level: box.level });
      remove(box);
      quiet = 0;
      return;
    }
    if (game.lost < 3) {
      game.lost++;
      events.push({ type: 'lost', ...box.body.position, level: box.level, reason });
    }
    remove(box);
    quiet = 0;
  }
  function finish(reason) {
    if (dynamic && reason === 'lost' && game.undoLeft && lastTurn) {
      // The run and its earnings are still reversible. No completion
      // event or career credit may escape before the player's decision.
      game.phase = 'rescue';
      events.push({ type: 'rescue' });
      return;
    }
    game.phase = 'done';
    game.reason = reason;
    game.earnings = reason === 'lost' ? Math.floor(game.score / 2) : game.score;
    if (reason === 'crown') game.earnings += game.remaining * 4;
    events.push({ type: 'done', reason });
  }
  function settle() {
    if (!endless && (lastHook ? game.highest === 5 : game.crowns.length === PORTS.length))
      return finish('crown');
    if (game.lost >= 3) return finish('lost');
    if (!shifted && !turning && game.moves % 5 === 0) {
      turning = true;
      bendAt = age;
      if (dynamic) {
        const { height, bias } = load();
        const topHeavy = clamp((height - 35) / 65, 0, 1);
        const outside = Math.max(0, bias * game.drift);
        bendForce = 0.31 + Math.min(0.16, game.moves * 0.006) + topHeavy * 0.39 + outside * 0.32;
      }
      quiet = 0;
      events.push({ type: 'bend', direction: game.drift });
      return;
    }
    const highest = game.boxes
      .filter((b) => b.body.bounds.min.y < CEILING)
      .sort((a, b) => a.body.position.y - b.body.position.y)[0];
    if (highest) {
      lose(highest, 'height');
      return;
    }
    if (!endless && !game.remaining) return finish('moves');
    // Hold the final pose for a beat. The next tap must not inherit residual
    // spin from a rolling animal, or release the next box during this hold.
    for (const { body } of game.boxes) {
      Body.setVelocity(body, { x: 0, y: 0 });
      Body.setAngularVelocity(body, 0);
    }
    game.phase = 'landed';
    quiet = 0;
    turning = false;
    if (!dynamic) game.lean = engine.gravity.x * 0.13;
    falling = other = null;
    game.aimX = limit(game.aimX);
  }
  function step() {
    if (!game.busy) return;
    const dt = STACK_DT / 1000;
    if (game.phase === 'landed') {
      quiet += dt;
      if (quiet >= HANDOFF_TIME) {
        game.phase = 'ready';
        events.push({ type: 'ready' });
      }
      return;
    }
    if (freeze > 0) {
      freeze -= dt;
      return;
    }
    age += dt;
    if (growing) {
      const size = growing.size + (SIZES[growing.level] - growing.size) * Math.min(1, dt / growth);
      const ratio = size / growing.size;
      Body.scale(growing.body, ratio, ratio);
      const change = growing.h * (ratio - 1);
      Body.translate(growing.body, { x: 0, y: -change / 2 });
      growing.w *= ratio;
      growing.h *= ratio;
      growing.size = size;
      growth -= dt;
      if (attracted && game.boxes.includes(attracted)) {
        const a = growing.body, b = attracted.body;
        const dx = b.position.x - a.position.x, dy = b.position.y - a.position.y;
        const d = Math.hypot(dx, dy);
        const speed = clamp((d - growing.size * 0.85) / 5, 0, 9);
        if (speed) {
          Body.setVelocity(a, { x: speed * dx / d, y: speed * dy / d });
          Body.setVelocity(b, { x: -speed * dx / d, y: -speed * dy / d });
        }
      }
      if (growth <= 0) growing = attracted = null;
    }
    let tilt = 0;
    if (dynamic) {
      const { bias } = load();
      tilt = bias * (vehicle.cargoBed.type === 'rocker' ? 0.22 : 0.12);
    } else if (vehicle.cargoBed.type === 'rocker') {
      const landed = game.boxes.filter((b) => !released(b) || impact);
      const d = landed.reduce((m, b) => m + b.body.mass, 0);
      const moment =
        landed.reduce((m, b) => m + (b.body.position.x - 180) * b.body.mass, 0) / (1 + d);
      tilt = clamp(moment * 0.001, -0.12, 0.12);
    }
    const wave = game.bump;
    const force =
      (dynamic ? bendForce : 0.21 + 0.012 * Math.min(game.moves, endless ? 22 : STACK_LIMIT)) *
      (game.sheltered ? 0.5 : 1);
    engine.gravity.x = tilt + wave * game.drift * force;
    engine.gravity.y = 1 - wave * 0.17;
    const lean = dynamic ? clamp(tilt * 0.9 + wave * game.drift * force * 0.21, -0.14, 0.14)
      : engine.gravity.x * 0.13;
    game.lean += (lean - game.lean) * 0.16;
    Engine.update(engine, STACK_DT);
    contacts();
    for (const b of [...game.boxes]) {
      const pos = b.body.position;
      if (pos.y > 66 || pos.x < -60 || pos.x > 420) lose(b, 'side');
    }
    const bending = turning && age - bendAt < BEND_TIME;
    if (growing || freeze > 0 || bending) {
      quiet = 0;
      return;
    }
    // Rest is measured over a window, not from the speed of a single tick.
    // Include the motion of the outer edge of a rotating box.
    if (!quiet) restPose = game.boxes.map(({ body }) => ({ ...body.position, angle: body.angle }));
    const settling = age - bendAt > 1.35;
    let moving = false;
    for (const [i, { body, size, round }] of game.boxes.entries()) {
      const { x, y } = body.position;
      const pose = restPose[i];
      const travel = Math.hypot(x - pose.x, y - pose.y) + size * Math.abs(body.angle - pose.angle) / 2;
      if (y > 0 || travel > (settling ? 1.35 : 0.78) || body.speed > 0.34) moving = true;
      // Rolling resistance for round cargo, then damp persistent side-to-side
      // sway in tall stacks. Never slow vertical travel or an unsupported box.
      const rolling = round && age - bendAt >= 0.42 && body.speed <= 0.45;
      if ((!rolling && !settling) || body.speed > 1.3 || Math.abs(body.velocity.y) > 0.16) continue;
      const supported = engine.pairs.list.some(
        p => p.isActive && (p.bodyA === body || p.bodyB === body),
      );
      if (!supported) continue;
      const drag = settling ? 0.56 : 0.68;
      Body.setVelocity(body, { x: body.velocity.x * drag, y: body.velocity.y });
      Body.setAngularVelocity(body, body.angularVelocity * drag);
    }
    quiet = moving ? 0 : quiet + dt;
    if (quiet >= (settling ? 0.075 : 0.14)) settle();
  }
  return game;
}
