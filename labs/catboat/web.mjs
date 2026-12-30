import { play, soundKey } from './play.mjs';
import { logKey, readInvite, shareInfo } from './daily.mjs';
import { drawPostcard } from './postcard.mjs';
import { createWebTilt } from './web-tilt.mjs';

const screen = document.querySelector('canvas');
const online = location.protocol === 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const link = online && (navigator.share || navigator.clipboard?.writeText);
const env = {
  screen,
  readSound: () => JSON.parse(localStorage.getItem(soundKey)),
  saveSound: value => localStorage.setItem(soundKey, JSON.stringify(value)),
  tilt: createWebTilt(window),
  createCanvas: () => document.createElement('canvas'),
  windowInfo() {
    const style = getComputedStyle(document.body);
    return {
      windowWidth: innerWidth, windowHeight: innerHeight, pixelRatio: devicePixelRatio,
      safeArea: { top: parseFloat(style.paddingTop), bottom: innerHeight - parseFloat(style.paddingBottom) },
    };
  },
  readBest(key) {
    try { return Math.max(0, Number(localStorage.getItem(key)) || 0); } catch { return 0; }
  },
  saveBest(value, key) {
    try { localStorage.setItem(key, String(value)); } catch {}
  },
  readLog() {
    try { return JSON.parse(localStorage.getItem(logKey)); } catch { return null; }
  },
  saveLog(log) {
    try { localStorage.setItem(logKey, JSON.stringify(log)); return true; } catch { return false; }
  },
  rival: readInvite(Object.fromEntries(new URLSearchParams(location.search))),
  shareLabel: link ? (navigator.share ? '挑战好友' : '复制挑战链接') : '保存战绩图',
  rescueLabel: link ? (navigator.share ? '请好友救船' : '复制救船链接') : null,
  replyLabel: link ? (navigator.share ? '发回给好友' : '复制成绩链接') : null,
  async share(result, art, notify) {
    try {
      if (link) {
        const { title, query } = shareInfo(result, false);
        const url = location.origin + location.pathname + '?' + query;
        if (navigator.share) return await navigator.share({ text: title, url });
        await navigator.clipboard.writeText(url);
        notify(result.rescue ? '救船链接已复制' : '挑战链接已复制');
        return;
      }
      const card = art.canvas();
      card.width = 600;
      card.height = 480;
      drawPostcard(card.getContext('2d'), art, result);
      const anchor = document.createElement('a');
      anchor.download = '猫船要翻了-' + result.count + '只.png';
      anchor.href = card.toDataURL();
      anchor.click();
    } catch (error) {
      if (error.name !== 'AbortError') notify(link ? '暂时无法分享' : '暂时无法保存');
    }
  },
  vibrate() {},
};
// A static server can also open the unbundled source tree directly.
const { music, ...art } = typeof __CATBOAT_BUNDLED__ === 'undefined'
  ? {
      harbor: './minigame/assets/rescue-harbor.png',
      sunset: './minigame/assets/rescue-harbor-sunset.png',
      moon: './minigame/assets/rescue-harbor-night.png',
      music: './minigame/assets/catboat-tide.wav',
      badges: './minigame/assets/rescue-badges.png',
      logo: './minigame/assets/logo-overload.png',
    }
  : __ART__;
env.loadMusic = async () => {
  // Read the bundled WAV locally. Fetching a data URL in a file: page can
  // fail in WebKit when the player immediately switches away or reloads.
  if (!music.startsWith('data:')) return (await fetch(music)).arrayBuffer();
  const binary = atob(music.slice(music.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
};
const images = {};
Promise.all(Object.entries(art).map(([k,url]) => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = () => {images[k] = img; ok();};
  img.onerror = fail;
  img.src = url;
}))).then(() => {
  const game = play(env, images, fn => requestAnimationFrame(fn));
  screen.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (e.button !== 0 || (!e.isPrimary && e.pointerType !== 'touch')) return;
    screen.setPointerCapture?.(e.pointerId);
    game.down(e.pointerId, e.clientX, e.clientY, e.isPrimary);
  });
  screen.addEventListener('pointermove', e => game.move(e.pointerId, e.clientX, e.clientY));
  screen.addEventListener('pointerup', e => game.up(e.pointerId, e.clientX, e.clientY));
  for (const name of ['pointercancel','lostpointercapture'])
    screen.addEventListener(name, e => game.up(e.pointerId));
  screen.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('visibilitychange', () => game.visibility(document.hidden));
  window.addEventListener('blur', () => game.cancel());
  window.addEventListener('resize', game.resize);
  screen.dataset.ready = 'yes';
}).catch(e => {
  console.error(e);
  document.querySelector('p').textContent = '加载失败，请重新打开游戏';
});
