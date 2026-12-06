export function roundBox(ctx, x, y, w, h, r, fill, stroke, lineWidth = 2) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}
export function text(
  ctx,
  value,
  x,
  y,
  size = 14,
  color = '#4b2025',
  align = 'left',
  outline = false,
  maxWidth = Infinity,
) {
  ctx.font = `bold ${size}px sans-serif`;
  const measuredWidth = Number.isFinite(maxWidth) ? ctx.measureText(String(value)).width : 0;
  if (measuredWidth > maxWidth) {
    size *= maxWidth / measuredWidth;
    ctx.font = `bold ${size}px sans-serif`;
  }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = outline === true ? 3 : outline;
    ctx.strokeStyle = '#612a29';
    ctx.strokeText(String(value), x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(String(value), x, y);
}
export function contain(ctx, image, r) {
  const s = Math.min(r.width / image.width, r.height / image.height);
  ctx.drawImage(
    image,
    r.x + (r.width - image.width * s) / 2,
    r.y + (r.height - image.height * s) / 2,
    image.width * s,
    image.height * s,
  );
}
export function sliced(ctx, image, r, cap) {
  const end = (r.height * cap) / image.height;
  ctx.drawImage(image, 0, 0, cap, image.height, r.x, r.y, end, r.height);
  ctx.drawImage(
    image,
    cap,
    0,
    image.width - 2 * cap,
    image.height,
    r.x + end,
    r.y,
    r.width - 2 * end,
    r.height,
  );
  ctx.drawImage(image, image.width - cap, 0, cap, image.height, r.right - end, r.y, end, r.height);
}
export function button(ctx, image, r, label, pressed, disabled, primary = true) {
  ctx.save();
  const depth = Number(pressed);
  if (depth) {
    const cx = r.x + r.width / 2,
      cy = r.y + r.height / 2;
    ctx.translate(cx, cy + depth * (primary ? 4 : 3));
    ctx.scale(1 - depth * 0.025, 1 - depth * 0.025);
    ctx.translate(-cx, -cy);
  }
  if (disabled) ctx.globalAlpha = 0.64;
  sliced(ctx, image, r, primary ? 115 : 70);
  if (disabled && primary) {
    ctx.globalAlpha = 0.52;
    roundBox(ctx, r.x + 4, r.y + 4, r.width - 8, r.height - 8, (r.height - 8) / 2, '#9e6258');
    ctx.globalAlpha = 1;
  }
  text(
    ctx,
    label,
    r.x + r.width / 2,
    r.y + r.height / 2,
    primary ? (label.length > 3 ? 20 : 24) : 14,
    primary ? '#fff2cf' : '#653124',
    'center',
    primary ? 2 : false,
    r.width - 20,
  );
  ctx.restore();
}
