import { captainTitle, passage } from './route.mjs';
import { savedKeepsakes } from './harbour.mjs';
import { decodeIsland, encodeIsland } from './isle-link.mjs';
import { rescueHooks } from './share-hooks.mjs';
import { familyLog } from './family.mjs';

// The new day begins at midnight in China. A voyage keeps its starting day.
export const logKey = 'catboat-days-v1';
export const guestNumber = 9;
export const fleetGoal = 100;
export const harborLoad = (short, compact = false) => compact ? (short ? 0 : 4) : (short ? 9 : 12);
export const dayNumber = (now = Date.now()) => Math.floor((now + 8 * 3600000) / 86400000);
export const guestFor = day => (day + 3) % 7; // Monday is the sailor.
export const conditions = ['', '大橘出海', '阵风连连', '小猫追浪'];
export const milestones = [
  [1, '猫咪岛'], [10, '小木屋'], [50, '木码头'], [100, '灯塔'], [300, '猫村'], [1000, '猫咪王国'],
];
export const nextLandmark = total => milestones.find(([at]) => at > total);

// Everyone gets the same first trip, even if they played on different days.
// A second attempt is a fresh sea. Opening the title never spends the trip.
export function dailyRoute(day) {
  return { seed: (Math.imul(day, 2654435761) + 0x6d2b79f5) >>> 0, condition: 1 + day % 3 };
}

const validCount = n => Number.isSafeInteger(n) && n >= 6 && n < 9999;
const validSeed = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;

// Keep only the latest day with a real score. A missed day costs nothing.
// Older v1 saves have counts but no seed. Their goal still works on a fresh route.
function previousVoyage(stored, day) {
  if (!Number.isSafeInteger(stored?.day) || stored.day > day) return null;
  const source = stored.day < day && validCount(stored.best)
    ? { day: stored.day, count: stored.best, seed: stored.bestSeed }
    : stored.previous;
  if (!Number.isSafeInteger(source?.day) || source.day >= day || !validCount(source.count)) return null;
  return { day: source.day, count: source.count, seed: validSeed(source.seed) ? source.seed : null };
}

export function dailyLog(stored, day) {
  const same = stored?.day === day;
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  const island = valid(stored?.island) ? stored.island : 0;
  const bestClears = valid(stored?.bestClears) && stored.bestClears <= island ? stored.bestClears : 0;
  const best = same && validCount(stored.best) ? stored.best : 0;
  return {
    day,
    ...familyLog(stored, day),
    mask: valid(stored?.mask) && stored.mask <= 127 ? stored.mask : 0,
    island,
    // Older saves have only the total population. It can span many voyages.
    bestDelivered: valid(stored?.bestDelivered) && stored.bestDelivered <= island ? stored.bestDelivered : 0,
    bestClears,
    keepsakes: savedKeepsakes(stored, island, bestClears),
    rounds: same && valid(stored.rounds) ? stored.rounds : 0,
    best,
    bestSeed: best && validSeed(stored.bestSeed) ? stored.bestSeed : null,
    previous: previousVoyage(stored, day),
    sailedToday: same && (stored.sailedToday === true || stored.replayed === true),
    harborCleared: same && stored.harborCleared === true,
    // The four-cat introduction and a dropped hat belong to this device,
    // independently of daily weather or an old route's harbour crossing.
    learned: stored?.learned === true,
    hat: valid(stored?.hat) && stored.hat > 0 && stored.hat <= 30000000 ? stored.hat : 0,
    stars: same && stored.stars === true,
    tried: same && stored.tried === true,
  };
}

export function hasRainbow(log) {
  return !!log.previous && log.best > log.previous.count;
}

// The seed here is the original one, not the random state after each landing.
export function rememberBest(log, count, seed) {
  if (!validCount(count) || count < log.best || (count === log.best && log.bestSeed !== null)) return false;
  log.best = count;
  log.bestSeed = seed;
  return true;
}

export function canPrepareStars(log) {
  return log.rounds >= 2 && !log.tried && !log.stars && log.mask !== 127;
}

// Only a local result is ever stored. Received scores are display targets.
export function scoreFor(g, seed) {
  const score = { seed, count: g.count, tenths: Math.round(g.time * 10) };
  if (g.compact) score.compact = true;
  if (g.railSeed != null) score.mixed = true;
  if (g.chain) score.chain = true;
  if (g.family) {
    score.family = true;
    if (g.pilot) score.pilot = g.pilot.guest;
  }
  if (g.condition) score.condition = g.condition;
  if (g.short) score.short = true;
  return score;
}

const validDuration = (n, total) => Number.isSafeInteger(n) && n > 0 && n < total;

// Only old v5 invitations may include the separate rescue-ring bonus.
export const totalDelivered = g => (g.delivered ?? 0) + (g.hauled ?? 0);

// Zero is a real result. Missing or malformed values keep the old challenge.
// A gold-flag pickup can leave just one or two passengers. It first
// appears after at least eleven offshore arrivals.
export function skiffDelivered({ delivered, count, short, compact }) {
  if (!Number.isSafeInteger(delivered) || delivered < 0) return;
  const total = harborLoad(short, compact);
  if (compact) {
    if (!delivered) return 0;
    if (!short && count === total && delivered === total - 1) return delivered;
    if (!short && count >= total && delivered === total) return delivered;
    if (count < total + 8 || delivered < total + 1) return;
  }
  if (count >= total + 11 && delivered < count) return delivered;
  if (delivered <= count - 3 || (count === total && delivered === total - 1) ||
      (delivered === total && count >= total && count <= total + 2)) return delivered;
}

// The first opportunity needs four offshore passengers. A group has at
// most three cats and opportunities are at least 5.5 seconds apart. Keep
// generous bounds without replaying an untrusted invitation's route.
function validHaul(score, n) {
  if (!score.compact || !score.mixed || score.chain || score.extra != null || !Number.isSafeInteger(n) || n <= 0) return false;
  const harbor = harborLoad(score.short, true);
  const groups = Math.min(score.count - harbor - 3, Math.ceil(score.tenths / 55));
  return score.delivered >= harbor && n <= 3 * groups;
}

export function inviteDelivered(score) {
  const delivered = skiffDelivered(score);
  if (delivered === undefined) return;
  return validHaul(score, score.hauled) ? totalDelivered(score) : delivered;
}

// The card and title use the same clock. A reply may also have a new rescue.
export function shareTimes({ extra, rescue, rescueTenths, tenths }) {
  return {
    gain: validDuration(extra, tenths) ? (extra / 10).toFixed(1) : '',
    left: rescue && validDuration(rescueTenths, tenths) ? (rescueTenths / 10).toFixed(1) : '',
  };
}

// The card carries a single statistic. Give the message one job: invite a
// move, a rescue or a rematch. Rendering and sharing never advance the RNG.
export function shareCopy(score, hasCard = true) {
  const { count, tenths, rescue, copyIndex } = score;
  const delivered = inviteDelivered(score);
  const { gain, left } = shareTimes(score);
  const seconds = score.sailed ?? tenths / 10;
  const variant = Number.isSafeInteger(copyIndex) && copyIndex >= 0 ? copyIndex : 0;
  const headline = gain ? ['多撑', gain, '秒'] : left ? ['只剩', left, '秒']
    : delivered ? ['救回', String(delivered), '只'] : ['接到', String(count), '只'];
  const pick = (...titles) => ({ title: titles[variant % titles.length], headline });

  // A reply can offer another handoff. Only the improvement belongs here.
  if (!hasCard && gain) return pick('多撑' + gain + '秒，换你！', '我多撑了' + gain + '秒！');
  if (gain) return rescue
    ? pick('救回来了，换你救我！', '我撑住了！你呢？', '接着救，别让它翻！')
    : pick('我撑住了！再比一局？', '这回换你超我！', '多撑一秒算你赢！');
  if (score.extra === 0 && copyIndex !== undefined && delivered !== undefined)
    return rescue ? pick('我也翻了，救命！', '没稳住！快接手！') : pick('我也翻了！你呢？', '再比一局？');

  if (score.clears > 1 && delivered) return pick('全员获救' + score.clears + '次！');
  if (score.clears && delivered)
    return pick('外海全员获救！', '最后一只也救回来了！', '一只都没落下！');
  if (count === harborLoad(score.short, score.compact) && delivered === count - 1)
    return pick('就差大橘了！', '谁能把大橘也救回去？');
  if (delivered >= fleetGoal) return pick('百猫船长，敢挑战吗？', '谁能赢过百猫船长？');
  const rank = captainTitle(seconds);
  if (rank === '传奇船长') return pick('敢挑战传奇船长吗？', '谁能赢过传奇船长？');
  // Text-only links and the temporary cover cannot rely on a number in the art.
  if (!hasCard && left) {
    const call = (score.handoff?.sleeping ?? score.sleepingOrange) ? '快救大橘！' : '快救猫！';
    return pick('只剩' + left + '秒，' + call, left + '秒，救得回来吗？');
  }
  if (score.deliveryRecord && delivered)
    return rescue ? pick('刚破纪录，快救船！', '新纪录！快接手！')
      : pick('新纪录！你能破吗？', '敢破我的纪录吗？', '破纪录了！换你！');
  if (!hasCard && !rescue) {
    const mark = headline.join('');
    return pick(mark + '，你呢？', mark + '，敢比吗？');
  }
  if (!rescue && copyIndex === undefined) return pick('敢赢过' + rank + '吗？');
  const route = passage(seconds);
  if (rescue) {
    const hooks = rescueHooks({ ...score, delivered });
    // Never put two different clocks in the same invitation.
    if (route.until <= 2) hooks.unshift('能撑到' + route.next.name + '吗？');
    return pick(...hooks);
  }

  const options = [];
  if (route.until <= 2) {
    const gap = Math.max(1, Math.ceil(route.until * 10 - 1e-7)) / 10;
    options.push('差' + gap.toFixed(1) + '秒到' + route.next.name + '！');
  }
  if (score.sleepingOrange) options.push('船翻了，大橘还在睡！');
  if (score.flooded) options.push('进水了！你能稳住吗？');
  if (score.record && !delivered) options.push('新纪录！你能破吗？');
  if (delivered) options.push('多救一只算你赢！', '换你，别翻啊！', '敢比谁救得多吗？');
  else options.push('多接一只算你赢！', '我翻了，你上！', '能撑过我吗？');
  return pick(...options);
}

// Before the finish there is no replay or frozen score.
export function menuTitle(g, index = 0) {
  const pick = (...lines) => lines[index % lines.length];
  if (!g?.started) return pick('船都快翻了，大橘还在睡！', '这一船猫，你稳得住吗？', '快翻了！往哪滑？');
  if (g.clears) return pick('外海全员获救！', '金旗到手！你呢？');
  if (g.sweep && !g.sweep.resolved) return '金旗船来了！';
  if (g.sweep?.won && !g.cats.length) return '最后一只跳上金旗船了！';
  if (!g.cats.length) return g.homeAt == null ? '大橘能跳过去吗？' : '这一船全到家啦！';
  if (g.water > 0) return pick('进水了！往哪滑？', '水快漫上来了！');
  if (g.cats.some(cat => cat.fat && cat.wake > g.time))
    return pick('大橘，醒醒！', '船都快翻了，大橘还在睡！');
  const delivered = g.delivered;
  if (delivered) return pick('已救回 ' + delivered + ' 只！', '救了 ' + delivered + ' 只，你呢？');
  return pick('第 ' + g.count + ' 只，稳得住吗？', g.count + ' 只猫，挤得下吗？');
}

export function shareInfo(score, hasCard = true) {
  if (!score) return { title: menuTitle() };
  const { seed, count, tenths } = score;
  const version = score.family ? 7 : score.chain ? 6 : score.compact ? (score.mixed ? 5 : 4) : 1;
  let query = 'cb=' + version + '&s=' + seed + '&n=' + count + '&t=' + tenths;
  if (score.condition) query += '&w=' + score.condition;
  if (score.short) query += '&h=1';
  if (score.family && Number.isInteger(score.pilot) && score.pilot >= 0 && score.pilot < 7)
    query += '&p=' + score.pilot;
  if (score.rescue) query += '&r=' + score.rescue;
  if (validDuration(score.extra, tenths)) query += '&e=' + score.extra;
  const delivered = skiffDelivered(score);
  if (delivered !== undefined) {
    query += '&d=' + delivered;
    if (validHaul(score, score.hauled)) query += '&b=' + score.hauled;
  }
  const island = encodeIsland(score.isle);
  if (island && query.length + 3 + island.length <= 1024) query += '&i=' + island;
  return { title: shareCopy(score, hasCard).title, query };
}

export function readInvite(q) {
  const isle = decodeIsland(q?.i);
  // An island shared from the menu has no score or handoff to beat.
  if (q?.cb === 'i') return isle ? { visit: true, isle } : null;
  const family = q?.cb === '7';
  const chain = family || q?.cb === '6';
  const mixed = chain || q?.cb === '5';
  const compact = mixed || q?.cb === '4';
  if (!compact && q?.cb !== '1') return null;
  const digits = s => typeof s === 'string' && /^(0|[1-9]\d{0,9})$/.test(s);
  if (![q.s, q.n, q.t].every(digits)) return null;
  const seed = Number(q.s), count = Number(q.n), tenths = Number(q.t);
  const startCount = compact ? (q.h === '1' ? 4 : 2) : 5;
  if (seed > 0xffffffff || count < startCount || count > 9999 || tenths < 1 || tenths > 300000) return null;
  const score = { seed, count, tenths };
  if (isle) score.isle = isle;
  if (compact) score.compact = true;
  if (mixed) score.mixed = true;
  if (chain) score.chain = true;
  if (family) {
    score.family = true;
    if (typeof q.p === 'string' && /^[0-6]$/.test(q.p)) score.pilot = Number(q.p);
  }
  if (typeof q.w === 'string' && /^[123]$/.test(q.w)) score.condition = Number(q.w);
  if (q.h === '1') score.short = true;
  if (typeof q.r === 'string' && /^[A-Za-z0-9_-]{1,960}$/.test(q.r)) score.rescue = q.r;
  // Display only. Untrusted or missing reply metadata never blocks play.
  if (digits(q.e) && validDuration(Number(q.e), tenths)) score.extra = Number(q.e);
  if (digits(q.d)) {
    const delivered = skiffDelivered({ count, short: score.short, compact, delivered: Number(q.d) });
    if (delivered !== undefined) {
      score.delivered = delivered;
      if (digits(q.b) && validHaul(score, Number(q.b))) score.hauled = Number(q.b);
    }
  }
  return score;
}

export function compareScores(a, b) {
  const homeA = inviteDelivered(a), homeB = inviteDelivered(b);
  if (homeA !== undefined && homeB !== undefined && homeA !== homeB) return homeA - homeB;
  return a.count - b.count || a.tenths - b.tenths;
}
