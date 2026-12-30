import { canPickShop, canCloseShop, shopButton } from '../src/shops.mjs';
import {
  rotationHelp,
  ROTATION_HELP_KEY,
  emptyPlayfield,
  grabCargo,
  grabDivider,
  isRotationTap,
} from '../src/interaction.mjs';
import { GAME_NAME } from '../src/brand.mjs';
import { createOnboarding } from '../src/onboarding.mjs';
import { bundleReceipt, confirmDrop, previewDrop, restockChoices } from '../src/bundles.mjs';
import { createRiskPresentation, describeCheckout, summarizeFreight } from '../src/risk-presentation.mjs';
import Matter from 'matter-js';
import {
  createLoadingGame, createOrderRecords, ORDER_RECORD_KEY, orderReceipt, transportOrders, transportProgress,
} from '../src/transport-orders.mjs';
import { createRenderer } from '../src/art.mjs';
import { createSound } from '../src/sound.mjs';
import { createPlatform } from './platform.mjs';
import { loadNativeArt } from './assets.mjs';
import { createLayout, contains } from './layout.mjs';
import { createView } from './view.mjs';
import { text } from './draw.mjs';
import { recordProgress, freshSeed } from '../src/challenge.mjs';
import { bridgeContactPoints, createDeparture } from '../src/feedback.mjs';
import { setupOptions } from '../src/routes.mjs';
import { createVehicleRecords, garagePreviewGoal, garageStars, previewVehicle, receiptGoal, vehicleCards } from '../src/vehicle-mastery.mjs';
import { SKILLS, skillCards, startSkill } from '../src/skill-challenges.mjs';
import { challengeQuery, currentFriendSeed, dailyOrder, EXPIRED_INVITATION, friendOrder, readChallengeEntry, startHaul } from '../src/hauling-challenges.mjs';
import { createHaulingRecords } from '../src/hauling-records.mjs';
import { drawChallengeShareCard, shareCopy } from '../src/challenge-presentation.mjs';
import { centerLayout } from './challenge-view.mjs';
import { createSkillRecords, SKILL_RECORD_KEY } from '../src/skill-challenge-records.mjs';
import { MIN_FREIGHT, MAX_FREIGHT } from '../src/shapes.mjs';
import { createCareer, newRunId, availableSetup, canUseVehicle } from '../src/career.mjs';
import { openRescueBook } from '../src/rescue-play.mjs';

import { createP3Runtime } from '../src/p3-runtime.mjs';

export function sharePayload(result, imageUrl) {
  const score = result?.score || 0,
    delivered = result?.delivered || 0;
  const data = {
    title:
      result?.bundle && score > 0
        ? `《${GAME_NAME}》我送达了${delivered}件货，实收¥${score}！你能用12手超过我吗？`
        : score > 0
        ? `《${GAME_NAME}》${result?.routeLabel ? result.routeLabel + '：' : ''}我装了${delivered}件，运费¥${score}！你能再多装一件吗？`
        : `${GAME_NAME}：你能稳稳装下几件？`,
    query: `from=result&score=${score}&delivered=${delivered}`,
  };
  if (imageUrl) data.imageUrl = imageUrl;
  return data;
}
export function readFriendScore(query) {
  if (query?.from !== 'result') return null;
  const score = Number(query.score),
    delivered = Number(query.delivered);
  if (
    !Number.isSafeInteger(score) ||
    score < 0 ||
    !Number.isSafeInteger(delivered) ||
    delivered < 0 ||
    delivered > Math.floor(Number.MAX_SAFE_INTEGER / MAX_FREIGHT) ||
    score < delivered * MIN_FREIGHT ||
    score > delivered * MAX_FREIGHT
  )
    return null;
  return { score, delivered };
}

export class NativeGame {
  constructor(platform, art, seed, launchQuery = platform.wx.getLaunchOptionsSync?.()?.query, transportFactory = null) {
    this.platform = platform;
    this.transportFactory = transportFactory;
    this.transportArt = transportFactory ? art : null;
    this.transport = null;
    this.transportFinger = null;
    this.wx = platform.wx;
    this.career = createCareer(platform.careerStorage, openRescueBook({
      read: (key) => this.wx.getStorageSync(key),
      write: (key, value) => this.wx.setStorageSync(key, value),
    }));
    this.runId = newRunId();
    this.game = createLoadingGame(Matter, seed, this.career.snapshot.preferred);
    this.dispatch = null;
    this.transportBoard = null;
    this.orderStatus = null;
    this.orderRecords = createOrderRecords({
      read: () => this.wx.getStorageSync(ORDER_RECORD_KEY),
      write: (value) => this.wx.setStorageSync(ORDER_RECORD_KEY, value),
    });
    this.skill = null;
    this.skillBoard = null;
    this.skillResult = null;
    this.freeRun = null;
    this.center = { page: null, invitation: null, historyTab: 'daily' };
    this.haulingRecords = createHaulingRecords({
      read: (key) => this.wx.getStorageSync(key),
      write: (key, value) => this.wx.setStorageSync(key, value),
    });
    this.skillRecords = createSkillRecords({
      read: () => this.wx.getStorageSync(SKILL_RECORD_KEY),
      write: (value) => this.wx.setStorageSync(SKILL_RECORD_KEY, value),
    });
    this.rotationHelp = rotationHelp({
      read: () => this.wx.getStorageSync(ROTATION_HELP_KEY),
      write: (value) => this.wx.setStorageSync(ROTATION_HELP_KEY, value),
    });
    this.onboarding = createOnboarding({
      read: (key) => this.wx.getStorageSync(key),
      write: (key, value) => this.wx.setStorageSync(key, value),
      total: this.career.snapshot.total,
    });
    this.offerArrival = 0;
    this.selected = null;
    this.activePointer = null;
    this.gesture = null;
    this.pressed = new Map();
    this.result = null;
    this.departure = createDeparture();
    this.incomePulse = null;
    this.risk = createRiskPresentation();
    this.shareImage = null;
    this.records = createVehicleRecords(platform.readBest, platform.saveBest);
    this.best = this.records.best(this.game.vehicle.id);
    this.recordTarget = this.best;
    this.recordCelebrated = false;
    this.toast = null;
    this.time = 0;
    this.lastTime = 0;
    this.accumulator = 0;
    this.hidden = false;
    this.sound = createSound(() => this.wx.createWebAudioContext());
    const info = platform.windowInfo();
    this.layout = createLayout(info);
    this.dpr = Math.min(info.pixelRatio || 1, 2);
    this.stageCanvas = platform.createCanvas();
    this.renderer = createRenderer(
      this.stageCanvas,
      () => this.game,
      () => this.station?.modal?.kind === 'delivery' ? null : this.selected,
      {
        getBounds: () => this.layout.stage,
        getPixelRatio: () => this.dpr,
        reducedMotion: false,
        observeResize: false,
        Matter,
        isHolding: () => this.activePointer !== null,
        dividerPreview: () => this.gesture?.divider?.x,
      },
    );
    this.p3 = createP3Runtime({
      art, storage: {read:key => this.wx.getStorageSync(key), write:(key,value) => this.wx.setStorageSync(key,value)},
      game:() => this.game, previewVehicle:() => this.station?.vehicle ?? this.dispatch?.preview ?? this.dispatch?.vehicle ?? this.game.vehicle.id,
      parentLabel: () => this.station?.page === 'more' ? '返回更多' : '返回搬运站',
      openActivities: () => {
        if (this.station) { this.p3.panel.close(); this.station.tab('activity-hub'); }
        else this.p3.panel.open('live');
      },
      onStart:token => {
        this.p3.panel.close();
        this.restart(freshSeed(this.game.seed), setupOptions(this.game), null, null, token);
      },
      onShare:text => this.wx.shareAppMessage({title:text}),
      onClose:() => {this.panelFinger = null; this.menuPaintedAt = null; this.view.resize(this.layout, this.dpr);},
    });
    this.view = createView(platform, art);
    this.view.resize(this.layout, this.dpr);
    this.panelPaintedAt = null;
    this.wx.onTouchStart((event) => this.touchStart(event));
    this.wx.onTouchMove((event) => this.touchMove(event));
    this.wx.onTouchEnd((event) => this.touchEnd(event));
    this.wx.onTouchCancel((event) => this.touchCancel(event));
    this.wx.onWindowResize?.(() => this.resize());
    this.wx.showShareMenu({});
    this.wx.onShareAppMessage(() =>
      this.skill?.order && this.skillResult
        ? this.challengePayload()
        : sharePayload(
          this.skill ? null : this.result || {
            score: this.game.score,
            delivered: this.game.delivered,
          },
          this.result ? this.shareImage : null,
        ),
    );
    this.readEntry(launchQuery);
  }
  readEntry(query) {
    const entry = readChallengeEntry(query);
    if (entry && this.station) {
      if (this.station.active && !this.station.modal && !this.p3.panel.active) this.station.invitation(entry);
      else this.pendingInvitation = entry;
      return;
    }
    if (entry) {
      const current = this.skill?.order;
      const incoming = entry.order;
      if (current?.opponent && incoming?.seed === current.seed &&
          ['score', 'delivered', 'lost'].every((key) => incoming.opponent[key] === current.opponent[key]))
        return;
      if (this.p3.panel.active) this.p3.panel.close();
      this.center.invitation = entry;
      if (!this.skill && !this.game.placed && !this.skillBoard) this.openCenter();
      else this.notify('收到挑战单，回到搬运挑战可查看');
      return;
    }
    const friend = readFriendScore(query);
    if (friend) this.notify(`好友装了 ${friend.delivered} 件 · 运费 ¥${friend.score}`);
  }
  get paused() {
    return this.hidden || this.layout.width > this.layout.height;
  }
  get onboardingHint() {
    if (this.game.bundles) return null;
    if (this.dispatch || this.center.page || this.result || this.game.phase !== 'ready') return null;
    if (this.skill)
      return this.selected?.rotationHint && !this.selected.dragging && this.activePointer === null
        ? { kind: 'rotation', age: this.selected.age } : null;
    return this.onboarding.hint({
      selected: this.selected,
      activePointer: this.activePointer,
      rotationNeeded: this.rotationHelp.needed,
    });
  }
  get riskNotice() {
    return this.activePointer === null && !this.dispatch && !this.result ? this.risk.notice : null;
  }
  get dispatchBest() {
    return this.dispatchCards?.find(({ id }) => id === this.dispatch?.vehicle)?.mastery?.best ?? 0;
  }
  refreshDispatch() {
    this.dispatchCards = vehicleCards(this.career.snapshot, this.records.best);
    this.refreshDispatchGoal();
  }
  refreshDispatchGoal() {
    const preview = this.dispatchCards.find(({ id }) => id === (this.dispatch.preview ?? this.dispatch.vehicle));
    this.dispatchGoal = garagePreviewGoal(this.career.snapshot, preview, garageStars(this.dispatchCards));
  }
  isPressed(key) {
    return [...this.pressed.values()].some((p) => p.key === key);
  }
  notify(message, warn = false) {
    this.risk.clear();
    this.toast = { message, warn, until: this.time + 1.8 };
  }
  openProductTransport(config) {
    this.transport = this.transportFactory(
      Matter,
      this.platform.screen,
      this.transportArt,
      this.career.snapshot,
      (reselect) => {
        this.transport = null;
        this.transportFinger = null;
        const info = this.platform.windowInfo();
        this.layout = createLayout(info);
        this.dpr = Math.min(info.pixelRatio || 1, 2);
        this.renderer.resize();
        this.view.resize(this.layout, this.dpr);
        if (reselect) this.station.reselect();
        else this.station.returnFromRun();
      },
      false,
      { ...config, phase: this.station.phase, pause: this.station.pause },
    );
    this.resizeTransport();
  }
  menuTouch(method, event) {
    if (!this.station?.active || this.p3.panel.active) return false;
    if (this.paused) return true;
    const points = Array.from(event.changedTouches || []);
    if (method === 'down' && !this.menuFinger && points.length) {
      const p = points[0];
      const label = this.stationView.controlAt(p.clientX, p.clientY)?.label;
      this.stationView.press(label);
      this.menuFinger = {
        label,
        aiming:this.stationView.aim(label,p.clientX,'start',p.clientY),
        id: p.identifier,
        start: p.clientY,
        y: p.clientY,
        x: p.clientX,
        moved: false,
      };
    } else if (method === 'cancel') {
      if (points.length && !points.some(p => p.identifier === this.menuFinger?.id)) return true;
      this.stationView.aim(this.menuFinger?.label,0,'cancel');
      this.stationView.press();
      this.menuFinger = null;
    }
    else {
      const f = this.menuFinger;
      const p = points.find((t) => t.identifier === f?.id);
      if(p&&f.aiming){
        this.stationView.aim(f.label,p.clientX,method==='up'?'end':'move');
        if(method==='up')this.menuFinger=null;
        return true;
      }
      if (p && method === 'move') {
        if (Math.hypot(p.clientX - f.x, p.clientY - f.start) > (this.station.animated ? 14 : 6)) f.moved = true;
        if (f.moved) {
          this.stationView.press();
          this.stationView.scroll(f.y - p.clientY);
          this.menuPaintedAt = null;
        }
        f.y = p.clientY;
      }
      if (p && method === 'up') {
        this.menuFinger = null;
        this.stationView.press();
        const distance = Math.hypot(p.clientX - f.x, p.clientY - f.start);
        if (f.moved && this.station.garage) this.stationView.swipe(p.clientX-f.x,p.clientY-f.start);
        else if (!f.moved && this.station.animated && distance <= 14)
          this.stationView.controls.find(c=>c.label===f.label)?.action();
        else if (!f.moved && !this.station.animated && distance < 8) this.stationView.tap(p.clientX, p.clientY);
        this.menuPaintedAt = null;
      }
    }
    return true;
  }
  resizeTransport() {
    const i = this.platform.windowInfo();
    this.transport.resize(
      i.windowWidth, i.windowHeight, i.pixelRatio,
      i.capsule?.bottom ?? i.safeArea?.top ?? 0,
      Math.max(0, i.windowHeight - (i.safeArea?.bottom ?? i.windowHeight)),
    );
  }
  transportTouch(method, event) {
    if (!this.transport) return false;
    if (this.hidden) return true;
    const points = Array.from(event.changedTouches || []);
    if (method === 'down' && this.transportFinger === null) this.transportFinger = points[0]?.identifier ?? null;
    const p = points.find(t => t.identifier === this.transportFinger);
    if (method === 'cancel' && (!points.length || p)) {
      this.transportFinger = null;
      this.transport.cancel();
    } else if (p && method !== 'cancel') {
      this.transport[method](p.clientX, p.clientY);
      if (method === 'up') this.transportFinger = null;
    }
    return true;
  }
  resize() {
    if (this.menuFinger?.aiming) this.stationView?.aim(this.menuFinger.label, 0, 'cancel');
    this.stationView?.press();
    this.menuPaintedAt = null;
    this.menuFinger = null;
    if (this.transport) {
      this.transportFinger = null;
      this.transport.cancel();
      this.resizeTransport();
      return;
    }
    this.cancelDrag();
    this.pressed.clear();
    this.lastTime = 0;
    this.accumulator = 0;
    const info = this.platform.windowInfo();
    const next = createLayout(info);
    const dpr = Math.min(info.pixelRatio || 1, 2);
    if (dpr === this.dpr &&
        ['width', 'height', 'top', 'bottom', 'safeTop'].every((key) => next[key] === this.layout[key]))
      return;
    this.layout = next;
    this.dpr = dpr;
    this.renderer.resize();
    this.view.resize(this.layout, this.dpr);
    this.panelPaintedAt = null;
  }
  suspend() {
    this.station?.rush?.pause();
    this.stationView?.aim(this.menuFinger?.label,0,'cancel');
    this.stationView?.press();
    this.menuFinger = null;
    this.transportFinger = null;
    this.transport?.cancel();
    this.panelFinger = null;
    this.hidden = true;
    this.risk.clear();
    this.renderer.clearWobble();
    this.incomePulse = null;
    this.toast = null;
    this.cancelDrag();
    this.pressed.clear();
    this.accumulator = 0;
    this.lastTime = 0;
    this.sound.pause();
  }
  resume(options) {
    this.hidden = false;
    this.resize();
    this.sound.resume();
    if (!this.skill && !this.skillBoard && !this.center.page) this.career.flush();
    if (this.dispatch) this.refreshDispatch();
    this.readEntry(options?.query);
  }
  select(shape) {
    if (this.game.phase !== 'ready' || !shape) return;
    if (this.selected?.shape.id !== shape.id) {
      this.selected = {
        shape,
        x: 180,
        y: this.game.top - Math.max(shape.width, shape.height) / 2 - 70,
        angle: 0,
        turns: 0,
        visualAngle: 0,
        dragging: false,
        age: 0,
        rotationHint: this.rotationHelp.needed,
      };
      previewDrop(this.game, this.selected);
      this.sound.play('select');
    }
    if (!this.skill) this.onboarding.interact();
    this.risk.clear();
    this.renderer.clearWobble();
  }
  rotate() {
    if (!this.selected || this.game.phase !== 'ready') return;
    this.sound.unlock();
    this.selected.angle += Math.PI / 2;
    this.selected.turns++;
    const s = this.selected;
    const pos = this.renderer.heldPlacement(s);
    s.x = pos.x;
    s.y = pos.y;
    previewDrop(this.game, s);
    if (s.dragging && this.gesture?.point) this.updateDrag(this.gesture.point);
    if (!this.skill) this.rotationHelp.learn();
    this.selected.rotationHint = false;
    this.sound.play('rotate');
    this.platform.vibrate(false);
  }
  cancelDrag() {
    this.activePointer = null;
    this.gesture = null;
    if (this.selected?.cargo) this.selected = null;
    else if (this.selected) this.selected.dragging = false;
  }
  updateDrag(point) {
    if (point.identifier !== this.activePointer || !this.gesture) return;
    const x = point.clientX,
      y = point.clientY;
    if (Math.hypot(x - this.gesture.x, y - this.gesture.y) > 7) this.gesture.moved = true;
    if (!this.gesture.moved || !contains(this.layout.stage, x, y)) return;
    if (this.gesture.divider) {
      const point = this.renderer.worldPoint(x, y);
      this.gesture.divider.x = this.game.dividerLimit(point.x + this.gesture.divider.offset);
      return;
    }
    if (this.gesture.grabbed) this.selected = this.gesture.grabbed;
    if (!this.selected) return;
    this.gesture.point = { identifier: point.identifier, clientX: x, clientY: y };
    const s = this.selected;
    const pos = this.renderer.heldPlacement(s, x, y);
    s.x = pos.x;
    s.y = pos.y;
    s.dragging = true;
  }
  get workbenchControls() {
    const l = this.layout;
    const ready = this.game.phase === 'ready';
    const rotate = ready && !!this.selected && !this.selected.cargo;
    const checkout = this.game.canBrake || (ready && this.game.placed > 0);
    return {
      rotate: rotate ? (checkout ? l.rotate : l.rotateSolo) : null,
      checkout: checkout ? (rotate ? l.checkout : l.checkoutSolo) : null,
    };
  }
  controlAt(x, y) {
    const l = this.layout;
    if (this.center.page) {
      const { controls } = centerLayout(l, this.center.page, !!this.transportFactory);
      const match = Object.entries(controls).find(([, area]) => contains(area, x, y));
      return match ? `center:${match[0]}` : null;
    }
    if (this.skillBoard) {
      if (contains(l.skillStart, x, y)) return 'skillStart';
      if (contains(l.skillClose, x, y)) return 'skillClose';
      const card = l.skillCards.findIndex((r) => contains(r, x, y));
      return card === -1 ? null : `skillCard${card}`;
    }
    if (this.skillResult) {
      if (contains(l.skillRetry, x, y)) return 'skillRetry';
      if (contains(l.skillReturn, x, y)) return 'skillExit';
      return null;
    }
    if (this.transportBoard) {
      if (contains(l.transportStart, x, y)) return 'order:start';
      if (contains(l.transportClose, x, y)) return 'order:close';
      const index = l.transportCards.findIndex((area) => contains(area, x, y));
      return index >= 0 ? `order:${index}` : null;
    }
    if (this.dispatch) {
      if (this.p3.flags.cosmeticsEnabled && contains(l.p3Garage, x, y)) return 'p3Garage';
      if (this.game.placed === 0 && contains(l.skillOpen, x, y)) return 'skillOpen';
      for (const key of [
        'dispatchClose',
        'dispatchStart',
        'dispatchOrders',
        'vehicle0',
        'vehicle1',
        'vehicle2',
        'vehicle3',
      ])
        if (contains(l[key], x, y)) return key;
      return null;
    }
    if (this.skill && contains(l.skillExit, x, y)) return 'skillExit';
    if (this.skill?.canRetry && contains(l.skillQuickRetry, x, y)) return 'skillRetry';
    if (this.departure.active) return !this.station && contains(l.sound, x, y) ? 'sound' : null;
    if (this.result) {
      if (!this.station && this.result.newRewards && !this.result.order && !this.result.liveObjective &&
          contains(l.resultRewards, x, y)) return 'p3Live';
      const receipt = this.station ? l.compactResult : l;
      if (contains(receipt.restart, x, y)) return 'restart';
      if (contains(receipt.newRun, x, y)) return 'newRun';
      if (contains(receipt.share, x, y)) return 'share';
      return null;
    }
    if (this.station && contains(l.restock, x, y) && (canCloseShop(this.game) || restockChoices(this.game).length)) return 'restock';
    if (this.station && !this.skill && contains(l.pause, x, y)) return 'pause';
    if (!this.station && !this.skill && this.game.placed === 0) {
      if (this.p3.flags.liveOpsEnabled && contains(l.p3Live, x, y)) return 'p3Live';
      if (contains(l.dispatchOpen, x, y)) return 'dispatchOpen';
      if (contains(l.challengeOpen, x, y)) return 'center:open';
    }
    if (!this.station && contains(l.sound, x, y)) return 'sound';
    for (const [key, bounds] of Object.entries(this.workbenchControls))
      if (bounds && contains(bounds, x, y)) return key;
    return null;
  }
  enabled(key) {
    if (key === 'skillExit' || key === 'skillRetry') return this.activePointer === null;
    if (key === 'skillStart') {
      const card = this.skillBoard?.cards.find((card) => card.challenge.id === this.skillBoard.id);
      return !!card?.unlocked;
    }
    if (key === 'dispatchStart' || key === 'dispatchOrders')
      return !!this.dispatch && canUseVehicle(this.career.snapshot, this.dispatch.preview ?? this.dispatch.vehicle);
    if (key === 'restock') return this.activePointer === null;
    if (key === 'checkout')
      return !describeCheckout(this.game, this.activePointer).disabled;
    if (key === 'rotate')
      return !!this.selected && this.game.phase === 'ready' && this.activePointer === null;
    return true;
  }
  touchStart(event) {
    if (this.menuTouch('down', event)) return;
    if (this.transportTouch('down', event)) return;
    if (this.paused) return;
    if (this.p3.panel.active) {
      const p = event.changedTouches?.[0];
      if (p && !this.panelFinger) this.panelFinger = {id:p.identifier, start:p.clientY, y:p.clientY, moved:false};
      return;
    }
    for (const p of event.changedTouches || []) {
      const x = p.clientX,
        y = p.clientY,
        key = this.controlAt(x, y);
      if (key) {
        if (this.enabled(key)) {
          this.sound.unlock();
          this.pressed.set(p.identifier, { key });
        }
        continue;
      }
      if (
        this.dispatch ||
        this.center.page ||
        this.skillBoard ||
        this.result ||
        this.skillResult ||
        this.activePointer !== null ||
        this.game.phase !== 'ready'
      )
        continue;
      const offer = this.layout.choices.findIndex((r) => contains(r, x, y));
      if (offer >= 0) {
        if (!this.game.offers[offer]) continue;
        const confirm = this.game.bundles && this.selected?.shape === this.game.offers[offer];
        this.sound.unlock();
        this.select(this.game.offers[offer]);
        this.activePointer = p.identifier;
        this.gesture = { x, y, fromCard: true, moved: false, started: this.time, confirm, offer };
      } else if (contains(this.layout.stage, x, y)) {
        this.sound.unlock();
        const divider = grabDivider(this.game, this.renderer, x, y);
        const grabbed = divider ? null : grabCargo(this.game, this.renderer, x, y);
        if (!this.selected && !grabbed && !divider) {
          this.notify('先选下面的一件货');
          continue;
        }
        this.activePointer = p.identifier;
        this.gesture = {
          x,
          y,
          fromCard: false,
          grabbed,
          divider,
          moved: false,
          started: this.time,
          blank:
            !grabbed && !divider && y > this.layout.stage.y + 65 &&
            emptyPlayfield(Matter, this.game, this.selected, this.renderer.worldPoint(x, y)),
        };
      }
    }
  }
  touchMove(event) {
    if (this.menuTouch('move', event)) return;
    if (this.transportTouch('move', event)) return;
    if (this.paused) return;
    if (this.p3.panel.active) {
      const f = this.panelFinger;
      const p = Array.from(event.changedTouches || []).find(t => t.identifier === f?.id);
      if (p && f) {
        if (Math.abs(p.clientY-f.start) > 6) f.moved = true;
        if (f.moved) {this.p3.panel.scroll(f.y-p.clientY); this.panelPaintedAt = null;}
        f.y = p.clientY;
      }
      return;
    }
    for (const p of event.changedTouches || []) this.updateDrag(p);
  }
  touchEnd(event) {
    if (this.menuTouch('up', event)) return;
    if (this.transportTouch('up', event)) return;
    if (this.p3.panel.active) {
      const f = this.panelFinger;
      const p = Array.from(event.changedTouches || []).find(t => t.identifier === f?.id);
      if (f && p) {
        this.panelFinger = null;
        this.panelPaintedAt = null;
        if (!this.paused && !f.moved && Math.abs(p.clientY-f.start) < 7) this.p3.panel.tap(p.clientX,p.clientY);
      }
      return;
    }
    if (this.paused) {
      this.cancelDrag();
      this.pressed.clear();
      return;
    }
    for (const p of event.changedTouches || []) {
      const press = this.pressed.get(p.identifier);
      this.pressed.delete(p.identifier);
      if (press && press.key === this.controlAt(p.clientX, p.clientY) && this.enabled(press.key)) {
        if (press.key === 'p3Live' || press.key === 'p3Garage') {
          this.cancelDrag();
          this.panelPaintedAt = null;
          this.p3.panel.open(press.key === 'p3Live' ? 'live' : 'mon');
          return;
        }
        if (press.key === 'restock') {
          if (canCloseShop(this.game)) this.requestCheckout(true);
          else this.station.chooseRestock(this.game, () => { this.selected = null; });
          return;
        }
        if (press.key === 'pause' || (this.station && press.key === 'skillExit' && !this.skillResult)) { this.station.pause(); return; }
        if (this.station && ['newRun','skillExit','center:leave'].includes(press.key)) { this.station.returnFromRun(); return; }
        if (press.key === 'restart') {
          if (this.station && canPickShop(this.game)) {
            this.station.shopActions(this.game, (...args) => this.restart(...args)).main.run();
            return;
          }
          if (this.station && this.nextLoadAvailable) this.restart(freshSeed(this.game.seed));
          else this.restart();
        }
        if (press.key === 'newRun' || press.key === 'dispatchOpen') this.openDispatch();
        if (press.key === 'dispatchClose') this.dispatch = null;
        if (press.key === 'dispatchStart') this.startDispatch();
        if (press.key === 'dispatchOrders') this.openTransport();
        if (press.key.startsWith('order:')) this.useTransport(press.key.slice('order:'.length));
        if (press.key.startsWith('vehicle')) {
          previewVehicle(this.dispatch, this.dispatchCards[Number(press.key.slice(-1))]);
          this.refreshDispatchGoal();
        }
        if (press.key === 'sound') this.sound.toggle();
        if (press.key === 'rotate') this.rotate();
        if (press.key === 'checkout') this.requestCheckout();
        if (press.key === 'share') {
          if (this.station) this.station.resultOptions(this.nextLoadAvailable ? () => this.restart() : null, () => this.share(), this.station.shopActions(this.game, (...args) => this.restart(...args)).extra);
          else this.share();
        }
        if (press.key.startsWith('skill')) this.useSkillControl(press.key);
        if (press.key.startsWith('center:')) this.useCenter(press.key.slice('center:'.length));
      }
      if (p.identifier !== this.activePointer) continue;
      this.updateDrag(p);
      const divider = this.gesture.divider;
      const quickDrop = this.gesture.confirm && !this.selected?.dragging &&
        contains(this.layout.choices[this.gesture.offer], p.clientX, p.clientY);
      const drop =
        this.selected && contains(this.layout.stage, p.clientX, p.clientY) && this.gesture.moved;
      const turn =
        contains(this.layout.stage, p.clientX, p.clientY) && isRotationTap(this.gesture, this.time);
      this.activePointer = null;
      this.gesture = null;
      if (quickDrop) {
        if (confirmDrop(this.game, this.selected)) this.selected = null;
        else this.notify('这里太挤了，换个位置试试', true);
        continue;
      }
      if (divider) {
        if (contains(this.layout.stage, p.clientX, p.clientY)) this.game.shiftDivider(divider.x);
        continue;
      }
      if (turn) {
        this.rotate();
        this.renderer.effect({ type: 'turn', ...this.renderer.worldPoint(p.clientX, p.clientY) });
      }
      if (drop) {
        const s = this.selected;
        const dropped = s.cargo ? this.game.moveCargo(s.cargo, s.x, s.y, s.angle) :
          this.skill ? this.skill.release(s) : this.game.drop(s.shape.id, s.x, s.y, s.angle);
        if (dropped) this.selected = null;
        else {
          if (s.cargo) this.selected = null;
          else this.selected.dragging = false;
          this.notify('这里太挤了，往上挪一点', true);
        }
      } else if (this.selected?.cargo) this.selected = null;
      else if (this.selected) this.selected.dragging = false;
    }
  }
  touchCancel(event) {
    if (this.menuTouch('cancel', event)) return;
    if (this.transportTouch('cancel', event)) return;
    this.panelFinger = null;
    const points = event.changedTouches || [];
    if (!points.length) {
      this.cancelDrag();
      this.pressed.clear();
      return;
    }
    for (const p of points) {
      this.pressed.delete(p.identifier);
      if (p.identifier === this.activePointer) this.cancelDrag();
    }
  }
  requestCheckout(early = false) {
    if (!early && shopButton(this.game)) {
      if (this.game.sell()) {
        this.selected = null;
        this.cancelDrag();
      }
      return;
    }
    if (this.game.driving && this.game.phase === 'closing') {
      if (this.game.brake()) this.sound.play('stable');
      return;
    }
    if (this.station && this.game.deliveryRun && this.game.cargo.length)
      this.station.chooseDelivery(this.game, route => this.checkout(route));
    else this.checkout();
  }
  checkout(route) {
    if (this.game.checkout(route)) {
      if (this.game.driving) this.sound.play('departure');
      if (!this.skill) this.onboarding.interact();
      this.risk.clear();
      this.renderer.clearWobble();
      this.incomePulse = null;
      this.toast = null;
      this.selected = null;
      this.cancelDrag();
    }
  }
  openDispatch() {
    if (this.skill || this.departure.active || (this.game.placed > 0 && !this.result)) return;
    this.risk.clear();
    this.cancelDrag();
    this.pressed.clear();
    this.dispatch = setupOptions(this.game);
    if (this.result?.progress?.newVehicle)
      this.dispatch.vehicle = this.result.progress.newVehicle.id;
    this.refreshDispatch();
  }
  openTransport(fromCenter = false) {
    if (!this.enabled('dispatchOrders')) return;
    this.transportBoard = {
      index: 0,
      fromCenter,
      orders: [{ id: null, title: '自由搬运', detail: '自己决定装法和收工时机' }, ...transportOrders(this.dispatch.vehicle)],
    };
  }
  useTransport(action) {
    if (action === 'close') {
      const fromCenter = this.transportBoard.fromCenter;
      this.transportBoard = null;
      if (fromCenter) this.openCenter();
    }
    else if (action === 'start') this.startDispatch(this.transportBoard.orders[this.transportBoard.index].id);
    else this.transportBoard.index = Number(action);
  }
  startDispatch(order = null) {
    if (!this.enabled('dispatchStart')) return;
    const options = { ...this.dispatch };
    this.career.prefer(options);
    this.restart(freshSeed(this.game.seed), options, null, order);
  }
  openCenter() {
    if (this.skill || this.game.placed || this.departure.active) return;
    this.risk.clear();
    this.cancelDrag();
    this.pressed.clear();
    this.dispatch = null;
    this.transportBoard = null;
    this.center.page = this.center.invitation?.page ?? 'home';
  }
  startChallenge(challenge) {
    if (!this.skill) {
      if (this.game.placed) return;
      this.freeRun = {
        seed: this.game.seed, options: setupOptions(this.game), selected: this.selected,
        order: this.game.transportOrder?.id ?? null, liveToken: this.p3.challenge,
      };
    }
    this.restart(this.game.seed, this.freeRun.options, challenge);
  }
  useCenter(action) {
    const center = this.center;
    if (action === 'transport' && this.transportFactory && center.page === 'home') {
      this.pressed.clear();
      this.cancelDrag();
      this.transport = this.transportFactory(Matter, this.platform.screen, this.transportArt, this.career.snapshot, () => {
        this.transport = null;
        this.transportFinger = null;
        const info = this.platform.windowInfo();
        this.layout = createLayout(info);
        this.dpr = Math.min(info.pixelRatio || 1, 2);
        this.renderer.resize();
        this.view.resize(this.layout, this.dpr);
        this.lastTime = 0;
        this.center.page = this.center.invitation?.page ?? 'home';
      });
      this.resizeTransport();
    } else if (action === 'open') this.openCenter();
    else if (action === 'close') {
      if (center.page === 'invalid' || center.page === 'invite') center.invitation = null;
      center.page = null;
    } else if (action === 'orders') {
      center.page = null;
      this.openDispatch();
      this.openTransport(true);
    } else if (action === 'training') {
      center.page = null;
      this.skillBoard = { id: SKILLS[0].id, cards: skillCards(this.career.snapshot, this.skillRecords.get) };
    } else if (action === 'daily') this.startChallenge(dailyOrder());
    else if (action === 'friend') {
      if (center.invitation?.page === 'invite') center.page = 'invite';
      else this.startChallenge(friendOrder());
    } else if (action === 'accept') {
      const order = center.invitation.order;
      if (!currentFriendSeed(order.seed)) {
        center.invitation = EXPIRED_INVITATION;
        center.page = 'invalid';
        return;
      }
      center.invitation = null;
      this.startChallenge(order);
    } else if (action === 'retry') this.restart();
    else if (action === 'leave') this.leaveSkill();
    else if (action === 'historyDaily' || action === 'historyFriend')
      center.historyTab = action === 'historyDaily' ? 'daily' : 'friend';
    else if (action === 'send') {
      try {
        this.wx.shareAppMessage(this.challengePayload());
      } catch {
        center.shareError = '暂时无法转发，请稍后再试';
      }
    } else {
      center.page = action;
      center.shareError = null;
    }
  }
  leaveSkill() {
    if (!this.skill || !this.freeRun) return;
    const previous = this.freeRun;
    this.restart(previous.seed, previous.options, null, previous.order, previous.liveToken);
    this.freeRun = null;
    this.selected = previous.selected;
    this.center.page = 'home';
  }
  useSkillControl(key) {
    if (key === 'skillOpen' && this.dispatch) {
      this.openCenter();
    } else if (key === 'skillClose') {
      this.skillBoard = null;
      this.center.page = 'home';
    } else if (key.startsWith('skillCard') && this.skillBoard) {
      this.skillBoard.id = SKILLS[Number(key.slice(-1))].id;
    } else if (key === 'skillStart' && this.enabled(key) && !this.skill && this.game.placed === 0) {
      this.startChallenge(this.skillBoard.id);
    } else if (key === 'skillExit') {
      this.leaveSkill();
    } else if (key === 'skillRetry' && (this.skillResult || this.skill?.canRetry)) {
      this.restart();
    }
  }
  finishSkill() {
    if (this.skillResult) return;
    const result = this.skill.finish();
    if (!result) return;
    this.p3.settle(this.runId, this.skill, result);
    this.station?.phase('classic-result');
    this.skillResult = this.skill.order
      ? { ...result, ...this.haulingRecords.finish(this.skill.order, result) }
      : { ...result, saved: !result.completed || this.skillRecords.complete(this.skill.config, result.score) };
    if (this.skill.order) {
      this.center.page = 'result';
      this.prepareChallengeShare();
    }
    this.incomePulse = null;
    this.cancelDrag();
    this.selected = null;
    this.risk.clear();
    this.toast = null;
    this.pressed.clear();
    if (this.skillResult.newBest) this.sound.play('record');
    else if (this.skill.order || result.completed) this.sound.play('finished');
  }
  finish() {
    if (this.skill) {
      this.finishSkill();
      return;
    }
    if (this.result || this.game.phase !== 'finished') return;
    const freight = summarizeFreight(this.game);
    const { score } = freight;
    const progress = this.career.credit(this.runId, score);
    const mastery = this.records.finish(this.game.vehicle.id, score);
    const stars = garageStars(vehicleCards(progress.after, this.records.best));
    this.best = mastery.best;
    this.result = {
      progress,
      mastery,
      growth: receiptGoal(progress, mastery, stars),
      progressAge: 0,
      routeLabel: `${this.game.scene.name} · ${this.game.vehicle.name}`,
      order: orderReceipt(transportProgress(this.game, Matter), this.orderRecords),
      bundle: bundleReceipt(this.game),
      bundleStars: this.station?.finishBundles(this.game),
      liveObjective: this.p3.live.challengeResult(this.p3.challenge, this.game),
      ...freight,
      landingBonus: this.game.landingBonus,
      fitBonus: this.game.fitBonus,
      deliveryRun: this.game.deliveryRun,
      driving: this.game.driving,
      roadLost: this.game.roadLost,
      roadBonus: this.game.roadBonus,
      brakedBump: this.game.brakedBump,
      routeName: this.game.route?.name,
      newBest: mastery.best > mastery.previousBest,
      previousBest: this.recordTarget,
      reason: this.game.finishReason,
      delivered: this.game.delivered,
      placed: this.game.placed,
    };
    this.result.newRewards = this.p3.settle(this.runId, null, null, this.result.order?.completed).length;
    this.risk.clear();
    this.incomePulse = null;
    this.toast = null;
    this.pressed.clear();
    if (
      !this.game.driving && this.departure.start(this.result.reason, this.game.cargo.length, this.renderer.reducedMotion)
    )
      this.sound.play('departure');
    else this.sound.play('finished');
    this.selected = null;
    this.cancelDrag();
    this.shareImage = null;
    const snapshot = this.result,
      card = this.view.shareCard(this);
    try {
      card.toTempFilePath({
        destWidth: 500,
        destHeight: 400,
        fileType: 'png',
        success: (r) => {
          if (this.result === snapshot) this.shareImage = r.tempFilePath;
        },
        fail: () => {},
      });
    } catch {
      /* Sharing still works with a title and the native default screenshot. */
    }
  }
  share() {
    if (!this.result || this.departure.active) return;
    // This API has no reliable delivery-success callback. No fake success toast/reward.
    try {
      this.wx.shareAppMessage(sharePayload(this.result, this.shareImage));
    } catch {
      this.notify('暂时无法转发，请稍后再试', true);
    }
  }
  get nextLoadAvailable() {
    return !this.game.transportOrder && !this.p3.challenge;
  }
  prepareChallengeShare() {
    const snapshot = this.skillResult;
    try {
      this.challengeShareCanvas = drawChallengeShareCard(this.platform.createCanvas(), this.skill.order, snapshot);
      this.challengeShareCanvas.toTempFilePath({
        destWidth: 500, destHeight: 400, fileType: 'png',
        success: ({ tempFilePath }) => {
          if (this.skillResult === snapshot) this.shareImage = tempFilePath;
        },
        fail: () => {},
      });
    } catch {
      // The query and title can still be shared with the platform's default image.
    }
  }
  challengePayload() {
    const order = this.skill.order;
    const copy = shareCopy(order, this.skillResult);
    return {
      title: `${copy.title} · ${copy.amount} · ${copy.details}`,
      query: challengeQuery(order, this.skillResult),
      ...(this.shareImage ? { imageUrl: this.shareImage } : {}),
    };
  }
  restart(
    seed = this.game.seed, options = setupOptions(this.game), challenge = this.skill?.order ?? this.skill?.config.id,
    order = this.game.transportOrder?.id, liveToken = arguments.length === 0 ? this.p3.challenge : null,
  ) {
    const next = typeof challenge === 'object' && challenge
      ? startHaul(Matter, challenge)
      : challenge ? startSkill(Matter, challenge, this.career.snapshot) : null;
    if (challenge && !next) return;
    options = { ...availableSetup(this.career.snapshot, options), bundleRun: options.bundleRun, shop: options.shop, firstStop: options.firstStop };
    if (!challenge && !this.skill) this.career.flush();
    this.cancelDrag();
    this.pressed.clear();
    this.sound.unlock();
    this.game.destroy();
    this.p3.begin(liveToken);
    this.skill = next;
    this.game = this.skill?.game ?? createLoadingGame(Matter, seed, liveToken ? { ...options, supplyVersion: 1 } : options, order);
    this.station?.phase('classic-game');
    this.orderStatus = transportProgress(this.game, Matter);
    this.transportBoard = null;
    this.skillBoard = null;
    this.skillResult = null;
    this.center.page = null;
    this.center.shareError = null;
    this.challengeShareCanvas = null;
    this.runId = newRunId();
    this.best = this.records.best(this.game.vehicle.id);
    this.dispatch = null;
    this.recordTarget = this.best;
    this.recordCelebrated = false;
    this.selected = null;
    this.result = null;
    this.departure.reset();
    this.incomePulse = null;
    this.risk.reset();
    this.shareImage = null;
    this.toast = null;
    this.onboarding.restart();
    this.accumulator = 0;
    this.lastTime = 0;
    this.renderer.reset();
    this.offerArrival = this.time;
  }
  step(dt) {
    if (this.p3.panel.active || this.dispatch || this.center.page || this.skillBoard) return;
    this.time += dt;
    this.onboarding.advance(dt);
    this.risk.advance(dt);
    if (this.departure.advance(dt)) this.sound.play('finished');
    if (this.result && !this.departure.active) this.result.progressAge += dt;
    this.accumulator += dt * 1000;
    const step = 1000 / 60;
    const previousScore = this.game.score;
    while (this.accumulator >= step) {
      this.game.step(step);
      this.accumulator -= step;
    }
    const events = this.game.drainEvents();
    if (this.game.transportOrder && events.some(({ type }) => type === 'stable' || type === 'lost'))
      this.orderStatus = transportProgress(this.game, Matter);
    for (const e of events) {
      let points = this.skill?.observe?.(e);
      const latest = this.game.parcels.at(-1);
      if (!this.skill && e.type === 'stable' && e.bridge && latest?.shape.id === 'long')
        points = bridgeContactPoints(this.game, latest);
      if (points?.length) this.renderer.effect({ type: 'skill-bridge', points });
      const guided = !this.skill && !this.game.bundles && this.onboarding.settle(e, this.game);
      if (!this.risk.observe(e, guided)) continue;
      if (e.type !== 'wobble' || this.risk.notice?.kind === 'wobble') this.renderer.effect(e);
      if (guided || this.risk.notice) this.toast = null;
      if (e.type === 'drop' || e.type === 'move') {
        this.incomePulse = null;
        this.sound.play('drop');
      }
      if (e.type === 'wobble') this.sound.play('wobble', e.strength, e.heavy);
      if (e.type === 'shipment') {
        this.incomePulse = { started: this.time };
        this.sound.play('rescue');
        this.sound.play('cash');
        this.platform.vibrate(false);
      }
      if (e.type === 'impact') {
        this.sound.play('impact', e.speed, e.heavy);
        if (e.speed > 4) this.platform.vibrate(e.heavy);
      }
      if (e.type === 'stable') {
        if (!e.repositioned) this.offerArrival = this.time;
        if (e.earned > 0) {
          if (this.game.score > previousScore && this.game.phase !== 'finished')
            this.incomePulse = { started: this.time };
          this.sound.play(e.closeCall || e.landing || e.fit ? 'rescue' : 'stable');
          this.sound.play('cash');
          if (e.closeCall || e.landing || e.fit) this.platform.vibrate(false);
        }
        if (!this.skill && !this.recordCelebrated && recordProgress(this.game.score, this.recordTarget).exceeded) {
          this.recordCelebrated = true;
          this.sound.play('record');
        }
      }
      if (e.type === 'lost') {
        this.incomePulse = null;
        this.sound.play('lost');
        this.selected = null;
        this.cancelDrag();
      }
      if (e.type === 'finished') this.finish();
    }
    this.skill?.autoCheckout();
  }
  frame(now) {
    if (this.station?.active && !this.p3.panel.active && !this.hidden) {
      if (this.pendingInvitation && !this.station.modal) {
        const entry = this.pendingInvitation;
        this.pendingInvitation = null;
        this.station.invitation(entry);
      }
      this.station.animated?.frame(now);
      if (this.station.animated || this.menuPaintedAt == null || now - this.menuPaintedAt >= 1000) {
        const overlaysClassic = this.station.overlaysClassic;
        if (overlaysClassic) {
          this.renderer.render(0, this.time);
          this.view.render(this, this.time, null);
        }
        const ctx = this.platform.screen.getContext('2d');
        const info = this.platform.windowInfo();
        const scale = this.platform.screen.width / info.windowWidth;
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        this.stationView.draw(ctx, info.windowWidth, info.windowHeight, {
          top: Math.max(info.safeArea?.top || 0, info.capsule?.bottom || 0),
          bottom: Math.max(0, info.windowHeight - (info.safeArea?.bottom ?? info.windowHeight)),
          preserveScene: overlaysClassic,
        });
        this.menuPaintedAt = now;
      }
      return;
    }
    if (this.transport) {
      if (!this.hidden) this.transport.frame(now);
      return;
    }
    const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, 0.065) : 0;
    this.lastTime = now;
    if (this.p3.panel.active && !this.paused) {
      if (this.panelPaintedAt == null || now - this.panelPaintedAt >= 1000) {
        this.view.render(this, this.time, null);
        this.panelPaintedAt = now;
      }
      return;
    }
    if (!this.paused) this.step(dt);
    if (!this.hidden) {
      if (this.result && !this.departure.active) this.station?.phase('classic-result');
      const hint = this.onboardingHint;
      this.renderer.render(this.paused ? 0 : dt, this.time, this.departure.progress, hint, this.riskNotice);
      this.view.render(this, this.time, hint);
    }
  }
}

export async function startNativeGame(wx, schedule = requestAnimationFrame, transportFactory = null, installPages) {
  const platform = createPlatform(wx),
    info = platform.windowInfo(),
    ctx = platform.screen.getContext('2d');
  platform.screen.width = info.windowWidth;
  platform.screen.height = info.windowHeight;
  ctx.fillStyle = '#259fea';
  ctx.fillRect(0, 0, info.windowWidth, info.windowHeight);
  text(
    ctx,
    '正在把推车搬过来…',
    info.windowWidth / 2,
    info.windowHeight / 2,
    18,
    '#fff4cf',
    'center',
  );
  let app, foregroundQuery;
  let hidden = false;
  wx.onHide(() => {
    hidden = true;
    app?.suspend();
  });
  wx.onShow((options) => {
    hidden = false;
    if (app) app.resume(options);
    else if (options?.query?.challengeMode !== undefined || options?.query?.from === 'result')
      foregroundQuery = options.query;
  });
  try {
    const art = await loadNativeArt(platform);
    app = new NativeGame(platform, art, undefined, foregroundQuery, transportFactory);
    installPages?.(app, art);
    if (hidden) app.suspend();
    const loop = (now) => {
      app.frame(now);
      schedule(loop);
    };
    schedule(loop);
    return app;
  } catch (error) {
    console.error(`[${GAME_NAME}]`, error);
    ctx.fillStyle = '#259fea';
    ctx.fillRect(0, 0, info.windowWidth, info.windowHeight);
    text(
      ctx,
      '装货站还没准备好，请重新进入',
      info.windowWidth / 2,
      info.windowHeight / 2,
      14,
      '#fff4cf',
      'center',
    );
    throw error;
  }
}
