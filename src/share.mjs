import { GAME_NAME } from './brand.mjs';

export function resultShareData({ score, delivered, bundles }) {
  return {
    title: `${GAME_NAME} · 好友挑战`,
    text:
      bundles != null && score > 0
        ? `我在《${GAME_NAME}》送达 ${delivered} 件，拼成 ${bundles} 单，实收 ¥${score}！你能用 12 手超过我吗？`
        : score > 0
        ? `我在《${GAME_NAME}》稳稳送达 ${delivered} 件，赚到 ¥${score} 运费！你能再多装一件吗？`
        : `我在《${GAME_NAME}》等你来挑战：选箱、旋转、往上叠，你能稳稳装下几件？`,
  };
}

// The LAN build shares a result, not a public game link or a WeChat mini-game card.
export async function shareResult(data, fallbackField) {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(data);
      return 'opened';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
    }
  }
  const copy = [data.text, data.url].filter(Boolean).join('\n');
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(copy);
      return 'copied';
    }
  } catch {
    // HTTP previews and denied clipboard permission use a selectable text field.
  }
  fallbackField.hidden = false;
  fallbackField.value = copy;
  fallbackField.focus({ preventScroll: true });
  fallbackField.select();
  fallbackField.setSelectionRange(0, copy.length);
  try {
    if (document.execCommand('copy')) {
      fallbackField.hidden = true;
      return 'copied';
    }
  } catch {
    // Leave the text selected so the user can copy it manually.
  }
  return 'manual';
}
