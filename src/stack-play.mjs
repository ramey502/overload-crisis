import { createStack, STACK_DT, PORTS, PEARL, speciesCount } from './stack.mjs';
import { careerGoal, newRunId } from './career.mjs';

const chartKey = 'overload-ports-v1';
const speedKey = 'overload-drop-speed-v1';
export const DROP_SPEEDS = [
  { label: '慢速', rate: 0.43 },
  { label: '标准', rate: 0.64 },
  { label: '快速', rate: 1.06 },
];
export function portLog(storage) {
  let prior;
  try {
    prior = JSON.parse(storage.read(chartKey));
  } catch {}
  // Older saves store a prefix length for each of the three species rows.
  // Mixed cargo can skip a level entirely, so preserve individual discoveries.
  const discovered =
    Number.isInteger(prior?.discovered) && prior.discovered >= 0 && prior.discovered < 1 << 18
      ? prior.discovered
      : PORTS.reduce((mask, _, i) => {
          const n = prior?.seen?.[i];
          return mask | (Number.isInteger(n) && n >= 0 && n <= 6 ? ((1 << n) - 1) << (6 * i) : 0);
        }, 0);
  const state = {
    selected: PORTS[prior?.selected] && Number.isInteger(prior.selected) ? prior.selected : 1,
    discovered,
    get seen() {
      return PORTS.map((_, i) => speciesCount((this.discovered >>> (6 * i)) & 63));
    },
    best: Number.isSafeInteger(prior?.best) && prior.best > 0 ? prior.best : 0,
  };
  let saved = true;
  let speed = 1;
  try {
    const index = JSON.parse(storage.read(speedKey));
    if (Number.isInteger(index) && DROP_SPEEDS[index]) speed = index;
  } catch {}
  return {
    state,
    get speed() {
      return speed;
    },
    setSpeed(i) {
      if (!Number.isInteger(i) || !DROP_SPEEDS[i]) return;
      speed = i;
      try {
        storage.write(speedKey, JSON.stringify(i));
      } catch {}
    },
    get saved() {
      return saved;
    },
    remember(game, streak = 0) {
      const { port, seen } = game;
      const combined = state.discovered | seen;
      if (saved && state.selected === port && combined === state.discovered && streak <= state.best)
        return;
      state.selected = port;
      state.discovered = combined;
      state.best = Math.max(streak, state.best);
      try {
        storage.write(chartKey, JSON.stringify(state));
        saved = true;
      } catch {
        saved = false;
      }
    },
  };
}

const key = (id) => 'overload-stack-v1-' + id;
// A seed reproduces the load without storing the world, input history or
// credit token. Each attempt starts empty and earns its own settlement.
function rematchOf(game) {
  const { seed, port, moves, earnings, reason } = game;
  return { seed, port, moves, earnings, lost: reason === 'lost' };
}

export function stackRecords(storage) {
  const cache = new Map();
  const rematches = new Map();
  function get(id) {
    if (cache.has(id)) return cache.get(id);
    let data;
    try {
      data = JSON.parse(storage.read(key(id)));
    } catch {}
    const value = (n, max = Number.MAX_SAFE_INTEGER) =>
      Number.isSafeInteger(n) && n >= 0 && n <= max ? n : 0;
    const row = {
      best: value(data?.best),
      chain: value(data?.chain, 30),
      stars: value(data?.stars, 3),
    };
    const last = data?.previous;
    if (last && value(last.seed, 0xffffffff) === last.seed &&
        value(last.port, PORTS.length - 1) === last.port &&
        value(last.moves) === last.moves && value(last.earnings) === last.earnings &&
        typeof last.lost === 'boolean') rematches.set(id, last);
    cache.set(id, row);
    return row;
  }
  function previous(id) {
    get(id);
    return rematches.get(id);
  }
  function finish(g) {
    const row = get(g.vehicle.id);
    const record = g.earnings > row.best;
    row.best = Math.max(row.best, g.earnings);
    row.chain = Math.max(row.chain, g.maxChain);
    row.stars = Math.max(row.stars, g.stars);
    cache.set(g.vehicle.id, row);
    if (g.dynamic) rematches.set(g.vehicle.id, rematchOf(g));
    let saved = true;
    try {
      storage.write(key(g.vehicle.id), JSON.stringify({ ...row, previous: previous(g.vehicle.id) }));
    } catch {
      saved = false;
    }
    return { record, saved };
  }
  return { get, finish, previous };
}

export function playStack({
  Matter,
  vehicle,
  sound,
  career,
  feedback,
  records,
  exit,
  lastHook = false,
  mode = 'endless',
  log,
  rematch,
  port = rematch?.port ?? log?.state.selected ?? 0,
  seed = rematch?.seed ?? (Date.now() >>> 0),
}) {
  let last,
    acc = 0,
    lastContact = 0,
    lossCount = 0,
    runId;
  const run = {
    lastHook,
    game: null,
    get chart() {
      return log?.state;
    },
    get nextPort() {
      return (run.game.port + 1) % PORTS.length;
    },
    leg: 1,
    freight: 0,
    bonusLift: false,
    get delivered() {
      return !!run.receipt && ['crown', 'moves'].includes(run.game.reason);
    },
    chartTarget: null,
    routes() {
      if (lastHook || !run.active || run.game.busy) return;
      run.cancel();
      run.menu = 'routes';
      last = undefined;
    },
    choosePort(index) {
      if (run.menu !== 'routes' || !PORTS[index]) return;
      if (index === run.game.port) return run.back();
      run.chartTarget = index;
      if (run.game.moves || run.game.score || run.game.lifts !== (run.bonusLift ? 2 : 1) || run.leg > 1)
        run.menu = 'switch';
      else run.changePort();
    },
    changePort() {
      if (!['switch', 'routes'].includes(run.menu) || run.chartTarget == null) return;
      start(run.game.seed, run.chartTarget);
    },
    rotate() {
      if (run.active && !run.picking && run.game.rotate()) sound.play('rotate');
    },
    speed: log?.speed ?? 1,
    setSpeed(i) {
      if (!Number.isInteger(i) || !DROP_SPEEDS[i]) return;
      run.speed = i;
      log?.setSpeed(i);
      sound.play('select');
    },
    time: 0,
    effects: [],
    menu: '',
    pressed: '',
    aiming: false,
    picking: false,
    receipt: null,
    dispatch: null,
    get chapter() {
      const phase = Math.floor(run.game.moves / 10);
      return run.game.endless ? phase % 3 : Math.min(2, phase);
    },
    get audio() {
      return sound.enabled;
    },
    get best() {
      return records.get(vehicle.id);
    },
    get active() {
      return !run.menu && !run.receipt;
    },
    press(label = '') {
      run.pressed = label;
      if (label) sound.unlock();
    },
    mute() {
      sound.toggle();
      if (sound.enabled) sound.play('select');
    },
    back() {
      if (run.game.canRescue) return;
      run.cancel();
      if (run.receipt) return exit();
      run.dispatch = null;
      run.menu = run.menu === 'switch' ? 'routes' : run.menu ? '' : 'pause';
      last = undefined;
    },
    leave: exit,
    requestExit() {
      if (run.game.canRescue) return;
      run.menu = !lastHook && (run.game.moves || run.game.score) ? 'confirm' : '';
      if (!run.menu) exit();
    },
    requestBank() {
      if (!run.active || run.picking || !run.game.canBank) return;
      run.cancel();
      run.menu = 'bank';
      const before = !lastHook && career.snapshot;
      run.dispatch = {
        at: run.time,
        origin: null,
        progress: 0,
        goal: before && careerGoal(before),
      };
      sound.play('hook');
    },
    pushCart(phase, x) {
      const cart = run.dispatch;
      if (run.menu !== 'bank' || !cart) return;
      if (phase === 'start') {
        cart.origin = x;
        cart.progress = 0;
        return;
      }
      if (cart.origin == null) return;
      if (phase !== 'cancel') {
        const progress = Math.max(0, Math.min(1.2, (x - cart.origin) / 86));
        if (progress >= 1 && cart.progress < 1) sound.play('select');
        cart.progress = progress;
      }
      if (phase === 'cancel' || phase === 'end') {
        cart.origin = null;
        run.cancel();
        if (phase === 'end' && cart.progress >= 1) run.bank();
      }
    },
    bank() {
      if (run.menu !== 'bank' || !run.game.bank()) return;
      run.menu = '';
      drain();
      feedback?.();
    },
    replay() {
      const previous = run.game.dynamic && run.receipt ? rematchOf(run.game) : undefined;
      start(run.game.seed, run.game.port, 1, 0, run.bonusLift, previous);
    },
    again() {
      const n = (Math.imul(run.game.seed, 1664525) + 1013904223) >>> 0;
      // Cycle through the four opening pairs and columns before repeating.
      const seed = ((n & ~24) | ((run.game.seed + 8) & 24)) >>> 0;
      if (run.delivered && !lastHook) {
        start(seed, run.nextPort, run.leg + 1, run.freight + run.game.earnings, true);
      } else start(seed, run.game.port);
    },
    cancel() {
      run.aiming = false;
      run.press();
    },
    undo() {
      if ((run.active || run.menu === 'rescue') && !run.picking && run.game.undo()) {
        run.readyAt = run.time;
        run.picking = false;
        run.menu = '';
        run.cancel();
        run.effects = [];
        sound.play('rewind');
      }
    },
    acceptLoss() {
      if (run.menu !== 'rescue' || !run.game.canRescue) return;
      run.menu = '';
      run.game.acceptLoss();
      drain();
    },
    swap() {
      if (!run.active || run.picking) return;
      if (run.game.swap()) sound.play('rotate');
    },
    crane() {
      if (!run.active || !run.game.ready) return;
      if (run.game.held) {
        run.game.cancelLift();
        run.picking = false;
      } else if (run.game.boxes.some(run.game.canLift)) run.picking = !run.picking;
      run.cancel();
      sound.play(run.picking ? 'hook' : 'select');
    },
    pick(box) {
      if (!run.active || !run.picking || !run.game.lift(box)) return false;
      run.picking = false;
      run.fallPaths = run.game.unsupported();
      sound.play('hoist');
      return true;
    },
    drop(x) {
      if (!run.active || run.picking || !run.game.drop(x)) return false;
      // Let crowns finish their flight, without carrying their banner or
      // recovery message into the next hand.
      run.effects = run.effects
        .filter(e => e.ship && run.time - e.start < 0.6)
        .map(e => ({ ...e, type: 'departing' }));
      lossCount = 0;
      run.cancel();
      acc = 0;
      lastContact = run.time;
      drain();
      return true;
    },
    frame(now) {
      const dt = last == null ? 0 : Math.min(0.08, Math.max(0, (now - last) / 1000));
      last = now;
      if (run.menu && run.menu !== 'bank' && run.menu !== 'rescue') return;
      run.time += dt;
      if (run.menu === 'bank' && run.dispatch.origin == null)
        run.dispatch.progress *= Math.exp(-dt * 19);
      run.effects = run.effects.filter((f) => run.time - f.start < 1.05);
      if (!run.game.busy) return;
      // Keep the chosen descent speed. Spend fewer frames on the quiet
      // tail of a roll, returning to readable timing for each new impact.
      acc += dt * 1000;
      while (run.game.busy) {
        const rate = run.game.descending ? DROP_SPEEDS[run.speed].rate
          : run.game.phase === 'landed' ? 1.75
          : run.game.dynamic && run.game.bump > 0 ? 1.13
          : run.game.dynamic && run.game.chain && run.time - lastContact < 0.15 ? 1.32
          : run.game.chain >= 2 && run.time - lastContact < 0.16 ? 1.42
          : run.time - lastContact > 0.22 ? 3.6 : 2.45;
        const cost = STACK_DT / rate;
        if (acc < cost) break;
        acc -= cost;
        run.game.step();
        drain();
      }
    },
    destroy() {
      run.game.destroy();
    },
  };
  function start(n, destination = port, leg = 1, freight = 0, bonusLift = false, previous) {
    Object.assign(run, { leg, freight, bonusLift, chartTarget: null, previous });
    run.game?.destroy();
    runId = newRunId();
    run.game = createStack(Matter, vehicle, lastHook ? 3136 : n, lastHook, destination, mode);
    const before = run.game.dynamic && career?.snapshot;
    run.nextUnlock = before ? careerGoal(before) : null;
    if (bonusLift) run.game.lifts = 2;
    if (!lastHook) log?.remember(run.game);
    last = undefined;
    run.cancel();
    run.readyAt = run.time = acc = 0;
    run.effects = [];
    run.fallPaths = [];
    run.menu = '';
    run.receipt = null;
    run.dispatch = null;
    run.picking = false;
    sound.unlock();
  }
  function drain() {
    const g = run.game;
    for (const e of g.events.splice(0)) {
      if (e.type === 'ready') run.readyAt = run.time;
      if (e.type === 'rescue') {
        run.cancel();
        run.rescueAt = run.time;
        run.menu = 'rescue';
      }
      if (['impact', 'merge', 'bend', 'lost', 'save'].includes(e.type)) lastContact = run.time;
      if (e.type === 'drop') {
        if (!lastHook) log?.remember(g);
        sound.play('lower', DROP_SPEEDS[run.speed].rate, e.level === PEARL);
      }
      if (e.type === 'impact') sound.play('land', e.level, e.level === PEARL);
      if (e.type === 'merge') {
        if (!lastHook) log?.remember(g);
        if (e.chain > 1) sound.play('cascade', e.chain, e.ship);
        else sound.play('merge', 1, e.level >= 3);
        if (e.comeback) sound.play('comeback', e.chain);
        else if (e.firstCrown) sound.play('stars', e.complete ? 3 : g.crowns.length);
        else if (e.boosted && e.chain === 1) sound.play('jackpot');
        if (e.boosted || e.chain > 1 || e.level >= 3) feedback?.();
      }
      if (e.type === 'save') {
        sound.play('spring');
        feedback?.();
      }
      if (e.type === 'lost') {
        e.count = ++lossCount;
        sound.play('lost');
        feedback?.();
      }
      if (e.type === 'bend') sound.play('wobble', 0.8);
      if (e.type === 'done' && !run.receipt) {
        if (!lastHook) log?.remember(g, ['crown', 'moves'].includes(g.reason) ? run.leg : 0);
        const history = lastHook ? { saved: true } : records.finish(g);
        const credit = lastHook ? { saved: true } : career.credit(runId, g.earnings);
        run.receipt = {
          ...history,
          saved: history.saved && credit.saved && (log?.saved ?? true),
          newVehicle: credit.newVehicle,
          goal: credit.after && careerGoal(credit.after),
          at: run.time,
        };
        if (g.reason === 'bank') sound.play('dispatch');
        else sound.play(g.reason === 'lost' ? 'lost' : g.stars ? 'stars' : 'finished', g.stars);
        run.cancel();
      }
      if (['merge', 'lost', 'save', 'impact', 'bend'].includes(e.type))
        run.effects.push({ ...e, start: run.time });
    }
  }
  start(seed, port, 1, 0, false, rematch);
  return run;
}
