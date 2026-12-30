import { branches } from './branches.mjs';

const firstKey = 'catboat-first-finish-v1';
const ignore = () => {};
const configured = id => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id);
const bucket = value => String(Math.min(100, Math.max(1, Math.round(value))));
const shareKind = score => !score ? '4' : score.extra ? '2' : score.rescue ? '1' : '3';

export function createMetrics(wx, ids = branches) {
  // Pick one bridge per launch. Never double-count through the old experiment
  // API if a branch is unconfigured or the scene report throws.
  const scenes = typeof wx.reportUserBehaviorBranchAnalytics === 'function';
  if (!scenes && typeof wx.reportEvent !== 'function') return;
  const trackFirst = !scenes || configured(ids.first);
  let first, dirty = false, timer;
  const queue = [];
  if (trackFirst) {
    try {
      const value = wx.getStorageSync(firstKey);
      if (Number.isSafeInteger(value) && value >= -1) first = value;
    } catch {}
  }

  function flush() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (dirty) {
      try { wx.setStorageSync(firstKey, first); } catch {}
      dirty = false;
    }
    for (const event of queue.splice(0)) {
      try {
        const result = scenes
          ? wx.reportUserBehaviorBranchAnalytics(event)
          : wx.reportEvent(event.id, { expt_data: event.value });
        result?.catch?.(ignore);
      } catch {} // Reporting must never block the next round or a share.
    }
  }

  // Queue only event codes and bounded dimensions, never the invitation,
  // snapshot, launch options, input stream, timestamps or player identity.
  function track(key, eventType, legacyId, branchDim, value = 1) {
    if (scenes) {
      const branchId = ids[key];
      if (!configured(branchId)) return;
      const event = { branchId, eventType };
      if (branchDim !== undefined) event.branchDim = branchDim;
      queue.push(event);
    } else if (legacyId) {
      queue.push({ id: legacyId, value });
    } else return;
    // Keep the platform bridge out of touch handlers and the physics loop.
    if (timer === undefined) timer = setTimeout(flush, 0);
  }

  return {
    flush,
    opened(rescue, reply) {
      if (rescue) track('rescue', 1, 'cb_rescue_open');
      else track('duel', 1, 'cb_duel_open');
      if (reply) track('reply', 1, 'cb_reply_open');
    },
    started(rescue, invited, reply) {
      track('voyage', 1, 'cb_start');
      if (rescue) {
        track('rescue', 2, 'cb_rescue_start');
        track('saved', 1);
      } else if (invited) track('duel', 2, 'cb_duel_start');
      if (reply) track('reply', 2);
      if (first >= 0 && !rescue) {
        const elapsed = Date.now() - first;
        if (elapsed >= 0 && elapsed <= 30000) track('first', 2, 'cb_first_retry');
        first = -1;
        dirty = true;
      }
    },
    finished(seconds, cats, offer, delivered) {
      track('voyage', 2, 'cb_end', undefined, Math.round(seconds * 10));
      // A handoff inherits passengers. Only count a full voyage's score.
      if (cats !== null) {
        track('cats', 1, 'cb_cats', bucket(cats), cats);
        // WeChat dimensions are integers 1–100. A single ring rescue shares
        // the lowest bucket with an empty run. 100 includes larger scores.
        if (Number.isSafeInteger(delivered) && delivered >= 0)
          track('delivered', 1, undefined, bucket(delivered));
        if (trackFirst && first === undefined) {
          track('first', 1, 'cb_first_end');
          first = Date.now();
          dirty = true;
        }
      }
      // Round the actual elapsed time once, allowing for 120 Hz tick drift.
      track('duration', 1, undefined, bucket(seconds + 1e-8));
      if (offer) {
        const kind = shareKind(offer);
        track('share', 1, kind === '1' ? 'cb_rescue_offer' : undefined, kind);
      }
    },
    saved() { track('saved', 2, 'cb_saved'); },
    // Reserved query keys from WeChat's generated share-branch snippet.
    // Use the same dimension for exposure, click and platform attribution.
    shareTag(result) {
      if (!scenes || !result || !configured(ids.share)) return '';
      return 'wxgamebranchid=' + encodeURIComponent(ids.share) +
        '&wxgamebranchdim=' + encodeURIComponent(shareKind(result));
    },
    share(result, menu) {
      // A menu invocation is distinct from tapping the result button.
      const kind = shareKind(result);
      if (menu) {
        track('menu', 2, 'cb_menu', kind);
        if (scenes) return;
      }
      if (result) {
        const id = result.extra ? 'cb_reply_share' : result.rescue ? 'cb_rescue_share' : 'cb_duel_share';
        track('share', 2, id, kind);
      }
    },
  };
}
