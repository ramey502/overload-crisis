import { SHOPS, shopHint, shopTrait, shopReceipt } from './shops.mjs';
import { freight } from './loading-freight.mjs';
import { parcelFreight, parcelPose } from './shapes.mjs';

export const LOADS = 12;
export const BUNDLE_SIZE = 3;
export const BUNDLE_GOAL = 3;
const SHIPMENT_BONUS = 18;
const CHAIN_STEP = 24;
const FULL_BONUS = 48;
const MAX_ORDERS = LOADS / BUNDLE_SIZE;
const vehicleFreight = {
  trolley: ['hex', 'pot', 'stool', 'tall'],
  flatbed: ['stool', 'basket', 'pot', 'long'],
  tricycle: ['spool', 'pot', 'basket', 'hex'],
  shortbed: ['toolbox', 'ballast', 'heavy', 'basket'],
};

// Each row offers two alternatives. One complete, interleaved set of four
// shipments is built into each manifest. Reading the forecast consumes no draws.
export function bundleOffers(seed, vehicle) {
  let state = seed >>> 0;
  function pick(n) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * n);
  }
  const special = vehicleFreight[vehicle] ?? vehicleFreight.trolley;
  const basics = ['square', 'flat', 'small', 'long'];
  const first = basics.splice(pick(3), 1)[0];
  const second = basics.splice(pick(basics.length), 1)[0];
  const third = basics.splice(pick(basics.length), 1)[0];
  const extras = special.filter((id) => ![first, second, third].includes(id));
  const fourth = extras[pick(extras.length)];
  const pool = [...new Set([first, second, third, fourth, ...basics, ...special])];
  const patterns = [
    [0, 0, 0, 1, 2, 1, 2, 1, 2, 3, 3, 3],
    [0, 0, 0, 1, 2, 3, 1, 3, 1, 2, 2, 3],
    [0, 0, 0, 1, 1, 2, 2, 3, 2, 1, 3, 3],
  ];
  // Unlocked vehicles have enough room to carry two or three unfinished orders.
  // Break up the opening triple so the player can bank the restock for a chain.
  const advanced = vehicle === 'tricycle' || vehicle === 'shortbed';
  const routes = advanced
    ? [
        [0, 0, 1, 2, 0, 2, 1, 1, 3, 3, 2, 3],
        [0, 0, 1, 1, 3, 0, 1, 2, 3, 2, 3, 2],
        [0, 0, 1, 2, 1, 0, 3, 2, 3, 1, 2, 3],
        [0, 0, 1, 3, 1, 3, 0, 1, 3, 2, 2, 2],
      ]
    : patterns;
  const pattern = routes[pick(routes.length)];
  return pattern.map((index, i) => {
    const a = pool[index];
    const alternatives = pool.filter((id) => id !== a);
    const b =
      i === 0
        ? second
        : i === 1
          ? third
          : i === 2
            ? fourth
            : alternatives[pick(Math.min(5, alternatives.length))];
    return (pick(2) ? [a, b] : [b, a]).map(freight);
  });
}

export function createBundles(shopId, firstStop = null) {
  return {
    shop: Object.hasOwn(SHOPS, shopId) ? SHOPS[shopId] : null,
    firstStop,
    get sent() {
      return this.shipments.reduce((sum, shipment) => sum + (shipment.pieces ?? BUNDLE_SIZE), 0);
    },
    shipments: [],
    get count() {
      return this.shipments.length;
    },
    restocked: false,
    get nextPrize() {
      return this.count === MAX_ORDERS - 1 ? SHIPMENT_BONUS + FULL_BONUS : SHIPMENT_BONUS;
    },
    banked: 0,
    bonus: 0,
    lastTurn: -2,
    bestChain: 0,
    chain: 0,
    dispatch(game, latest) {
      if (this.shop || !latest || latest.lost || latest.shipped || game.placed === this.lastTurn)
        return null;
      const group = game.cargo.filter(
        (p) => (p === latest || p.secured) && p.shape.id === latest.shape.id,
      );
      if (group.length !== BUNDLE_SIZE) return null;
      this.chain = this.lastTurn + 1 === game.placed ? this.chain + 1 : 1;
      this.bestChain = Math.max(this.bestChain, this.chain);
      this.lastTurn = game.placed;
      const prize = this.nextPrize + CHAIN_STEP * (this.chain - 1);
      const amount = group.reduce((sum, p) => sum + parcelFreight(p), prize);
      this.bonus += prize;
      this.banked += amount;
      this.shipments.push({ shape: latest.shape, amount });
      return { group, amount, prize, chain: this.chain, name: latest.shape.name };
    },
  };
}

export function restockChoices(game) {
  if (
    !game.bundles ||
    game.bundles.shop ||
    game.bundles.restocked ||
    game.phase !== 'ready' ||
    !game.offers.length
  )
    return [];
  const counts = new Map();
  for (const { secured, shape } of game.cargo) {
    if (secured && !game.offers.includes(shape)) counts.set(shape, (counts.get(shape) ?? 0) + 1);
  }
  return [...counts.keys()].filter((shape) => counts.get(shape) === BUNDLE_SIZE - 1);
}

export function nextPrize(game) {
  const b = game.bundles;
  return b.nextPrize + (b.lastTurn === game.placed ? CHAIN_STEP * b.chain : 0);
}

export function bundleTrait(game, shape) {
  if (game.bundles.shop) return shopTrait(game, shape);
  const count = game.cargo.filter((p) => p.shape.id === shape.id && p.secured).length;
  if (count === 2) return game.bundles.lastTurn === game.placed ? '连单发货' : '凑齐发货';
  return '车上 ' + count + '/3';
}

export function bundleHint(game, selection) {
  if (game.bundles.shop) return shopHint(game, selection);
  const b = game.bundles;
  const left = LOADS - game.placed;
  const next = game.nextOffers.map((s) => s.name).join(' / ');
  if (b.count === MAX_ORDERS)
    return ['四单全清！满单多赚 ¥' + FULL_BONUS, '12 件全部送达 · 点收工结算'];
  if (!left)
    return [
      '这批已装完 · ' + b.count + ' 单已送达',
      game.cargo.length ? '选路送走余货' : '点收工查看本车成绩',
    ];
  if (selection?.cargo) return ['挪动已装的货', '移走支撑后，上面的货会下落'];
  const hit = game.offers.find((s) => game.cargo.filter((p) => p.shape.id === s.id).length === 2);
  let title = '同款 3 件发货 · 目标 3 单 · 余 ' + left + ' 手';
  if (b.count)
    title =
      b.count >= BUNDLE_GOAL
        ? (game.lost ? '已达标 · 保住余货' : '冲四单 · 额外奖 ¥' + FULL_BONUS) +
          ' · 余 ' +
          left +
          ' 手'
        : '已发 ' + b.count + ' / 3 单 · 余 ' + left + ' 手';
  const canRestock = restockChoices(game).length > 0;
  if ((hit || canRestock) && b.lastTurn === game.placed)
    title = '这手' + (hit ? '再发一单' : '可补单') + '，连单多赚 ¥' + CHAIN_STEP * b.chain;
  else if (hit) title = hit.name + '凑齐就发货 · 奖 ¥' + nextPrize(game);
  if (!hit && canRestock && left === 1 && !selection)
    return ['最后一手 · 右上角可直接补单', '发货奖 ¥' + nextPrize(game) + ' · 或选一件货上车'];
  if (!hit && canRestock && left > 1 && b.lastTurn !== game.placed && !selection)
    title = '可补一单 · 每车限一次 · 余 ' + left + ' 手';
  if (selection && !selection.dragging) {
    if (game.cargo.filter((p) => p.shape === selection.shape).length === 2)
      return [title, next ? '再点发货 · 下批 ' + next : '再点一次发货，留意上方的支撑'];
    return [title, next ? '再点放下 · 下批 ' + next : '再点一次放下，或拖到想放的位置'];
  }
  if (!game.placed) return [title, '连点同一件放下 · 下批 ' + next];
  return [title, next ? '下批可选 ' + next : '最后一件，落稳后发车'];
}

export function previewDrop(game, selected) {
  if (!game.bundles || !selected || selected.cargo || selected.dragging) return;
  const p = suggestedDrop(game, selected.shape, selected.angle);
  if (p) {
    selected.x = p.x;
    selected.y = p.y - 12;
  }
}

export function confirmDrop(game, selected) {
  if (!game.bundles || !selected || selected.cargo || game.phase !== 'ready') return false;
  const { shape, x, angle } = selected;
  return game.drop(shape.id, x, game.placement(shape, x, Infinity, angle).y, angle);
}

export function bundleReceipt(game) {
  const b = game.bundles;
  if (!b) return null;
  if (b.shop) return shopReceipt(game);
  const extra =
    b.bestChain > 1
      ? b.bestChain + ' 连单 · 奖 ¥' + b.bonus
      : b.count
        ? '成单奖 ¥' + b.bonus
        : '凑齐同款 3 件可先发货';
  const summary = '拼单 ' + b.count + ' / ' + BUNDLE_GOAL;
  const title =
    b.count === MAX_ORDERS ? '四单全清！' : b.count >= BUNDLE_GOAL ? '三单达标！' : null;
  const subtitle = b.count === MAX_ORDERS ? '12 件全部送达，含满单奖 ¥' + FULL_BONUS : null;
  return {
    completed: b.count >= BUNDLE_GOAL,
    title,
    subtitle,
    text: title ? extra : summary + ' · ' + extra,
  };
}

// The chosen shelf item previews a low, balanced landing. Manual dragging
// keeps its own position and rotation; this helper only handles tap placement.
export function suggestedDrop(game, shape, angle) {
  const deck = game.deck.bounds;
  const cargo = game.cargo;
  const mass = cargo.reduce((sum, p) => sum + p.shape.mass, 0);
  const moment = cargo.reduce((sum, p) => sum + (parcelPose(p).x - 180) * p.shape.mass, 0);
  const xs = new Set([180, ...cargo.map((p) => parcelPose(p).x)]);
  for (let x = deck.min.x + 10; x <= deck.max.x - 10; x += 8) xs.add(x);
  let best = null,
    lowestCost = Infinity;
  for (const x of xs) {
    const p = game.placement(shape, x, Infinity, angle);
    if (!p.supported) continue;
    const offset = Math.abs(moment + (p.x - 180) * shape.mass) / (mass + shape.mass);
    const overhang = Math.max(0, deck.min.x - p.x + p.width / 2, p.x + p.width / 2 - deck.max.x);
    const touch = Math.abs(p.guide.x - p.x);
    const offCenter = Math.max(0, touch - p.width * 0.2);
    const cost = offset * 0.8 + overhang * 2 + offCenter * 2.8 - p.landingY;
    if (cost < lowestCost) {
      best = p;
      lowestCost = cost;
    }
  }
  return best;
}
