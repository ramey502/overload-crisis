import { button, contain, roundBox, text } from '../minigame/draw.mjs';
import { pill as smallButton } from './p3-panel-art.mjs';
import { drawVehicle, vehiclePreview } from './art.mjs';

const W = 360;
const ink = '#562f21',
  muted = '#865d40',
  cream = '#fff3d4';
export function createStationView(nav, art, inventory) {
  let controls = [],
    offset = 0,
    limit = 0,
    scale = 1,
    lastPage;
  function draw(ctx, width, height, insets = {}) {
    if (!nav.active) return;
    if (lastPage !== nav.page) offset = 0;
    lastPage = nav.page;
    scale = Math.min(width / W, 1.65);
    const left = (width - W * scale) / 2,
      H = height / scale;
    const top = (insets.top || 0) / scale + 8,
      bottom = H - (insets.bottom || 0) / scale;
    const delivery = nav.modal?.kind === 'delivery';
    controls = [];
    ctx.save();
    if (nav.overlaysClassic) {
      if (!insets.preserveScene) ctx.clearRect(0, 0, width, height);
    } else {
      ctx.fillStyle = '#eacb95';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.translate(left, 0);
    ctx.scale(scale, scale);
    if (!nav.overlaysClassic) {
      const k = Math.max(W / art.yard.width, H / art.yard.height);
      ctx.drawImage(art.yard, (W - art.yard.width * k) / 2, (H - art.yard.height * k) / 2,
        art.yard.width * k, art.yard.height * k);
    }
    const hit = (label, x, y, w, h, action) => {
      if (h > 0)
        controls.push({
          label,
          x: left + x * scale,
          y: y * scale,
          w: w * scale,
          h: h * scale,
          action,
        });
    };
    const pill = (label, x, y, w, h, run, primary = false) => {
      if (!primary && w < 90) smallButton(ctx, x, y, w, h, label);
      else
        button(
          ctx,
          primary ? art.primary : art.plaque,
          { x, y, width: w, height: h, right: x + w },
          label,
          false,
          false,
          primary,
        );
      hit(label, x, y, w, h, run);
    };
    if (nav.loading) {
      roundBox(ctx, 65, H / 2 - 23, 230, 46, 13, cream, '#a77743');
      text(ctx, '正在准备车辆和货物…', 180, H / 2, 16, ink, 'center');
      ctx.restore();
      return;
    }
    if (delivery) {
      const { title, body, actions } = nav.modal;
      const y = bottom - 189;
      ctx.fillStyle = '#33231850';
      ctx.fillRect(-left / scale, 0, width / scale, H);
      roundBox(ctx, 11, y, 338, 181, 18, cream, '#955729');
      text(ctx, title, 180, y + 21, 19, ink, 'center');
      text(ctx, body, 180, y + 43, 12, muted, 'center');
      actions.slice(0, 2).forEach((a, i) => {
        const x = 24 + i * 159, mid = x + 77;
        roundBox(ctx, x, y + 57, 154, 72, 12, i ? '#ffe0b3' : '#fff9e9', '#a96a3a');
        text(ctx, a.name, mid, y + 74, 15, ink, 'center');
        text(ctx, a.quote, mid, y + 94, 16, '#823925', 'center');
        text(ctx, a.detail, mid, y + 114, 11, muted, 'center', false, 140);
        hit(`${a.label}，${a.detail}`, x, y + 57, 154, 72, a.run);
      });
      pill(actions[2].label, 91, y + 132, 178, 44, actions[2].run);
      ctx.restore();
      return;
    }
    if (nav.modal) {
      ctx.fillStyle = '#39281fa8';
      ctx.fillRect(-left / scale, 0, width / scale, H);
      const { title, body, actions } = nav.modal,
        h = 86 + actions.length * 49 + (body ? 24 : 0);
      const y = top + (bottom - top - h) / 2;
      roundBox(ctx, 26, y, 308, h, 17, cream, '#955729');
      text(ctx, title, 180, y + 31, 21, ink, 'center', false, 277);
      if (body) text(ctx, body, 180, y + 62, 13, muted, 'center');
      actions.forEach((a, i) =>
        pill(a.label, 52, y + 55 + (body ? 24 : 0) + i * 49, 256, 44, a.run, i === 0),
      );
      ctx.restore();
      return;
    }
    const m = nav.model();
    if (m.homeActions) {
      limit = 0;
      contain(ctx, art.logo, { x: 46, y: top + 16, width: 268, height: 83 });
      const [start, garage, more] = m.homeActions;
      const buttonsY = bottom - 119;
      const v = vehiclePreview(m.hero);
      const zoom = Math.min(258 / v.width, Math.max(100, buttonsY - top - 133) / v.height, 1.85);
      const vehicleY = Math.min(buttonsY - 44, Math.max(top + 214, H * 0.64));
      ctx.save();
      ctx.translate(180, vehicleY);
      ctx.scale(zoom, zoom);
      ctx.translate(-v.center, -462);
      drawVehicle(ctx, m.hero, inventory.equipped(m.hero.id));
      ctx.restore();
      const labelY = Math.min(buttonsY - 31, vehicleY + 17);
      roundBox(ctx, 100, labelY, 160, 25, 12, '#62412bef');
      text(ctx, m.title, 180, labelY + 12, 13, '#fff1c9', 'center');
      pill(start.label, 28, buttonsY, 304, 54, start.run, true);
      pill(garage.label, 28, buttonsY + 59, 148, 44, garage.run);
      pill(more.label, 184, buttonsY + 59, 148, 44, more.run);
    } else {
      pill('返回', 11, top, 68, 44, nav.back);
      roundBox(ctx, 88, top, 184, 44, 12, '#fff3daf2');
      text(ctx, m.title, 180, top + 22, 20, ink, 'center', false, 172);
      if (m.description)
        text(ctx, m.description, 180, top + 57, 12, '#462919', 'center', false, 320);
      const contentTop = top + (m.description ? 72 : 53);
      const low = bottom - 9;
      const viewH = low - contentTop;
      const rowH = a => a.vehicle ? 74 : a.reward ? 84 : a.primary ? 54 : a.detail ? 55 : 47;
      const contentH = m.list.reduce((n, a) => n + rowH(a), 0);
      limit = Math.max(0, contentH - viewH);
      offset = Math.min(offset, limit);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, contentTop, W, viewH);
      ctx.clip();
      if (m.list.length)
        roundBox(ctx, 11, contentTop - offset, 338, contentH, 14, '#fff3da', '#9f6d44');
      let y = contentTop - offset;
      for (const [i, a] of m.list.entries()) {
        const h = rowH(a);
        if (y + h > contentTop && y < low) {
          if (i > 0) {
            ctx.fillStyle = '#d9bc93';
            ctx.fillRect(23, y, 314, 1);
          }
          if (a.primary) {
            button(ctx, art.primary, { x: 17, y: y + 3, width: 326, height: h - 6, right: 343 },
              a.label, false, false, true);
          } else {
            let x = 26;
            if (a.vehicle) {
              const v = vehiclePreview(a.vehicle);
              const z = Math.min(104 / v.width, 50 / v.height);
              ctx.save();
              ctx.translate(74, y + h / 2);
              ctx.scale(z, z);
              ctx.translate(-v.center, -410);
              drawVehicle(ctx, a.vehicle, inventory.equipped(a.vehicle.id));
              ctx.restore();
              x = 136;
            }
            const labelY = a.reward ? y + 16 : a.detail ? y + h / 2 - 9 : y + h / 2;
            text(ctx, a.label, x, labelY, 16, ink, 'left', false, 304 - x);
            if (a.detail)
              text(ctx, a.detail, x, labelY + 21, 12, muted, 'left', false, 307 - x);
            if (a.reward) {
              roundBox(ctx, x, y + 51, 300, 25, 7, a.run ? '#f6cd76' : '#f0e0bb');
              text(ctx, a.reward, x + 10, y + 63, 12, a.run ? '#773d15' : muted);
            } else if (a.run) text(ctx, '›', 330, y + h / 2, 21, '#956139', 'center');
          }
          const start = Math.max(y, contentTop);
          const visible = Math.min(y + h, low) - start;
          if (a.run && visible >= Math.min(44, h))
            hit(a.controlLabel ?? a.label, 11, start, 338, visible, a.run);
        }
        y += h;
      }
      ctx.restore();
      if (limit > 0) {
        const thumb = Math.max(24, viewH * viewH / contentH);
        roundBox(ctx, 353, contentTop + (viewH - thumb) * offset / limit, 3, thumb, 2, '#896448');
      }
    }
    if (nav.notice) {
      const w = Math.min(336, ctx.measureText(nav.notice).width + 30);
      roundBox(ctx, (W - w) / 2, bottom - 32, w, 27, 10, '#5e4129');
      text(ctx, nav.notice, W / 2, bottom - 18, 13, '#fff6df', 'center', false, w - 12);
    }
    ctx.restore();
  }
  return {
    draw,
    get active() {
      return nav.active;
    },
    get controls() {
      return controls;
    },
    back: nav.back,
    close: nav.back,
    scroll(dy) {
      if (!nav.modal) offset = Math.min(limit, Math.max(0, offset + dy / scale));
    },
    tap(x, y) {
      controls.find((c) => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h)?.action();
    },
  };
}
