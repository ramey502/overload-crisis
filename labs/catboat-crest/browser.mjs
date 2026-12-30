import { play } from './play.mjs';

const screen = document.querySelector('canvas');
const env = {
  screen,
  createCanvas: () => document.createElement('canvas'),
  windowInfo: () => ({windowWidth:innerWidth, windowHeight:innerHeight, pixelRatio:devicePixelRatio}),
  image: src => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  }),
  vibrate: () => {},
};
play(env, __HARBOR__, f => requestAnimationFrame(f)).then(game => {
  for (const [event,kind] of [['pointerdown','start'],['pointermove','move'],['pointerup','end'],['pointercancel','cancel'],['lostpointercapture','cancel']]) {
    screen.addEventListener(event, e => {
      if (kind === 'start') screen.setPointerCapture(e.pointerId);
      game.touch(kind, e.pointerId, e.clientX);
    });
  }
  addEventListener('resize', game.resize);
  document.addEventListener('visibilitychange', () => game.visibility(document.hidden));
});
