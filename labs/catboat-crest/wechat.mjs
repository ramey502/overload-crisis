import { createPlatform } from '../../minigame/platform.mjs';
import { play } from './play.mjs';

async function start() {
  const host = createPlatform(wx);
  host.audio = () => wx.createWebAudioContext();
  const game = await play(host, 'assets/rescue-harbor.png', requestAnimationFrame);
  for (const kind of ['Start','Move','End','Cancel']) {
    wx['onTouch' + kind](e => {
      for (const p of e.changedTouches || e.touches || [])
        game.touch(kind.toLowerCase(), p.identifier ?? 0, p.clientX ?? p.x);
    });
  }
  wx.onHide(() => game.visibility(true));
  wx.onShow(() => game.visibility(false));
  wx.onWindowResize?.(game.resize);
}

start().catch(e => {
  console.error('浪头接力加载失败', e);
  wx.showToast?.({ title:'加载失败，请重新打开', icon:'none' });
});
