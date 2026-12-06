import { roundBox, text } from '../minigame/draw.mjs';

export const ink = '#60391e';
export const paper = '#fff9e8';
export { roundBox, text };

export function wash(ctx, y, height, top, bottom) {
  const paint = ctx.createLinearGradient(0, y, 0, y + height);
  paint.addColorStop(0, top);
  paint.addColorStop(1, bottom);
  return paint;
}

export function path(ctx, points, fill, stroke = ink, width = 2) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

export function circle(ctx, x, y, r, fill, stroke) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

export function boxArt(ctx, x, y, size, body = '#f8b04a') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 40, size / 40);
  path(
    ctx,
    [
      [0, 9],
      [21, 2],
      [39, 9],
      [18, 17],
    ],
    '#ffdd8a',
  );
  path(
    ctx,
    [
      [0, 9],
      [18, 17],
      [18, 37],
      [1, 28],
    ],
    body,
  );
  path(
    ctx,
    [
      [18, 17],
      [39, 9],
      [38, 29],
      [18, 37],
    ],
    '#c7722a',
  );
  path(
    ctx,
    [
      [9, 6],
      [16, 4],
      [32, 12],
      [26, 14],
    ],
    '#fff2ca',
    null,
  );
  path(
    ctx,
    [
      [26, 14],
      [32, 12],
      [32, 19],
      [26, 21],
    ],
    '#efd6a1',
    null,
  );
  roundBox(ctx, 4, 17, 8, 5, 1, '#fff4cf');
  ctx.restore();
}

export function pictogram(ctx, kind, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 40, size / 40);
  if (kind === 'daily') {
    ctx.rotate(-0.08);
    roundBox(ctx, 5, 7, 30, 28, 5, '#ffedbf', ink);
    roundBox(ctx, 5, 7, 30, 9, 4, '#ef7660', ink);
    for (const i of [12, 26]) roundBox(ctx, i, 3, 3, 9, 1.5, '#edd0a5', ink, 1.5);
    path(
      ctx,
      [
        [11, 24],
        [15, 21],
        [18, 24],
        [26, 17],
        [29, 20],
        [18, 30],
      ],
      '#478656',
      null,
    );
  } else if (kind === 'weekly' || kind === 'achievements') {
    circle(ctx, 20, 17, 12, '#efa933', ink);
    path(
      ctx,
      [
        [11, 24],
        [18, 25],
        [15, 37],
        [10, 33],
        [6, 34],
      ],
      '#de6947',
    );
    path(
      ctx,
      [
        [22, 25],
        [29, 24],
        [34, 34],
        [29, 33],
        [25, 37],
      ],
      '#cb553e',
    );
    circle(ctx, 20, 17, 11, '#ffc848', ink);
    const star = Array.from({ length: 10 }, (_, k) => {
      const a = (k * Math.PI) / 5 - Math.PI / 2,
        r = k % 2 ? 3.8 : 8;
      return [20 + r * Math.cos(a), 17 + r * Math.sin(a)];
    });
    path(ctx, star, '#fff1a2', '#b37a23', 1.2);
  } else {
    boxArt(ctx, 2, 0, 37, kind === 'event' ? '#ef7956' : '#80b798');
  }
  ctx.restore();
}

export function frame(ctx, x, y, w, h, fill = paper) {
  roundBox(ctx, x, y + 3, w, h, 12, '#c8a477');
  roundBox(ctx, x, y, w, h, 12, fill, '#daa96c', 1.5);
  roundBox(ctx, x + 3, y + 3, w - 6, h - 6, 9, null, '#fff9e0', 1);
}

export function pill(ctx, x, y, w, h, label, primary = false) {
  const color = primary ? '#9b4430' : '#af8350';
  roundBox(ctx, x, y + 2, w, h, Math.min(h / 2, 12), color);
  roundBox(
    ctx,
    x,
    y,
    w,
    h,
    Math.min(h / 2, 12),
    wash(ctx, y, h, primary ? '#ff996b' : '#fff8df', primary ? '#e96141' : '#f5dca8'),
    color,
    1.5,
  );
  text(
    ctx,
    label,
    x + w / 2,
    y + h / 2,
    h >= 34 ? 14 : 12,
    primary ? '#fffdf3' : ink,
    'center',
    false,
    w - 12,
  );
}

export function meter(ctx, x, y, w, progress, target) {
  roundBox(ctx, x, y, w, 7, 3.5, '#e8d9b9');
  const filled = Math.min(1, Math.max(0, progress / Math.max(1, target))) * w;
  if (filled >= 3) roundBox(ctx, x, y, filled, 7, 3.5, '#e6aa30');
}

export function backdrop(ctx, img, x, y, w, h) {
  if (!img?.width || !img.height) return;
  const ratio = Math.max(w / img.width, h / img.height);
  const sw = w / ratio,
    sh = h / ratio;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.47, sw, sh, x, y, w, h);
}
