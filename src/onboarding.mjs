import { VEHICLES, readVehicleRecord } from './routes.mjs';

export const ONBOARDING_KEY = 'one-more-onboarding-v1';
export const INTRO_TITLE = '先装第一件';
export const DRAG_HELP = '从下面选一件货，拖到车上，松手放下。';
export const ROTATION_INTRO = '选中货物后，可用旋转按钮或轻点装货区空白处。';
export const ROTATION_TIP = '轻点空白处旋转 90°';
export const DECISION_TITLE = '稳住了！';
export const CHECKOUT_HELP = '收工：结束本车并结算';
export const DEPARTURE_HELP = '发车时选路线，按送到的货结算';
export const CONTINUE_HELP = '继续：争取更多收入，也可能碰落已有货物';
export const incomeHelp = (score) => `本车收入已计入 ¥${score}。`;
export const loadedHelp = (score) => `已装货值 ¥${score}。`;

export function createOnboarding({ read, write, total }) {
  let saved = false;
  try {
    saved = Number(read(ONBOARDING_KEY)) === 1;
  } catch {}
  // Read existing progression only. Even retired route records count as returning play.
  let complete =
    saved || total > 0 || VEHICLES.some(({ id }) => readVehicleRecord(read, { vehicle: id }) > 0);
  let hint = complete ? null : { kind: 'intro', age: 0 };
  return {
    hint({ selected, activePointer, rotationNeeded }) {
      if (hint?.kind === 'intro') return { ...hint, rotationNeeded };
      if (hint) return hint;
      if (selected?.rotationHint && !selected.dragging && activePointer === null)
        return { kind: 'rotation', age: selected.age };
      return null;
    },
    interact() {
      hint = null;
    },
    restart() {
      hint = complete ? null : { kind: 'intro', age: 0 };
    },
    settle(event, { phase, score, deliveryRun }) {
      if (complete || phase !== 'ready' || event.type !== 'stable' || !(event.earned > 0)) {
        return false;
      }
      hint = { kind: 'decision', score, age: 0, ...(deliveryRun ? { deliveryRun: true } : {}) };
      complete = true;
      try {
        write(ONBOARDING_KEY, 1);
      } catch {}
      return true;
    },
    advance(dt) {
      if (!hint) return;
      hint.age += dt;
      if (hint.kind === 'decision' && hint.age >= 3.8) hint = null;
    },
  };
}

export function onboardingMessage(hint) {
  if (!hint) return '';
  if (hint.kind === 'intro')
    return [INTRO_TITLE, DRAG_HELP, hint.rotationNeeded ? ROTATION_INTRO : '']
      .filter(Boolean)
      .join(' ');
  if (hint.kind === 'rotation') return ROTATION_TIP;
  const summary = hint.deliveryRun ? loadedHelp(hint.score) : incomeHelp(hint.score);
  return `${DECISION_TITLE} ${summary} ${hint.deliveryRun ? DEPARTURE_HELP : CHECKOUT_HELP}。${CONTINUE_HELP}。`;
}
