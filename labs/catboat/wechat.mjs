import { createPlatform } from '../../minigame/platform.mjs';
import { play, soundKey } from './play.mjs';
import { logKey, menuTitle, readInvite, shareInfo } from './daily.mjs';
import { drawIslandCard, drawPostcard } from './postcard.mjs';
import { encodeIsland, snapshotIsland } from './isle-link.mjs';
import { islandMenuCopy } from './share-hooks.mjs';
import { createReward, inRewardGroup } from './reward.mjs';
import { createMetrics } from './metrics.mjs';

const tiltKey = 'catboat-tilt-v1';

function wechatTilt(wx) {
  if (![wx.startAccelerometer, wx.stopAccelerometer, wx.onAccelerometerChange,
        wx.offAccelerometerChange].every(fn => typeof fn === 'function')) return null;
  return {
    read: () => wx.getStorageSync(tiltKey),
    write: enabled => wx.setStorageSync(tiltKey, enabled),
    start(sample, fail) {
      const listener = data => sample(data?.x);
      // Pass exactly our own listener when detaching it.
      function stop() {
        try { wx.offAccelerometerChange(listener); } catch {}
        try { wx.stopAccelerometer({}); } catch {}
      }
      try {
        wx.onAccelerometerChange(listener);
        wx.startAccelerometer({ interval: 'game', fail });
      } catch { fail(); }
      return stop;
    },
  };
}

export async function startWechat(wx, schedule, { music, cover, ...art }, adUnitId = '', percent = 10) {
  const env = createPlatform(wx);
  env.tilt = wechatTilt(wx);
  if (typeof __CATBOAT_SCENES__ === 'undefined' || __CATBOAT_SCENES__) env.metrics = createMetrics(wx);
  env.audio = () => wx.createWebAudioContext();
  env.readSound = () => wx.getStorageSync(soundKey);
  env.saveSound = value => wx.setStorageSync(soundKey, value);
  if (music && wx.getFileSystemManager) {
    env.loadMusic = () => new Promise((resolve, reject) => {
      wx.getFileSystemManager().readFile({
        filePath: music, success: result => resolve(result.data), fail: reject,
      });
    });
  }
  env.readLog = () => {
    try { return wx.getStorageSync(logKey); } catch { return null; }
  };
  env.saveLog = log => {
    try { wx.setStorageSync(logKey, { ...log }); return true; } catch { return false; }
  };
  if (adUnitId && wx.createRewardedVideoAd && inRewardGroup(wx, percent))
    env.reward = createReward(wx, adUnitId);

  let game, card, cardFor, imageUrl;
  let menuIndex = 0, islandIndex = 0, revision = 0;
  try { env.rival = readInvite(wx.getLaunchOptionsSync?.()?.query); } catch {}
  wx.onShow(options => {
    const rival = readInvite(options?.query);
    if (!game) {
      if (rival) env.rival = rival;
      return;
    }
    game.visibility(false);
    game.invite(rival);
  });
  // Keep one reusable surface. An older export must not replace a newer
  // invitation, even if the player has already started another voyage.
  function picture(key, art, result, isle, immediate = false) {
    if (key === cardFor && imageUrl) return imageUrl;
    try {
      if (!card) {
        card = env.createCanvas();
        card.width = 600;
        card.height = 480;
      }
      // Synchronous export is only for an explicit share before the cached
      // picture is ready. Never use it in the animation or steering path.
      if (immediate && typeof card.toTempFilePathSync !== 'function') return;
      const stamp = ++revision;
      cardFor = key;
      imageUrl = undefined;
      const c = card.getContext('2d');
      if (result) drawPostcard(c, art, result);
      else drawIslandCard(c, art, isle, islandMenuCopy(isle).caption);
      if (immediate) imageUrl = card.toTempFilePathSync({ fileType: 'png' });
      else card.toTempFilePath({
        fileType: 'png',
        success(file) {
          if (stamp === revision) imageUrl = file.tempFilePath;
        },
        fail() {},
      });
      return imageUrl;
    } catch { /* Keep the playable link even if this device cannot export. */ }
  }
  function payload(result) {
    const run = game?.run;
    const isle = !result && run && !run.rescue && (!run.visiting || run.g.started)
      ? snapshotIsland(run.log, run.shore) : undefined;
    const key = result || encodeIsland(isle);
    const url = key && picture(key, game.art, result, isle, true);
    let share;
    if (result) share = shareInfo(result, !!url);
    else if (key) share = { title: islandMenuCopy(isle, islandIndex++).title, query: 'cb=i&i=' + key };
    else share = { title: menuTitle(run?.g, menuIndex++) };
    if (url || cover) share.imageUrl = url || cover;
    return share;
  }
  if (wx.shareAppMessage) {
    env.shareLabel = '挑战好友';
    env.rescueLabel = '请好友救船';
    env.replyLabel = '发回给好友';
    env.share = (result, art, notify) => {
      try {
        const share = payload(result);
        // Only the result button belongs to the configured share branch.
        // Preserve the original challenge verbatim if metadata cannot fit.
        const tag = env.metrics?.shareTag(result);
        if (tag && share.query && share.query.length + 1 + tag.length <= 1024)
          share.query += '&' + tag;
        wx.shareAppMessage(share);
        env.metrics?.share(result, false);
      } catch { notify('暂时无法分享'); }
    };
  }
  if (wx.shareAppMessage || wx.onShareAppMessage) {
    env.prepareShare = (score, art) => picture(score, art, score);
    env.prepareIsland = (log, scene, art) => {
      const isle = snapshotIsland(log, scene);
      if (isle) picture(encodeIsland(isle), art, null, isle);
    };
    try {
      wx.onShareAppMessage?.(() => {
        const result = game?.run.result;
        const share = payload(result);
        env.metrics?.share(result, true);
        return share;
      });
      wx.showShareMenu?.({ menus: ['shareAppMessage'] });
    } catch {}
  }
  const images = {};
  await Promise.all(
    Object.entries(art).map(async ([key, url]) => {
      images[key] = await env.image(url);
    }),
  );
  game = play(env, images, schedule);
  const each = (action, ending = false) => (event) => {
    const changed = event?.changedTouches;
    // At lift, touches lists the fingers still held, not those released.
    if (ending && !changed?.length) {
      game.cancel(event?.touches?.map(p => p.identifier ?? 0));
      return;
    }
    for (const p of changed?.length ? changed : event.touches || [])
      action(p.identifier ?? 0, p.clientX ?? p.pageX, p.clientY ?? p.pageY);
  };
  wx.onTouchStart(each(game.down));
  wx.onTouchMove(each(game.move));
  wx.onTouchEnd(each(game.up, true));
  wx.onTouchCancel(each(id => game.up(id), true));
  wx.onHide(() => {
    game.visibility(true);
    env.metrics?.flush();
  });
  wx.onWindowResize?.(game.resize);
  wx.setPreferredFramesPerSecond?.(60);
  return game;
}
