import { drawParcel, drawVehicle, vehiclePreview } from './art.mjs';
import { DECK_Y, SHAPES } from './physics.mjs';
import { VEHICLES } from './routes.mjs';
import { SKILLS } from './skill-challenges.mjs';
import { chinaDate, friendStanding, ROUNDS } from './hauling-challenges.mjs';

export const ORDER_RULES = `经典推车 · ${ROUNDS} 轮二选一`;
export const scoreText = (score) => `¥${score}`;
export const cargoText = (haul) => `送达 ${haul.delivered} 件 · 掉落 ${haul.lost} 件`;
export const finishText = (haul) =>
  haul.early ? '提前收工' : haul.lost >= 3 ? '掉落终局' : '完成六轮';

export function centerCards(records, invitation, skills) {
  const today = records.today();
  const last = records.friendHistory()[0]?.result;
  return [
    {
      id: 'daily',
      title: '每日搬运单',
      subtitle: `${chinaDate()} · 每日固定序列`,
      detail: today
        ? `最佳 ${scoreText(today.best.score)} · 已挑战 ${today.count} 次`
        : '今日最佳 — · 已挑战 0 次',
      action: '开始今日挑战',
    },
    {
      id: 'friend',
      title: '好友同货挑战',
      subtitle: '同一辆车 · 同一组货',
      detail: last
        ? `最近实收 ${scoreText(last.score)} · ${cargoText(last)}`
        : '各自装车 · 按实收比较',
      action: invitation?.page === 'invite' ? '查看好友邀请' : '发起好友挑战',
    },
    {
      id: 'training',
      title: '技巧训练场',
      subtitle: SKILLS.map(({ id, title }) => `${title}${skills.get(id) ? ' ✓' : ''}`).join(' · '),
      detail: '',
      action: '选择技巧挑战',
    },
  ];
}

export function receiptCopy(order, result) {
  if (order.mode === 'daily')
    return {
      title: '今日搬运成绩',
      headline: `实收 ${scoreText(result.score)}`,
      subtitle: [result.routeName, result.brakedBump >= 0 ? `刹第${result.brakedBump + 1}坎` : '',
        result.newBest ? '刷新今日纪录' : finishText(result)].filter(Boolean).join(' · '),
      details: [
        ['今日最佳', scoreText(result.best.score)],
        ['送达 / 尝试', `${result.delivered} / ${result.attempted} 件`],
        ['掉落', `${result.lost} 件`],
        ['挑战日期', order.date],
      ],
      share: '分享今日成绩',
    };
  return {
    title: '好友同货成绩',
    headline: friendStanding(result, order.opponent),
    subtitle: '经典推车 · 相同规则与货物序列',
    details: [
      ['我的实收', scoreText(result.score)],
      ['我的装载', `${cargoText(result)} · ${finishText(result)}`],
      ...(order.opponent
        ? [
            ['好友实收', scoreText(order.opponent.score)],
            ['好友装载', `${cargoText(order.opponent)} · ${finishText(order.opponent)}`],
          ]
        : [['下一步', '把这张挑战单发给好友']]),
    ],
    share: order.opponent ? '分享我的成绩' : '邀请好友同货挑战',
  };
}

export function shareCopy(order, result) {
  return order.mode === 'daily'
    ? {
        title: '今日搬运成绩',
        amount: `今日实收 ${scoreText(result.score)} · 今日最佳 ${scoreText(result.best.score)}`,
        details: cargoText(result),
        prompt: `${order.date} · 来挑战今天这组货`,
      }
    : {
        title: '敢不敢用同一车再装一遍？',
        amount: `发起者实收 ${scoreText(result.score)}`,
        details: cargoText(result),
        prompt: '经典推车 · 相同货物序列 · 接受挑战',
      };
}

const trolley = VEHICLES[0];
const parcel = (id) => SHAPES.find((shape) => shape.id === id);

export function drawChallengeCarts(ctx, { x, y, width, height }, twin = false) {
  const span = width / (twin ? 2 : 1);
  const preview = vehiclePreview(trolley);
  const scale = Math.min((span - 8) / preview.width, height / 154);
  ctx.save();
  for (let index = 0; index < (twin ? 2 : 1); index++) {
    ctx.save();
    ctx.translate(x + span * (index + 0.5), y + height * 0.68);
    ctx.scale(scale, scale);
    ctx.translate(-preview.center, -DECK_Y);
    drawVehicle(ctx, trolley);
    drawParcel(ctx, parcel('square'), 157, DECK_Y - 27, 0);
    drawParcel(ctx, parcel('flat'), 209, DECK_Y - 15, 0);
    drawParcel(ctx, parcel('long'), 160, DECK_Y - 66, 0);
    ctx.restore();
  }
  ctx.restore();
}

export function drawChallengeShareCard(canvas, order, result) {
  canvas.width = 500;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  const { title, amount, details, prompt } = shareCopy(order, result);
  ctx.fillStyle = '#583024';
  ctx.fillRect(0, 0, 500, 400);
  ctx.fillStyle = '#ffedc4';
  ctx.fillRect(10, 10, 480, 380);
  ctx.strokeStyle = '#d69a43';
  ctx.lineWidth = 3;
  ctx.strokeRect(19, 19, 462, 362);
  ctx.fillStyle = '#e9bd68';
  ctx.fillRect(20, 309, 460, 71);
  ctx.textAlign = 'center';
  function write(value, y, size, color) {
    ctx.font = `bold ${size}px sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(value, 250, y);
  }
  write('超载危机 · 搬运挑战', 51, 18, '#75472c');
  write(title, 98, 32, '#593025');
  write(amount, 144, 25, '#a34b2c');
  write(details, 177, 18, '#75472c');
  drawChallengeCarts(ctx, { x: 65, y: 185, width: 370, height: 136 }, order.mode === 'friend');
  write(prompt, 353, 20, '#593025');
  return canvas;
}
