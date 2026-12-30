import { createRush, RUSH_DT } from './rush.mjs';

const bestKey = 'overload-rush-best-v1';

export function playRush({ storage, sound, feedback, exit, seed, vehicle }) {
  let best = 0;
  try {
    const n = Number(storage.read(bestKey));
    if (Number.isSafeInteger(n) && n > 0) best = n;
  } catch {}
  let last, acc = 0;
  const run = {
    game: createRush(seed), vehicle, time: 0, pressed: '', paused: false, effects: [],
    best, previous: best, saved: true, ended: 0, crossed: false, grabbed: false,
    get audio() { return sound.enabled; },
    get active() { return !run.paused && !run.game.done; },
    press(label = '') {
      run.pressed = label;
      if (label) sound.unlock();
    },
    mute() {
      sound.toggle();
      if (sound.enabled) sound.play('select');
    },
    steer(x) {
      if (!run.active) return;
      if (!run.game.started) {
        sound.unlock();
        sound.play('purr');
        run.game.start();
        last = undefined;
      }
      run.game.steer(x);
    },
    pause() {
      if (run.game.started && !run.game.done) run.paused = true;
      run.grabbed = false;
      run.press();
      last = undefined;
    },
    back() {
      if (run.game.done || !run.game.started) return exit();
      if (run.paused) {
        run.paused = false;
        last = undefined;
      } else run.pause();
    },
    leave: exit,
    again() {
      if (!run.game.done) return;
      run.game = createRush((Math.imul(run.game.seed, 1664525) + 1013904223) >>> 0);
      run.previous = run.best;
      run.crossed = run.grabbed = false;
      run.effects.length = 0;
      run.time = acc = 0;
      run.press();
      run.steer(0);
    },
    frame(now) {
      const dt = last == null ? 0 : Math.max(0, Math.min(.1, (now - last) / 1000));
      last = now;
      if (run.paused) return;
      run.time += dt;
      run.effects = run.effects.filter(e => run.time - e.start < .9);
      const g = run.game;
      if (!g.started || g.done) return;
      acc += dt;
      while (!g.done && acc + 1e-10 >= RUSH_DT) {
        g.step();
        acc -= RUSH_DT;
      }
      if (run.previous > 0 && !run.crossed && g.distance >= run.previous + 1) {
        run.crossed = true;
        run.effects.push({ type: 'record', start: run.time });
      }
      for (const e of g.events) {
        run.effects.push({ ...e, start: run.time });
        if (e.type === 'fish') sound.play('munch', g.charge);
        if (e.type === 'boost') {
          sound.play('rush');
          feedback?.();
        }
        if (e.type === 'smash') sound.play('unpack');
        if (e.type === 'hit') {
          feedback?.();
          sound.play('impact', 10, true);
        }
        if (e.type === 'finish') {
          run.ended = run.time;
          run.grabbed = false;
          run.press();
          run.best = Math.max(run.best, Math.floor(g.distance));
          if (run.best > run.previous || !run.saved) {
            try {
              storage.write(bestKey, String(run.best));
              run.saved = true;
            } catch { run.saved = false; }
          }
          sound.play('purr');
        }
      }
      g.events.length = 0;
    },
  };
  return run;
}
