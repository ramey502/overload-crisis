import { freight } from './loading-freight.mjs';
import { parcelFreight } from './shapes.mjs';

// Both customers accept the same shelf. The player controls when to sell.
export const SHOPS = {
  market: {
    id: 'market',
    name: '百货铺',
    unit: '种',
    minimum: 3,
    target: 9,
    sizes: [18, 52, 94, 148],
    rule: '3 种起收，每种拿一件',
    example: ['square', 'pot', 'hex'],
    goals: ['交给百货铺 9 件', '一次交 4 种', '12 件全交给百货铺'],
  },
  bulk: {
    id: 'bulk',
    name: '批发站',
    unit: '对',
    minimum: 2,
    target: 8,
    sizes: [34, 132, 210, 286, 362],
    rule: '2 对起收，同款两件算一对',
    example: ['square', 'square', 'pot', 'pot'],
    goals: ['交给批发站 8 件', '一次交 3 对', '12 件全交给批发站'],
  },
};

export function shopOffers(seed, vehicle) {
  let state = seed >>> 0;
  function mix(items) {
    for (let i = items.length - 1; i > 0; i--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((state / 4294967296) * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  const extra = {
    trolley: ['pot', 'hex'],
    flatbed: ['stool', 'basket'],
    tricycle: ['spool', 'hex'],
    shortbed: ['ballast', 'toolbox'],
  };
  const pool = ['square', 'small', 'flat', 'long', ...(extra[vehicle] ?? extra.trolley)];
  const result = [];
  // Across four turns, pick A,B,A,B for pairs or A,B,C,D for variety.
  // Shuffle the turns and sides independently, including the opening.
  for (let wave = 0; wave < 3; wave++) {
    const [a, b, c, d] = mix([...pool]);
    for (const pair of mix([
      [a, d],
      [b, c],
      [a, c],
      [b, d],
    ]))
      result.push(mix(pair).map(freight));
  }
  return result;
}

export function shopPrize(shop, units) {
  return shop.sizes[units - shop.minimum] ?? 0;
}

export function quoteShop(game) {
  const b = game.bundles;
  if (!b?.shop || game.phase !== 'ready') return null;
  const shop = b.shop;
  const byShape = new Map();
  // Select the most recently loaded copy first. Other copies stay aboard.
  for (const item of game.cargo) {
    if (!item.secured) continue;
    if (!byShape.has(item.shape)) byShape.set(item.shape, []);
    byShape.get(item.shape).unshift(item);
  }
  const group = [];
  for (const copies of byShape.values()) {
    if (shop.id === 'market') group.push(copies[0]);
    else group.push(...copies.slice(0, copies.length - (copies.length % 2)));
  }
  const units = group.length / (shop.id === 'market' ? 1 : 2);
  const ready = units >= shop.minimum;
  const sweep = ready && b.sent + group.length === 12;
  const prize = shopPrize(shop, units) + (sweep ? 48 : 0);
  return { shop, group, units, ready, sweep, prize, byShape };
}

export function sellToShop(game) {
  const quote = quoteShop(game);
  if (!quote?.ready) return null;
  const { shop, group, units, prize, sweep } = quote;
  const b = game.bundles;
  const amount = group.reduce((sum, item) => sum + parcelFreight(item), prize);
  b.bonus += prize;
  b.banked += amount;
  b.shipments.push({
    shape: group[0].shape,
    contents: group.map((item) => item.shape),
    amount,
    units,
    pieces: group.length,
  });
  return { group, amount, prize, shop: shop.name, name: units + ' ' + shop.unit, sweep };
}

export function shopTrait(game, shape) {
  const { shop } = game.bundles;
  const copies = game.cargo.filter((p) => p.secured && p.shape === shape).length;
  if (shop.id === 'market') return copies ? '已有 ' + copies + ' 件' : '新款 +1种';
  return copies % 2 ? '凑成一对' : '再找同款';
}

export function shopHint(game, selection) {
  const b = game.bundles;
  const { shop, units, ready, group, sweep } = quoteShop(game);
  const left = 12 - game.placed;
  const next = game.nextOffers.map((s) => s.name).join(' / ');
  const progress =
    shop.name + ' · 已交 ' + b.sent + ' 件' + (b.sent >= shop.target ? ' · 达标' : '');
  if (selection?.cargo) return ['挪动已装的货', '移走支撑后，上面的货会下落'];
  if (!left && !ready)
    return [
      b.sent === 12 ? '整车清空！另奖 ¥48' : progress,
      game.cargo.length ? '发车送走余货，余货不算店铺订单' : '点收工查看本车成绩',
    ];
  let line = shop.name + ' · 凑齐 ' + shop.minimum + ' ' + shop.unit + '可交 · 余 ' + left + ' 手';
  const higher = shopPrize(shop, units + 1);
  if (ready)
    line = sweep
      ? '全交给' + shop.name + ' · 另奖 ¥48'
      : left && higher && game.cargo.length + left >= group.length + (shop.id === 'market' ? 1 : 2)
        ? '现在可交 ' +
          units +
          ' ' +
          shop.unit +
          ' · 攒到 ' +
          (units + 1) +
          ' ' +
          shop.unit +
          ' 奖 ¥' +
          higher
        : '现在可交 ' + group.length + ' 件 · 余 ' + left + ' 手';
  const tip = selection && !selection.dragging ? '再点放下' : !game.placed ? '点两次放下' : '下批';
  return [
    line,
    next
      ? tip + (tip === '下批' ? ' ' : ' · 下批 ') + next
      : sweep
        ? '点下方红键，整车交货'
        : ready
          ? '点下方红键交货，余货会落下'
          : left
            ? '最后一手，选好后别忘了交货'
            : '交货后再收工',
  ];
}

export function shopReceipt(game) {
  const b = game.bundles;
  const { shop, sent, firstStop } = b;
  const completed = sent >= shop.target;
  const best = Math.max(0, ...b.shipments.map((s) => s.units));
  const title = shop.name + (sent === 12 ? '全清！' : completed ? '达标！' : '收工');
  const text = best ? '单次最多 ' + best + ' ' + shop.unit + ' · 总奖金 ¥' + b.bonus : shop.rule;
  const rest = game.delivered - sent;
  const subtitle =
    sent === 12
      ? '12 件全部交货，含全清奖 ¥48'
      : [
          `店铺收下 ${sent} 件`,
          rest ? `余货送达 ${rest} 件` : '',
          !completed ? `还差 ${shop.target - sent} 件达标` : '已达标',
        ]
          .filter(Boolean)
          .join(' · ');
  if (firstStop) {
    const both = firstStop.sent + sent === 24;
    const total = both ? '两车 ¥' + (firstStop.score + game.score) : '共交 ' + (firstStop.sent + sent) + '/24 件';
    return {
      title: both ? '双店全清！' : title,
      text,
      completed,
      subtitle: `${firstStop.name} ${firstStop.sent} 件 · ${shop.name} ${sent} 件 · ${total}`,
    };
  }
  const other = nextShop(game);
  if (other) {
    const rule = other.id === 'market' ? '收不同款' : '收对子';
    return {
      title, text, completed,
      subtitle: `已交 ${sent} 件 · 同批货换店，${other.name}${rule}`,
      swapLabel: '换到' + other.name,
    };
  }
  return { title, text, completed, subtitle };
}

export function nextShop(game) {
  const b = game.bundles;
  if (!b?.shop || b.firstStop || game.placed < 3) return null;
  return b.shop.id === 'bulk' ? SHOPS.market : SHOPS.bulk;
}

export function canPickShop(game) {
  return !!game.bundles && (game.placed >= 3 || !!game.bundles.shop);
}

export function shopButton(game) {
  const q = quoteShop(game);
  if (!q) return null;
  if (q.ready)
    return { label: '交 ' + q.units + ' ' + q.shop.unit, amount: '+¥' + q.prize, disabled: false };
  if (!game.offers.length) return null;
  return {
    label: '再凑 ' + (q.shop.minimum - q.units) + ' ' + q.shop.unit + ' 可交货',
    amount: '',
    disabled: true,
  };
}

export function shopSwap(game, start) {
  const shop = game.bundles?.shop;
  if (!shop) return null;
  const other = shop.id === 'bulk' ? SHOPS.market : SHOPS.bulk;
  const firstStop = { name: shop.name, sent: game.bundles.sent, score: game.score };
  return {
    name: other.name,
    run: () => start(game.seed, { vehicle: game.vehicle.id, bundleRun: true, shop: other.id, firstStop }),
  };
}
export function canCloseShop(game) {
  return !!(game.bundles?.shop && game.placed && game.phase === 'ready' && game.offers.length);
}

export function shopProgress(b) {
  return b.sent >= b.shop.target ? `${b.sent} 件 · 达标` : `${b.sent}/${b.shop.target} 件`;
}
