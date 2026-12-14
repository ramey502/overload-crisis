import { shopProgress, canPickShop, canCloseShop } from '../src/shops.mjs';
import { drawBundleShelf } from '../src/bundle-shelf.mjs';
import { renderChallengeCenter } from './challenge-view.mjs';
import { arrival } from '../src/interaction.mjs';
import { drawChoiceInRect, drawParcel, drawSack, drawVehicle, vehiclePreview } from '../src/art.mjs';
import { canStand, parcelBounds, parcelPose } from '../src/shapes.mjs';
import { sackOutline } from '../src/soft-freight.mjs';
import { DECK_Y } from '../src/physics.mjs';
import { recordProgress } from '../src/challenge.mjs';
import { roundBox, text, contain, sliced, button } from './draw.mjs';
import { careerGoal } from '../src/career.mjs';
import { drawCheckoutCue } from '../src/onboarding-art.mjs';
import { describeFreight } from '../src/freight-presentation.mjs';
import { checkoutSubtitle, describeCheckout, lossDetails, recordDetail } from '../src/risk-presentation.mjs';
import { masteryCaption, shortMasteryTarget, vehicleMastery } from '../src/vehicle-mastery.mjs';
import { drawMasteryStars } from '../src/vehicle-stars.mjs';
import { drawSkillIllustration } from '../src/skill-art.mjs';
import { loadingProfile } from '../src/loading-freight.mjs';
import { bundleTrait, restockChoices } from '../src/bundles.mjs';

import { resolveYard } from '../src/cosmetic-art.mjs';

export function createView(platform, art) {
  const ctx = platform.screen.getContext('2d');
  let cachedOffers,
    displayedOffers,
    choices = [];
  const presses = new Map();
  function press(app, key) {
    const target = app.isPressed(key) ? 1 : 0;
    let state = presses.get(key);
    if (!state) {
      state = { target: 0, from: 0, value: 0, at: app.time };
      presses.set(key, state);
    }
    if (target !== state.target) {
      state.from = state.value;
      state.target = target;
      state.at = app.time;
    }
    state.value =
      state.from + (state.target - state.from) * arrival(app.time - state.at, target ? 0.12 : 0.24);
    return state.value;
  }
  function resize(layout, dpr) {
    platform.screen.width = Math.round(layout.width * dpr);
    platform.screen.height = Math.round(layout.height * dpr);
    cachedOffers = null;
  }
  function prepareChoices(app) {
    const l = app.layout;
    if (!displayedOffers || app.game.phase === 'ready') displayedOffers = app.game.offers;
    if (displayedOffers === cachedOffers) return;
    cachedOffers = displayedOffers;
    choices = displayedOffers.map((shape, i) => {
      const r = l.choices[i],
        canvas = choices[i]?.canvas ?? platform.createCanvas();
      const width = Math.round(r.width * 2), height = Math.round(l.choiceCanvasHeight * 2);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const c = canvas.getContext('2d');
      c.clearRect(0, 0, width, height);
      c.save();
      c.scale(2, 2);
      const bounds = drawChoiceInRect(c, shape, r.width, l.choiceCanvasHeight);
      c.restore();
      return { canvas, bounds, shape, freight: describeFreight(shape) };
    });
  }
  function price(value, x, y, small) {
    const w = 44,
      h = 23;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((-5 * Math.PI) / 180);
    roundBox(ctx, -w / 2, -h / 2 + 2, w, h, 5, '#b97436');
    const gradient = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    gradient.addColorStop(0, '#fff8d2');
    gradient.addColorStop(1, '#ffdfa4');
    roundBox(ctx, -w / 2, -h / 2, w, h, 5, gradient, '#56222b', 1.7);
    ctx.save();
    ctx.translate(-w / 2, -h / 2);
    ctx.rotate(-0.6);
    roundBox(ctx, -2, -5, 4, 10, 2, '#f86c54', '#63302b', 1.3);
    ctx.restore();
    text(ctx, `¥${value}`, 0, 0, small ? 17 : 19, '#4b2025', 'center');
    ctx.restore();
  }
  function freightInfo(freight, r, small, upright = false) {
    const midY = r.y + r.height / 2;
    const traitWidth = r.width - 48;
    price(freight.value, r.x + 22, midY, small);
    const shipping = /发货|凑成|新款/.test(freight.label);
    roundBox(ctx, r.x + 48, midY - 11, traitWidth, 22, 5,
      shipping ? '#dff8d5' : '#fff3d4', shipping ? '#3b855f' : '#ab754b', 1);
    const center = r.x + 48 + traitWidth / 2;
    text(ctx, freight.name, center, midY - 5, small ? 10 : 11, '#553028', 'center', false, traitWidth - 5);
    text(ctx, upright ? '可竖装' : freight.label, center, midY + 6, 10,
      upright || shipping ? '#276347' : '#795636', 'center', false, traitWidth - 5);
  }
  function soundIcon(r, on, pressed) {
    ctx.save();
    if (pressed) ctx.translate(0, 2);
    roundBox(ctx, r.x, r.y + 2, r.width, r.height, 19, '#4d2732');
    const g = ctx.createLinearGradient(0, r.y, 0, r.bottom);
    g.addColorStop(0, '#fff5ce');
    g.addColorStop(1, '#ffcd6c');
    roundBox(ctx, r.x, r.y, r.width, r.height, 19, g, '#623033');
    ctx.translate(r.x + 10, r.y + 9);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#4b2025';
    ctx.beginPath();
    ctx.moveTo(9, 2);
    ctx.lineTo(4, 6);
    ctx.lineTo(1, 6);
    ctx.lineTo(1, 13);
    ctx.lineTo(4, 13);
    ctx.lineTo(9, 17);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    if (on) {
      ctx.arc(8, 9.5, 7, -0.8, 0.8);
      ctx.moveTo(16, 1);
      ctx.arc(8, 9.5, 11, -0.8, 0.8);
    } else {
      ctx.moveTo(13, 6);
      ctx.lineTo(19, 13);
      ctx.moveTo(19, 6);
      ctx.lineTo(13, 13);
    }
    ctx.stroke();
    ctx.restore();
  }
  function meter(x, y, w, ratio) {
    roundBox(ctx, x, y, w, 6, 3, '#dfc69a');
    if (ratio > 0) roundBox(ctx, x, y, Math.max(6, w * Math.min(1, ratio)), 6, 3, '#e7a431');
  }
  function receipt(app) {
    const l = app.layout,
      controls = app.station ? l.compactResult : l,
      r = controls.receipt,
      s = r.height / 516,
      rx = r.x + 26,
      rr = r.right - 26,
      g = app.result;
    ctx.fillStyle = 'rgba(35,44,83,.72)';
    ctx.fillRect(0, 0, l.width, l.height);
    roundBox(ctx, r.x, r.y + 7, r.width, r.height, 24, '#ba743a');
    const fill = ctx.createLinearGradient(r.x, r.y, r.right, r.bottom);
    fill.addColorStop(0, '#fff7d6');
    fill.addColorStop(1, '#ffe9b6');
    roundBox(ctx, r.x, r.y, r.width, r.height, 24, fill, '#65302c', 3);
    roundBox(ctx, r.x + 5, r.y + 5, r.width - 10, r.height - 10, 19, null, '#fff9e3', 3);
    contain(ctx, art.coin, { x: r.right - 90, y: r.y - 33, width: 72, height: 72 });
    if (app.station) {
      const main = controls.restart;
      const at = (fraction) => r.y + (main.y - r.y) * fraction;
      text(ctx, g.bundle?.title ?? (g.reason === 'loss' ? '这车先到这里' : '完成搬运'), rx, at(0.16), 24, '#4b2025');
      text(ctx, g.bundle?.subtitle ?? checkoutSubtitle(g), rx, at(0.3), 11, '#906748', 'left', false, rr - rx);
      roundBox(ctx, rx, at(0.4), rr - rx, (main.y - r.y) * 0.29, 10, '#f8e3b6');
      text(ctx, '本车实收', rx + 11, at(0.54), 12, '#4b2025');
      text(ctx, `¥${g.score}`, rr - 11, at(0.54), 36, '#c14d24', 'right', false, rr - rx - 84);
      text(ctx, `送达 ${g.delivered} 件` + (g.lost ? ` · 掉落 ${g.lost} 件` : ''), rx, at(0.76), 12, '#63402f');
      if (g.bundleStars) drawMasteryStars(ctx, rr - 34, at(0.76), 17, g.bundleStars.count);
      const objective = g.order ?? g.bundle ?? g.liveObjective;
      const message = !app.career.saved || !g.mastery.saved || g.bundleStars?.saved === false ? '进度暂存本次游戏' :
        [g.progress.newVehicle && '解锁' + g.progress.newVehicle.name,
          objective?.text ?? (g.newBest ? '个人新纪录' : '')].filter(Boolean).join(' · ');
      if (message) text(ctx, message, rx, at(0.89), 11, '#805239', 'left', false, rr - rx);
      button(ctx, art.primary, main, g.bundle?.swapLabel ?? (canPickShop(app.game) ? '接新订单' : app.nextLoadAvailable ? '再装一车' : '同批货再试'), app.isPressed('restart'), false);
      button(ctx, art.plaque, controls.newRun, '返回' + app.station.parentLabel, app.isPressed('newRun'), false, false);
      button(ctx, art.plaque, controls.share, '本局选项', app.isPressed('share'), false, false);
      return;
    }
    const y = (n) => r.y + n * s;
    text(ctx, g.routeLabel || '搬运站 · 今日战绩', rx, y(30), 10, '#96704e');
    ctx.save();
    ctx.translate(rx, y(63));
    ctx.rotate(-0.105);
    roundBox(ctx, 0, -12, 76, 24, 4, null, '#db6b39');
    text(
      ctx,
      g.newBest ? '个人新纪录' : g.reason === 'loss' ? '下车慢一点' : '稳稳到手',
      38,
      0,
      12,
      '#b54b27',
      'center',
    );
    ctx.restore();
    text(
      ctx,
      g.reason === 'loss' ? '这车先到这里' : g.driving ? '货到站了' : '今天就到这儿',
      rx,
      y(103),
      l.short ? 23 : 26,
      '#4b2025',
    );
    text(
      ctx,
      checkoutSubtitle(g),
      rx,
      y(136),
      10.5,
      '#906748',
      'left',
      false,
      rr - rx,
    );
    ctx.strokeStyle = '#d9b785';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    for (const yy of [156, 213]) {
      ctx.beginPath();
      ctx.moveTo(rx, y(yy));
      ctx.lineTo(rr, y(yy));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    text(ctx, '本车实收', rx, y(185), 12, '#4b2025');
    text(ctx, `¥${g.score}`, rr, y(185), 41, '#c14d24', 'right', false, rr - rx - 70);
    const lines = [
      ['送达货物', `${g.delivered} 件 / 已尝试 ${g.placed} 件`],
      [`掉落 ${g.lost} 件`, lossDetails(g)],
      ['累计运费', `¥${g.progress.after.total}`],
    ];
    lines.forEach(([a, b], i) => {
      text(ctx, a, rx, y(230 + i * 23), 11, '#997148');
      text(ctx, b, rr, y(230 + i * 23), 11, '#63402f', 'right', false, rr - rx - 55);
    });
    const objective = g.order ?? g.liveObjective;
    if (!objective && g.newRewards)
      button(ctx, art.plaque, l.resultRewards, '查看奖励 · ' + g.newRewards + ' 项', app.isPressed('p3Live'), false, false);
    if (objective)
      text(ctx, objective.text, rr, y(63), 11, objective.completed ? '#306348' : '#805239',
        'right', false, rr - rx - 83);
    const { growth, mastery } = g;
    const unlocked = !!g.progress.newVehicle;
    const growthY = l.restart.y - 67;
    const starY = growthY + (unlocked ? 18 : 0);
    const caption = masteryCaption(mastery);
    ctx.font = 'bold 12px sans-serif';
    const captionW = Math.min(rr - rx - 78, ctx.measureText(caption).width);
    const starLeft = l.width / 2 - (70 + captionW) / 2;
    const pulse = mastery.newStars > 0 && g.progressAge < 0.36
      ? 1 + 0.12 * Math.sin(Math.PI * g.progressAge / 0.36) : 1;
    drawMasteryStars(ctx, starLeft + 32, starY, 21, mastery.stars, pulse);
    text(ctx, caption, starLeft + 70, starY, 12, '#573528', 'left', false, captionW);
    text(
      ctx,
      app.career.saved ? growth.title : growth.pendingTitle || growth.title,
      l.width / 2,
      growthY + (unlocked ? 0 : 19),
      12,
      unlocked ? '#8e4d16' : '#6b3d25',
      'center',
      false,
      rr - rx,
    );
    text(ctx, growth.detail, l.width / 2, growthY + 36, 11, '#70472d', 'center', false, rr - rx);
    if (growth.ratio !== null) {
      const t = 1 - Math.pow(1 - Math.min(1, g.progressAge / 0.7), 3);
      meter(rx, l.restart.y - 22, rr - rx, growth.before + (growth.ratio - growth.before) * t);
    }
    if (!app.career.saved || !mastery.saved)
      text(ctx, '进度暂存本次游戏', l.width / 2, l.restart.y - 8, 8, '#b54b27', 'center');
    button(ctx, art.primary, l.restart, '同批货再试', app.isPressed('restart'), false);
    button(
      ctx,
      art.plaque,
      l.newRun,
      g.progress.newVehicle ? '试试新车' : '换车接活',
      app.isPressed('newRun'),
      false,
      false,
    );
    button(ctx, art.plaque, l.share, '分享成绩', app.isPressed('share'), false, false);
  }
  function dispatch(app) {
    const l = app.layout,
      p = l.dispatchPanel;
    ctx.fillStyle = 'rgba(28,31,65,.76)';
    ctx.fillRect(0, 0, l.width, l.height);
    roundBox(ctx, p.x, p.y + 6, p.width, p.height, 22, '#b97436');
    roundBox(ctx, p.x, p.y, p.width, p.height, 22, '#fff0c7', '#65302c', 3);
    text(ctx, '我的车库', p.x + 20, p.y + 30, 21, '#54242c');
    text(ctx, '×', l.dispatchClose.x + 18, l.dispatchClose.y + 18, 26, '#8e5539', 'center');
    if (app.p3.flags.cosmeticsEnabled)
      button(ctx, art.plaque, l.p3Garage, '外观', app.isPressed('p3Garage'), false, false);
    if (app.game.placed === 0)
      button(ctx, art.plaque, l.skillOpen, '搬运挑战', app.isPressed('skillOpen'), false, false);
    app.dispatchCards.forEach((vehicle, i) => {
      const r = l['vehicle' + i],
        chosen = vehicle.unlocked && app.dispatch.vehicle === vehicle.id,
        inspecting = !vehicle.unlocked && app.dispatch.preview === vehicle.id;
      roundBox(
        ctx,
        r.x,
        r.y,
        r.width,
        r.height,
        12,
        chosen ? '#ffdda0' : inspecting ? '#fff0c3' : '#fff8de',
        chosen ? '#e3911d' : inspecting ? '#996334' : '#bf9863',
        chosen || inspecting ? 3 : 1.5,
      );
      ctx.save();
      const preview = vehiclePreview(vehicle);
      const imageH = r.height - 77;
      const scale = Math.min((r.width - 18) / preview.width, imageH / preview.height);
      ctx.translate(r.x + r.width / 2, r.y + 4 + imageH * 0.6);
      ctx.scale(scale, scale);
      ctx.translate(-preview.center, -DECK_Y);
      drawVehicle(ctx, vehicle);
      ctx.restore();
      const center = r.x + r.width / 2;
      text(ctx, vehicle.name, center, r.bottom - 66, 12, '#54242c', 'center', false, r.width - 12);
      text(
        ctx,
        loadingProfile(vehicle).style,
        center,
        r.bottom - 49,
        12,
        '#70472d',
        'center',
        false,
        r.width - 12,
      );
      const { unlocked, mastery } = vehicle;
      if (unlocked) drawMasteryStars(ctx, center, r.bottom - 30, 16, mastery.stars);
      text(
        ctx,
        unlocked ? (mastery.best ? `最佳 ¥${mastery.best}` : '纪录待创造') : `¥${vehicle.unlockAt} 或 ${vehicle.rescueGoal} 星`,
        center,
        r.bottom - (unlocked ? 13 : 23),
        12,
        unlocked ? '#5f3829' : '#8d5628',
        'center',
        false,
        r.width - 12,
      );
      if (unlocked && app.game.vehicle.id === vehicle.id) text(ctx, '✓', r.right - 14, r.y + 17, 18, '#b46c15', 'center');
      if (inspecting) text(ctx, '预览中', r.right - 9, r.y + 12, 10, '#805037', 'right');
    });
    button(ctx, art.plaque, l.dispatchOrders, '运输订单', app.isPressed('dispatchOrders'),
      !app.enabled('dispatchOrders'), false);
    const goal = app.dispatchGoal;
    const goalY = l.dispatchStart.y - (goal.selected ? 65 : 55);
    text(
      ctx,
      goal.title,
      l.width / 2,
      goalY,
      13,
      '#573528',
      'center',
      false,
      p.width - 36,
    );
    if (goal.ratio !== null) meter(p.x + 18, goalY + 12, p.width - 36, goal.ratio);
    text(
      ctx,
      goal.detail,
      l.width / 2,
      goalY + (goal.ratio === null ? 21 : 29),
      12,
      '#70472d',
      'center',
      false,
      p.width - 28,
    );
    if (goal.selected)
      text(ctx, goal.selected, l.width / 2, goalY + 47, 12, '#573528', 'center', false, p.width - 28);
    button(
      ctx,
      art.primary,
      l.dispatchStart,
      app.enabled('dispatchStart') ? '接活开工' : '尚未解锁',
      app.isPressed('dispatchStart'),
      !app.enabled('dispatchStart'),
    );
  }
  function renderTransport(app) {
    const l = app.layout;
    const p = l.transportPanel;
    const vehicle = app.dispatchCards.find(({ id }) => id === app.dispatch.vehicle);
    ctx.fillStyle = 'rgba(35,44,83,.67)';
    ctx.fillRect(0, 0, l.width, l.height);
    roundBox(ctx, p.x, p.y + 5, p.width, p.height, 21, '#ad784f');
    roundBox(ctx, p.x, p.y, p.width, p.height, 21, '#fff1cd', '#673825', 3);
    text(ctx, '运输订单', l.width / 2, p.y + 24, 22, '#573528', 'center');
    text(ctx, `${vehicle.name} · ${loadingProfile(vehicle).intro}`, l.width / 2, p.y + 46, 11,
      '#805337', 'center', false, p.width - 28);
    for (const [index, order] of app.transportBoard.orders.entries()) {
      const r = l.transportCards[index];
      const chosen = index === app.transportBoard.index;
      roundBox(ctx, r.x, r.y, r.width, r.height, 9, chosen ? '#ffe5a7' : '#fff8dd',
        chosen ? '#d3912f' : '#c49d6d', chosen ? 2.5 : 1);
      text(ctx, order.title, r.x + 11, r.y + r.height * 0.31, 15, '#633724');
      text(ctx, order.detail, r.x + 11, r.y + r.height * 0.73, 11, '#795336', 'left', false, r.width - 24);
      const count = app.orderRecords.get(order.id);
      if (count) text(ctx, `✓ 已完成 ${count} 次`, r.right - 9, r.y + 14, 10, '#306348', 'right');
    }
    button(ctx, art.primary, l.transportStart, app.transportBoard.index ? '接单开工' : '自由开工',
      app.isPressed('order:start'), false);
    button(ctx, art.plaque, l.transportClose, app.transportBoard.fromCenter ? '返回挑战中心' : '返回车库', app.isPressed('order:close'), false, false);
  }
  function renderOrderHud(app) {
    const { order, count, completed, detail } = app.orderStatus;
    const { stage } = app.layout;
    const y = stage.y + (app.station || app.game.placed === 0 ? 49 : 3);
    roundBox(ctx, stage.x + 4, y, 156, 40, 10, completed ? '#e4efcb' : '#fff0c9', '#936242', 1.5);
    text(ctx, `${order.title} · ${count}/${order.count}`, stage.x + 12, y + 12, 12, '#593326');
    text(ctx, completed ? '目标达成 · 收工确认' : detail, stage.x + 12, y + 28, 10,
      completed ? '#33634b' : '#6f452e', 'left', false, 142);
  }
  function renderSkillHud(app) {
    const l = app.layout;
    const { config, progress, detail, canRetry } = app.skill;
    const y = l.stage.y + 2;
    roundBox(ctx, l.stage.x + 2, y, l.stage.width - 4, 49, 10, '#fff2cb', '#673825', 1.5);
    text(ctx, `${config.title} · ${progress}/${config.count}`, l.stage.x + 12, y + 15, 13, '#573528');
    text(ctx, detail || config.objective, l.stage.x + 12, y + 33, 11, '#573528', 'left', false,
      l.stage.width - (canRetry ? 118 : 70));
    button(ctx, art.plaque, l.skillExit, app.station ? '暂停' : '返回', app.isPressed('skillExit'), false, false);
    if (canRetry)
      button(ctx, art.plaque, l.skillQuickRetry, '重试', app.isPressed('skillRetry'), false, false);
  }
  function renderSkillBoard(app) {
    const l = app.layout;
    const board = l.skillPanel;
    ctx.fillStyle = 'rgba(27,39,71,.59)';
    ctx.fillRect(0, 0, l.width, l.height);
    roundBox(ctx, board.x, board.y + 5, board.width, board.height, 21, '#b77c4a');
    roundBox(ctx, board.x, board.y, board.width, board.height, 21, '#fff1cd', '#673825', 3);
    text(ctx, '技巧训练场', l.width / 2, board.y + 24, 24, '#573528', 'center');
    text(ctx, '选择要练习的装载技巧', l.width / 2, board.y + 49, 13, '#815338', 'center');
    for (const [i, card] of app.skillBoard.cards.entries()) {
      const { challenge, vehicle, unlocked, record } = card;
      const r = l.skillCards[i];
      const selected = challenge.id === app.skillBoard.id;
      roundBox(ctx, r.x, r.y, r.width, r.height, 12, selected ? '#ffe5b3' : '#fff8de', selected ? '#d18c2e' : '#c6a279', 2);
      const image = { x: r.x + 6, y: r.y + 6, width: 82, height: r.height - 12 };
      roundBox(ctx, image.x, image.y, image.width, image.height, 8, '#fae0ac', '#dab482', 1);
      drawSkillIllustration(ctx, image, card);
      const x = r.x + 97, maxWidth = r.right - x - 7;
      text(ctx, challenge.title, x, r.y + 17, 15, '#573528');
      text(ctx, challenge.summary, x, r.y + 36, 11, '#573528', 'left', false, maxWidth);
      text(ctx, vehicle.name, x, r.y + 52, 11, '#73492d');
      const status = !unlocked ? `¥${vehicle.unlockAt} 或 ${vehicle.rescueGoal} 星`
        : record ? `已完成 ${record.count} 次 · 最佳 ¥${record.best}` : '待挑战';
      if (unlocked && record) {
        ctx.font = 'bold 11px sans-serif';
        const badgeWidth = Math.min(maxWidth, ctx.measureText(status).width + 10);
        roundBox(ctx, x, r.y + 60, badgeWidth, 16, 7, '#e6efda', '#83aa86', 1);
        text(ctx, status, x + 5, r.y + 68, 11, '#365d41', 'left', false, badgeWidth - 10);
      } else text(ctx, status, x, r.y + 68, 11, '#73492d', 'left', false, maxWidth);
    }
    const ready = app.enabled('skillStart');
    button(ctx, art.primary, l.skillStart, ready ? '开始挑战' : '车辆尚未解锁', app.isPressed('skillStart'), !ready);
    button(ctx, art.plaque, l.skillClose, '返回挑战中心', app.isPressed('skillClose'), false, false);
  }
  function renderSkillReceipt(app) {
    const l = app.layout, r = l.receipt, result = app.skillResult;
    ctx.fillStyle = 'rgba(35,44,83,.72)';
    ctx.fillRect(0, 0, l.width, l.height);
    roundBox(ctx, r.x, r.y + 7, r.width, r.height, 24, '#ba743a');
    roundBox(ctx, r.x, r.y, r.width, r.height, 24, '#fff0cc', '#65302c', 3);
    contain(ctx, art.coin, { x: r.right - 86, y: r.y - 30, width: 65, height: 65 });
    const x = r.x + 21, span = r.width - 42;
    text(ctx, '技巧训练场', x, r.y + 36, 12, '#73492d');
    text(ctx, `${app.skill.config.title} · ${result.completed ? '已完成' : '未完成'}`,
      x, r.y + 70, 23, '#4b2025', 'left', false, span);
    text(ctx, result.message, x, r.y + 104, 13, '#73492d', 'left', false, span);
    for (const [i, [label, amount]] of [
      ['送达', `${result.delivered} 件`], ['掉落', `${result.lost} 件`], ['挑战实收', `¥${result.score}`],
    ].entries()) {
      const y = r.y + 153 + 40 * i;
      text(ctx, label, x, y, 13, '#73492d');
      text(ctx, amount, r.right - 21, y, i === 2 ? 24 : 15, '#4b2025', 'right');
    }
    if (!result.saved) text(ctx, '完成记录暂存本次游戏', x, r.y + 265, 11, '#73492d');
    button(ctx, art.primary, l.skillRetry, result.completed ? '再挑战一次' : '重试', app.isPressed('skillRetry'), false);
    button(ctx, art.plaque, l.skillReturn, '返回挑战中心', app.isPressed('skillExit'), false, false);
  }
  function render(app, time, hint) {
    const l = app.layout,
      dpr = app.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (app.p3.panel.active && l.width <= l.height) {
      app.p3.panel.draw(ctx, l.width, l.height, {top:l.top, bottom:l.bottom, assets:art});
      return;
    }
    ctx.clearRect(0, 0, l.width, l.height);
    ctx.drawImage(resolveYard(art, app.game.vehicle.id), 0, 0, l.width, l.height);
    ctx.drawImage(app.stageCanvas, l.stage.x, l.stage.y, l.stage.width, l.stage.height);
    contain(ctx, art.logo, l.logo);
    ctx.save();
    const pulseAge = app.incomePulse ? time - app.incomePulse.started : 1;
    if (pulseAge >= 0 && pulseAge < 0.36 && !app.renderer.reducedMotion) {
      const scale = 1 + Math.sin((pulseAge / 0.36) * Math.PI) * 0.07;
      const x = l.earnings.x + l.earnings.width / 2,
        y = l.earnings.y + l.earnings.height / 2;
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.translate(-x, -y);
    }
    sliced(ctx, art.plaque, l.earnings, 70);
    contain(ctx, art.coin, { x: l.earnings.x - 14, y: l.earnings.y - 1, width: 43, height: 45 });
    const score = app.game.score;
    const amountRight = l.earnings.right - 10;
    text(ctx, '本车运费', amountRight, l.earnings.y + 9, 9, '#6b3b27', 'right');
    text(
      ctx,
      `¥${score}`,
      amountRight,
      l.earnings.y + l.earnings.height * 0.62,
      Math.min(31, l.width * 0.074),
      '#4b2025',
      'right',
      false,
      l.earnings.width - 37,
    );
    ctx.restore();
    if (!app.station) soundIcon(l.sound, app.sound.enabled, app.isPressed('sound'));
    if (app.station && !app.skill && !app.result)
      button(ctx, art.plaque, l.pause, '暂停', app.isPressed('pause'), false, false);
    text(
      ctx,
      app.game.bundles?.shop ? `店铺已收 ${shopProgress(app.game.bundles)}` : app.game.bundles ? `已送 ${app.game.bundles.count} 单` : `已装 ${app.game.cargo.filter((p) => p.secured).length} 件`,
      app.station ? l.sound.x : l.sound.right + 7,
      l.sound.y + 19,
      11,
      '#fff9dd',
      'left',
      1.8,
    );
    for (let i = 0; i < 3; i++) {
      const x = l.lives.x + i * 35,
        y = l.lives.y;
      roundBox(ctx, x, y + 2, 29, 22, 8, '#73332b');
      roundBox(ctx, x, y, 29, 22, 8, '#ffdfa3', '#542431');
      roundBox(ctx, x + 3, y + 3, 22, 15, 6, '#fff3cd');
      if (i < app.game.lost) text(ctx, '×', x + 14.5, y + 11, 26, '#f4483f', 'center', 1.6);
    }
    text(ctx, app.game.bundles && app.game.lost > 3 ? `掉落 ${app.game.lost} 件` : `掉落 ${app.game.lost}/3`, l.lives.right, l.lives.y + 31, 12, '#fff9e1', 'right', 1.4);
    if (!app.station && !app.skill && app.game.placed === 0)
      button(
        ctx,
        art.plaque,
        l.dispatchOpen,
        '我的车库',
        app.isPressed('dispatchOpen'),
        false,
        false,
      );
    if (!app.station && !app.skill && app.game.placed === 0)
      button(ctx, art.plaque, l.challengeOpen, '搬运挑战', app.isPressed('center:open'), false, false);
    if (!app.station && app.p3.flags.liveOpsEnabled && !app.skill && !app.game.placed)
      button(ctx, art.plaque, l.p3Live, '活动中心', app.isPressed('p3Live'), false, false);
    if (app.station && !app.skill && !app.result)
      text(ctx, app.game.vehicle.name, l.pause.right + 7, l.pause.y + l.pause.height / 2, 12, '#fff5d8', 'left', 2);
    if (app.station && (canCloseShop(app.game) || restockChoices(app.game).length))
      button(ctx, art.plaque, l.restock, app.game.bundles.shop ? '提前收工' : '补单 ×1', app.isPressed('restock'), false, false);
    if (app.skill) renderSkillHud(app);
    else if (!app.station) {
      const record = recordProgress(score, app.recordTarget);
      const goal = careerGoal(app.career.snapshot);
      const recordY = l.stage.y + (app.game.placed ? 13 : 53);
      text(ctx, record.title, l.stage.right - 6, recordY, 9, '#fff8de', 'right', 1);
      text(
        ctx,
        !goal.vehicle && app.game.placed === 0 && !app.selected
          ? shortMasteryTarget(vehicleMastery(app.game.vehicle.id, app.recordTarget))
          : recordDetail(record, score, app.recordTarget, app.game.deliveryRun),
        l.stage.right - 6,
        recordY + 16,
        10,
        record.exceeded ? '#ffe592' : '#fff8de',
        'right',
        1,
      );
      if (app.game.placed === 0 && !app.selected && goal.vehicle && !app.orderStatus) {
        text(
          ctx,
          `${goal.vehicle.name} · 还差 ¥${goal.remaining}`,
          14,
          l.stage.y + 48,
          9,
          '#fff8de',
        );
        meter(14, l.stage.y + 57, 116, goal.ratio);
      }
    }
    if (app.orderStatus) renderOrderHud(app);
    else if (app.p3.challenge) {
      const y = l.stage.y + (app.game.placed && !app.station ? 3 : 50);
      roundBox(ctx, l.stage.x + 4, y, 160, 39, 10, '#fff0c9', '#936242', 1.5);
      text(ctx, app.p3.challenge.title, l.stage.x+12, y+12, 12, '#593326');
      text(ctx, app.p3.challenge.description, l.stage.x+12, y+28, 10, '#6f452e', 'left', false, 145);
    }
    prepareChoices(app);
    sliced(ctx, art.shelf, l.shelf, 120);
    const availableChoices = app.skill?.order && app.game.placed >= app.skill.config.count ? [] : choices;
    if (app.game.bundles && !availableChoices.length) {
      const r = l.choices[0];
      drawBundleShelf(ctx, app.game.bundles.shipments, r.x, r.y + 36, l.width - 2 * r.x, r.height - 36);
    }
    const upright = app.game.landingOrder?.upright;
    availableChoices.forEach(({ canvas, bounds, shape, freight }, i) => {
      const r = l.choices[i],
        chosen = !app.selected?.cargo && app.selected?.shape.id === shape.id;
      ctx.save();
      const enter = app.renderer.reducedMotion ? 1 : arrival(time - app.offerArrival - i * 0.055);
      const lift = chosen ? 5 * (app.renderer.reducedMotion ? 1 : arrival(app.selected.age)) : 0;
      ctx.globalAlpha = Math.max(0, Math.min(1, enter));
      if (app.game.phase !== 'ready') ctx.globalAlpha *= 0.55;
      ctx.save();
      ctx.translate(0, 12 * (1 - enter));
      if (chosen || shape.rare) {
        ctx.shadowColor = '#fff8a4';
        ctx.shadowBlur = 5;
      }
      const artY = r.y + l.choiceCanvasTop - lift;
      ctx.drawImage(canvas, r.x, artY, r.width, l.choiceCanvasHeight);
      ctx.shadowColor = 'transparent';
      if (chosen) {
        roundBox(
          ctx,
          r.x + bounds.left - 8,
          artY + bounds.top - 8,
          20,
          20,
          10,
          '#3d9a78',
          '#365c52',
        );
        text(ctx, '✓', r.x + bounds.left + 2, artY + bounds.top + 2, 13, '#fff5d6', 'center');
      }
      ctx.restore();
      const description = app.game.bundles ? { ...freight, label: bundleTrait(app.game, shape) } : freight;
      freightInfo(description, l.choiceInfo[i], l.height <= 680, upright && canStand(shape));
      ctx.restore();
    });
    const turn = Math.min(
      app.skill?.order ? app.skill.config.count : Infinity,
      Math.max(1, app.game.placed + (app.game.phase === 'ready' ? 1 : 0)),
    );
    if ((!app.station || (app.skill && !app.skill.order)) && hint?.kind !== 'intro')
      text(ctx, `第 ${turn} 件`, l.turn.x, l.turn.y, 9, '#553028', 'right');
    const checkout = describeCheckout(app.game, app.activePointer);
    const controls = app.workbenchControls;
    if (controls.rotate)
      button(ctx, art.plaque, controls.rotate, '旋转 90°', press(app, 'rotate'), !app.enabled('rotate'), false);
    if (controls.checkout) button(
      ctx,
      art.primary,
      controls.checkout,
      checkout.amount ? `${checkout.label} · ${checkout.amount}` : checkout.label,
      press(app, 'checkout'),
      checkout.disabled,
    );
    if (controls.checkout) drawCheckoutCue(ctx, controls.checkout, hint);
    if (!controls.rotate && !controls.checkout && !app.result && !app.skillResult) {
      const status = app.game.phase === 'ready' ? (app.game.bundles ? '点选货物或直接拖动' : '拖动货物上车') : checkout.label;
      const r = l.checkoutSolo;
      roundBox(ctx, r.x + r.width / 2 - 70, r.y + 10, 140, 32, 10, '#fff1d8ed');
      text(ctx, status, r.x + r.width / 2, r.y + r.height / 2, 13, '#5b3526', 'center');
    }
    if (app.result && !app.departure.active) receipt(app);
    if (app.toast && !hint && !app.riskNotice && time < app.toast.until && (!app.result || app.toast.warn)) {
      ctx.font = 'bold 12px sans-serif';
      const w = Math.min(l.width - 30, ctx.measureText(app.toast.message).width + 26),
        x = (l.width - w) / 2,
        y = app.result ? l.receipt.bottom - 100 : l.stage.y + 30;
      roundBox(ctx, x, y, w, 34, 9, app.toast.warn ? '#ffe0c2' : '#fff0bf', '#6b3829');
      text(
        ctx,
        app.toast.message,
        l.width / 2,
        y + 17,
        12,
        app.toast.warn ? '#af302b' : '#663321',
        'center',
      );
    }
    if (app.skillResult && !app.skill.order) renderSkillReceipt(app);
    if (app.skillBoard) renderSkillBoard(app);
    else if (app.dispatch && !app.transportBoard) dispatch(app);
    if (app.transportBoard) renderTransport(app);
    if (app.center.page) renderChallengeCenter(ctx, art, app);
    if (l.width > l.height) {
      ctx.fillStyle = '#30a8e6';
      ctx.fillRect(0, 0, l.width, l.height);
      text(ctx, '竖起手机，开始装车', l.width / 2, l.height / 2, 24, '#fff4cd', 'center');
    }
  }
  function shareCard(app) {
    const canvas = platform.createCanvas();
    canvas.width = 500;
    canvas.height = 400;
    const c = canvas.getContext('2d');
    // Crop the portrait yard to the landscape share card; preserve its proportions.
    const background = resolveYard(art, app.game.vehicle.id);
    const backgroundScale = Math.max(500 / background.width, 400 / background.height);
    c.drawImage(
      background,
      (500 - background.width * backgroundScale) / 2,
      400 - background.height * backgroundScale,
      background.width * backgroundScale,
      background.height * backgroundScale,
    );
    c.fillStyle = 'rgba(255,248,220,.8)';
    c.fillRect(0, 0, 500, 132);
    contain(c, art.logo, { x: 20, y: 10, width: 245, height: 85 });
    text(c, `运费 ¥${app.result.score}`, 475, 57, 34, '#663027', 'right');
    text(
      c,
      `稳稳送达 ${app.result.delivered} 件，你能再多装一件吗？`,
      250,
      111,
      18,
      '#633d35',
      'center',
    );
    const cargo = app.game.cargo,
      top = Math.min(DECK_Y - 90, app.game.top),
      floor = DECK_Y + 56;
    let reach = Math.max(110, app.game.vehicle.deckWidth / 2 + 20, app.game.vehicle.viewReach || 0);
    for (const p of cargo) {
      const bounds = parcelBounds(p);
      reach = Math.max(reach, 180 - bounds.min.x, bounds.max.x - 180);
    }
    const scale = Math.min(230 / (floor - top), 440 / (reach * 2));
    c.save();
    c.translate(250, 380);
    c.scale(scale, scale);
    c.translate(-180, -floor);
    drawVehicle(c, app.game.vehicle);
    for (const p of cargo) {
      if (p.soft) {
        drawSack(c, sackOutline(p.soft.nodes));
        continue;
      }
      const pose = parcelPose(p);
      drawParcel(c, p.shape, pose.x, pose.y, pose.angle);
    }
    c.restore();
    return canvas;
  }
  return { resize, render, shareCard };
}
