// Distances use the same world units on both platforms. Layouts are specified
// from the deck upwards; Matter and the renderer use positive y downwards.
export const DECK = 248;
export const CAT_W = 66;
export const CAT_H = 62;
export const DT = 1000 / 120;
export const SAVE_KEY = 'overload-cat-v1';

export function createRescue(Matter, level) {
  const { Bodies, Body, Engine, Composite, Query } = Matter;
  const initial = [...level.boxes, [...level.cat, CAT_W, CAT_H, 'cat']].map(
    ([x, base, w, h, kind = 'box'], i) => ({
      id: i + 1,
      x,
      y: -base - h / 2,
      w,
      h,
      kind,
      angle: 0,
    }),
  );
  const history = [];
  let engine, floor, cat, items, elapsed, quiet;
  const state = {
    level,
    mode: 'idle',
    stars: 0,
    events: [],
    get pieces() {
      return items;
    },
    get cat() {
      return cat;
    },
    get moves() {
      return history.length;
    },
    get fish() {
      return items.some((p) => p.kind === 'fish');
    },
    get canTap() {
      return this.mode === 'idle';
    },
    tap,
    step,
    undo,
    reset,
    snapshot,
    destroy() {
      if (!engine) return;
      Composite.clear(engine.world, false);
      Engine.clear(engine);
      engine = null;
    },
  };
  function reset(frame = initial) {
    if (frame === initial) history.length = 0;
    state.destroy();
    engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
    engine.gravity.scale = 0.00127;
    floor = Bodies.rectangle(0, 12, DECK, 24, { isStatic: true, friction: 0.76 });
    items = frame.map((p) => {
      const kitten = p.kind === 'cat';
      const round = p.kind === 'wheel';
      const options = {
        angle: p.angle,
        isStatic: p.kind === 'pin',
        friction: kitten ? 0.48 : 0.5,
        frictionStatic: 0.8,
        frictionAir: 0.008,
        restitution: round ? 0.19 : kitten ? 0.08 : 0.015,
        density: p.kind === 'bar' ? 0.002 : kitten ? 0.00078 : 0.001,
      };
      const body = round
        ? Bodies.circle(p.x, p.y, p.w / 2, options, 26)
        : Bodies.rectangle(p.x, p.y, p.w, p.h, { ...options, chamfer: { radius: kitten ? 9 : 2 } });
      return { ...p, body };
    });
    Composite.add(engine.world, [floor, ...items.map((p) => p.body)]);
    cat = items.find((p) => p.kind === 'cat');
    elapsed = quiet = state.stars = 0;
    state.mode = 'idle';
    state.events.length = 0;
  }
  function snapshot() {
    return items.map(({ id, w, h, kind, body }) => ({
      id,
      w,
      h,
      kind,
      x: body.position.x,
      y: body.position.y,
      angle: body.angle,
    }));
  }
  function remove(piece, kind) {
    Composite.remove(engine.world, piece.body);
    items.splice(items.indexOf(piece), 1);
    state.events.push({ type: kind, piece });
  }
  function tap(id) {
    const piece = items.find((p) => p.id === id);
    if (!state.canTap || !piece || !removable(piece)) return false;
    const before = snapshot();
    history.push(before);
    // Start each turn from rest, including contact caches. Undo followed by
    // the same move must yield exactly the same topple on slow devices.
    reset(before);
    const target = items.find((p) => p.id === id);
    if (target.kind === 'left' || target.kind === 'right') {
      // A fan box vents sideways through its lid. Only cargo resting on that
      // lid receives an impulse; removing other boxes first changes the shot.
      const direction = target.kind === 'left' ? -1 : 1;
      for (const p of items) {
        if (p === target || p.body.isStatic) continue;
        const dx = p.body.position.x - target.body.position.x;
        const dy = p.body.position.y - target.body.position.y;
        const a = target.body.angle,
          cos = Math.cos(a),
          sin = Math.sin(a);
        if (
          Math.abs(dx * cos + dy * sin) > target.w / 2 + p.w / 2 - 4 ||
          Math.abs(dy * cos - dx * sin + (target.h + p.h) / 2) > 9
        )
          continue;
        Body.setVelocity(p.body, {
          x: 3.8 * direction * cos + 1.7 * sin,
          y: 3.8 * direction * sin - 1.7 * cos,
        });
      }
    }
    for (const p of [...items])
      if (p === target || (target.kind === 'pair' && p.kind === 'pair')) remove(p, 'pop');
    state.mode = 'moving';
    return true;
  }
  function undo() {
    if (!history.length) return false;
    reset(history.pop());
    return true;
  }
  function finish(mode) {
    state.mode = mode;
    if (mode === 'won') state.stars = 1 + Number(state.fish) + Number(state.moves <= level.par);
    state.events.push({ type: mode });
  }
  function step() {
    if (state.mode !== 'moving') return;
    elapsed++;
    const body = cat.body;
    const speed = body.velocity.y;
    // The kitten rights itself in free fall. Supports and impacts can still tip it.
    if (
      speed > 0.5 &&
      !engine.pairs.list.some((p) => p.isActive && (p.bodyA === body || p.bodyB === body))
    ) {
      const tilt = Math.atan2(Math.sin(body.angle), Math.cos(body.angle));
      Body.setAngularVelocity(body, body.angularVelocity * 0.8 - tilt * 0.025);
    }
    Engine.update(engine, DT);
    if (speed > 3 && speed - body.velocity.y > 2) state.events.push({ type: 'bounce', speed });
    for (const p of [...items]) {
      if (p === cat) continue;
      if (p.body.bounds.min.y > 20 || Math.abs(p.body.position.x) > 260) remove(p, 'out');
    }
    if (body.position.y > 28 || Math.abs(body.position.x) > 205) {
      finish('fell');
      return;
    }
    const still = items.every(
      (p) => p.body.isStatic || (p.body.speed < 0.085 && p.body.angularSpeed < 0.004),
    );
    quiet = still ? quiet + 1 : 0;
    if (quiet < 24 && elapsed < 480) return;
    const onDeck =
      Query.collides(body, [floor]).length > 0 ||
      body.vertices.some((v) => Math.abs(v.x) < DECK / 2 + 0.4 && Math.abs(v.y) < 0.6);
    if (onDeck) {
      if (Math.cos(body.angle) < 0.67) finish('turned');
      else if (Math.abs(body.position.x - level.mat[0]) > level.mat[1] / 2) finish('missed');
      else finish('won');
      return;
    }
    if (items.every((p) => !removable(p))) return finish('stuck');
    state.mode = 'idle';
    state.events.push({ type: 'settled' });
  }
  reset();
  return state;
}

export const removable = (p) => !['cat', 'bar', 'pin', 'wheel'].includes(p.kind);

// Simulate just the opening half second, from the same rest state as a real tap.
// Keep the live engine, pending events, score and undo history completely separate.
export function previewRemoval(Matter, game, id) {
  if (!game.canTap || !game.pieces.some((p) => p.id === id && removable(p))) return null;
  const sim = createRescue(Matter, game.level);
  try {
    sim.reset(game.snapshot());
    sim.tap(id);
    const path = [];
    for (let i = 0; i < 60 && sim.mode === 'moving'; i++) {
      sim.step();
      const { x, y } = sim.cat.body.position;
      path.push({ x, y });
    }
    const shifts = sim.snapshot().filter((p) => {
      const before = game.pieces.find((q) => q.id === p.id)?.body;
      return (
        p.kind !== 'cat' &&
        before &&
        (Math.hypot(before.position.x - p.x, before.position.y - p.y) > 8 ||
          Math.abs(before.angle - p.angle) > 0.12)
      );
    });
    return { path, shifts };
  } finally {
    sim.destroy();
  }
}

export function rescueBook(storage, length) {
  const progress = Array(length).fill(0);
  let saved = true;
  try {
    const data = JSON.parse(storage.read(SAVE_KEY) || '[]');
    for (let i = 0; i < length; i++) {
      if (!Number.isInteger(data?.[i]) || data[i] < 1 || data[i] > 3) break;
      progress[i] = data[i];
    }
  } catch {
    /* Private browsing still permits play. */
  }
  return {
    progress,
    get saved() {
      return saved;
    },
    get total() {
      return progress.reduce((a, b) => a + b, 0);
    },
    get unlocked() {
      const next = progress.indexOf(0);
      return next < 0 ? length - 1 : next;
    },
    record(index, stars) {
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index > this.unlocked ||
        !Number.isInteger(stars) ||
        stars < 1 ||
        stars > 3
      )
        return;
      progress[index] = Math.max(progress[index], stars);
      try {
        storage.write(SAVE_KEY, JSON.stringify(progress));
        saved = true;
      } catch {
        saved = false;
      }
    },
  };
}
