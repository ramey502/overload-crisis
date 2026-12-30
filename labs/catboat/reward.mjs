// Keep the same install in the same group. Without persistent storage stay ad-free.
export function inRewardGroup(wx, percent) {
  if (!(percent > 0 && percent <= 100)) return false;
  const key = 'catboat-reward-group-v1';
  try {
    let bucket = wx.getStorageSync(key);
    if (!Number.isInteger(bucket) || bucket < 0 || bucket >= 100) {
      bucket = Math.floor(Math.random() * 100);
      wx.setStorageSync(key, bucket);
    }
    return bucket < percent;
  } catch { return false; }
}

// One adapter per game. WeChat reuses the video instance and preloads after close.
export function createReward(wx, adUnitId) {
  const id = typeof adUnitId === 'string' ? adUnitId.trim() : '';
  let ad, loading, pending;
  let prepared = false, loaded = false;

  function fail() {
    loading = null;
    prepared = loaded = false;
    pending?.(false);
  }

  function prepare() {
    if (!id || !wx?.createRewardedVideoAd || pending || loading) return;
    prepared = true;
    if (loaded) return;
    const request = {};
    loading = request;
    try {
      if (!ad) {
        const video = wx.createRewardedVideoAd({ adUnitId: id, disableFallbackSharePage: true });
        if (!video?.show || !video.onClose || !video.onError || !video.onLoad) return fail();
        video.onError(fail);
        video.onLoad((info) => {
          if (info?.useFallbackSharePage) return fail();
          loading = null;
          loaded = true;
        });
        // Hosts without offClose get one permanent listener, never one per tap.
        if (!video.offClose) video.onClose((res) => pending?.(res?.isEnded === true));
        ad = video;
      }
      // Only onLoad can enable the offer. A resolved load() alone is insufficient.
      Promise.resolve(ad.load?.()).catch(() => {
        if (loading === request) fail();
      });
    } catch {
      fail();
    }
  }

  function show(onResult) {
    if (pending || typeof onResult !== 'function') return false;
    if (!prepared || !loaded) {
      onResult(false);
      return false;
    }
    prepared = loaded = false;
    const close = (res) => finish(res?.isEnded === true);
    function finish(completed) {
      // Both onError and the show promise may report the same failure.
      if (pending !== finish) return;
      pending = null;
      try {
        ad.offClose?.(close);
      } catch {}
      onResult(completed);
    }
    pending = finish;
    try {
      if (ad.offClose) ad.onClose(close);
      Promise.resolve(ad.show()).catch(() => finish(false));
      return true;
    } catch {
      finish(false);
      return false;
    }
  }

  return {
    prepare,
    get ready() { return prepared && loaded && !pending; },
    show,
  };
}
