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
export function stackManifest(seed, port = 0, batch = 0) {
  let n = (seed + Math.imul(batch, 0x9e3779b9)) >>> 0;
  const next = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
  const queue = [];
  for (const levels of [
    [0, 1, 2],
    [0, 1, 3],
    [0, 2, 4],
  ]) {
    const bag = PORTS.flatMap((_, i) => levels.map((level) => ({ level, port: i })));
    if (!queue.length && batch === 0) {
      const reserve = (p, l) => {
        const i = bag.findIndex((b) => b.port === p && b.level === l);
        if (i >= 0) queue.push(...bag.splice(i, 1));
      };
      reserve(port, seed & 8 ? 1 : 0);
      reserve(2, 1);
      reserve(1, 0);
    }
    for (let j = bag.length - 1; j > 0; j--) {
      const k = Math.floor(next() * (j + 1));
      [bag[k], bag[j]] = [bag[j], bag[k]];
    }
    queue.push(...bag);
    queue.splice(queue.length - 4, 0, { level: PEARL, port: -1 });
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
  const endless = !lastHook && mode === 'endless';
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
    growing = null;
  let shifted = false;
  let turning = false,
    bendAt = 0,
    falling = null,
    impact = false;
  const game = {
    vehicle,
    port,
    endless,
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
    get canRotate() {
      return game.ready && game.cargo?.port === 2 && game.current === 1;
    },
    get shape() {
      return boxSize(game.cargo.port, game.current, game.vertical);
    },
    rotate() {
      if (!game.canRotate) return false;
      game.vertical = !game.vertical;
      return true;
    },
    seed,
    events,
    boxes: [],
    queue: lastHook
      ? [...Array(16), ...[1, 0, 0, 1].map((level) => ({ port: 0, level }))]
      : stackManifest(seed, port),
    phase: 'ready',
    moves: 0,
    lost: 0,
    score: 0,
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
      return ((seed >>> 6) + Math.floor(game.moves / 5)) % 2 ? 1 : -1;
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
        (game.current !== game.next.level || game.cargo.port !== game.next.port)
      );
    },
    get canUndo() {
      return game.ready && !game.held && !!game.undoLeft && !!lastTurn;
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
      return turning ? -game.direction : 0;
    },
    aim(x) {
      if (!game.ready || !Number.isFinite(x)) return;
      game.aimX = limit(x);
    },
    preview,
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
    return clamp(x, deck.bounds.min.x - 5, deck.bounds.max.x + 5);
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
    x = limit(x);
    const { w, h, round } = game.shape;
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
    const result = fusion(game.cargo, target, !lastHook);
    return {
      x,
      y: y - h / 2,
      w,
      h,
      round,
      level: game.current,
      port: game.cargo.port,
      match: !!result,
      result,
      target,
    };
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
    const { level, port: origin } = game.cargo;
    shifted = !!game.held;
    if (shifted) {
      remove(game.held);
      if (!freeLift(game.held)) game.lifts--;
      game.held = null;
    }
    const box = create(level, game.aimX, RELEASE_Y, game.vertical ? Math.PI / 2 : 0, origin);
    game.vertical = false;
    Body.setVelocity(box.body, { x: 0, y: 5.4 });
    falling = box;
    if (!shifted) {
      game.moves++;
      // Retain the last unplayed box, including swaps, while refilling the
      // preview. A long run and its undo snapshot each store at most 31 boxes.
      if (endless && game.moves - game.queueOffset === game.queue.length - 1) {
        const batch = (game.moves + 1) / STACK_LIMIT;
        game.queue = [game.cargo, ...stackManifest(seed, port, batch)];
        game.queueOffset = game.moves;
      }
    }
    game.chain = 0;
    game.phase = 'falling';
    age = quiet = freeze = growth = bendAt = 0;
    growing = null;
    turning = impact = false;
    events.push({ type: 'drop', level });
    return true;
  }
  function undo() {
    if (!game.canUndo) return false;
    ({ engine, supports, deck } = lastTurn.world);
    game.boxes = lastTurn.world.boxes;
    game.held = null;
    Object.assign(game, lastTurn.values);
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
    const heal = firstCrown && game.lost > 0 && game.lost < 3;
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
    const prize =
      mergePay[lv] * (double ? 2 : 1) +
      Math.round(mergePay[lv] * game.chain * 0.5) +
      (complete ? SET_BONUS : 0);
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
      chain: game.chain,
      level: lv,
      port: origin,
      ship,
      firstCrown,
      complete,
      heal,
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
  function contacts() {
    let pair = null;
    for (const p of engine.pairs.list) {
      if (!p.isActive) continue;
      const a = p.bodyA.plugin.crate,
        b = p.bodyB.plugin.crate;
      if (!impact && (a === falling || b === falling)) {
        impact = true;
        events.push({ type: 'impact', ...falling.body.position, level: falling.level });
      }
      if (!a || !b || p.collision.depth < 0.001) continue;
      if (a.body.position.y > 0 || b.body.position.y > 0) continue;
      const first = a === falling || (b !== falling && a.body.position.y < b.body.position.y);
      const result = first ? fusion(a, b, !lastHook) : fusion(b, a, !lastHook);
      if (result && (!pair || a === falling || b === falling)) pair = [a, b, result];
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
    game.lost = Math.min(3, game.lost + 1);
    events.push({ type: 'lost', ...box.body.position, level: box.level, reason });
    remove(box);
    quiet = 0;
  }
  function finish(reason) {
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
    game.lean = engine.gravity.x * 0.13;
    falling = null;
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
      if (growth <= 0) growing = null;
    }
    let tilt = 0;
    if (vehicle.cargoBed.type === 'rocker') {
      const landed = game.boxes.filter((b) => b !== falling || impact);
      const d = landed.reduce((m, b) => m + b.body.mass, 0);
      const moment =
        landed.reduce((m, b) => m + (b.body.position.x - 180) * b.body.mass, 0) / (1 + d);
      tilt = clamp(moment * 0.001, -0.12, 0.12);
    }
    const wave = game.bump;
    const force =
      (0.21 + 0.012 * Math.min(game.moves, endless ? 22 : STACK_LIMIT)) *
      (game.sheltered ? 0.5 : 1);
    engine.gravity.x = tilt + wave * game.drift * force;
    engine.gravity.y = 1 - wave * 0.17;
    game.lean += (engine.gravity.x * 0.13 - game.lean) * 0.16;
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
