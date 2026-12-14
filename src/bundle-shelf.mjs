import { drawChoiceInRect, drawParcel } from './art.mjs';
import { roundBox, text } from '../minigame/draw.mjs';

// The shelf turns into the actual successful shipments when no offers remain.
export function drawBundleShelf(ctx, shipments, x, y, width, height) {
  const count = shipments.length;
  const slot = Math.min(86, width / Math.max(1, count));
  ctx.save();
  ctx.translate(x + (width - slot * count) / 2, y);
  if (!count) {
    roundBox(ctx, width / 2 - 74, height - 39, 148, 32, 9, '#fff3d4', '#aa754b');
    text(ctx, '本批货已装完', width / 2, height - 23, 14, '#65302c', 'center');
  }
  for (const { shape, amount, contents } of shipments) {
    if (contents) {
      const columns = Math.ceil(contents.length / 2);
      const dx = (slot - 6) / columns;
      const dy = Math.min(30, (height - 24) / 2);
      contents.forEach((item, i) => {
        const row = Math.floor(i / columns);
        const n = row ? contents.length - columns : columns;
        const left = slot / 2 + ((i % columns) - (n - 1) / 2) * dx;
        drawParcel(
          ctx,
          item,
          left,
          height - 24 - (row + 0.5) * dy,
          0,
          Math.min((dx - 1) / item.width, (dy - 1) / item.height),
        );
      });
    } else drawChoiceInRect(ctx, shape, slot, height - 20);
    roundBox(ctx, slot / 2 - 31, height - 23, 62, 22, 6, '#e1f6cb', '#2e7457', 1.5);
    text(ctx, '✓ ¥' + amount, slot / 2, height - 12, 13, '#22543c', 'center');
    ctx.translate(slot, 0);
  }
  ctx.restore();
}
