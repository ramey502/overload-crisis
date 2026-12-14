import { shopButton } from './shops.mjs';
import { parcelFreight } from './shapes.mjs';

export function describeLoss(parcel) {
  const value = parcelFreight(parcel);
  return parcel.secured ? { deducted: value, unearned: 0 } : { deducted: 0, unearned: value };
}

export function landingOrderLabel(order) {
  const side = order.side < 0 ? '左' : '右';
  const goal = order.upright ? `竖装 · ${side}侧绿区立稳 +¥${order.prize}` : `落稳在${side}侧绿区 +¥${order.prize}`;
  return order.streak ? `${goal} · 连中 ${order.streak} 次` : goal;
}

export function landingOrderHint(order) {
  return order.nextUpright ? `下一单在${order.side < 0 ? '右' : '左'}侧竖装` : '';
}

export function landingPreviewLabel(side) {
  return side ? `下一单在${side < 0 ? '左' : '右'}侧，先留好支撑` : '';
}

export function checkoutSubtitle({ reason, lost, landingBonus, fitBonus, deliveryRun, driving, roadLost, roadBonus, routeName, brakedBump = -1 }) {
  const bonuses = [fitBonus > 0 ? `${deliveryRun ? '填缝奖' : '拼装奖'} ¥${fitBonus}` : '', landingBonus > 0 ? `落点奖 ¥${landingBonus}` : '']
    .filter(Boolean).join(' · ');
  if (driving && routeName) return [brakedBump >= 0 ? `第${brakedBump + 1}坎刹车` : routeName, roadLost ? `途中掉落 ${roadLost} 件` : '稳稳送达',
    roadBonus > 0 ? `近路奖 ¥${roadBonus}` : '', bonuses].filter(Boolean).join(' · ');
  if (driving && roadLost > 0) return `过坎掉落 ${roadLost} 件${bonuses ? ` · 实收含${bonuses}` : ''}`;
  if (bonuses) return `${reason === 'loss' ? `掉落 ${lost} 件 · ` : ''}实收含${bonuses}`;
  if (driving) return '过坎稳稳送达';
  return reason === 'loss' ? `掉了 ${lost} 件，留下的货照样结算。` : '知道什么时候收工，也是本事。';
}

export function summarizeFreight(game) {
  const summary = { score: game.score, lost: game.lost, deducted: 0, unearned: 0 };
  for (const parcel of game.parcels) {
    if (!parcel.lost) continue;
    const { deducted, unearned } = describeLoss(parcel);
    summary.deducted += deducted;
    summary.unearned += unearned;
  }
  return summary;
}

export function lossDetails({ deducted, unearned }) {
  return [deducted > 0 ? `已扣回 ¥${deducted}` : '', unearned > 0 ? `未赚 ¥${unearned}` : '']
    .filter(Boolean)
    .join(' · ');
}

export function describeCheckout(game, activePointer = null) {
  const { phase, placed, score, deliveryRun, roadProgress, route, canBrake, nextBump, brakedBump, bundles, cargo } = game;
  const sale = shopButton(game);
  if (sale) return { ...sale, disabled: sale.disabled || activePointer !== null };
  const ready = phase === 'ready';
  if (canBrake) return { label: `第${nextBump + 1}坎刹车`, amount: '', disabled: false };
  const action = deliveryRun && !(bundles && !cargo.length) ? '发车' : '收工';
  const label = roadProgress != null ? (route?.bumps ? (brakedBump >= 0 ? '刹车已用' : '过坎中') : '平路行驶中') :
    { settling: '稳一稳…', closing: '清点中', finished: '已收工' }[phase] ?? action;
  const amount = ready && placed > 0 ? `¥${score}` : '';
  return {
    label,
    amount,
    disabled: !ready || placed === 0 || activePointer !== null,
  };
}

export function recordDetail(progress, score, target, deliveryRun = false) {
  return progress.exceeded ? `当前超 ¥${score - target} · 可以${deliveryRun ? '发车' : '收工'}` : progress.detail;
}

export function createRiskPresentation() {
  const seenLosses = new Set();
  let notice = null;
  let remaining = 0;
  let count = 0;
  let deducted = 0;
  let unearned = 0;
  let credited = 0;
  let settled = false;
  function show(kind, lines, duration) {
    notice = { kind, lines };
    remaining = duration;
  }
  function showLosses() {
    const notes = [
      deducted > 0 ? `扣回 ¥${deducted}` : '',
      unearned > 0 ? `未赚 ¥${unearned}` : '',
    ].filter(Boolean);
    const first = [`掉落 ${count} 件`, notes.shift()].filter(Boolean).join(' · ');
    if (credited > 0) notes.push(`落稳 +¥${credited}`);
    show(deducted > 0 ? 'deduction' : 'unearned', [first, notes.join(' · ')].filter(Boolean), 1.8);
  }
  function newRound() {
    notice = null;
    count = 0;
    deducted = 0;
    unearned = 0;
    credited = 0;
    settled = false;
  }
  return {
    get notice() {
      return notice;
    },
    clear() {
      notice = null;
    },
    reset() {
      seenLosses.clear();
      newRound();
    },
    advance(dt) {
      if (notice && (remaining -= dt) <= 0) notice = null;
    },
    observe(event, guided = false) {
      if (event.type === 'drop' || event.type === 'move') newRound();
      if (event.type === 'shipment' && event.shop) {
        newRound();
        show('income', [`${event.shop}收下 ${event.name}`, `实收 ¥${event.amount} · 含奖 ¥${event.prize}`], 1.55);
      } else if (event.type === 'shipment') {
        const title = event.chain > 1 ? `${event.chain} 连单！` : `${event.name} × 3`;
        show('income', [`${title} 已送达 ¥${event.amount}`, `含成单奖 ¥${event.prize}`], 1.6);
      }
      if (event.type === 'wobble' && count === 0 && !settled) show('wobble', ['货物在晃动'], 0.64);
      if (event.type === 'lost') {
        if (seenLosses.has(event.parcel.id)) return false;
        seenLosses.add(event.parcel.id);
        const loss = describeLoss(event.parcel);
        count++;
        deducted += loss.deducted;
        unearned += loss.unearned;
        showLosses();
      }
      if (event.type === 'stable') {
        if (settled) return false;
        settled = true;
        if (notice?.kind === 'wobble') notice = null;
        if (event.earned > 0) {
          credited = event.earned;
          if (count > 0) showLosses();
          else if (!guided) {
            const lead = event.closeCall ? '险险稳住！ ' : event.bridge ? '搭住了！ ' : '';
            const landing = event.landing;
            if (event.fit) {
              const title = { join: '门挡拼成平台', lock: '茶罐卡稳', reel: '线轴卡稳', tuck: '麻袋填进缝里' }[event.fit.kind];
              const extra = landing ? ` · 落点奖 ¥${landing.prize}` : '';
              const prize = event.fit.kind === 'tuck' ? '填缝奖' : '拼装奖';
              show('income', [`${title}！ +¥${event.earned}`, `${prize} ¥${event.fit.prize}${extra}`], 1.7);
            } else if (landing) {
              const title = landing.upright ? '竖装成功' : '落点命中';
              show('income', [`${title}！ +¥${event.earned}`, `含落点奖 ¥${landing.prize} · 连中 ${landing.streak} 次`], 1.45);
            } else if (event.missedLanding) {
              const detail = event.missedLanding === 'orientation' ? '货物没立住' : '偏出绿区';
              show('income', [`落稳 +¥${event.earned}`, `${detail} · 本单无奖金`], 1.45);
            } else show('income', [`${lead}+¥${event.earned}`], 1.08);
          }
        }
      }
      if (event.type === 'finished') notice = null;
      return true;
    },
  };
}
