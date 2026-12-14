import { createGame } from './physics.mjs';
import { freight } from './loading-freight.mjs';

// Three short harbour runs per vehicle. Each manifest is solved against the same
// contact and road model as normal hauling, with no artificial "correct" slots.
const drives = {
  trolley: {
    dx: 55,
    cargo: [
      ['small', 'square', 'tall'],
      ['pot', 'square', 'tall'],
      ['spool', 'tall', 'flat'],
    ],
    tip: '窄车容易歪，左右分担重量',
  },
  flatbed: {
    dx: 75,
    cargo: [
      ['small', 'tall', 'long'],
      ['pot', 'long', 'spool'],
      ['tall', 'spool', 'fridge'],
    ],
    tip: '小件放凹槽，大件可以架两边',
  },
  tricycle: {
    dx: 68,
    cargo: [
      ['spool', 'tall', 'square'],
      ['stool', 'spool', 'spool'],
      ['spool', 'ballast', 'fridge'],
    ],
    tip: '让线轴贴着挡边，别滚出车斗',
  },
  shortbed: {
    dx: 91,
    cargo: [
      ['spool', 'fridge', 'ballast'],
      ['ballast', 'fridge', 'heavy'],
      ['spool', 'pot', 'fridge'],
    ],
    tip: '隔板两侧分开装，重货放低',
  },
};

const medalKey = (id) => 'overload-trial-v1-' + id;
export function trialScores(storage) {
  const session = new Map(),
    pending = new Set();
  function best(id) {
    if (!session.has(id)) {
      let value = 0;
      try {
        value = Number(storage.read(medalKey(id)));
      } catch {}
      session.set(id, Number.isInteger(value) && value >= 0 && value <= 3 ? value : 0);
    }
    return session.get(id);
  }
  function record(id, score) {
    if (score <= best(id) && !pending.has(id)) return true;
    session.set(id, Math.max(score, best(id)));
    try {
      storage.write(medalKey(id), String(best(id)));
      pending.delete(id);
      return true;
    } catch {
      pending.add(id);
      return false;
    }
  }
  return { best, record };
}

// Trial runs use the delivery game's own solid supports, gravity, contacts and
// two road bumps. They never enter the career payout or unlock paths.
export function testDrive(Matter, vehicle, sound, scores, stage = 0) {
  const { dx, cargo, tip } = drives[vehicle.id];
  const items = cargo[stage];
  const offers = items.map((id) => [freight(id)]);
  const game = createGame(Matter, 13, {
    vehicle: vehicle.id,
    deliveryRun: true,
    skillOffers: offers,
    roundLimit: offers.length,
  });
  const positions = [180 - dx, 180, 180 + dx];
  let brake = -1,
    elapsed = 0;
  const test = {
    game,
    stage,
    tip,
    positions,
    items: offers.map(([s]) => s),
    saved: true,
    get brake() {
      return brake;
    },
    get done() {
      return game.phase === 'finished';
    },
    get passed() {
      return test.done && game.delivered === 3;
    },
    preview(slot) {
      if (game.phase !== 'ready' || game.placed >= 3 || !positions[slot]) return;
      const shape = offers[game.placed][0];
      return { shape, ...game.placement(shape, positions[slot], 318, 0) };
    },
    place(slot) {
      if (
        game.phase !== 'ready' ||
        game.placed >= items.length ||
        !Number.isInteger(slot) ||
        !positions[slot]
      )
        return;
      if (game.drop(items[game.placed], positions[slot], 318)) {
        elapsed = 0;
        sound.play('drop');
      }
    },
    depart(bump) {
      if (
        game.placed !== 3 ||
        game.phase !== 'ready' ||
        ![-1, 0, 1].includes(bump) ||
        (stage === 2 && bump !== -1)
      )
        return;
      brake = bump;
      game.checkout('shortcut');
      elapsed = 0;
      sound.play('departure');
    },
    frame(dt) {
      if (game.phase === 'ready' || test.done) return;
      elapsed += dt * (game.driving ? 1 : 1.6);
      while (elapsed >= 1 / 60 && game.phase !== 'ready' && !test.done) {
        if (game.canBrake && game.nextBump === brake && game.brake()) sound.play('wobble');
        game.step();
        elapsed -= 1 / 60;
      }
      for (const e of game.drainEvents()) {
        if (e.type === 'impact') sound.play('impact', e.speed, e.heavy);
        if (e.type === 'stable') sound.play('select');
        if (e.type === 'lost') sound.play('lost');
        if (e.type === 'finished') {
          if (test.passed) test.saved = scores.record(vehicle.id, stage + 1);
          sound.play(game.delivered ? 'stars' : 'lost', game.delivered);
        }
      }
    },
  };
  return test;
}

export function createGarage({
  vehicles,
  selected,
  active,
  choose,
  back,
  earn,
  scores,
  Matter,
  sound,
}) {
  let last;
  const garage = {
    index: Math.max(
      0,
      vehicles.findIndex((v) => v.id === selected),
    ),
    active,
    pressed: '',
    trial: null,
    offset: 0,
    time: 0,
    get vehicle() {
      return vehicles[garage.index];
    },
    get best() {
      return scores.best(garage.vehicle.id);
    },
    frame(now) {
      const dt = last == null ? 0 : Math.min(0.08, Math.max(0, (now - last) / 1000));
      last = now;
      garage.time += dt;
      garage.offset *= Math.exp(-dt * 16);
      garage.trial?.frame(dt);
    },
    press(label) {
      garage.pressed = label;
      if (label) sound.unlock();
    },
    browse(i) {
      if (garage.trial || i === garage.index || !vehicles[i]) return;
      garage.offset = Math.sign(i - garage.index) * 34;
      garage.index = i;
      sound.unlock();
      sound.play('rotate');
    },
    shift(direction) {
      const i = garage.index + direction;
      garage.browse((i + vehicles.length) % vehicles.length);
      garage.offset = direction * 34;
    },
    equip() {
      choose(garage.vehicle);
    },
    startTrial() {
      sound.unlock();
      // Restart the current manifest or continue from the first uncleared stop.
      const stage = garage.trial?.stage ?? (garage.best === 3 ? 0 : garage.best);
      garage.stopTrial();
      garage.trial = testDrive(Matter, garage.vehicle, sound, scores, stage);
      sound.play('stable');
    },
    nextStop() {
      if (!garage.trial?.passed || garage.trial.stage >= 2) return;
      const stage = garage.trial.stage + 1;
      garage.stopTrial();
      garage.trial = testDrive(Matter, garage.vehicle, sound, scores, stage);
      sound.play('stable');
    },
    stopTrial() {
      garage.trial?.game.destroy();
      garage.trial = null;
      garage.pressed = '';
      last = undefined;
    },
    earn,
    back,
  };
  return garage;
}
