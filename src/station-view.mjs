import { drawStack } from './stack-view.mjs';
import { drawRush } from './rush-view.mjs';
import { drawRescue } from './rescue-view.mjs';
import { drawGarage, showVehicle } from './fleet-view.mjs';
import { enamel, badge, shape } from './rescue-ui.mjs';
import { drawMasteryStars } from './vehicle-stars.mjs';
import { button, contain, roundBox, text } from '../minigame/draw.mjs';
import { pill as smallButton } from './p3-panel-art.mjs';
import { freight } from './loading-freight.mjs';
import { drawParcel, drawVehicle, vehiclePreview } from './art.mjs';

const W = 360;
const ink = '#562f21',
  muted = '#865d40',
  cream = '#fff3d4';

// Use the projected, rotated body, not its screen-aligned bounding box. A
// tap through the corner of a rolling puffer still belongs to the sky.
function crateAt(game, layout, x, y) {
  for (let i = game.boxes.length - 1; i >= 0; i--) {
    const b = game.boxes[i];
    const { position, angle } = b.body;
    const p = layout.project(position.x, position.y);
    const dx = (x - p.x) / layout.z;
    const dy = (y - p.y) / layout.z;
    if (b.round) {
      if (Math.hypot(dx, dy) <= b.w / 2) return b;
      continue;
    }
    const a = angle + layout.pose.angle;
    const cos = Math.cos(a), sin = Math.sin(a);
    if (Math.abs(dx * cos + dy * sin) <= b.w / 2 && Math.abs(dy * cos - dx * sin) <= b.h / 2)
      return b;
  }
}

export function createStationView(nav, art, inventory) {
  let controls = [],
    offset = 0,
    limit = 0,
    scale = 1,
    lastPage;
  let board, liftStart, grab;

  // Until the finger moves sideways, a press on a crate is an ordinary
  // drop. After that threshold it can only move the crate or cancel.
  function dragCrate(run, x, phase) {
    const g = run.game;
    const { box, start, aim, vertical } = grab;
    const distance = Math.abs(x - start);
    const threshold = Math.max(11, Math.min(20, 14 * scale));
    const cancel = phase === 'cancel' || !run.active;
    if (phase === 'end' || cancel) grab = null;
    if (!cancel && distance >= threshold && !g.held && !run.liftBlocked) {
      if (g.canLift(box)) {
        run.crane();
        run.pick(box);
      } else run.liftBlocked = true;
    }
    if (g.held === box) {
      run.returningLift = distance < threshold || Math.abs(board.worldX(x) - box.body.position.x) < 10;
    }
    if (cancel || (phase === 'end' && (run.returningLift || run.liftBlocked))) {
      if (g.held === box) g.cancelLift();
      g.vertical = vertical;
      g.aim(aim);
      run.liftBlocked = run.returningLift = false;
      run.fallPaths = [];
      run.cancel();
      return true;
    }
    return run.liftBlocked;
  }
  const chapterForPage = () => nav.rush ? nav.rush.game.theme : nav.stackGame ? nav.stackGame.chapter : nav.garage ? (nav.garage.trial?.stage ?? 3) :
    nav.rescue ? Math.floor(nav.rescue.index / 5) : undefined;
  function draw(ctx, width, height, insets = {}) {
    if (!nav.active) return;
    if (lastPage !== nav.page) offset = 0;
    lastPage = nav.page;
    const available = height - (insets.top || 0) - (insets.bottom || 0);
    const wide = (!!nav.animated || nav.page==='home') && !!art.widePier && width >= height * .8;
    scale = wide ? Math.min(2.6, available/660) :
      Math.min(width / W, 1.65, nav.animated || nav.page === 'home' ? available / 595 : Infinity);
    const left = (width - W * scale) / 2,
      H = height / scale;
    const top = (insets.top || 0) / scale + 8,
      bottom = H - (insets.bottom || 0) / scale;
    const delivery = nav.modal?.kind === 'delivery';
    controls = [];
    board=null;
    ctx.save();
    if (nav.overlaysClassic) {
      if (!insets.preserveScene) ctx.clearRect(0, 0, width, height);
    } else {
      ctx.fillStyle = '#eacb95';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.translate(left, 0);
    ctx.scale(scale, scale);
    if (!nav.overlaysClassic && !nav.rush) {
      const chapter = chapterForPage() ?? 0;
      const port=chapter===0 && nav.stackGame?.game.port;
      const panorama = wide ? art.widePier(port?4:chapter) : null;
      if (port && (!wide || panorama)) {
        const dock = panorama || art.quays;
        const sw = wide ? dock.width : dock.width / 2;
        const sh = wide ? dock.height / 2 : dock.height;
        const sx = wide ? 0 : (port-1)*sw;
        const sy = wide ? (port-1)*sh : 0;
        const w = Math.max(width/scale, H*(wide ? 1.52 : .47));
        ctx.drawImage(dock, sx+2, sy+2, sw-4, sh-4, (W-w)/2, 0, w, H);
      } else {
        const bg = panorama || (nav.animated || wide ? art.piers[chapter] : art.yard);
        const k = Math.max(width / scale / bg.width, H / bg.height);
        const bw = nav.animated && !wide ? Math.max(width / scale, bg.width * k * .925) : bg.width * k;
        const bh = wide ? Math.min(H*1.21, bg.height*k) : bg.height*k;
        ctx.drawImage(bg, (W - bw) / 2, (H - bh) / 2, bw, bh);
      }
    }
    const hit = (label, x, y, w, h, action, angle = 0) => {
      if (h > 0)
        controls.push({
          label,
          x: left + x * scale,
          y: y * scale,
          w: w * scale,
          h: h * scale,
          action, angle,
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
    if (nav.rush) {
      const layout = drawRush(ctx, art, nav.rush, { top, bottom, hit, side: Math.max(0, left / scale) });
      board = { steerX: x => ((x - left) / scale - 180) / (layout.half * .88) };
      ctx.restore();
      return;
    }
    if(nav.stackGame) {
      const layout=drawStack(ctx,art,nav.stackGame,{top,bottom,hit,side:wide?left/scale:0});
      board = {
        worldX: x => layout.worldX((x - left) / scale),
        crateAt: (g, x, y) => crateAt(g, layout, (x - left) / scale, y / scale),
      };
      ctx.restore();
      return;
    }
    if (nav.garage) {
      drawGarage(ctx,art,nav.model(),{top,bottom,hit,side:wide?left/scale:0},inventory);
      ctx.restore();
      return;
    }
    if (nav.rescue) {
      drawRescue(ctx,art,nav.rescue,{top,bottom,hit,exit:nav.back,side:wide ? left/scale : 0});
      ctx.restore();
      return;
    }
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
    if (nav.modal?.kind === 'shops') {
      const { title, actions } = nav.modal;
      const y = (top + bottom - 400) / 2;
      ctx.fillStyle = '#271a18a3';
      ctx.fillRect(-left / scale, 0, width / scale, H);
      roundBox(ctx, 14, y + 4, 332, 400, 21, '#964b25');
      roundBox(ctx, 14, y, 332, 400, 21, cream, '#603226', 3);
      text(ctx, title, 180, y + 30, 23, ink, 'center');
      text(ctx, '店铺订单可手动交货，攒得越多奖金越高', 180, y + 56, 13, muted, 'center');
      actions.slice(0, 3).forEach(({ shop, stars, label, run }, i) => {
        const t = y + 74 + i * 85;
        const color = ['#256648', '#924525', '#6a4837'][i];
        const rule = shop?.rule ?? '同款三件，自动发货';
        roundBox(ctx, 26, t + 2, 308, 77, 12, '#c28a54');
        roundBox(ctx, 26, t, 308, 77, 12, ['#ebf7db','#ffe7bc','#fffaf0'][i], '#b57d44');
        const examples = shop?.example ?? ['flat','flat','flat'];
        examples.forEach((id, k) => {
          const shape = freight(id);
          const pair = examples.length === 4;
          const x = pair ? 52 + (k % 2)*32 : i===2 ? 68 : [51,85,68][k];
          const dy = pair ? (k<2 ? 51:24) : i===2 ? 54-16*k : k===2 ? 22 : 51;
          drawParcel(ctx,shape,x,t+dy,0,Math.min(32/shape.width,28/shape.height));
        });
        text(ctx,label,111,t+18,17,color);
        drawMasteryStars(ctx,275,t+17,15,stars.count);
        text(ctx,rule,111,t+40,12,ink,'left',false,192);
        text(ctx,stars.next,111,t+60,11,muted,'left',false,192);
        text(ctx,'›',319,t+38,24,muted,'center');
        hit(label,26,t,308,77,run);
      });
      pill(actions[3].label,109,y+340,142,44,actions[3].run);
      ctx.restore();
      return;
    }
    if (nav.modal) {
      ctx.fillStyle = '#39281fa8';
      ctx.fillRect(-left / scale, 0, width / scale, H);
      const { title, body, actions, lines = [] } = nav.modal,
        detailHeight = (body ? 24 : 0) + lines.length * 26,
        h = 86 + actions.length * 49 + detailHeight;
      const y = top + (bottom - top - h) / 2;
      roundBox(ctx, 26, y, 308, h, 17, cream, '#955729');
      text(ctx, title, 180, y + 31, 21, ink, 'center', false, 277);
      if (body) text(ctx, body, 180, y + 62, 13, muted, 'center');
      lines.forEach((line, i) => text(ctx, line, 43, y + 64 + i * 26, 13,
        i > 4 ? '#276347' : muted, 'left', false, 274));
      actions.forEach((a, i) =>
        pill(a.label, 52, y + 55 + detailHeight + i * 49, 256, 44, a.run, i === 0),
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
      const row = top + Math.min(131, (bottom - top) * .18);
      const vehicleY = Math.min(buttonsY - 73, top + (bottom - top) * .655);
      const zoom = Math.min((wide?362:263) / v.width, (vehicleY - row - 67) / 157, 1.85);
      showVehicle(ctx,art,m.hero,inventory.equipped(m.hero.id),180,vehicleY,zoom,1);
      hit('查看'+m.title,38,row+56,284,vehicleY-row-19,garage.run);
      const labelY = vehicleY + 10;
      roundBox(ctx, 106, labelY, 148, 26, 13, '#522e21ed');
      text(ctx, m.title, 180, labelY + 13, 14, '#fff1c9', 'center');
      shape(ctx,[[233,labelY+9],[237,labelY+13],[233,labelY+17]],null,'#ffce58',2.3);
      const goalY = labelY + 44;
      roundBox(ctx, 66, goalY - 14, 228, 28, 14, '#fff1cfee', '#976037');
      drawMasteryStars(ctx, 103, goalY, 17, m.stars.count);
      text(ctx, m.stars.next, 204, goalY, 14, ink, 'center', false, 132);
      shape(ctx,[[272,goalY-4],[276,goalY],[272,goalY+4]],null,ink,2);
      hit('海岛图鉴',66,goalY-16,228,34,m.showChart);
      pill(start.label, 28, buttonsY, 304, 54, start.run, true);
      pill(garage.label, 28, buttonsY + 59, 148, 44, garage.run);
      pill(more.label, 184, buttonsY + 59, 148, 44, more.run);
      enamel(ctx,80,row,200,46,'sea',false,23);
      badge(ctx,art,'paw',109,row+22,31);
      text(ctx,'小橘别翻车',185,row+23,20,'#fffbe1','center',3.3);
      ctx.lineCap=ctx.lineJoin='round';
      shape(ctx,[[249,row+16],[256,row+23],[249,row+30]],null,'#fff9dd',3.6);
      hit('小橘别翻车',80,row-5,200,56,nav.openRescue);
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
            const labelY = a.stars ? y + 17 : a.reward ? y + 16 : a.detail ? y + h / 2 - 9 : y + h / 2;
            if (a.stars) {
              drawMasteryStars(ctx, x + 23, y + 56, 13, a.stars.count);
              text(ctx, a.stars.next, x + 53, y + 56, 11, '#763c22', 'left', false, 125);
            }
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
    get chapter() { return chapterForPage(); },
    press(label='') { nav.rush?.press(label); nav.rescue?.press(label); nav.garage?.press(label); nav.stackGame?.press(label); },
    aim(label,x,phase,y) {
      if (nav.rush && board?.steerX && label === '左右滑动') {
        const r = nav.rush;
        if (phase === 'start') r.grabbed = r.active;
        if (r.grabbed && phase !== 'cancel') r.steer(board.steerX(x));
        if (phase === 'end' || phase === 'cancel') {
          r.grabbed = false;
          r.press();
        }
        return true;
      }
      const run=nav.stackGame;
      if(!board||!run)return false;
      if (label === '向右推车') {
        run.pushCart(phase, x / scale);
        return true;
      }
      if(phase==='start'){
        liftStart=undefined;
        grab = null;
        const g = run.game;
        if (label === '投放货箱' && Number.isFinite(y) && g.dynamic && g.ready &&
            !g.held && run.active && !run.picking) {
          const box = board.crateAt(g, x, y);
          if (box) grab = { box, start: x, aim: g.aimX, vertical: g.vertical };
        }
        if(run.picking && label?.startsWith('吊起')){
          if(!controls.find(c=>c.label===label)?.action())return false;
          liftStart=x;
          run.press();
          return true;
        }
      }
      if(liftStart!=null){
        if(phase==='cancel'){
          liftStart=undefined;
          run.game.cancelLift();
          run.picking=true;
          run.cancel();
          return true;
        }
        // A tap leaves the box on the hook. Dragging can place it in one gesture.
        const tap=!run.aiming&&Math.abs(x-liftStart)<10;
        if(phase==='end')liftStart=undefined;
        if(tap)return true;
      }else if(label!=='投放货箱')return false;
      if (grab && dragCrate(run, x, phase)) return true;
      if(phase==='cancel'){run.cancel();return true;}
      if(!run.game.ready||!run.active||run.picking)return true;
      run.game.aim(board.worldX(x));
      run.aiming=phase!=='hover';
      if(phase==='end')run.drop();
      return true;
    },
    key(key){
      if (nav.rush?.active) {
        const r = nav.rush;
        if (key === 'ArrowLeft' || key === 'ArrowRight')
          r.steer(Math.round(r.game.target / .64) * .64 + (key === 'ArrowLeft' ? -.64 : .64));
        else if (key === ' ') r.steer(0);
        else return false;
        return true;
      }
      const run=nav.stackGame;
      if(!run?.active||run.picking)return false;
      const g=run.game;
      if(key==='ArrowLeft'||key==='ArrowRight')g.aim(g.aimX+(key==='ArrowRight'?10:-10));
      else if(key===' ')run.drop();
      else if(key.toLowerCase()==='x')run.swap();
      else if(key.toLowerCase()==='r')run.rotate();
      else if(key.toLowerCase()==='z')run.undo();
      else return false;
      return true;
    },
    swipe(dx,dy) {
      if (!nav.garage || nav.garage.trial || Math.abs(dx)<42 || Math.abs(dx)<Math.abs(dy)*1.3) return false;
      nav.garage.shift(dx>0?-1:1);
      return true;
    },
    get skipInitialFocus() { return !!nav.animated || nav.page === 'home'; },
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
    controlAt(x, y) {
      return controls.find((c) => {
        if (!c.angle) return x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h;
        const dx = x - c.x - c.w / 2, dy = y - c.y - c.h / 2;
        const cos = Math.cos(c.angle), sin = Math.sin(c.angle);
        return Math.abs(dx*cos + dy*sin) <= c.w / 2 && Math.abs(dy*cos - dx*sin) <= c.h / 2;
      });
    },
    tap(x, y) {
      this.controlAt(x, y)?.action();
    },
  };
}
