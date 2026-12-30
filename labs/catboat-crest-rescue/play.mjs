import { createSound } from '../catboat/sound.mjs';
import { startRun, update, control } from './run.mjs';
import { prepareCrew } from './boat.mjs';
import { draw, layout } from './view.mjs';

export async function play(env, harborPath, schedule) {
  const c = env.screen.getContext('2d');
  const g = startRun();
  const art = { canvas:env.createCanvas, harbor:await env.image(harborPath) };
  prepareCrew(art);
  const sound = createSound(env.audio, null, { music:false });
  let left, zoom, view, last, hidden = false, pointer = null;

  function resize() {
    const info = env.windowInfo();
    const { windowWidth:w, windowHeight:h } = info;
    const ratio = Math.min(info.pixelRatio || 1, 2);
    env.screen.width = Math.round(w * ratio);
    env.screen.height = Math.round(h * ratio);
    zoom = Math.min(w / 390, h / 580);
    left = (w - zoom * 390) / 2;
    view = layout(h / zoom, Math.max(info.safeArea?.top || 0, info.capsule?.bottom || 0) / zoom,
      (h - (info.safeArea?.bottom || h)) / zoom);
    c.fillStyle = '#0c4274';
    c.fillRect(0, 0, env.screen.width, env.screen.height);
    c.setTransform(zoom * ratio, 0, 0, zoom * ratio, left * ratio, 0);
  }

  function touch(kind, id, x) {
    if (hidden) return;
    if (kind === 'start' && pointer === null) {
      pointer = id;
      sound.unlock();
    }
    if (id !== pointer) return;
    if (kind === 'end' || kind === 'cancel') pointer = null;
    control(g,kind,(x-left)/zoom);
  }

  function visibility(hide) {
    if (hidden === hide) return;
    hidden = hide;
    last = undefined;
    if (hidden) {
      pointer = null;
      control(g,'cancel');
      sound.pause();
    } else {
      sound.resume();
      resize();
    }
  }

  function frame(ms) {
    if (!hidden) {
      const dt = last == null ? 0 : (ms - last) / 1000;
      last = ms;
      update(g,dt);
      for (const event of g.events) {
        if (event === 'capsize') {
          env.vibrate(true);
          sound.play('lost');
        } else if (event === 'retry') {
          // Interrupt the old splash even on a frame-one retry.
          sound.play('start');
        } else if (event === 'ride') {
          env.vibrate(false);
          sound.play('stable');
        } else if (event === 'splash') {
          sound.play('heavy');
          sound.play('wobble');
        } else sound.play('wash');
      }
      g.events.length = 0;
      draw(c, art, view, g, pointer !== null);
    }
    schedule(frame);
  }
  resize();
  schedule(frame);
  return { touch, visibility, resize, g };
}
