import { createRescue, DT, removable, rescueBook, previewRemoval } from './rescue.mjs';
import { CLUES, RESCUES } from './rescue-levels.mjs';

const locked = {
  pin: '固定的支架拆不动',
  bar: '钢板不能拆，可以让它滑走',
  wheel: '滚筒会滚，拆它下面的箱子试试',
};
export const openRescueBook = (storage) => rescueBook(storage, RESCUES.length);
export function rescuePlay(Matter, storage, sound, feedback, fleet) {
  const book = fleet?.book ?? openRescueBook(storage);
  let last,
    accumulator = 0;
  const run = {
    index: book.unlocked,
    book,
    get vehicle() {
      return fleet?.current();
    },
    garage: () => fleet?.open(run.unlockedCar),
    pause() {
      run.press();
      last = undefined;
    },
    map: false,
    time: 0,
    endTime: 0,
    game: null,
    bursts: [],
    trail: [],
    pressed: '',
    preview: null,
    press(label = '') {
      run.pressed = label;
      run.preview = null;
      run.hold = 0;
      run.target =
        !run.map && run.game.canTap && label
          ? run.game.pieces.find((p) => label.endsWith(' ' + p.id) && removable(p))
          : null;
      if (label) sound.unlock();
    },
    message: '',
    impact: 0,
    purr: 0,
    start,
    frame,
    choose,
    undo,
    select,
    hint() {
      if (run.game.moves) return;
      const [mark, message] = CLUES[run.index];
      run.mark = mark;
      run.message = message;
      run.until = run.time + 4;
      sound.play('select');
    },
    mute() {
      sound.toggle();
      if (sound.enabled) sound.play('select');
    },
    get sound() {
      return sound.enabled;
    },
    destroy() {
      run.game?.destroy();
    },
  };
  function start(i) {
    if (i < 0 || i > book.unlocked || !RESCUES[i]) return;
    run.game?.destroy();
    run.index = i;
    run.game = createRescue(Matter, RESCUES[i]);
    run.map = false;
    clear();
  }
  function clear() {
    last = undefined;
    accumulator = run.endTime = run.impact = run.purr = 0;
    run.bursts = [];
    run.trail = [];
    run.press();
    run.unlockedCar = null;
    run.activeAt = run.time;
    run.message = '';
    run.mark = 0;
  }
  function select() {
    run.press();
    run.map = !run.map;
    last = undefined;
    sound.play('select');
  }
  function undo() {
    if (!run.game.undo()) return;
    clear();
    sound.play('rewind');
  }
  function choose(piece) {
    const g = run.game;
    if (run.map || !g.canTap || !g.pieces.includes(piece)) return;
    run.press();
    run.activeAt = run.time;
    sound.unlock();
    if (!removable(piece)) {
      run.purr = piece.kind === 'cat' ? 1 : 0;
      run.message = locked[piece.kind] ?? '喵！送我去绿垫上';
      run.until = run.time + 1.4;
      sound.play(run.purr ? 'purr' : 'wobble');
      return;
    }
    if (!g.tap(piece.id)) return;
    run.message = '';
    run.mark = 0;
    run.purr = 0;
    run.bursts = [];
    run.trail = [];
    accumulator = 0;
    drain();
  }
  function drain() {
    const g = run.game;
    for (const e of g.events.splice(0)) {
      if (e.type === 'pop') {
        const launch = ['left', 'right'].includes(e.piece.kind);
        run.bursts.push({ piece: e.piece, age: 0 });
        if (run.bursts.length === 1) sound.play(launch ? 'spring' : pieceSound(e.piece));
      }
      if (e.type === 'bounce') {
        run.impact = Math.min(1, e.speed / 7);
        sound.play('impact', e.speed);
      }
      if (e.type === 'settled') sound.play('select');
      if (e.type === 'won') {
        const before = book.total;
        book.record(run.index, g.stars);
        run.unlockedCar = fleet?.reward(before, book.total);
        sound.play('stars', g.stars);
        feedback?.();
      }
      if (['turned', 'fell', 'missed', 'stuck'].includes(e.type)) sound.play('lost');
    }
  }
  function frame(now) {
    if (run.map) return;
    const dt = last == null ? 0 : Math.max(0, Math.min(0.08, (now - last) / 1000));
    last = now;
    run.time += dt;
    if (run.target && !run.preview && (run.hold += dt) >= 0.28) {
      run.preview = previewRemoval(Matter, run.game, run.target.id);
      if (run.preview) sound.play('peek');
    }
    run.impact = Math.max(0, run.impact - 5 * dt);
    run.purr = Math.max(0, run.purr - dt);
    if (run.time > run.until) {
      run.message = '';
      run.mark = 0;
    }
    run.bursts = run.bursts.filter((p) => (p.age += dt) < 0.44);
    run.trail = run.trail.filter((p) => (p.age += dt) < 0.18);
    if (run.game.mode === 'moving') {
      accumulator += dt * 1000 * 1.42;
      while (accumulator >= DT && run.game.mode === 'moving') {
        run.game.step();
        const { position, speed } = run.game.cat.body;
        if (speed > 2) {
          const prev = run.trail.at(-1);
          if (!prev || Math.hypot(position.x - prev.x, position.y - prev.y) > 6)
            run.trail.push({ x: position.x, y: position.y, age: 0 });
        }
        accumulator -= DT;
      }
      drain();
    } else if (!run.game.canTap) run.endTime += dt;
  }
  function pieceSound(p) {
    return p.kind === 'pair' ? 'link' : p.kind === 'fish' ? 'fish' : 'unpack';
  }
  start(run.index);
  return run;
}
