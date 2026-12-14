import { chinaDate } from './hauling-challenges.mjs';
import { localConfigProvider } from './live-config.mjs';
import { P3_FLAGS } from './p3-flags.mjs';

export const LIVE_KEY = 'one-more-live-ops-v1';
const DAY = 86_400_000;
const HISTORY_DAYS = 56;

// Core newRunId() begins with its creation time in base 36. Once the dedupe
// window advances, a replay of an evicted receipt can still be identified.
function runCreatedAt(id) {
  const match = /^([a-z0-9]{7,})-[a-z0-9]+-[a-z0-9]+$/.exec(id);
  return match ? parseInt(match[1], 36) : null;
}
const features = {
  daily: 'dailyTasksEnabled',
  weekly: 'weeklyChallengesEnabled',
  event: 'limitedEventsEnabled',
};
const blank = () => ({ schema: 1, receipts: {}, progress: {}, rewards: {} });
const dictionary = (value) => value && typeof value === 'object' && !Array.isArray(value);
const positive = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);

function scope(config, now) {
  const day = chinaDate(now);
  const date = Date.parse(day + 'T00:00:00Z');
  const monday = date - ((new Date(date).getUTCDay() + 6) % 7) * DAY;
  if (config.contentType === 'daily') return { period: day, cycle: date / DAY };
  if (config.contentType === 'weekly')
    return {
      period: new Date(monday).toISOString().slice(0, 10),
      cycle: Math.floor(monday / (7 * DAY)),
    };
  return { period: config.edition ?? 'all', cycle: 0 };
}

function describe(config, now) {
  const type = config.contentType;
  const { period, cycle } = scope(config, now);
  const all = config.objectiveDefinitions;
  const selected = config.slots
    ? Array.from(
        { length: Math.min(config.slots, all.length) },
        (_, i) => all[((cycle + i) % all.length + all.length) % all.length],
      )
    : all;
  const weekday = (new Date(chinaDate(now) + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const subtitle = {
    daily: '日常搬运即可推进 · 每日零点刷新',
    weekly: '本周还剩 ' + (7 - weekday) + ' 天 · 按单局最佳记录',
    event: config.endAt
      ? chinaDate(Date.parse(config.endAt) - 1) + ' 结束 · 到期已完成奖励可补领'
      : '',
    achievements: '跨局累计 · 永久收藏',
  }[type];
  const tasks = selected.map((task) => ({
    ...task,
    period,
    type,
    version: config.contentVersion,
    id: [config.configId, period, task.taskId].join('/'),
    rewardLabel: config.rewardDefinitions[task.rewardId],
  }));
  return { id: type, title: config.title, subtitle, tasks };
}

export function createLiveOps({
  read,
  write,
  grantEntitlement,
  now = Date.now,
  flags = P3_FLAGS,
  configProvider = localConfigProvider,
}) {
  let state = blank();
  let issue = '';
  let lastRead = -Infinity;
  let cachedRaw;
  let cachedView;
  const pending = new Map();
  function load() {
    try {
      const raw = read(LIVE_KEY);
      lastRead = now();
      if (typeof raw === 'string' && cachedRaw === raw) return true;
      cachedView = null;
      cachedRaw = undefined;
      if (!raw) {
        state = blank();
        return true;
      }
      const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (saved.schema !== 1 || ![saved.receipts, saved.progress, saved.rewards].every(dictionary))
        throw new Error('schema');
      state = saved;
      cachedRaw = typeof raw === 'string' ? raw : undefined;
      return true;
    } catch {
      issue = '活动存档暂不可读取，恢复后再试';
      return false;
    }
  }
  function persist(next) {
    try {
      const serialized = JSON.stringify(next);
      if (write(LIVE_KEY, serialized) === false) throw new Error('storage');
      cachedRaw = serialized;
      cachedView = null;
      state = next;
      issue = '';
      return true;
    } catch {
      issue = '活动进度暂未保存，请稍后重试';
      return false;
    }
  }
  function schedule(at) {
    if (!flags.liveOpsEnabled) return [];
    let configs;
    try {
      configs = configProvider();
    } catch {
      /* Local fallback below. */
    }
    if (!Array.isArray(configs)) configs = localConfigProvider();
    return configs
      .filter(
        (c) =>
          c.schemaVersion === 1 &&
          c.enabled &&
          c.eligibility === 'all' &&
          (!features[c.contentType] || flags[features[c.contentType]]) &&
          (!c.startAt || at >= Date.parse(c.startAt)) &&
          (!c.endAt || at < Date.parse(c.endAt)),
      )
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((c) => describe(c, at));
  }

  function sync() {
    if (!flags.liveOpsEnabled || !load()) return false;
    issue = '';
    if (!pending.size) return true;
    const next = {
      ...state,
      receipts: { ...state.receipts },
      progress: { ...state.progress },
      rewards: { ...state.rewards },
    };
    let dirty = false;
    for (const [key, event] of pending) {
      const cutoff = Math.max(next.cutoff ?? 0, event.at - HISTORY_DAYS * DAY);
      if (next.receipts[key] || (event.startedAt !== null && event.startedAt < cutoff)) continue;
      next.cutoff = cutoff;
      next.receipts[key] = event.startedAt ?? 1;
      dirty = true;
      for (const section of schedule(event.at)) {
        for (const task of section.tasks) {
          if (task.challenge && task.id !== event.challengeId) continue;
          const old = positive(next.progress[task.id]);
          const value = positive(event.metrics[task.metric]);
          const progress =
            task.aggregation === 'best' ? Math.max(old, value) : Math.min(task.target, old + value);
          if (!progress) continue;
          next.progress[task.id] = progress;
          if (progress >= task.target && !next.rewards[task.id])
            next.rewards[task.id] = {
              rewardId: task.rewardId,
              rewardLabel: task.rewardLabel,
              title: task.title,
              version: task.version,
              type: task.type,
              claimed: false,
            };
        }
      }
    }
    if (dirty) {
      for (const [key, started] of Object.entries(next.receipts)) {
        if (started > 1 && started < next.cutoff) delete next.receipts[key];
      }
      const oldestDate = chinaDate(next.cutoff);
      for (const id of Object.keys(next.progress)) {
        const period = id.split('/')[1];
        if (/^\d{4}-\d{2}-\d{2}$/.test(period) && period < oldestDate) {
          delete next.progress[id];
          if (next.rewards[id]?.claimed) delete next.rewards[id];
        }
      }
      if (!persist(next)) return false;
    }
    pending.clear();
    return true;
  }
  function settlementMetrics(game, skillId, skillResult) {
    const delivered = game.delivered ?? game.cargo.filter((p) => p.secured).length;
    const clean = delivered > 0 && !game.lost;
    return {
      runs: 1,
      delivered,
      score: game.score,
      clean: Number(clean),
      cleanLoad: clean ? delivered : 0,
      flatbedRuns: Number(game.vehicle.id === 'flatbed'),
      bridge: Number(skillId === 'bridge' && !!skillResult?.completed),
    };
  }
  function recordRun({ runId, game, challenge, skillId, skillResult }) {
    if (!flags.liveOpsEnabled || !runId || game?.phase !== 'finished') return false;
    const key = 'run/' + runId;
    if (!pending.has(key))
      pending.set(key, {
        at: now(),
        startedAt: runCreatedAt(runId),
        challengeId: challenge?.objectiveId,
        metrics: settlementMetrics(game, skillId, skillResult),
      });
    return sync();
  }
  function sections() {
    if (!flags.liveOpsEnabled) return [];
    const at = now();
    if (pending.size || issue || Math.abs(at - lastRead) >= 5_000) sync();
    const viewKey = [
      chinaDate(at),
      flags.dailyTasksEnabled,
      flags.weeklyChallengesEnabled,
      flags.limitedEventsEnabled,
    ].join('/');
    if (configProvider === localConfigProvider && !issue && cachedView?.key === viewKey)
      return cachedView.sections;
    const active = new Set();
    const result = schedule(now()).map((section) => ({
      id: section.id,
      title: section.title,
      subtitle: section.subtitle,
      rows: section.tasks.map((t) => {
        active.add(t.id);
        const reward = state.rewards[t.id];
        const best = positive(state.progress[t.id]);
        return {
          id: t.id,
          title: t.title,
          description: t.description,
          target: t.target,
          progress: Math.min(t.target, best),
          best,
          rewardLabel: reward?.rewardLabel ?? t.rewardLabel,
          status: reward?.claimed ? 'claimed' : reward ? 'ready' : 'locked',
          canStart: !!t.challenge,
          canShare: t.type === 'weekly' && best > 0,
        };
      }),
    }));
    const achievements = result.find((s) => s.id === 'achievements');
    for (const [id, reward] of Object.entries(state.rewards)) {
      if (
        !dictionary(reward) ||
        active.has(id) ||
        reward.claimed ||
        (features[reward.type] && !flags[features[reward.type]])
      )
        continue;
      achievements?.rows.push({
        id,
        title: reward.title,
        description: '已结束目标 · 奖励待补领',
        status: 'ready',
        progress: 1,
        target: 1,
        rewardLabel: reward.rewardLabel,
        canStart: false,
        canShare: false,
      });
    }
    if (issue && result[0]) result[0].subtitle = issue;
    if (!issue && configProvider === localConfigProvider)
      cachedView = { key: viewKey, sections: result };
    return result;
  }
  function start(kind) {
    const section = schedule(now()).find((s) => s.id === kind);
    const task = section?.tasks.find((t) => t.challenge);
    return task
      ? {
          kind,
          period: task.period,
          objectiveId: task.id,
          title: task.title,
          description: task.description,
        }
      : null;
  }
  function challengeResult(token, game) {
    if (!token || !flags.liveOpsEnabled || game.phase !== 'finished') return null;
    const task = schedule(now())
      .find((section) => section.id === token.kind)
      ?.tasks.find((candidate) => candidate.id === token.objectiveId);
    if (!task)
      return {
        title: token.title,
        completed: false,
        expired: true,
        text: token.title + ' · 本期已结束',
      };
    const actual = positive(settlementMetrics(game)[task.metric]);
    const completed = actual >= task.target;
    return {
      title: task.title,
      actual,
      target: task.target,
      completed,
      expired: false,
      text: task.title + ' · ' + (completed ? '已达成 ' : '本局 ') + actual + '/' + task.target,
    };
  }
  function claim(id) {
    if (!sync()) return { ok: false, message: issue || '活动尚未开启' };
    const reward = Object.hasOwn(state.rewards, id) && state.rewards[id];
    if (!reward || (features[reward.type] && !flags[features[reward.type]]))
      return { ok: false, message: '目标尚未完成' };
    if (reward.claimed) return { ok: true, message: '已领取' };
    let granted;
    try {
      granted = grantEntitlement(reward.rewardId, id, reward.version);
    } catch {
      /* Retry same entitlement. */
    }
    if (!granted?.ok) return { ok: false, message: '奖励暂未发放，请稍后重试' };
    const ok = persist({
      ...state,
      rewards: { ...state.rewards, [id]: { ...reward, claimed: true } },
    });
    return { ok, message: ok ? '已收藏 · ' + reward.rewardLabel : issue };
  }
  function weeklyShare() {
    const row = sections().find((s) => s.id === 'weekly')?.rows[0];
    return row?.canShare
      ? '《超载危机》' + row.title + ' · 本周单局最佳送达 ' + row.best + ' 件'
      : '';
  }
  return { recordRun, sections, start, claim, weeklyShare, challengeResult };
}
