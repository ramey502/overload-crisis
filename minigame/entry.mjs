import { startWechat } from '../labs/catboat/wechat.mjs';

startWechat(wx, requestAnimationFrame, __ART__, __CATBOAT_REWARD__, __CATBOAT_REWARD_PERCENT__)
  .then((game) => {
    if (__ONE_MORE_DEBUG__) GameGlobal.__oneMore = game;
  })
  .catch((error) => {
    console.error('猫船加载失败', error);
    wx.showToast?.({ title: '加载失败，请重新打开游戏', icon: 'none' });
  });
