import {
  INTRO_TITLE,
  DRAG_HELP,
  ROTATION_INTRO,
  ROTATION_TIP,
  DECISION_TITLE,
  CHECKOUT_HELP,
  DEPARTURE_HELP,
  CONTINUE_HELP,
  incomeHelp,
  loadedHelp,
} from './onboarding.mjs';
import { landingOrderHint, landingOrderLabel } from './risk-presentation.mjs';

const brown = '#67372c';
const cream = '#fff5d7';
const gold = '#ffd77b';
const coral = '#a54331';
export const ROTATION_CHIP = { width: 101, height: 39 };

function label(ctx, content, x, y, size, color = brown, weight = 600) {
  ctx.font = `${weight} ${size}px -apple-system, "PingFang SC", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(content, x, y);
}

function panel(ctx, x, y, w, h, radius) {
  const fill = ctx.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, '#fff9e5');
  fill.addColorStop(1, '#ffedbd');
  ctx.beginPath();
  ctx.roundRect(x, y + 2, w, h, radius);
  ctx.fillStyle = '#985a36';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.strokeStyle = brown;
  ctx.lineWidth = 1.5;
  ctx.fill();
  ctx.stroke();
}

function arrow(ctx, x, y, angle, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-size, -size * 0.65);
  ctx.lineTo(0, 0);
  ctx.lineTo(-size, size * 0.65);
  ctx.stroke();
  ctx.restore();
}

function turnIcon(ctx, x, y) {
  ctx.strokeStyle = coral;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.arc(x, y, 5.4, Math.PI * 0.85, Math.PI * 2);
  ctx.stroke();
  arrow(ctx, x + 5.4, y, Math.PI / 2, 3.5);
  ctx.strokeRect(x - 2.3, y + 1, 4.6, 4.6);
}

// Vector master. The origin is the fingertip, so it follows the gesture exactly.
function hand(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(3, 9);
  ctx.bezierCurveTo(-4, 0, 3, -4, 7, 2);
  ctx.lineTo(17, 13);
  ctx.bezierCurveTo(18, 8, 24, 9, 25, 14);
  ctx.bezierCurveTo(28, 11, 32, 13, 32, 17);
  ctx.bezierCurveTo(37, 16, 39, 20, 37, 26);
  ctx.lineTo(34, 34);
  ctx.quadraticCurveTo(32, 39, 26, 39);
  ctx.quadraticCurveTo(19, 40, 14, 35);
  ctx.lineTo(6, 27);
  ctx.bezierCurveTo(0, 21, 5, 17, 9, 21);
  ctx.lineTo(14, 25);
  ctx.closePath();
  const light = ctx.createLinearGradient(2, 3, 30, 38);
  light.addColorStop(0, '#fff9e5');
  light.addColorStop(0.56, '#ffe7ac');
  light.addColorStop(1, '#ecad57');
  ctx.fillStyle = light;
  ctx.fill();
  ctx.strokeStyle = brown;
  ctx.lineWidth = 2.3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6, 5);
  ctx.lineTo(14, 14);
  ctx.strokeStyle = '#fffdf1';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function dragTrail(ctx, width, height, deckY, cardBottom, age, reduced) {
  const endX = width - 57;
  const endY = Math.max(cardBottom + 10, Math.min(height - 50, deckY - 14));
  const startX = width - 38;
  const startY = height - 41;
  if (startY - endY < 28) return;
  const bendY = endY + 25;
  ctx.setLineDash([4, 5]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = brown;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(startX, height - 5);
    ctx.lineTo(startX, startY);
    ctx.quadraticCurveTo(startX, bendY, endX, endY);
    ctx.stroke();
  };
  trace();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2;
  trace();
  ctx.setLineDash([]);
  arrow(ctx, endX, endY, Math.atan2(endY - bendY, endX - startX), 9);
  const elapsed = age % 2.7;
  const travel = reduced ? 0.55 : Math.max(0, Math.min(1, (elapsed - 0.28) / 1.1));
  const t = travel * travel * (3 - 2 * travel);
  if (!reduced && elapsed > 1.38 && elapsed < 1.9) {
    ctx.save();
    const fade = (elapsed - 1.38) / 0.52;
    ctx.globalAlpha *= (1 - fade) * 0.75;
    ctx.beginPath();
    ctx.arc(endX, endY, 6 + fade * 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // Fade the moving hand before the pause so it does not obscure either candidate.
  ctx.save();
  if (!reduced) ctx.globalAlpha *= Math.max(0, Math.min(1, (1.95 - elapsed) / 0.22));
  const x = startX + (endX - startX) * t * t;
  const y = startY * (1 - t) ** 2 + 2 * bendY * t * (1 - t) + endY * t * t;
  hand(ctx, x, y);
  ctx.restore();
}

export function drawOnboarding(ctx, hint, { width, height, deckY, rotation, order, fitHint, reduced }) {
  if (!hint) return;
  // Short stages have a tall trolley handle beside the usable space above the deck.
  const compact = height < 285;
  const x = compact ? Math.min(89, width * 0.3) : Math.max(8, (width - 302) / 2);
  const w = compact ? width - x - 8 : width - x * 2;
  const mid = x + w / 2;
  ctx.save();
  ctx.lineCap = 'round';
  if (hint.kind === 'intro') {
    const y = 64;
    const h = hint.rotationNeeded ? (compact ? 92 : 69) : compact ? 63 : 50;
    panel(ctx, x, y, w, h, 13);
    label(ctx, fitHint ? '试试三角门挡' : INTRO_TITLE, mid, y + 17, 17, brown, 800);
    if (compact) {
      const comma = DRAG_HELP.indexOf('，') + 1;
      label(ctx, DRAG_HELP.slice(0, comma), mid, y + 36, 12);
      label(ctx, DRAG_HELP.slice(comma), mid, y + 51, 12);
      if (hint.rotationNeeded) {
        const split = ROTATION_INTRO.indexOf('，') + 1;
        turnIcon(ctx, mid - 55, y + 67);
        label(ctx, ROTATION_INTRO.slice(0, split), mid + 4, y + 67, 10.5);
        label(ctx, ROTATION_INTRO.slice(split), mid, y + 81, 10.5);
      }
    } else {
      label(ctx, DRAG_HELP, mid, y + 37, 12);
      if (hint.rotationNeeded) {
        turnIcon(ctx, mid - 119, y + 55);
        label(ctx, ROTATION_INTRO, mid + 8, y + 55, 10.5);
      }
    }
    dragTrail(ctx, width, height, deckY, y + h, hint.age, reduced);
  } else if (hint.kind === 'rotation') {
    const chip = rotation.chip;
    const cx = chip.x + ROTATION_CHIP.width / 2;
    const split = ROTATION_TIP.indexOf('旋转');
    panel(ctx, chip.x, chip.y, ROTATION_CHIP.width, ROTATION_CHIP.height, 11);
    label(ctx, ROTATION_TIP.slice(0, split), cx, chip.y + 11, 12, brown, 750);
    turnIcon(ctx, cx - 29, chip.y + 27);
    label(ctx, ROTATION_TIP.slice(split), cx + 7, chip.y + 27, 12, brown, 750);
    if (rotation.target) {
      const { x, y } = rotation.target;
      ctx.globalAlpha = reduced ? 1 : Math.max(0.65, 1 - hint.age * 0.3);
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fillStyle = cream;
      ctx.strokeStyle = brown;
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
      turnIcon(ctx, x, y);
    }
  } else {
    const y = 46;
    if (!reduced) ctx.globalAlpha = Math.min(1, (3.8 - hint.age) / 0.32);
    panel(ctx, x, y, w, order?.nextUpright || (compact && !order && !fitHint) ? 98 : 82, 13);
    label(ctx, DECISION_TITLE, mid, y + 15, 16, coral, 800);
    label(ctx, hint.deliveryRun ? loadedHelp(hint.score) : incomeHelp(hint.score), mid, y + 34, 12);
    label(ctx, hint.deliveryRun ? DEPARTURE_HELP : CHECKOUT_HELP, mid, y + 52, 12, coral, 800);
    if (order) {
      label(ctx, landingOrderLabel(order), mid, y + 69, 12, '#276347', 800);
      if (order.nextUpright) label(ctx, landingOrderHint(order), mid, y + 85, 11);
    } else if (fitHint) label(ctx, fitHint, mid, y + 69, 11, '#276347', 800);
    else if (compact) {
      const comma = CONTINUE_HELP.indexOf('，') + 1;
      label(ctx, CONTINUE_HELP.slice(0, comma), mid, y + 68, 12);
      label(ctx, CONTINUE_HELP.slice(comma), mid, y + 82, 12);
    } else label(ctx, CONTINUE_HELP, mid, y + 69, 12);
  }
  ctx.restore();
}

export function drawCheckoutCue(ctx, { x, y, width, height }, hint) {
  if (hint?.kind !== 'decision' || hint.age >= 1) return;
  const amount = Math.sin(Math.PI * hint.age);
  ctx.save();
  ctx.globalAlpha = 0.45 + amount * 0.4;
  ctx.lineWidth = 1.5 + amount;
  ctx.strokeStyle = '#ffdf89';
  ctx.beginPath();
  ctx.roundRect(x - 2, y - 2, width + 4, height + 4, height / 2);
  ctx.stroke();
  ctx.restore();
}
