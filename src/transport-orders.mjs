import { SHOPS, shopOffers } from './shops.mjs';
import { freight } from './loading-freight.mjs';
import { createGame, DECK_Y } from './physics.mjs';
import { partsOf } from './shapes.mjs';
import { bundleOffers, LOADS } from './bundles.mjs';

export const ORDER_RECORD_KEY = 'one-more-transport-orders-v1';
export const HEIGHT_LIMIT = DECK_Y - 110;
const mix = new Set(['stool', 'pot', 'basket', 'fridge', 'gramophone']);

const commands = [
  {
    id: 'wide',
    title: '横向铺装',
    detail: '两件货直接落在车板上，左右分开',
    goal: '两件货分开落在车板',
    count: 2,
  },
  {
    id: 'mixed',
    title: '异形混装',
    detail: '送达两种不同的异形货物',
    goal: '送达两种异形货物',
    count: 2,
  },
  { id: 'valuable', title: '高价值订单', count: 1 },
  {
    id: 'low',
    title: '限高运输',
    detail: '送达三件，车上货物全在标线下',
    goal: '送达三件 · 不超过标线',
    count: 3,
  },
];

export function transportOrders(vehicleId) {
  const target = vehicleId === 'shortbed' ? 'gramophone' : 'fridge';
  return commands.map((order) =>
    order.id === 'valuable'
      ? {
          ...order,
          target,
          detail: `送达${freight(target).name}并收工`,
          goal: `指定送达 · ${freight(target).name}`,
        }
      : order,
  );
}

export function createLoadingGame(Matter, seed, options, orderId = null) {
  const order = transportOrders(options.vehicle).find(({ id }) => id === orderId) ?? null;
  const pairs = {
    wide: [
      ['square', 'flat'],
      ['square', 'flat'],
    ],
    mixed: [
      ['square', 'flat'],
      ['stool', 'small'],
      ['basket', 'flat'],
      ['pot', 'small'],
    ],
    valuable: [
      ['square', 'flat'],
      [order?.target, 'small'],
    ],
    low: [
      ['flat', 'square'],
      ['flat', 'small'],
      ['flat', 'long'],
    ],
  }[order?.id];
  const supplyVersion = order ? 1 : options.supplyVersion ?? 4;
  const bundleRun = options.bundleRun && supplyVersion === 4;
  const offerSet = Object.hasOwn(SHOPS, options.shop) ? shopOffers : bundleOffers;
  const orderOffers = bundleRun ? offerSet(seed, options.vehicle) : pairs?.map((pair) => pair.map(freight));
  const game = createGame(Matter, seed, {
    ...options, expandedFreight: true, orderOffers, supplyVersion,
    bundleRun, roundLimit: bundleRun ? LOADS : options.roundLimit,
    landingOrders: !order && (supplyVersion === 2 || supplyVersion === 3),
    geometryFreight: !order && supplyVersion === 3,
    deliveryRun: !order && supplyVersion === 4,
  });
  game.supplyVersion = supplyVersion;
  game.transportOrder = order;
  game.loadBalance = true;
  return game;
}

function deckSeparation(game, cargo, Query) {
  const contactCenters = [];
  for (const parcel of cargo) {
    let left = Infinity,
      right = -Infinity;
    for (const collision of Query.collides(game.deck, partsOf(parcel.body))) {
      if (Math.abs(collision.normal.y) < 0.7) continue;
      for (const point of collision.supports.slice(0, collision.supportCount)) {
        left = Math.min(left, point.x);
        right = Math.max(right, point.x);
      }
    }
    if (left <= right && parcel.body.position.y < DECK_Y) contactCenters.push((left + right) / 2);
  }
  if (!contactCenters.length) return 0;
  return contactCenters.length >= 2 &&
    Math.max(...contactCenters) - Math.min(...contactCenters) >=
      Math.max(42, game.vehicle.deckWidth * 0.26)
    ? 2
    : 1;
}

export function transportProgress(game, Matter) {
  const order = game.transportOrder;
  if (!order) return null;
  const cargo = game.cargo.filter(({ secured }) => secured);
  let count = 0;
  let withinHeight = true;
  if (order.id === 'wide') count = deckSeparation(game, cargo, Matter.Query);
  if (order.id === 'mixed')
    count = new Set(cargo.map(({ shape }) => shape.id).filter((id) => mix.has(id))).size;
  if (order.id === 'valuable') count = Number(cargo.some(({ shape }) => shape.id === order.target));
  if (order.id === 'low') {
    count = cargo.length;
    // A little numerical tolerance keeps a physically touching box from flickering at the line.
    withinHeight = cargo.every(({ body }) => body.bounds.min.y >= HEIGHT_LIMIT - 0.25);
  }
  return {
    order,
    count: Math.min(count, order.count),
    completed: count >= order.count && withinHeight,
    detail: withinHeight ? order.goal : '超出限高标线',
  };
}

export function createOrderRecords({ read, write }) {
  let counts = {};
  try {
    const value = read();
    if (value?.version === 1)
      counts = Object.fromEntries(
        commands.flatMap(({ id }) =>
          Number.isSafeInteger(value.counts?.[id]) && value.counts[id] > 0
            ? [[id, value.counts[id]]]
            : [],
        ),
      );
  } catch {}
  return {
    get: (id) => counts[id] ?? 0,
    complete(id) {
      counts[id] = Math.min((counts[id] ?? 0) + 1, Number.MAX_SAFE_INTEGER);
      try {
        write({ version: 1, counts: { ...counts } });
        return true;
      } catch {
        return false;
      }
    },
  };
}

export function orderReceipt(progress, records) {
  if (!progress) return null;
  const { order, completed } = progress;
  const saved = !completed || records.complete(order.id);
  return {
    completed,
    text: `${order.title} · ${completed ? '订单完成 ✓' : '订单未完成'}${saved ? '' : ' · 徽章暂未保存'}`,
  };
}
