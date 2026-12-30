import { LIVE_KEY } from '../src/live-ops.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNativeGame, readFriendScore } from '../minigame/app.mjs';
import { createLayout } from '../minigame/layout.mjs';
import { centerLayout } from '../minigame/challenge-view.mjs';
import Matter from 'matter-js';
import { createGame, SHAPES, parcelPose } from '../src/physics.mjs';
import { recordProgress, recordResult } from '../src/challenge.mjs';
import { ONBOARDING_KEY } from '../src/onboarding.mjs';
import { describeFreight } from '../src/freight-presentation.mjs';
import { SKILL_RECORD_KEY } from '../src/skill-challenge-records.mjs';

// Deliberately no window, document, Image, ResizeObserver or browser audio.
// Drawing is stubbed here; image/layout verification runs against the built bundle.
function nativeHost({ saveFails = false, delayCard = false } = {}) {
  const hooks = {},
    saves = {},
    shares = [],
    cards = [],
    canvases = [];
  const info = {
    windowWidth: 390,
    windowHeight: 844,
    pixelRatio: 3,
    safeArea: { top: 47, bottom: 810 },
  };
  const noop = () => {};
  const wx = {
    createCanvas() {
      const textDraws = [];
      const guideStrokes = [];
      let dash = [], path = [];
      const ctx = new Proxy(
        {
          globalAlpha: 1,
          roundRect: undefined,
          measureText: (text) => ({ width: String(text).length * 9 }),
          createLinearGradient: () => ({ addColorStop: noop }),
          clearRect: () => {
            textDraws.length = 0;
            guideStrokes.length = 0;
          },
          beginPath: () => { path = []; },
          moveTo: (x, y) => path.push([x, y]),
          lineTo: (x, y) => path.push([x, y]),
          setLineDash: (value) => { dash = value; },
          stroke: () => { if (dash.length && path.length === 2) guideStrokes.push(path); },
          fillText: (value) => {
            textDraws.push(value);
          },
        },
        { get: (target, key) => (key in target ? target[key] : noop) },
      );
      const canvas = {
        width: 0,
        height: 0,
        textDraws,
        guideStrokes,
        getContext: () => ctx,
        toTempFilePath(options) {
          cards.push(options);
          if (!delayCard) options.success({ tempFilePath: 'wxfile://result.png' });
        },
      };
      canvases.push(canvas);
      return canvas;
    },
    createImage() {
      return {
        width: 1536,
        height: 1536,
        set src(value) {
          queueMicrotask(() => this.onload());
        },
      };
    },
    getWindowInfo: () => info,
    getMenuButtonBoundingClientRect: () => ({ bottom: 83 }),
    getStorageSync: (key) => saves[key],
    setStorageSync(key, value) {
      if (saveFails) throw Error('storage unavailable');
      saves[key] = value;
    },
    createWebAudioContext() {
      throw Error('audio unavailable');
    },
    vibrateShort: noop,
    showShareMenu: noop,
    getLaunchOptionsSync: () => ({ query: {} }),
    shareAppMessage: (payload) => shares.push(payload),
  };
  for (const name of [
    'TouchStart',
    'TouchMove',
    'TouchEnd',
    'TouchCancel',
    'WindowResize',
    'Hide',
    'Show',
    'ShareAppMessage',
  ])
    wx['on' + name] = (fn) => (hooks[name] = fn);
  return { wx, hooks, saves, shares, cards, canvases, info };
}
const touch = (identifier, x, y) => ({ identifier, clientX: x, clientY: y });
const center = (r, id = 1) => touch(id, r.x + r.width / 2, r.y + r.height / 2);
function settle(app) {
  for (let i = 0; i < 900 && app.game.phase !== 'ready' && app.game.phase !== 'finished'; i++)
    app.step(1 / 60);
}
function deliverAndFinish(app) {
  app.game.pairs[app.game.placed] = [SHAPES[1], SHAPES[0]];
  assert.equal(app.game.drop('flat', 180, 250, 0), true);
  settle(app);
  assert.equal(app.game.score, 16);
  app.checkout();
  settle(app);
  assert.equal(app.result.score, 16);
  for (let i = 0; i < 90 && app.departure.active; i++) app.step(1 / 60);
}

test('native skill board uses fixed vehicles, records only the earned contract and restores free play', async () => {
  const host = nativeHost();
  host.saves['one-more-career-v1'] = { version: 1, total: 299, runs: 0, paid: [] };
  const app = await startNativeGame(host.wx, () => {});
  const original = JSON.stringify(host.saves);
  const seed = app.game.seed;
  const tap = (point) => {
    host.hooks.TouchStart({ changedTouches: [point] });
    host.hooks.TouchEnd({ changedTouches: [point] });
  };
  app.openDispatch();
  tap(center(app.layout.skillOpen));
  tap(center(centerLayout(app.layout, 'home').controls.training));
  tap(center(app.layout.skillCards[2]));
  assert.equal(app.enabled('skillStart'), false);
  tap(center(app.layout.skillStart));
  assert.equal(app.skill, null);
  tap(center(app.layout.skillCards[1]));
  tap(center(app.layout.skillStart));
  assert.equal(app.skill.config.id, 'balance');
  assert.equal(app.game.vehicle.id, 'trolley');

  assert.ok(app.game.drop('flat', 180, 340));
  settle(app);
  const index = app.game.offers.findIndex((shape) => shape.id === 'ballast');
  tap(center(app.layout.choices[index]));
  const blank = touch(1, app.layout.stage.x + 18, app.layout.stage.y + 94);
  tap(blank);
  assert.equal(app.selected.angle, Math.PI / 2);
  const lift = touch(1, app.layout.width / 2, app.layout.stage.bottom - 95);
  host.hooks.TouchStart({ changedTouches: [blank] });
  host.hooks.TouchMove({ changedTouches: [lift] });
  host.hooks.TouchEnd({ changedTouches: [lift] });
  settle(app);
  assert.equal(app.skill.progress, 1);
  tap(center(app.layout.checkout));
  settle(app);
  assert.ok(app.skillResult.completed);
  assert.equal(app.skillResult.score, 48);
  app.finish();
  const { [SKILL_RECORD_KEY]: skills, [LIVE_KEY]: live, ...unchanged } = host.saves;
  assert.ok(live);
  assert.equal(JSON.stringify(unchanged), original);
  assert.equal(skills.records.balance.count, 1);
  tap(center(app.layout.skillRetry));
  assert.deepEqual(app.game.offers.map(({ id }) => id), ['flat', 'square']);
  tap(center(app.layout.skillExit));
  assert.equal(app.skill, null);
  assert.equal(app.game.seed, seed);
  assert.equal(app.game.vehicle.id, 'trolley');
  app.game.destroy();
});

test('native unearned freight leaves the total at zero and can be checked out without a cash cue', async () => {
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {});
  app.restart(2);
  const voices = [];
  app.sound.play = (kind) => voices.push(kind);
  assert.equal(app.enabled('checkout'), false);
  app.game.pairs[0] = [SHAPES[1], SHAPES[0]];
  assert.ok(app.game.drop('flat', 325, 300));
  settle(app);
  assert.equal(app.game.score, 0);
  assert.equal(app.game.lost, 1);
  assert.equal(app.incomePulse, null);
  assert.equal(app.riskNotice.kind, 'unearned');
  assert.deepEqual(app.riskNotice.lines, ['掉落 1 件 · 未赚 ¥16']);
  assert.ok(!voices.includes('cash'));
  assert.equal(app.enabled('checkout'), true);
  app.view.render(app, app.time, null);
  assert.ok(host.canvases[0].textDraws.includes('发车 · ¥0'));
  assert.ok(host.canvases[0].textDraws.includes('掉落 1/3'));
  app.checkout();
  settle(app);
  assert.equal(app.result.score, 0);
  assert.equal(app.result.deducted, 0);
  assert.equal(app.result.unearned, 16);
  app.restart();
  assert.equal(app.riskNotice, null);
  app.game.destroy();
});

test('native final clearing retains new freight, shows over-threshold drops and credits the final score once', async () => {
  const host = nativeHost();
  host.saves['one-more-career-v1'] = {
    version: 1, total: 1200, runs: 0, paid: [], preferred: { scene: 'warehouse', vehicle: 'shortbed' },
  };
  const app = await startNativeGame(host.wx, () => {});
  app.restart(0);
  assert.ok(app.game.shiftDivider(276));
  const setup = [['flat', 180, 350], ['long', 180, 320], ['small', 180, 285], ['square', 180, 232]];
  for (const move of setup) {
    app.game.pairs[app.game.placed] = [SHAPES.find(({ id }) => id === move[0]), SHAPES[1]];
    assert.ok(app.game.drop(...move));
    settle(app);
  }
  assert.equal(app.game.score, 62);
  const original = app.game.cargo;
  app.game.pairs[app.game.placed] = [SHAPES[0], SHAPES[1]];
  assert.ok(app.game.drop('square', 180, 150));
  // Synthetic stress case. The real loss method removes four previously secured
  // cargo bodies in a single physics interval, leaving the new one in the world.
  for (const parcel of original) app.game.lose(parcel);
  app.step(1 / 60);
  assert.equal(app.game.phase, 'closing');
  assert.equal(app.game.score, 0);
  assert.equal(app.game.lost, 4);
  assert.equal(app.enabled('checkout'), false);
  app.view.render(app, app.time, null);
  assert.ok(host.canvases[0].textDraws.includes('掉落 4/3'));
  assert.ok(host.canvases[0].textDraws.includes('清点中'));
  assert.deepEqual(app.riskNotice.lines, ['掉落 4 件 · 扣回 ¥62']);
  settle(app);
  assert.equal(app.result.score, 12, 'finished can count new cargo without a stable event');
  assert.equal(app.result.delivered, 1);
  assert.equal(app.result.lost, 4);
  assert.equal(app.result.deducted, 62);
  assert.equal(app.result.unearned, 0);
  assert.equal(app.riskNotice, null);
  assert.equal(host.saves['one-more-career-v1'].total, 1212);
  app.finish();
  assert.equal(host.saves['one-more-career-v1'].total, 1212);
  assert.equal(host.saves['one-more-career-v1'].runs, 1);
  app.game.destroy();
});

test('native freight rows belong to existing touch zones and retain the current pair until ready', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  app.restart(2);
  for (const [width, height, top, bottom] of [
    [320, 568, 20, 0],
    [390, 844, 47, 34],
    [430, 932, 59, 34],
  ]) {
    const layout = createLayout({
      windowWidth: width,
      windowHeight: height,
      safeArea: { top, bottom: height - bottom },
      capsule: { bottom: top + 36 },
    });
    for (const [i, info] of layout.choiceInfo.entries()) {
      const offer = layout.choices[i];
      assert.ok(info.left > offer.left && info.right < offer.right && info.bottom === offer.bottom);
      assert.ok(info.top > layout.stage.bottom && info.bottom < layout.checkout.top);
      assert.ok(offer.top + layout.choiceCanvasTop + layout.choiceCanvasHeight < info.top);
    }
    assert.ok(layout.choiceInfo[0].right < layout.choiceInfo[1].left);
  }

  const readOffers = () => app.game.offers.map(describeFreight);
  const paint = () => {
    app.view.render(app, app.time, app.onboardingHint);
    return host.canvases[0].textDraws;
  };
  const checkPair = (visible, offers) => {
    for (const { label, value, name } of offers) {
      assert.ok(visible.some((text, i) => text === label && visible[i - 1] === name && visible[i - 2] === `¥${value}`));
    }
  };
  const first = readOffers();
  checkPair(paint(), first);
  const canvasCount = host.canvases.length;
  checkPair(paint(), first);
  assert.equal(host.canvases.length, canvasCount, 'unchanged offers do not allocate canvases');

  const label = app.layout.choiceInfo[0];
  const p = touch(1, label.left + 78, label.top + 12);
  app.touchStart({ changedTouches: [p] });
  app.touchEnd({ changedTouches: [p] });
  assert.equal(app.selected.shape.id, first[0].id);
  assert.equal(app.selected.angle, 0, 'label taps are not rotation gestures');

  const dest = touch(1, app.layout.width / 2, app.layout.stage.bottom - 103);
  app.touchStart({ changedTouches: [p] });
  app.touchMove({ changedTouches: [dest] });
  app.touchEnd({ changedTouches: [dest] });
  assert.equal(app.game.phase, 'settling');
  assert.equal(app.enabled('checkout'), false);
  checkPair(paint(), first);
  assert.equal(app.game.pairs.length, 1, 'drawing the disabled row does not generate future offers');
  app.resize();
  checkPair(paint(), first);
  settle(app);

  const next = readOffers();
  assert.notDeepEqual(next.map(({ id }) => id), first.map(({ id }) => id));
  const visible = paint();
  checkPair(visible, next);
  assert.ok(!visible.includes('低矮铺底'));
  assert.equal(app.game.score, first[0].value);
  app.restart();
  checkPair(paint(), first);
  app.game.destroy();
});

test('native onboarding follows real touch and settlement without changing results or retry', async () => {
  const firstHost = nativeHost();
  const returningHost = nativeHost();
  returningHost.saves[ONBOARDING_KEY] = 1;
  const first = await startNativeGame(firstHost.wx, () => {});
  const returning = await startNativeGame(returningHost.wx, () => {});
  first.restart(0);
  returning.restart(0);
  assert.equal(first.onboardingHint.kind, 'intro');
  assert.equal(returning.onboardingHint, null);

  function deliver(app, inset) {
    const choice = center(app.layout.choices[0]);
    const destination = touch(1, app.layout.width / 2, app.layout.stage.bottom - inset);
    assert.equal(app.enabled('checkout'), app.game.placed > 0);
    app.touchStart({ changedTouches: [choice] });
    assert.equal(app.onboardingHint, null, 'the initial touch immediately clears the card');
    app.touchMove({ changedTouches: [destination] });
    assert.equal(app.selected.dragging, true);
    assert.equal(app.onboardingHint, null);
    const scoreBefore = app.game.score;
    app.touchEnd({ changedTouches: [destination] });
    assert.equal(app.game.phase, 'settling');
    assert.equal(app.enabled('checkout'), false);
    assert.equal(app.game.score, scoreBefore);
    settle(app);
    assert.equal(app.game.phase, 'ready');
    assert.equal(app.enabled('checkout'), true);
  }
  const result = (app) => ({
    score: app.game.score,
    lost: app.game.lost,
    cargo: app.game.cargo.map(({ body, secured }) => [body.position, body.angle, secured]),
  });

  deliver(first, 108);
  deliver(returning, 108);
  assert.ok(first.game.score > 0);
  assert.deepEqual(result(first), result(returning));
  assert.equal(first.onboardingHint.kind, 'decision');
  assert.equal(first.onboardingHint.score, first.game.score);
  assert.equal(firstHost.saves[ONBOARDING_KEY], 1);
  assert.equal(firstHost.saves['one-more-rotation-learned-v1'], undefined);
  firstHost.hooks.Hide();
  first.frame(1000);
  first.frame(6000);
  firstHost.hooks.Show({});
  assert.equal(first.onboardingHint.kind, 'decision');

  deliver(first, 155);
  deliver(returning, 155);
  assert.deepEqual(result(first), result(returning));
  assert.equal(first.onboardingHint, null, 'a second settle does not revive the decision card');
  first.checkout();
  settle(first);
  assert.equal(first.result.score, returning.game.score);
  assert.equal(firstHost.saves['one-more-career-v1'].total, first.result.score);
  first.restart();
  assert.equal(first.game.seed, 0);
  assert.equal(first.onboardingHint, null);
  const offer = center(first.layout.choices[0]);
  first.touchStart({ changedTouches: [offer] });
  first.touchEnd({ changedTouches: [offer] });
  assert.equal(first.onboardingHint.kind, 'rotation');
  first.openDispatch();
  first.startDispatch();
  assert.notEqual(first.game.seed, 0);
  assert.equal(first.onboardingHint, null);
  const reopened = await startNativeGame(firstHost.wx, () => {});
  assert.equal(reopened.onboardingHint, null);
  assert.equal(reopened.career.snapshot.total, firstHost.saves['one-more-career-v1'].total);
  for (const app of [first, returning, reopened]) app.game.destroy();
});

test('the in-trip brake uses the same workbench slot and respects the next bump', async () => {
  const app = await startNativeGame(nativeHost().wx, () => {});
  try {
    app.game.pairs[0] = [SHAPES[1], SHAPES[0]];
    assert.ok(app.game.drop('flat', 180, 360));
    settle(app);
    app.checkout('shortcut');
    assert.equal(app.game.nextBump, 0);
    while (app.game.nextBump === 0) app.step(1 / 60);
    assert.equal(app.game.nextBump, 1);
    const event = { changedTouches: [center(app.workbenchControls.checkout)] };
    app.touchStart(event);
    app.touchEnd(event);
    assert.equal(app.game.brakedBump, 1);
    assert.equal(app.workbenchControls.checkout, null);
    settle(app);
    assert.equal(app.result.roadBonus, 2);
    assert.equal(app.result.score, 18);
  } finally {
    app.game.destroy();
  }
});

test('the road pauses in background and income is banked once after the run', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  app.game.pairs[0] = [SHAPES[1], SHAPES[0]];
  app.game.drop('flat', 180, 250);
  settle(app);
  assert.ok(app.incomePulse);
  app.checkout();
  assert.equal(app.game.roadProgress, 0);
  assert.equal(app.result, null);
  assert.equal(host.saves['one-more-best'], undefined);
  const game = app.game,
    body = game.cargo[0].body;
  const retry = center(app.layout.restart);
  host.hooks.TouchStart({ changedTouches: [retry] });
  host.hooks.TouchEnd({ changedTouches: [retry] });
  assert.equal(app.game, game);
  app.frame(1000);
  app.frame(1050);
  const progress = app.game.roadProgress;
  assert.ok(progress > 0);
  const snapshot = JSON.stringify(body.position);
  host.hooks.Hide();
  app.frame(300000);
  assert.equal(app.game.roadProgress, progress);
  assert.equal(JSON.stringify(body.position), snapshot);
  host.hooks.Show({});
  app.frame(600000);
  assert.equal(app.game.roadProgress, progress);
  for (let i = 0; i < 150; i++) app.frame(600000 + (i + 1) * 17);
  assert.equal(app.departure.active, false);
  assert.equal(app.result.score, 16);
  assert.equal(host.saves['one-more-best'], 16);
  assert.equal(app.career.snapshot.runs, 1);
  assert.equal(app.controlAt(retry.clientX, retry.clientY), 'restart');
  app.restart();
  assert.equal(app.departure.progress, 0);
  assert.equal(app.incomePulse, null);
  app.game.destroy();
});

test('native startup, rendering and real settlement work without browser globals', async () => {
  assert.equal(typeof document, 'undefined');
  const host = nativeHost({ saveFails: true });
  let scheduled;
  const app = await startNativeGame(host.wx, (fn) => (scheduled = fn));
  assert.equal(app.platform.screen, host.canvases[0]);
  assert.equal(app.dpr, 2);
  assert.equal(typeof host.canvases[0].getContext().roundRect, 'function');
  scheduled(1000);
  deliverAndFinish(app);
  app.frame(1017);
  assert.equal(app.result.delivered, 1);
  assert.equal(app.best, 16, 'storage failure must not prevent finishing');
  app.share();
  assert.equal(host.shares[0].imageUrl, 'wxfile://result.png');
  assert.equal(host.shares[0].query, 'from=result&score=16&delivered=1');
  assert.equal('success' in host.shares[0], false, 'do not infer a successful delivery');
  assert.deepEqual(host.hooks.ShareAppMessage(), host.shares[0]);
  app.game.destroy();
});

test('extra fingers never interrupt a drag; cancellation and backgrounding preserve the run', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  const primary = center(app.layout.choices[0]);
  host.hooks.TouchStart({ changedTouches: [primary] });
  const held = touch(1, 195, app.layout.stage.y + app.layout.stage.height / 2);
  host.hooks.TouchMove({ changedTouches: [held] });
  const second = touch(2, app.layout.stage.x + 12, app.layout.stage.y + 100);
  host.hooks.TouchStart({ changedTouches: [second] });
  host.hooks.TouchEnd({ changedTouches: [second] });
  assert.equal(app.activePointer, 1);
  assert.equal(app.selected.angle, 0);
  assert.equal(app.game.placed, 0);
  host.hooks.TouchCancel({ changedTouches: [held] });
  assert.equal(app.activePointer, null);
  host.hooks.TouchStart({ changedTouches: [primary] });
  const world = app.game;
  host.hooks.Hide();
  const elapsed = app.time;
  app.frame(300000);
  assert.equal(app.time, elapsed);
  assert.equal(app.activePointer, null);
  host.hooks.Show({ query: { from: 'result', score: '76', delivered: '2' } });
  app.frame(600000);
  assert.equal(app.time, elapsed, 'first resumed frame must not simulate time spent away');
  assert.equal(app.game, world);
  assert.match(app.toast.message, /76/);
  assert.equal(app.game.score, 0, 'friend query is display only');
  app.game.destroy();
});

test('late share-card exports cannot replace a new run or newer result', async () => {
  const host = nativeHost({ delayCard: true }),
    app = await startNativeGame(host.wx, () => {});
  deliverAndFinish(app);
  assert.equal(host.cards.length, 1);
  app.restart(25);
  deliverAndFinish(app);
  host.cards[0].success({ tempFilePath: 'wxfile://stale.png' });
  assert.equal(app.shareImage, null);
  host.cards[1].success({ tempFilePath: 'wxfile://current.png' });
  app.share();
  assert.equal(host.shares[0].imageUrl, 'wxfile://current.png');
  app.restart(25);
  assert.equal(app.result, null);
  assert.equal(app.shareImage, null);
  assert.equal(app.best, 16);
  assert.equal(app.game.placed, 0);
  app.game.destroy();
});

test('safe areas, capsule and receipt controls fit supported portrait screens', () => {
  for (const [width, height, top, bottom] of [
    [320, 568, 20, 0],
    [390, 844, 47, 34],
    [430, 932, 59, 34],
  ]) {
    const l = createLayout({
      windowWidth: width,
      windowHeight: height,
      safeArea: { top, bottom: height - bottom },
      capsule: { bottom: top + 36 },
    });
    assert.ok(l.logo.y >= top + 44);
    assert.ok(l.stage.height > 120);
    for (const key of [
      'checkout',
      'restart',
      'share',
      'newRun',
      'vehicle0',
      'vehicle1',
      'vehicle2',
      'vehicle3',
      'dispatchStart',
    ]) {
      assert.ok(l[key].x >= 0 && l[key].right <= width);
      assert.ok(l[key].y > top && l[key].bottom < height - bottom);
    }
    assert.ok(l.restart.bottom < l.share.y && l.share.bottom < l.receipt.bottom);
    assert.ok(l.newRun.right < l.share.x);
    assert.ok(l.vehicle0.right < l.vehicle1.x && l.vehicle2.right < l.vehicle3.x);
    assert.equal(l.vehicle0.y, l.vehicle1.y);
    assert.equal(l.vehicle2.y, l.vehicle3.y);
    assert.ok(l.vehicle0.bottom < l.vehicle2.y && l.vehicle1.bottom < l.vehicle3.y);
    assert.ok(l.vehicle2.bottom < l.dispatchStart.y - 40);
  }
});

test('empty-space taps rotate once, teach once, and do not move or release the selected cargo', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  const tap = (p) => {
    app.touchStart({ changedTouches: [p] });
    app.touchEnd({ changedTouches: [p] });
  };
  const blank = touch(1, app.layout.stage.x + 12, app.layout.stage.y + 100);
  tap(blank);
  assert.equal(app.game.placed, 0);
  tap(center(app.layout.choices[0]));
  assert.equal(app.selected.rotationHint, true);
  const x = app.selected.x;
  for (let i = 1; i <= 4; i++) {
    app.touchStart({ changedTouches: [blank] });
    assert.equal(
      app.selected.angle,
      ((i - 1) * Math.PI) / 2,
      'wait for release before identifying a tap',
    );
    app.touchEnd({ changedTouches: [blank] });
    assert.equal(app.selected.angle, (i * Math.PI) / 2);
    assert.equal(app.selected.x, x);
    assert.equal(app.game.placed, 0);
  }
  assert.equal(app.selected.rotationHint, false);
  assert.equal(host.saves['one-more-rotation-learned-v1'], 1);
  tap(center(app.layout.choices[1]));
  assert.equal(app.selected.angle, 0, 'choosing another cargo never rotates it');
  assert.equal(app.selected.rotationHint, false);
  app.restart();
  tap(center(app.layout.choices[0]));
  assert.equal(app.selected.rotationHint, false);
  app.game.destroy();
  const reopened = await startNativeGame(host.wx, () => {});
  reopened.select(reopened.game.offers[0]);
  assert.equal(reopened.selected.rotationHint, false, 'learned gesture survives reopening');
  reopened.game.destroy();
});

test('jitter, long presses, UI taps, cancellation and dragging out have distinct outcomes', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  const offer = center(app.layout.choices[0]);
  const blank = touch(1, app.layout.stage.x + 12, app.layout.stage.y + 100);
  app.touchStart({ changedTouches: [offer] });
  app.touchEnd({ changedTouches: [offer] });
  app.touchStart({ changedTouches: [blank] });
  app.touchMove({ changedTouches: [touch(1, blank.clientX + 3, blank.clientY + 2)] });
  assert.equal(app.selected.dragging, false);
  app.touchEnd({ changedTouches: [blank] });
  assert.equal(app.selected.angle, Math.PI / 2);
  app.touchStart({ changedTouches: [blank] });
  app.step(0.4);
  app.touchEnd({ changedTouches: [blank] });
  assert.equal(app.selected.angle, Math.PI / 2);
  const sound = center(app.layout.sound);
  app.touchStart({ changedTouches: [sound] });
  app.touchEnd({ changedTouches: [sound] });
  assert.equal(app.selected.angle, Math.PI / 2);
  app.touchStart({ changedTouches: [blank] });
  app.touchCancel({ changedTouches: [blank] });
  app.touchEnd({ changedTouches: [blank] });
  assert.equal(app.selected.angle, Math.PI / 2);
  app.touchStart({ changedTouches: [blank] });
  app.touchMove({ changedTouches: [touch(1, blank.clientX + 30, blank.clientY)] });
  const outside = touch(1, 2, app.layout.stage.bottom + 10);
  app.touchEnd({ changedTouches: [outside] });
  assert.equal(app.game.placed, 0);
  assert.equal(app.selected.dragging, false);
  app.touchStart({ changedTouches: [blank] });
  const target = touch(1, app.layout.width / 2, app.layout.stage.y + app.layout.stage.height * 0.6);
  app.touchMove({ changedTouches: [target] });
  const preview = { ...app.selected };
  app.touchEnd({ changedTouches: [target] });
  assert.equal(app.game.placed, 1);
  assert.equal(app.selected, null);
  assert.ok(Math.abs(parcelPose(app.game.parcels[0]).x - preview.x) < 0.001);
  assert.ok(Math.abs(parcelPose(app.game.parcels[0]).y - preview.y) < 0.001);
  app.game.destroy();
});

test('tapping real cargo or the held silhouette cannot rotate or drop it', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  app.game.pairs[0] = [SHAPES[1], SHAPES[0]];
  app.game.drop('flat', 180, 300);
  settle(app);
  app.select(app.game.offers[0]);
  for (let i = 0; i < 120; i++) app.renderer.render(1 / 60, 0);
  const a = app.renderer.worldPoint(0, 0),
    b = app.renderer.worldPoint(1, 1);
  for (const pos of [app.game.cargo[0].body.position, app.selected]) {
    const p = touch(1, (pos.x - a.x) / (b.x - a.x), (pos.y - a.y) / (b.y - a.y));
    app.touchStart({ changedTouches: [p] });
    app.touchEnd({ changedTouches: [p] });
    assert.equal(app.selected.angle, 0);
    assert.equal(app.game.placed, 1);
  }
  app.game.destroy();
});

test('turning every cargo shape preserves visible drag bounds on portrait screens', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [430, 932],
  ]) {
    Object.assign(host.info, {
      windowWidth: width,
      windowHeight: height,
      safeArea: { top: 20, bottom: height - 20 },
    });
    app.resize();
    const stage = app.layout.stage;
    const { rotate, checkout } = app.layout;
    assert.equal((rotate.x + checkout.right) / 2, width / 2);
    assert.ok(rotate.right < checkout.x && rotate.height >= 44);
    for (const shape of SHAPES) {
      app.select(shape);
      for (let i = 0; i < 120; i++) app.renderer.render(1 / 60, 0);
      for (const x of [stage.x + 1, width / 2, stage.right - 1]) {
        for (let turn = 0; turn < 4; turn++) {
          app.activePointer = 1;
          app.gesture = { x, y: stage.y, fromCard: false, moved: true };
          app.updateDrag(touch(1, x, stage.y + stage.height / 2));
          app.rotate();
          const pos = app.game.placement(shape, app.selected.x, app.selected.y, app.selected.angle);
          const left = app.renderer.worldPoint(stage.x, stage.y).x;
          const right = app.renderer.worldPoint(stage.right, stage.y).x;
          assert.ok(pos.x - pos.width / 2 >= left, shape.id);
          assert.ok(pos.x + pos.width / 2 <= right, shape.id);
          app.cancelDrag();
        }
      }
    }
  }
  app.game.destroy();
});

test('the release limit spans the display horizontally only during a supported drag', async () => {
  const app = await startNativeGame(nativeHost().wx, () => {});
  try {
    const finger = center(app.layout.choices[0]);
    app.touchStart({ changedTouches: [finger] });
    app.renderer.render(1 / 60, 0);
    assert.equal(app.stageCanvas.textDraws.includes('可轻放到这里'), false);
    const target = touch(finger.identifier, app.layout.width / 2, app.layout.stage.bottom - 70);
    app.touchMove({ changedTouches: [target] });
    app.renderer.render(1 / 60, 0);
    assert.ok(app.stageCanvas.textDraws.includes('可轻放到这里'));
    assert.ok(app.stageCanvas.guideStrokes.some(([[left, y], [right, endY]]) =>
      left === 0 && right === app.layout.width && y === endY));
    app.touchEnd({ changedTouches: [target] });
    app.renderer.render(1 / 60, 0);
    assert.equal(app.stageCanvas.textDraws.includes('可轻放到这里'), false);
  } finally {
    app.game.destroy();
  }
});

test('native touches can shift a placed box without drawing another shelf item', async () => {
  const app = await startNativeGame(nativeHost().wx, () => {});
  try {
    app.game.pairs[0] = [SHAPES[0], SHAPES[1]];
    assert.ok(app.game.drop('square', 147, 470));
    settle(app);
    const [box] = app.game.cargo;
    const offered = app.game.offers;
    app.renderer.render(1 / 60, 0);
    const origin = app.renderer.screenPoint(box.body.position.x, box.body.position.y);
    const destination = app.renderer.screenPoint(220, box.body.position.y);
    const from = { changedTouches: [touch(1, origin.x, origin.y)] };
    const to = { changedTouches: [touch(1, destination.x, destination.y)] };
    app.touchStart(from);
    app.touchMove(to);
    assert.equal(app.selected.cargo, box);
    app.touchEnd(to);
    settle(app);
    assert.equal(app.game.placed, 1);
    assert.equal(app.game.offers, offered);
    assert.equal(app.game.cargo[0], box);
    assert.ok(box.body.position.x > 205);
    assert.equal(app.game.score, 12);
  } finally {
    app.game.destroy();
  }
});

test('dragging the long-bed divider on the native stage releases its braced load', async () => {
  const host = nativeHost();
  host.saves['one-more-career-v1'] = {
    version: 1, total: 1200, runs: 0, paid: [], preferred: { scene: 'warehouse', vehicle: 'shortbed' },
  };
  const app = await startNativeGame(host.wx, () => {});
  try {
    assert.ok(app.game.drop('long', 180, 350));
    settle(app);
    const [box] = app.game.cargo;
    const offers = app.game.offers;
    const { position, bounds } = app.game.divider;
    assert.ok(Math.abs(box.body.angle) > 0.2);
    app.renderer.render(1 / 60, 0);
    const origin = app.renderer.screenPoint(position.x, bounds.min.y + 10);
    const destination = app.renderer.screenPoint(272, bounds.min.y + 10);
    const from = { changedTouches: [touch(1, origin.x, origin.y)] };
    const to = { changedTouches: [touch(1, destination.x, destination.y)] };
    app.touchStart(from);
    app.touchMove(to);
    app.touchEnd(to);
    settle(app);
    assert.ok(app.game.divider.position.x > 265);
    assert.ok(Math.abs(box.body.angle) < 0.05);
    assert.equal(app.game.placed, 1);
    assert.equal(app.game.offers, offers);
  } finally {
    app.game.destroy();
  }
});

test('the native rotate button only turns selected cargo while ready', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  try {
    const tap = (point) => {
      app.touchStart({ changedTouches: [point] });
      app.touchEnd({ changedTouches: [point] });
    };
    assert.equal(app.enabled('rotate'), false);
    tap(center(app.layout.rotateSolo));
    assert.equal(app.selected, null);
    app.select(app.game.offers[0]);
    tap(center(app.workbenchControls.rotate));
    assert.equal(app.selected.angle, Math.PI / 2);
    assert.equal(app.game.placed, 0);
  } finally {
    app.game.destroy();
  }
});

test('malformed or impossible friend scores do not become challenge data', () => {
  for (const query of [
    null,
    {},
    { from: 'other', score: 12, delivered: 1 },
    { from: 'result', score: -1, delivered: 1 },
    { from: 'result', score: 99999, delivered: 1 },
    { from: 'result', score: '12', delivered: '13' },
    { from: 'result', score: '12.5', delivered: '1' },
  ])
    assert.equal(readFriendScore(query), null);
  assert.deepEqual(readFriendScore({ from: 'result', score: '16', delivered: '1' }), {
    score: 16,
    delivered: 1,
  });
  assert.deepEqual(readFriendScore({ from: 'result', score: '760', delivered: '20' }), {
    score: 760,
    delivered: 20,
  });
});

test('tall runs keep both the cart and working surface visible, with a locked camera during drag', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  const assertFraming = () => {
    const l = app.layout.stage;
    assert.ok(
      app.renderer.worldPoint(l.x, l.y + 25).y < app.game.top,
      'the top of the stack remains within the stage',
    );
    assert.ok(
      app.renderer.worldPoint(l.x, l.bottom - 24).y >= 470,
      'the cart wheels and shadow remain above the controls',
    );
    assert.equal(
      app.renderer.worldPoint(l.x + l.width / 2, l.bottom - 24).y,
      470,
      'the ground anchor never moves as the tower grows',
    );
  };
  for (let i = 0; i < 30; i++) {
    app.game.pairs[app.game.placed] = [SHAPES[1], SHAPES[0]];
    app.game.drop('flat', 180, app.game.top - 70);
    settle(app);
    if ([7, 15, 29].includes(i)) {
      for (let frame = 0; frame < 180; frame++) app.renderer.render(1 / 60, app.time);
      assertFraming();
    }
  }
  for (let i = 0; i < 180; i++) app.renderer.render(1 / 60, app.time);
  const l = app.layout.stage;
  assertFraming();
  const point = center(app.layout.choices[0]);
  host.hooks.TouchStart({ changedTouches: [point] });
  const held = touch(1, l.x + l.width / 2, l.y + 90);
  host.hooks.TouchMove({ changedTouches: [held] });
  const before = app.renderer.worldPoint(held.clientX, held.clientY);
  for (let i = 0; i < 120; i++) app.renderer.render(1 / 60, app.time);
  assert.deepEqual(app.renderer.worldPoint(held.clientX, held.clientY), before);
  assertFraming();
  const selected = { ...app.selected };
  host.hooks.TouchEnd({ changedTouches: [held] });
  assert.equal(app.game.placed, 31);
  assert.ok(Math.abs(parcelPose(app.game.parcels.at(-1)).x - selected.x) < 0.001);
  assert.ok(Math.abs(parcelPose(app.game.parcels.at(-1)).y - selected.y) < 0.001);
  app.game.destroy();
});

test('result retry keeps the entire choice seed while change-boxes starts a fresh sequence', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  const sequence = (seed) => {
    const g = createGame(Matter, seed),
      result = [];
    for (let i = 0; i < 40; i++) {
      result.push(g.offers.map((s) => s.id));
      g.placed++;
    }
    g.destroy();
    return result;
  };
  app.restart(42);
  const original = sequence(app.game.seed);
  deliverAndFinish(app);
  const press = (key) => {
    const point = center(app.layout[key]);
    host.hooks.TouchStart({ changedTouches: [point] });
    host.hooks.TouchEnd({ changedTouches: [point] });
  };
  press('restart');
  assert.equal(app.game.seed, 42);
  assert.deepEqual(sequence(app.game.seed), original);
  assert.equal(app.game.placed, 0);
  assert.equal(app.recordTarget, 16);
  deliverAndFinish(app);
  press('newRun');
  assert.ok(app.dispatch);
  press('dispatchStart');
  assert.notEqual(app.game.seed, 42);
  assert.notDeepEqual(sequence(app.game.seed), original);
  assert.equal(app.best, 16);
  app.game.destroy();
});

test('record progress celebrates settled earnings once; lost earnings are not banked as a record', async () => {
  const host = nativeHost();
  host.saves['one-more-best'] = 24;
  const app = await startNativeGame(host.wx, () => {}),
    sounds = [];
  app.sound.play = (kind) => sounds.push(kind);
  for (let i = 0; i < 2; i++) {
    app.game.pairs[app.game.placed] = [SHAPES[1], SHAPES[0]];
    app.game.drop('flat', 180, app.game.top - 70);
    settle(app);
  }
  assert.equal(app.game.score, 32);
  assert.equal(app.recordTarget, 24);
  assert.equal(app.best, 24);
  assert.equal(host.saves['one-more-best'], 24);
  assert.deepEqual(
    sounds.filter((s) => s === 'record'),
    ['record'],
  );
  assert.equal(recordProgress(32, app.recordTarget).exceeded, true);
  const last = app.game.cargo.at(-1);
  Matter.Sleeping.set(last.body, false);
  Matter.Body.setPosition(last.body, { x: 340, y: 600 });
  app.step(1 / 60);
  assert.equal(app.game.score, 16);
  assert.equal(recordProgress(app.game.score, app.recordTarget).exceeded, false);
  app.checkout();
  settle(app);
  assert.equal(app.result.score, 16);
  assert.equal(app.result.newBest, false);
  assert.equal(app.best, 24);
  assert.match(recordResult(16, 24), /¥9/);
  app.restart();
  assert.equal(app.recordCelebrated, false);
  for (let i = 0; i < 2; i++) {
    app.game.pairs[app.game.placed] = [SHAPES[1], SHAPES[0]];
    app.game.drop('flat', 180, app.game.top - 70);
    settle(app);
  }
  app.checkout();
  settle(app);
  assert.equal(app.result.newBest, true);
  assert.equal(app.result.previousBest, 24);
  assert.equal(host.saves['one-more-best'], 32);
  app.restart();
  assert.equal(app.recordTarget, 32);
  app.game.destroy();
});

test('garage cancellation preserves the run and each vehicle banks its own record', async () => {
  const host = nativeHost();
  host.saves['one-more-best'] = 152;
  const app = await startNativeGame(host.wx, () => {});
  const press = (key) => {
    const p = center(app.layout[key]);
    host.hooks.TouchStart({ changedTouches: [p] });
    host.hooks.TouchEnd({ changedTouches: [p] });
  };
  const original = app.game;
  app.select(app.game.offers[0]);
  press('dispatchOpen');
  press('vehicle1');
  press('dispatchClose');
  assert.equal(app.game, original);
  assert.equal(app.game.placed, 0);
  assert.equal(app.best, 152);
  press('dispatchOpen');
  press('vehicle1');
  press('dispatchStart');
  assert.equal(app.game.scene.id, 'warehouse');
  assert.equal(app.game.vehicle.id, 'flatbed');
  assert.equal(app.recordTarget, 0);
  assert.equal(app.best, 0);
  deliverAndFinish(app);
  assert.equal(host.saves['one-more-best-warehouse-flatbed'], 16);
  assert.equal(host.saves['one-more-best'], 152);
  press('restart');
  assert.equal(app.recordTarget, 16);
  assert.equal(app.game.vehicle.id, 'flatbed');
  press('dispatchOpen');
  press('vehicle0');
  press('dispatchStart');
  assert.equal(app.best, 152);
  assert.equal(app.recordTarget, 152);
  app.game.pairs[0] = [SHAPES[1], SHAPES[0]];
  app.game.drop('flat', 180, 250);
  settle(app);
  app.openDispatch();
  assert.equal(app.dispatch, null, 'mid-run changes must not erase a load');
  app.game.destroy();
});

test('native career banks only retained freight once, while same-seed replay earns again', async () => {
  const host = nativeHost(),
    app = await startNativeGame(host.wx, () => {});
  host.saves['one-more-best'] = 152;
  app.restart(42);
  for (let i = 0; i < 2; i++) {
    app.game.pairs[app.game.placed] = [SHAPES[1], SHAPES[0]];
    app.game.drop('flat', 180, app.game.top - 70);
    settle(app);
  }
  assert.equal(app.game.score, 32);
  assert.equal(app.career.snapshot.total, 0);
  const last = app.game.cargo.at(-1);
  Matter.Sleeping.set(last.body, false);
  Matter.Body.setPosition(last.body, { x: 340, y: 600 });
  app.step(1 / 60);
  app.checkout();
  settle(app);
  assert.equal(app.result.progress.added, 16);
  app.finish();
  assert.equal(app.career.snapshot.total, 16);
  app.restart();
  assert.equal(app.game.seed, 42);
  deliverAndFinish(app);
  assert.equal(app.career.snapshot.total, 32);
  app.game.destroy();
  const next = await startNativeGame(host.wx, () => {});
  assert.equal(next.career.snapshot.total, 32);
  next.game.destroy();
});
test('native unlock changes dispatch availability, persists the chosen vehicle and keeps records separate', async () => {
  const host = nativeHost();
  host.saves['one-more-best'] = 152;
  const app = await startNativeGame(host.wx, () => {});
  app.openDispatch();
  app.dispatch.vehicle = 'tricycle';
  assert.equal(app.enabled('dispatchStart'), false);
  app.startDispatch();
  assert.equal(app.game.vehicle.id, 'trolley');
  app.restart(42, { vehicle: 'tricycle' });
  assert.equal(app.game.vehicle.id, 'trolley');
  app.career.credit('past-freight', 284);
  deliverAndFinish(app);
  assert.equal(app.result.progress.newVehicle.id, 'tricycle');
  app.openDispatch();
  assert.equal(app.dispatch.vehicle, 'tricycle');
  assert.equal(app.enabled('dispatchStart'), true);
  app.startDispatch();
  assert.equal(app.game.vehicle.id, 'tricycle');
  assert.equal(app.game.supports.length, 3);
  assert.equal(app.best, 0);
  deliverAndFinish(app);
  assert.equal(host.saves['one-more-best-warehouse-tricycle'], 16);
  assert.equal(host.saves['one-more-best'], 152);
  assert.equal(app.career.snapshot.total, 316);
  app.game.destroy();
  const next = await startNativeGame(host.wx, () => {});
  assert.equal(next.game.vehicle.id, 'tricycle');
  assert.equal(next.best, 16);
  assert.equal(next.career.snapshot.total, 316);
  next.game.destroy();
});
test('new vehicle and its wheels stay inside the stage on small phones and tall towers', async () => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [430, 932],
  ]) {
    const host = nativeHost();
    host.info.windowWidth = width;
    host.info.windowHeight = height;
    host.info.safeArea = { top: 20, bottom: height };
    const app = await startNativeGame(host.wx, () => {});
    app.career.credit('past', 300);
    app.restart(42, { vehicle: 'tricycle' });
    for (const count of [0, 18]) {
      for (let i = 0; i < count; i++) {
        app.game.pairs[app.game.placed] = [SHAPES[1], SHAPES[0]];
        app.game.drop('flat', 180, app.game.top - 70);
        settle(app);
      }
      for (let i = 0; i < 180; i++) app.renderer.render(1 / 60, app.time);
      const l = app.layout.stage;
      assert.ok(app.renderer.worldPoint(l.x + 4, l.y).x < 96);
      assert.ok(app.renderer.worldPoint(l.right - 4, l.y).x > 362);
      assert.ok(app.renderer.worldPoint(l.x, l.bottom - 24).y >= 470);
      assert.ok(app.renderer.worldPoint(l.x, l.y + 25).y < app.game.top);
    }
    app.game.destroy();
  }
});

test('retired market preferences return to warehouse with earned vehicles, freight and the higher historical record', async () => {
  const host = nativeHost();
  host.saves['one-more-career-v1'] = {
    version: 1,
    total: 428,
    runs: 3,
    paid: ['old-one', 'old-two', 'old-three'],
    preferred: { scene: 'market', vehicle: 'flatbed' },
  };
  host.saves['one-more-best-warehouse-flatbed'] = 96;
  host.saves['one-more-best-market-flatbed'] = 168;
  host.saves['one-more-best'] = 202;
  const app = await startNativeGame(host.wx, () => {});
  assert.equal(app.game.scene.id, 'warehouse');
  assert.equal(app.game.vehicle.id, 'flatbed');
  assert.equal(app.best, 168);
  assert.equal(app.career.snapshot.total, 428);
  assert.equal(app.career.snapshot.runs, 3);
  assert.deepEqual(app.career.snapshot.paid, ['old-one', 'old-two', 'old-three']);
  app.openDispatch();
  assert.equal(app.dispatchBest, 168);
  app.dispatch.vehicle = 'tricycle';
  assert.equal(app.enabled('dispatchStart'), true);
  app.dispatch = null;
  deliverAndFinish(app);
  assert.equal(app.career.snapshot.total, 444);
  assert.equal(host.saves['one-more-best-warehouse-flatbed'], 168);
  assert.equal(host.saves['one-more-best-market-flatbed'], 168);
  assert.equal(host.saves['one-more-best'], 202);
  assert.equal(host.saves['one-more-career-v1'].preferred.scene, 'warehouse');
  app.game.destroy();
  const reopened = await startNativeGame(host.wx, () => {});
  assert.equal(reopened.best, 168);
  assert.equal(reopened.career.snapshot.total, 444);
  reopened.game.destroy();
});

test('both unlock receipts finish their milestone; fourth card stays locked until 1200 and selects tier three afterwards', async () => {
  for (const [before, vehicle, name] of [
    [284, 'tricycle', '小三轮'],
    [1184, 'shortbed', '长货台搬运车'],
  ]) {
    const host = nativeHost(),
      app = await startNativeGame(host.wx, () => {});
    app.career.credit('previous-earned', before);
    app.openDispatch();
    const point = center(app.layout[vehicle === 'shortbed' ? 'vehicle3' : 'vehicle2']);
    host.hooks.TouchStart({ changedTouches: [point] });
    host.hooks.TouchEnd({ changedTouches: [point] });
    assert.equal(app.dispatch.preview, vehicle);
    assert.equal(app.dispatch.vehicle, 'trolley');
    app.view.render(app, app.time);
    assert.ok(host.canvases[0].textDraws.includes('预览中'));
    assert.equal(host.canvases[0].textDraws.filter((line) => line === '✓').length, 1);
    assert.equal(app.enabled('dispatchStart'), false);
    app.startDispatch();
    assert.equal(app.game.vehicle.id, 'trolley');
    app.dispatch = null;
    deliverAndFinish(app);
    assert.equal(app.result.progress.newVehicle.id, vehicle);
    const context = host.canvases[0].getContext('2d'),
      words = [],
      rectangles = [],
      original = context.roundRect;
    context.fillText = (value) => words.push(String(value));
    context.roundRect = (...args) => {
      rectangles.push(args);
      original.apply(context, args);
    };
    app.result.progressAge = 1;
    app.view.render(app, app.time);
    assert.ok(words.includes(`新车到手 · ${name}`));
    const l = app.layout,
      full = rectangles.filter(
        ([x, y, w, h]) =>
          x === l.receipt.x + 26 && y === l.restart.y - 22 && w === l.receipt.width - 52 && h === 6,
      );
    assert.equal(full.length, 2, 'background and completed fill share the full milestone width');
    app.openDispatch();
    assert.equal(app.dispatch.vehicle, vehicle);
    assert.equal(app.enabled('dispatchStart'), true);
    app.startDispatch();
    assert.equal(app.game.vehicle.id, vehicle);
    assert.equal(app.game.vehicle.tier, vehicle === 'shortbed' ? 3 : 2);
    const firstOffers = app.game.offers.map((s) => s.id),
      seed = app.game.seed;
    app.restart();
    assert.equal(app.game.seed, seed);
    assert.deepEqual(
      app.game.offers.map((s) => s.id),
      firstOffers,
    );
    app.game.destroy();
    const reopened = await startNativeGame(host.wx, () => {});
    assert.equal(reopened.game.vehicle.id, vehicle);
    assert.equal(reopened.career.snapshot.total, before + 16);
    reopened.game.destroy();
  }
});

test('native star changes use final receipts and do not replay across ranking, unlock and retry', async () => {
  const host = nativeHost();
  host.saves['one-more-career-v1'] = { version: 1, total: 250, runs: 0, paid: [] };
  host.saves['one-more-best'] = 40;
  const app = await startNativeGame(host.wx, () => {});
  const setup = [['flat', 180, 325], ['long', 180, 300], ['square', 180, 264]];
  function finish({ loseLast = false } = {}) {
    app.restart(2);
    for (const move of setup) {
      app.game.pairs[app.game.placed] = [SHAPES.find(shape => shape.id === move[0])];
      assert.ok(app.game.drop(...move));
      settle(app);
    }
    assert.equal(app.game.score, 50);
    assert.equal(app.records.best('trolley'), host.saves['one-more-best']);
    if (loseLast) app.game.lose(app.game.cargo.at(-1));
    app.checkout();
    settle(app);
    for (let t = 0; t < 90 && app.departure.active; t++) app.step(1 / 60);
  }
  finish({ loseLast: true });
  assert.equal(app.result.score, 38);
  assert.equal(app.result.mastery.newStars, 0);
  assert.equal(app.result.mastery.best, 40);
  assert.equal(app.career.snapshot.total, 288);

  finish();
  assert.equal(app.result.mastery.newStars, 1);
  assert.equal(app.result.mastery.stars, 1);
  assert.equal(app.result.progress.newVehicle.id, 'tricycle');
  assert.equal(app.result.growth.title, '新车到手 · 小三轮');
  const result = app.result;
  app.finish();
  host.hooks.Hide();
  host.hooks.Show({});
  assert.equal(app.result, result);
  assert.equal(app.career.snapshot.total, 338);
  assert.equal(app.career.snapshot.runs, 2);
  app.openDispatch();
  assert.equal(app.dispatch.vehicle, 'tricycle');
  assert.equal(app.dispatchCards[0].mastery.stars, 1);
  assert.equal(app.dispatchCards[2].mastery.stars, 0);

  finish();
  assert.equal(app.result.mastery.newStars, 0);
  assert.equal(app.result.mastery.stars, 1);
  assert.equal(app.result.progress.newVehicle, null);
  app.game.destroy();
  const reopened = await startNativeGame(host.wx, () => {});
  assert.equal(reopened.result, null);
  assert.equal(reopened.best, 50);
  reopened.game.destroy();
});

test('native same-freight link requires consent, exports the real card and never credits career', async () => {
  const { challengeQuery, friendOrder } = await import('../src/hauling-challenges.mjs');
  const origin = friendOrder();
  const query = Object.fromEntries(new URLSearchParams(challengeQuery(origin, { score: 22, delivered: 1, lost: 0 })));
  const host = nativeHost();
  host.wx.getLaunchOptionsSync = () => ({ query });
  host.saves['one-more-career-v1'] = { version: 1, total: 299, runs: 0, paid: [] };
  const app = await startNativeGame(host.wx, () => {});
  assert.equal(app.skill, null);
  assert.equal(app.center.page, 'invite');
  const original = JSON.stringify(host.saves);
  const freeSeed = app.game.seed;
  const tap = (target) => {
    const point = center(target);
    host.hooks.TouchStart({ changedTouches: [point] });
    host.hooks.TouchEnd({ changedTouches: [point] });
  };
  const select = (action) => tap(centerLayout(app.layout, app.center.page).controls[action]);
  select('accept');
  assert.equal(app.skill.order.seed, origin.seed);
  assert.equal(app.game.vehicle.id, 'trolley');
  const firstPair = app.game.offers.map(({ id }) => id);
  assert.ok(app.game.drop(app.game.offers[0].id, 180, 335));
  settle(app);
  assert.equal(JSON.stringify(host.saves), original);
  tap(app.layout.checkout);
  settle(app);
  assert.equal(app.center.page, 'result');
  assert.equal(app.skillResult.score, SHAPES.find(({ id }) => id === firstPair[0]).value);
  select('card');
  select('send');
  assert.equal(host.shares[0].imageUrl, 'wxfile://result.png');
  const received = new URLSearchParams(host.shares[0].query);
  assert.equal(received.get('inviterScore'), String(app.skillResult.score));
  assert.equal(received.get('seed'), String(origin.seed));
  assert.equal(received.size, 8);
  assert.deepEqual(host.hooks.ShareAppMessage(), host.shares[0]);
  assert.equal(host.saves['one-more-friend-challenges-v1'].entries.length, 1);
  const { ['one-more-friend-challenges-v1']: record, [LIVE_KEY]: live, ...free } = host.saves;
  assert.ok(live);
  assert.equal(JSON.stringify(free), original);
  select('result');
  select('retry');
  assert.deepEqual(app.game.offers.map(({ id }) => id), firstPair);
  assert.equal(app.game.seed, origin.seed);
  tap(app.layout.skillExit);
  assert.equal(app.game.seed, freeSeed);
  assert.equal(app.center.page, 'home');
  assert.ok(record.entries.length);
  app.game.destroy();
});

test('an invite received while art loads replaces the cold route and can resume its active run', async () => {
  const { challengeQuery, friendOrder } = await import('../src/hauling-challenges.mjs');
  const makeQuery = (random) => {
    const order = friendOrder(Date.now(), random);
    const query = Object.fromEntries(new URLSearchParams(challengeQuery(order, { score: 12, delivered: 1, lost: 0 })));
    return { order, query };
  };
  const cold = makeQuery(0.1), newer = makeQuery(0.2);
  const host = nativeHost();
  host.wx.getLaunchOptionsSync = () => ({ query: cold.query });
  const starting = startNativeGame(host.wx, () => {});
  host.hooks.Show({ query: newer.query });
  const app = await starting;
  assert.equal(app.center.invitation.order.seed, newer.order.seed);
  assert.equal(app.center.page, 'invite');
  app.useCenter('accept');
  assert.equal(app.game.seed, newer.order.seed);
  host.hooks.Hide();
  host.hooks.Show({ query: newer.query });
  assert.equal(app.center.invitation, null);
  assert.equal(app.game.seed, newer.order.seed);
  const layout = app.layout;
  host.hooks.Hide();
  host.hooks.Show({ query: cold.query });
  assert.equal(app.center.invitation.order.seed, cold.order.seed);
  assert.equal(app.game.seed, newer.order.seed);
  assert.equal(app.layout, layout, 'foregrounding with the same bounds keeps the canvas');
  app.game.destroy();
});

test('native shelf retains its canvas buffers across successive offers', async () => {
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {});
  app.frame(50);
  const openingBuffers = host.canvases.length;
  app.game.pairs[0] = [SHAPES[1], SHAPES[0]];
  assert.ok(app.game.drop('flat', 180, 340));
  settle(app);
  app.frame(120);
  assert.equal(host.canvases.length, openingBuffers + 1, 'only the first physical cargo sprite is created');
  assert.ok(app.game.drop(app.game.offers[0].id, 180, 300));
  settle(app);
  app.frame(180);
  assert.ok(host.canvases.length <= openingBuffers + 2, 'new offers reuse the same canvases');
  app.game.destroy();
});

test('leaving training restores the signed weekly objective and its supply version', async () => {
  const app = await startNativeGame(nativeHost().wx, () => {});
  const signed = app.p3.live.start('weekly');
  assert.ok(signed);
  app.restart(13, { vehicle: 'trolley' }, null, null, signed);
  app.startChallenge('bridge');
  assert.equal(app.p3.challenge, null);
  app.leaveSkill();
  assert.equal(app.p3.challenge, signed);
  assert.equal(app.game.supplyVersion, 1);
  app.game.destroy();
});

test('dispatch keeps the stack on a short push, reversal or interruption and credits only on release', async () => {
  const { installStation } = await import('../minigame/station.mjs');
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {}, null, installStation);
  app.station.openStack();
  const run = app.station.stackGame;
  let now = 10;
  const frame = () => app.frame(now += 40);
  const find = label => app.stationView.controls.find(c => c.label === label);
  const send = (kind, x, y) => host.hooks['Touch' + kind]({ changedTouches: [touch(1, x, y)] });
  const tap = label => {
    const c = find(label);
    assert.ok(c, label);
    for (const kind of ['Start', 'End']) send(kind, c.x + c.w / 2, c.y + c.h / 2);
    frame();
  };
  frame();
  assert.ok(!find('收车') && !find('撤回'));
  assert.ok(run.drop(run.game.aimX));
  for (let i = 0; i < 160 && run.game.busy; i++) frame();
  const { score, boxes, next } = run.game;
  assert.ok(score > 0);
  const drop = find('投放货箱');
  assert.ok(drop.y + drop.h <= find('撤回').y + 0.01);
  tap('收车');
  assert.ok(!find('投放货箱') && !find('撤回') && !find('调换下一箱'));
  assert.ok(!run.drop(180));
  const push = (kind, x) => {
    const c = find('向右推车');
    send(kind, x, c.y + c.h / 2);
    frame();
  };
  for (const interruption of ['short', 'reverse', 'cancel', 'hide', 'resize']) {
    push('Start', 90);
    push('Move', interruption === 'short' ? 136 : 220);
    assert.equal(app.career.snapshot.runs, 0);
    if (interruption === 'cancel') push('Cancel', 220);
    if (interruption === 'hide') {
      host.hooks.Hide();
      host.hooks.Show({ query: {} });
    }
    if (interruption === 'resize') app.resize();
    push('End', interruption === 'short' || interruption === 'reverse' ? 136 : 220);
    assert.equal(app.career.snapshot.runs, 0, interruption);
    assert.equal(run.menu, 'bank');
    assert.equal(run.dispatch.origin, null);
  }
  tap('继续搬运');
  assert.equal(run.dispatch, null);
  assert.ok(run.active && run.game.canUndo);
  assert.equal(run.game.boxes, boxes);
  assert.deepEqual(run.game.next, next);
  tap('收车');
  push('Start', 90);
  push('Move', 210);
  assert.ok(run.dispatch.progress >= 1);
  push('End', 210);
  assert.equal(app.stationView.controls.length, 0);
  run.bank();
  for (let i = 0; i < 30; i++) frame();
  assert.equal(app.career.snapshot.total, score);
  assert.equal(app.career.snapshot.runs, 1);
  assert.equal(run.receipt.goal.remaining, 300 - score);
  tap('再来一车');
  assert.equal(run.dispatch, null);
  assert.equal(run.game.moves, 0);
  assert.ok(find('投放货箱'));
  run.leave();
  app.game.destroy();
});

test('stacking touch follows the finger, cancels on hide and can move a supported box in one drag', async () => {
  const { installStation } = await import('../minigame/station.mjs');
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {}, null, installStation);
  app.station.openStack();
  let now = 100;
  const frame = () => app.frame(now += 40);
  const point = (pattern) => {
    const rect = app.stationView.controls.find(c => pattern.test(c.label));
    assert.ok(rect, String(pattern));
    return touch(1, rect.x + rect.w / 2, rect.y + rect.h / 2);
  };
  const send = (phase, p) => host.hooks['Touch' + phase]({ changedTouches: [p] });
  const tap = (p) => {
    send('Start', p);
    send('End', p);
    frame();
  };
  const { game } = app.station.stackGame;
  frame();
  const mid = point(/^投放货箱$/);
  const right = touch(1, 267, mid.clientY);
  send('Start', mid);
  send('Move', right);
  assert.ok(game.aimX > 210);
  send('Cancel', right);
  assert.equal(game.moves, 0);
  send('Start', mid);
  host.hooks.Hide();
  host.hooks.Show({ query: {} });
  send('End', mid);
  frame();
  assert.equal(game.moves, 0);
  tap(point(/^移箱 ×/));
  const box = point(/^吊起.+ 1$/);
  send('Start', box);
  assert.ok(game.held);
  const target = touch(1, box.clientX > 195 ? 112 : 262, box.clientY);
  send('Move', target);
  frame();
  send('End', target);
  assert.equal(game.held, null);
  assert.equal(game.moves, 0);
  assert.equal(game.lifts, 0);
  for (let i = 0; i < 160 && game.busy; i++) frame();
  tap(point(/^撤回$/));
  assert.equal(game.lifts, 1);
  tap(mid);
  assert.equal(game.moves, 1);
  tap(point(/^暂停$/));
  const frozen = game.boxes.at(-1).body.position.y;
  frame();
  assert.equal(game.boxes.at(-1).body.position.y, frozen);
  tap(point(/^继续搬运$/));
  for (let i = 0; i < 160 && game.busy; i++) frame();
  assert.equal(game.ready, true);
  assert.equal(app.career.snapshot.runs, 0);
  app.station.stackGame.leave();
  assert.equal(app.station.page, 'home');
  app.game.destroy();
});

test('direct crate dragging previews a collapse, releases once, and preserves tap-to-drop', async () => {
  const { installStation } = await import('../minigame/station.mjs');
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {}, null, installStation);
  app.station.openStack();
  const run = app.station.stackGame;
  const g = run.game;
  assert.ok(g.dynamic);
  let now = 100;
  const frame = () => app.frame(now += 40);
  const send = (phase, point) => host.hooks['Touch' + phase]({ changedTouches: [point] });
  // Use the same projected coordinates as the two-step crane controls.
  run.crane();
  frame();
  const base = app.stationView.controls.find(c => /^吊起.+ 1$/.test(c.label));
  const start = touch(1, base.x + base.w / 2, base.y + base.h / 2);
  const jitter = touch(1, start.clientX + 5, start.clientY);
  const target = touch(1, start.clientX > 195 ? 112 : 262, start.clientY);
  run.crane();
  run.swap();
  run.rotate();
  assert.ok(g.vertical);
  frame();
  const original = g.cargo;
  const aim = g.aimX;
  for (const finish of ['return', 'cancel', 'pause', 'hide', 'resize', 'release']) {
    send('Start', start);
    send('Move', jitter);
    assert.equal(g.held, null);
    send('Move', target);
    assert.equal(g.held, g.boxes[0]);
    assert.ok(run.fallPaths.some(p => p.box === g.boxes[1]));
    const extra = touch(2, 40, 120);
    send('Start', extra);
    send('Cancel', extra);
    assert.equal(g.held, g.boxes[0]);
    if (finish === 'return') {
      send('Move', jitter);
      assert.ok(run.returningLift);
    }
    if (finish === 'cancel') send('Cancel', target);
    if (finish === 'pause') run.back();
    if (finish === 'hide') {
      host.hooks.Hide();
      host.hooks.Show({ query: {} });
    }
    if (finish === 'resize') app.resize();
    send('End', finish === 'return' ? start : target);
    if (finish === 'pause') {
      assert.equal(run.menu, 'pause');
      run.back();
    }
    assert.equal(g.moves, 0);
    assert.equal(g.held, null);
    assert.equal(g.cargo, original);
    if (finish === 'release') break;
    assert.equal(g.lifts, 1);
    assert.equal(g.aimX, aim);
    assert.ok(g.vertical && g.ready && !run.picking && !run.returningLift);
    frame();
  }
  assert.ok(g.busy);
  assert.equal(g.lifts, 0);
  for (let i = 0; i < 160 && g.busy; i++) frame();
  run.undo();
  frame();
  assert.equal(g.lifts, 1);
  send('Start', start);
  send('Move', jitter);
  send('End', jitter);
  assert.equal(g.moves, 1);
  assert.equal(g.lifts, 1);
  run.leave();
  app.game.destroy();
});

test('a drag without a lift does not throw the hook, while aiming from the sky still works', async () => {
  const { installStation } = await import('../minigame/station.mjs');
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {}, null, installStation);
  app.station.openStack();
  const run = app.station.stackGame;
  const g = run.game;
  run.crane();
  app.frame(10);
  const rect = app.stationView.controls.find(c => /^吊起.+ 1$/.test(c.label));
  const x = rect.x + rect.w / 2;
  run.crane();
  g.lifts = 0;
  app.frame(50);
  const drag = y => {
    const start = touch(1, x, y);
    const end = touch(1, x > 195 ? 112 : 262, y);
    host.hooks.TouchStart({ changedTouches: [start] });
    host.hooks.TouchMove({ changedTouches: [end] });
    host.hooks.TouchEnd({ changedTouches: [end] });
  };
  drag(rect.y + rect.h / 2);
  assert.ok(g.ready && !g.held && !run.liftBlocked);
  assert.equal(g.moves, 0);
  drag(350);
  assert.equal(g.moves, 1);
  run.leave();
  app.game.destroy();
});

test('last hook still aims a drop when dragging across a loaded crate', async () => {
  const { installStation } = await import('../minigame/station.mjs');
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {}, null, installStation);
  app.station.openHook();
  const run = app.station.stackGame;
  const g = run.game;
  assert.equal(g.dynamic, false);
  const moves = g.moves;
  run.crane();
  app.frame(10);
  const rect = app.stationView.controls.find(c => /^吊起.+ 1$/.test(c.label));
  run.crane();
  app.frame(50);
  const y = rect.y + rect.h / 2;
  const target = touch(1, 100, y);
  host.hooks.TouchStart({ changedTouches: [touch(1, rect.x + rect.w / 2, y)] });
  host.hooks.TouchMove({ changedTouches: [target] });
  assert.equal(g.held, null);
  host.hooks.TouchEnd({ changedTouches: [target] });
  assert.equal(g.moves, moves + 1);
  assert.equal(g.lifts, 1);
  run.leave();
  app.game.destroy();
});

test('product navigation preserves the playing world on pause and returns each run to its source', async () => {
  const { installStation } = await import('../minigame/station.mjs');
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {}, null, installStation);
  const nav = app.station;
  const choose = (label) => {
    const model = nav.model();
    const item = (nav.modal?.actions ?? model.homeActions ?? model.list).find((row) => row.label === label);
    assert.ok(item?.run, label);
    return item.run();
  };
  assert.equal(nav.page, 'home');
  assert.deepEqual(nav.model().homeActions.map(({ label }) => label), ['小橘快跑', '换车', '更多']);
  choose('小橘快跑');
  assert.equal(nav.page, 'rush');
  assert.equal(nav.rush.game.started, false);
  nav.back();
  assert.equal(nav.page, 'home');
  choose('换车');
  assert.equal(nav.model().list.find(({ label }) => label === '小三轮').run, undefined);
  choose('宽板车');
  assert.equal(nav.page, 'home');
  assert.equal(app.career.snapshot.preferred.vehicle, 'flatbed');
  choose('更多');
  choose('其他玩法');
  assert.ok(!nav.model().list.some((row) => row.label === '运输挑战'));
  nav.back();
  choose('历史成绩');
  assert.deepEqual(nav.model().list.map(({ label }) => label), ['暂无成绩']);
  nav.back();
  choose('装货练习');
  await choose('双点搭桥');
  assert.equal(app.skill.config.id, 'bridge');
  nav.returnFromRun();
  assert.equal(nav.page, 'training');
  nav.back();
  await choose('每日搬运单');
  assert.equal(nav.page, 'classic-game');
  const world = app.game;
  assert.ok(app.game.drop('square', 180, 450));
  settle(app);
  app.requestCheckout();
  assert.equal(nav.modal.kind, 'delivery');
  choose('继续装货');
  nav.pause();
  choose('退出本局');
  choose('取消');
  choose('继续游戏');
  assert.equal(world, app.game);
  nav.pause();
  choose('退出本局');
  choose('确认');
  assert.equal(nav.page, 'more');
  await choose('开始搬运');
  assert.equal(nav.stackGame.game.vehicle.id, 'flatbed');
  nav.stackGame.leave();
  assert.equal(nav.page, 'home');
  choose('更多');
  await choose('同款拼单');
  app.game.pairs[0] = [SHAPES[1], SHAPES[0]];
  assert.ok(app.game.drop('flat', 180, 250));
  settle(app);
  app.requestCheckout();
  assert.equal(nav.modal.kind, 'delivery');
  choose('继续装货');
  assert.equal(app.game.phase, 'ready');
  assert.equal(app.career.snapshot.runs, 0);
  app.requestCheckout();
  choose('颠簸近路 · 最高 ¥20');
  assert.equal(app.game.roadProgress, 0);
  settle(app);
  assert.equal(app.result.score, 20);
  assert.equal(app.result.roadBonus, 4);
  app.frame(100);
  assert.equal(nav.page, 'classic-result');
  const paid = app.career.snapshot.paid;
  const tap = (rect) => {
    const event = { changedTouches: [center(rect)] };
    app.touchStart(event);
    app.touchEnd(event);
  };
  const firstSeed = app.game.seed;
  tap(app.layout.compactResult.share);
  assert.equal(nav.modal.title, '本局选项');
  choose('同批货再试');
  assert.equal(app.game.seed, firstSeed);
  assert.equal(nav.page, 'classic-game');
  deliverAndFinish(app);
  app.frame(150);
  tap(app.layout.compactResult.restart);
  assert.notEqual(app.game.seed, firstSeed);
  assert.equal(app.game.vehicle.id, 'flatbed');
  assert.equal(app.game.placed, 0);
  assert.ok(app.career.snapshot.paid.includes(paid.at(-1)));
  nav.returnFromRun();
  app.frame(200);
  assert.equal(nav.page, 'more');
  nav.back();
  assert.equal(nav.page, 'home');
  app.game.destroy();
});

test('station records keep the retained amount separate from each versioned arrived best', async () => {
  const { createLocalStationServices } = await import('../src/station-services.mjs');
  const base = 'one-more-transport-preview-v1/play014.1/C/trolley/0/2/B1/gentle/finish1';
  const saved = new Map([
    [base, JSON.stringify({ amount: 76, last: 16 })],
    [base + '/retained', { last: 106 }],
    [base.replace('gentle', 'standard'), { amount: 0 }],
    [base.replace('finish1', 'invalid'), 'malformed'],
  ]);
  const services = createLocalStationServices({
    p3: { flags: {} },
    storage: { keys: () => [...saved.keys()], read: (key) => saved.get(key) },
  });
  const rows = services.records.trips();
  assert.equal(rows.length, 3);
  assert.deepEqual(
    rows.map((row) => row.retained),
    [false, true, false],
  );
  assert.deepEqual(rows.map((r) => r.amount), [76, 106, 0]);
  assert.equal(rows[2].profile, 'standard');
});

test('unavailable transport storage leaves other station services usable', async () => {
  const { createLocalStationServices } = await import('../src/station-services.mjs');
  const career = { snapshot: { preferred: { vehicle: 'trolley' } } };
  const p3 = { flags: { cosmeticsEnabled: true }, mon: {}, live: {} };
  for (const keys of [() => undefined, () => [null], () => { throw Error('storage unavailable'); }]) {
    const services = createLocalStationServices({ career, p3, storage: { keys } });
    assert.deepEqual(services.records.trips(), []);
    assert.equal(services.profile, career);
    assert.equal(services.activities, p3.live);
    assert.equal(services.inventory, p3.mon);
  }
});

test('station shelf taps and one restock use native input and credit the same manifest only once', async () => {
  const { installStation } = await import('../minigame/station.mjs');
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {}, null, installStation);
  const tap = (area) => {
    const point = center(area);
    host.hooks.TouchStart({ changedTouches: [point] });
    host.hooks.TouchEnd({ changedTouches: [point] });
  };
  app.station.tab('more');
  await app.station.model().list.find(row => row.label === '同款拼单').run();
  const g = app.game;
  const original = g.offers;
  app.station.pause();
  app.station.modal.actions.find(item => item.label === '拼单玩法').run();
  assert.ok(app.station.modal.lines.some(line => line.includes('补单')));
  app.station.back();
  assert.equal(app.station.modal.title, '已暂停');
  app.station.back();
  assert.equal(app.station.modal, null);
  const first = original.find((shape) => g.nextOffers.includes(shape));
  for (let i = 0; i < 2; i++) {
    const item = app.layout.choices[g.offers.indexOf(first)];
    tap(item);
    assert.equal(app.selected.shape, first);
    assert.equal(g.placed, i);
    tap(item);
    settle(app);
    assert.equal(g.placed, i + 1);
  }
  g.pairs[2] = SHAPES.filter((shape) => shape !== first).slice(0, 2);
  tap(app.layout.restock);
  assert.equal(app.station.modal?.kind, 'restock');
  app.station.modal.actions.at(-1).run();
  assert.equal(g.bundles.restocked, false);
  tap(app.layout.restock);
  app.station.modal.actions[0].run();
  settle(app);
  assert.equal(g.bundles.restocked, true);
  assert.equal(g.bundles.count, 1);
  assert.equal(g.score, 3 * first.value + 18);
  assert.equal(g.cargo.length, 0);
  assert.equal(host.saves[ONBOARDING_KEY], undefined);
  app.requestCheckout();
  settle(app);
  assert.equal(app.result.delivered, 3);
  assert.equal(app.result.score, g.score);
  assert.match(app.result.bundle.text, /拼单 1/);
  assert.equal(app.career.snapshot.runs, 1);
  app.restart();
  assert.equal(app.game.seed, g.seed);
  assert.deepEqual(app.game.offers, original);
  assert.equal(app.game.bundles.count, 0);
  assert.equal(app.game.bundles.restocked, false);
  app.game.destroy();
});

test('native receipts offer one same-shelf switch and clear the pair on a fresh order', async (t) => {
  const { installStation } = await import('../minigame/station.mjs');
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {}, null, installStation);
  t.after(() => app.game.destroy());
  const tap = (area) => {
    const changedTouches = [center(area)];
    host.hooks.TouchStart({ changedTouches });
    host.hooks.TouchEnd({ changedTouches });
  };
  const play = (steps) => {
    for (const i of steps) {
      tap(app.layout.choices[i]);
      tap(app.layout.choices[i]);
      settle(app);
    }
    app.requestCheckout();
    settle(app);
    assert.equal(app.game.bundles.sent, steps.length);
    app.requestCheckout(true);
    settle(app);
    for (let i = 0; i < 90 && app.departure.active; i++) app.step(1 / 60);
    app.frame(app.time * 1000 + 17);
    assert.ok(app.result);
  };
  app.station.tab('more');
  await app.station.model().list.find(row => row.label === '同款拼单').run();
  app.restart(6147002, { vehicle: 'trolley', shop: 'market', bundleRun: true });
  const original = [app.game.offers, app.game.nextOffers];
  play([0, 0, 0]);
  assert.equal(app.result.bundle.swapLabel, '换到批发站');
  const first = app.result.score;
  const receipt = app.layout.compactResult;
  tap(receipt.share);
  assert.ok(app.station.modal.actions.some((a) => a.label === '接新订单'));
  app.station.back();
  tap(receipt.restart);
  assert.equal(app.game.bundles.shop.id, 'bulk');
  assert.equal(app.game.seed, 6147002);
  assert.deepEqual([app.game.offers, app.game.nextOffers], original);
  app.restart();
  assert.equal(app.game.bundles.firstStop.score, first);
  play([0, 1, 0, 1]);
  assert.match(app.result.bundle.subtitle, /共交 7\/24 件/);
  assert.equal(app.career.snapshot.runs, 2);
  assert.equal(app.career.snapshot.total, first + app.result.score);
  tap(receipt.restart);
  await app.station.modal.actions[0].run();
  assert.equal(app.game.bundles.shop.id, 'market');
  assert.equal(app.game.bundles.firstStop, null);
  assert.notEqual(app.game.seed, 6147002);
});

async function nativeRush() {
  const { installStation } = await import('../minigame/station.mjs');
  const host = nativeHost();
  const app = await startNativeGame(host.wx, () => {}, null, installStation);
  let now = 0;
  const frame = (ms = 50) => app.frame(now += ms);
  const send = (phase, point) => host.hooks['Touch' + phase]({ changedTouches: [point] });
  const point = (label, offset = 0, id = 1) => {
    const c = app.stationView.controls.find(control => control.label === label);
    assert.ok(c, label);
    return touch(id, c.x + c.w * (.5 + offset), c.y + c.h / 2);
  };
  const tap = label => {
    const p = point(label);
    send('Start', p);
    send('End', p);
    frame();
  };
  frame();
  return { host, app, frame, send, point, tap };
}

test('rush steers continuously on one finger and recovers from cancel, pause and app hide', async () => {
  const { app, host, frame, send, point, tap } = await nativeRush();
  app.station.openRush();
  const run = app.station.rush, g = run.game;
  frame();
  const mid = point('左右滑动'), left = point('左右滑动', -.3), right = point('左右滑动', .3);
  send('Start', mid);
  assert.ok(g.started && run.grabbed);
  send('Move', left);
  for (let i = 0; i < 5; i++) frame();
  assert.ok(g.x < -.3 && g.distance > 0);
  const distance = g.distance;
  send('Cancel', point('左右滑动', 0, 2));
  send('Move', right);
  for (let i = 0; i < 6; i++) frame();
  assert.ok(run.grabbed && g.x > .3 && g.distance > distance);
  send('Cancel', right);
  assert.ok(!run.grabbed && run.active);
  send('Move', left);
  assert.ok(g.target > 0);
  send('Start', left);
  assert.ok(g.target < 0 && run.grabbed);
  send('End', left);
  const released = g.distance;
  frame();
  assert.ok(!run.grabbed && g.distance > released);
  tap('暂停');
  const paused = g.distance;
  frame(2000);
  assert.ok(run.paused && g.distance === paused);
  tap('继续跑');
  frame();
  assert.ok(run.active && g.distance > paused);
  send('Start', right);
  const hidden = g.distance;
  host.hooks.Hide();
  host.hooks.Show({ query: {} });
  send('End', left);
  frame(5000);
  assert.ok(run.paused && !run.grabbed && g.distance === hidden);
  tap('继续跑');
  send('Start', mid);
  send('Move', left);
  frame();
  assert.ok(run.grabbed && g.target < 0 && g.distance > hidden);
  send('End', left);
  tap('暂停');
  tap('返回大厅');
  assert.equal(app.station.page, 'home');
  app.game.destroy();
});

test('rush home button, natural collisions, one-tap retry and saved best use native touch controls', async () => {
  const { app, host, frame, send, point, tap } = await nativeRush();
  tap('小橘快跑');
  const run = app.station.rush, first = run.game;
  send('Start', point('左右滑动'));
  // Drive straight into the next red box until the actual run ends.
  for (let i = 0; i < 300 && !first.done; i++) {
    const block = first.items.find(item => item.kind === 'block' && !item.checked);
    if (block) send('Move', point('左右滑动', block.x * .44));
    frame(100);
  }
  assert.ok(first.done && !run.grabbed);
  assert.equal(first.lives, 0);
  assert.equal(run.best, Math.floor(first.distance));
  assert.equal(Number(host.saves['overload-rush-best-v1']), run.best);
  for (let i = 0; i < 6; i++) frame(100);
  send('End', point('再跑一次'));
  assert.equal(run.game, first);
  tap('再跑一次');
  assert.ok(run.active && run.game.started);
  assert.notEqual(run.game.seed, first.seed);
  assert.equal(run.game.lives, 3);
  assert.equal(run.previous, Math.floor(first.distance));
  frame();
  assert.ok(run.game.distance > 0 && run.game.distance < first.distance);
  tap('暂停');
  tap('返回大厅');
  tap('小橘快跑');
  assert.equal(app.station.rush.best, run.best);
  tap('返回大厅');
  assert.equal(app.station.page, 'home');
  assert.equal(app.career.snapshot.runs, 0);
  app.game.destroy();
});
