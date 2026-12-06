import { createGame } from './physics.mjs';
import { freightTier } from './shapes.mjs';
import { dailyFreight, dailyFreightCeiling } from './loading-freight.mjs';
import { DELIVERY_ROUTES } from './delivery-routes.mjs';

export const CHALLENGE_VERSION = 1;
export const SEQUENCE_VERSION = 1;
export const DAILY_SEQUENCE_VERSION = 2;
export const DAILY_RECORD_VERSION = 4;
export const ROUNDS = 6;
export const CHALLENGE_VEHICLE = 'trolley';
export const EXPIRED_INVITATION = {
  page: 'invalid',
  message: '这张好友挑战单已失效，请好友重新发一张。',
};
const DAY = 86_400_000;
const CHINA_OFFSET = 8 * 3_600_000;
const FRIEND_EPOCH = Date.UTC(2020, 0, 1) / DAY;
const SEEDS_PER_DAY = 65_536;
const FRIEND_VALID_DAYS = 7;
const starterValues = freightTier(1).pool.map(({ value }) => value);
const minFreight = Math.min(...starterValues);
const maxFreight = Math.max(...starterValues);
export function currentFriendSeed(seed, now = Date.now()) {
  const age = dayIndex(now) - FRIEND_EPOCH - Math.floor(seed / SEEDS_PER_DAY);
  return age >= 0 && age < FRIEND_VALID_DAYS;
}

const dayIndex = (now) => Math.floor((now + CHINA_OFFSET) / DAY);
const dateFromDay = (day) => new Date(day * DAY).toISOString().slice(0, 10);

export function chinaDate(now = Date.now(), daysAgo = 0) {
  return dateFromDay(dayIndex(now) - daysAgo);
}

export function dailyOrder(now = Date.now()) {
  const date = chinaDate(now);
  let seed = 2166136261;
  for (const char of `one-more-daily:${CHALLENGE_VERSION}:${DAILY_SEQUENCE_VERSION}:${date}`)
    seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return { mode: 'daily', date, seed: seed >>> 0 };
}

export function friendOrder(now = Date.now(), random = Math.random()) {
  return {
    mode: 'friend',
    seed:
      ((dayIndex(now) - FRIEND_EPOCH) * SEEDS_PER_DAY + Math.floor(random * SEEDS_PER_DAY)) >>> 0,
  };
}

const INVITE_FIELDS = [
  'challengeMode',
  'challengeVersion',
  'seed',
  'vehicleId',
  'sequenceVersion',
  'inviterScore',
  'inviterDeliveredCount',
  'inviterDropCount',
];
export function challengeQuery(order, result) {
  if (order.mode === 'daily') return `challengeMode=daily&challengeVersion=${CHALLENGE_VERSION}`;
  const values = [
    'friend',
    CHALLENGE_VERSION,
    order.seed,
    CHALLENGE_VEHICLE,
    SEQUENCE_VERSION,
    result.score,
    result.delivered,
    result.lost,
  ];
  return INVITE_FIELDS.map((key, index) => `${key}=${values[index]}`).join('&');
}

export function validHaul(result, sequence = SEQUENCE_VERSION) {
  const unitCeiling = sequence > SEQUENCE_VERSION ? dailyFreightCeiling : maxFreight;
  const baseCeiling = (result?.delivered ?? 0) * unitCeiling;
  const ceiling = sequence > SEQUENCE_VERSION
    ? baseCeiling + Math.floor(baseCeiling * DELIVERY_ROUTES.shortcut.premium) : baseCeiling;
  return (
    result &&
    Number.isInteger(result.delivered) &&
    result.delivered >= 0 &&
    Number.isInteger(result.lost) &&
    result.lost >= 0 &&
    result.delivered + result.lost >= 1 &&
    result.delivered + result.lost <= ROUNDS &&
    Number.isInteger(result.score) &&
    result.score >= result.delivered * minFreight &&
    result.score <= ceiling
  );
}

export function settledHaul({ score, delivered, lost }) {
  const attempted = delivered + lost;
  return { score, delivered, lost, attempted, early: attempted < ROUNDS && lost < 3 };
}

export function readChallengeEntry(query, now = Date.now()) {
  const get =
    typeof query?.getAll === 'function'
      ? (key) => (query.getAll(key).length === 1 ? query.get(key) : undefined)
      : (key) => (Object.prototype.hasOwnProperty.call(query ?? {}, key) ? query[key] : undefined);
  const mode =
    typeof query?.has === 'function' && query.has('challengeMode')
      ? (get('challengeMode') ?? '')
      : get('challengeMode');
  if (mode === undefined) return null;
  const invalid = { page: 'invalid', message: '这张挑战单无法打开，可以返回搬运站。' };
  const unsupported = { page: 'invalid', message: '挑战规则版本已变化，请好友重新分享。' };
  if (mode !== 'daily' && mode !== 'friend') return invalid;
  if (get('challengeVersion') !== String(CHALLENGE_VERSION))
    return get('challengeVersion') === undefined ? invalid : unsupported;
  if (mode === 'daily') return { page: 'home' };
  if (INVITE_FIELDS.some((key) => typeof get(key) !== 'string')) return invalid;
  if (get('sequenceVersion') !== String(SEQUENCE_VERSION)) return unsupported;
  if (get('vehicleId') !== CHALLENGE_VEHICLE) return invalid;
  const number = (key) => (/^(0|[1-9]\d{0,9})$/.test(get(key)) ? Number(get(key)) : NaN);
  const seed = number('seed');
  const result = {
    score: number('inviterScore'),
    delivered: number('inviterDeliveredCount'),
    lost: number('inviterDropCount'),
  };
  if (!Number.isInteger(seed) || seed > 0xffffffff || !validHaul(result)) return invalid;
  if (!currentFriendSeed(seed, now)) return EXPIRED_INVITATION;
  return { page: 'invite', order: { mode, seed, opponent: settledHaul(result) } };
}

export function startHaul(Matter, order) {
  const daily = order.mode === 'daily';
  const config = {
    title: daily ? '今日搬运单' : '好友同货挑战',
    objective: daily ? order.date : '同车 · 同序列',
    count: ROUNDS,
  };
  const game = createGame(Matter, order.seed, {
    vehicle: CHALLENGE_VEHICLE, roundLimit: ROUNDS, deliveryRun: daily,
    skillOffers: daily ? dailyFreight(order.seed) : undefined,
  });
  game.loadBalance = daily;
  let result = null;
  return {
    config,
    game,
    order,
    get progress() {
      return game.placed;
    },
    release({ shape, x, y, angle }) {
      return game.drop(shape.id, x, y, angle);
    },
    autoCheckout() {
      if (!daily && game.placed === ROUNDS) game.checkout();
    },
    finish() {
      if (result || game.phase !== 'finished') return null;
      result = settledHaul({ score: game.score, delivered: game.cargo.length, lost: game.lost });
      if (game.route) result.routeName = game.route.name;
      if (game.brakedBump >= 0) result.brakedBump = game.brakedBump;
      return result;
    },
  };
}

export function friendStanding(player, opponent) {
  if (!opponent) return '好友挑战单';
  return player.score === opponent.score
    ? '平手'
    : player.score > opponent.score
      ? '你赢了'
      : '好友领先';
}
