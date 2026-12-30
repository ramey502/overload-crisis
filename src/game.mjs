import { shopProgress, canPickShop, canCloseShop, shopButton } from './shops.mjs';
import { drawBundleShelf } from './bundle-shelf.mjs';
import { rotationHelp, ROTATION_HELP_KEY, emptyPlayfield, grabCargo, grabDivider, isRotationTap } from './interaction.mjs';
import { createOnboarding, onboardingMessage } from './onboarding.mjs';
import { describeFreight } from './freight-presentation.mjs';
import { bundleHint, bundleReceipt, bundleTrait, confirmDrop, previewDrop, restockChoices } from './bundles.mjs';
import {
  createRiskPresentation,
  checkoutSubtitle,
  describeCheckout,
  landingOrderHint,
  landingOrderLabel,
  landingPreviewLabel,
  lossDetails,
  summarizeFreight,
} from './risk-presentation.mjs';
import { SHAPES } from './physics.mjs';
import { canStand } from './shapes.mjs';
import { shapeFitHint } from './shape-fits.mjs';
import { recordProgress, freshSeed } from './challenge.mjs';
import { createRenderer, drawChoice, drawVehicle, vehiclePreview } from './art.mjs';
import { createSound } from './sound.mjs';
import { loadArt } from './assets.mjs';
import { resultShareData, shareResult } from './share.mjs';
import { bridgeContactPoints, createDeparture } from './feedback.mjs';
import { setupOptions } from './routes.mjs';
import {
  createVehicleRecords, garagePreviewGoal, garageStars, previewVehicle,
  vehicleCards,
} from './vehicle-mastery.mjs';
import { drawMasteryStars } from './vehicle-stars.mjs';
import { skillCards, startSkill } from './skill-challenges.mjs';
import { createSkillRecords, SKILL_RECORD_KEY } from './skill-challenge-records.mjs';
import { drawSkillIllustration } from './skill-art.mjs';
import { currentFriendSeed, dailyOrder, EXPIRED_INVITATION, friendOrder, readChallengeEntry, startHaul } from './hauling-challenges.mjs';
import { createHaulingRecords } from './hauling-records.mjs';
import { createChallengeCenter } from './challenge-center.mjs';
import {
  createLoadingGame, createOrderRecords, ORDER_RECORD_KEY, orderReceipt, transportOrders, transportProgress,
} from './transport-orders.mjs';
import { loadingProfile, packingHint } from './loading-freight.mjs';
import {
  CAREER_KEY,
  createCareer,
  newRunId,
  availableSetup,
  canUseVehicle,
} from './career.mjs';

import { transportPreviewEnabled } from './p3-flags.mjs';
import { createP3Runtime } from './p3-runtime.mjs';
import { mountP3Panel } from './p3-browser.mjs';
import { resolveYard } from './cosmetic-art.mjs';
import { createLocalStationServices } from './station-services.mjs';
import { createStation } from './station.mjs';
import { createStationView } from './station-view.mjs';
import { openRescueBook } from './rescue-play.mjs';
let station, stationSurface, ride, shopVehicle;
const $ = (id) => document.getElementById(id);
let p3Art;
function showLoadFailure() {
  $('loading').replaceChildren();
  $('loading').setAttribute('aria-hidden', 'true');
  $('app').setAttribute('aria-busy', 'false');
  $('load-error').hidden = false;
}
if (!window.Matter) {
  showLoadFailure();
  throw new Error('Matter.js did not load');
}
try {
  p3Art = await loadArt(() => {
    updateAppearance();
    surface.draw();
  });
} catch (error) {
  showLoadFailure();
  throw error;
}
// Legacy order links also open the restored free-stacking game.
const pageURL = new URL(location.href);
if (pageURL.searchParams.has('order')) {
  pageURL.searchParams.delete('order');
  history.replaceState(null, '', pageURL);
}
const career = createCareer({
  read: () => {
    const raw = localStorage.getItem(CAREER_KEY);
    try {
      return JSON.parse(raw || 'null');
    } catch {
      return null;
    }
  },
  write: (value) => localStorage.setItem(CAREER_KEY, JSON.stringify(value)),
}, openRescueBook({
  read: (key) => localStorage.getItem(key),
  write: (key, value) => localStorage.setItem(key, value),
}));
let runId = newRunId(),
  resultProgress = null;
let game = createLoadingGame(window.Matter, undefined, career.snapshot.preferred),
  selected = null,
  activePointer = null,
  choiceVersion = -1;
let shownPhase = '',
  shownBump = -1,
  toastTimer,
  recordTarget = 0,
  recordCelebrated = false,
  gestureStart = null,
  resultShare = null,
  sharing = false;
let dispatch = null, orderSelection = null;
const orderRecords = createOrderRecords({
  read: () => JSON.parse(localStorage.getItem(ORDER_RECORD_KEY) || 'null'),
  write: (value) => localStorage.setItem(ORDER_RECORD_KEY, JSON.stringify(value)),
});
let skill = null, skillSelection = null, freeRun = null, skillResult = null;
let invitation = readChallengeEntry(pageURL.searchParams), centerPage = null;
const haulingRecords = createHaulingRecords({
  read: (key) => JSON.parse(localStorage.getItem(key) || 'null'),
  write: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
});
const skillRecords = createSkillRecords({
  read: () => JSON.parse(localStorage.getItem(SKILL_RECORD_KEY) || 'null'),
  write: (value) => localStorage.setItem(SKILL_RECORD_KEY, JSON.stringify(value)),
});
const center = createChallengeCenter(haulingRecords, skillRecords, useCenter, transportPreviewEnabled);
let transportOpening = false;
let lastTime = 0,
  accumulator = 0,
  suspended = false;
const STEP = 1000 / 60;
const help = rotationHelp({
  read: () => localStorage.getItem(ROTATION_HELP_KEY),
  write: (value) => localStorage.setItem(ROTATION_HELP_KEY, value),
});
const onboarding = createOnboarding({
  read: (key) => localStorage.getItem(key),
  write: (key, value) => localStorage.setItem(key, value),
  total: career.snapshot.total,
});
let shownHint = null;
function syncOnboarding() {
  const hint =
    !dispatch && !game.bundles && game.phase === 'ready'
      ? skill
        ? selected?.rotationHint && !selected.dragging && activePointer === null
          ? { kind: 'rotation', age: selected.age } : null
        : onboarding.hint({ selected, activePointer, rotationNeeded: help.needed })
      : null;
  if (shownHint !== hint?.kind) {
    shownHint = hint?.kind;
    $('onboarding-status').textContent = onboardingMessage(hint);
    $('app').classList.toggle('onboarding-intro', hint?.kind === 'intro');
    $('checkout').classList.toggle('onboarding-cue', hint?.kind === 'decision');
  }
  return hint;
}
const p3 = createP3Runtime({
  storage: {read: key => localStorage.getItem(key), write: (key, value) => localStorage.setItem(key, value)},
  art: p3Art, game: () => game, previewVehicle: () => shopVehicle ?? dispatch?.preview ?? dispatch?.vehicle ?? game.vehicle.id,
  parentLabel: () => shopVehicle ? '返回更多' : '返回搬运站',
  openActivities: () => { p3.panel.close(); station.tab('activity-hub'); },
  onClose: () => { surface.close(); shopVehicle = null; syncStation(); },
  onStart: token => {
    p3.panel.close();
    restart(freshSeed(game.seed), setupOptions(game), null, null, token);
  },
  async onShare(text) {
    try {
      if (navigator.share) await navigator.share({text});
      else if (navigator.clipboard) await navigator.clipboard.writeText(text);
      else window.prompt('复制本周战绩', text);
    } catch (error) {
      if (error?.name !== 'AbortError') window.prompt('复制本周战绩', text);
    }
  },
});
function updateAppearance() {
  const src = resolveYard(p3Art, game.vehicle.id)?.src;
  if (src) $('app').style.backgroundImage = 'url("' + src + '")';
  layoutChoices();
}
const surface = mountP3Panel(p3.panel, p3Art, () => {
  updateAppearance();
  if (dispatch) updateDispatch();
});
for (const [id, kind] of [['p3-live-open','live'], ['p3-garage-open','mon']]) {
  const button = $(id);
  button.addEventListener('pointerdown', event => event.stopPropagation());
  button.addEventListener('click', () => {
    cancelDrag();
    releaseButtons();
    surface.open(kind, button);
  });
}
$('p3-garage-open').hidden = !p3.flags.cosmeticsEnabled;
const sound = createSound();
const departure = createDeparture();
const records = createVehicleRecords(
  (key) => localStorage.getItem(key),
  (value, key) => localStorage.setItem(key, String(value)),
);
const risk = createRiskPresentation();
let shownNotice = null;
let incomeAnimation;
const pressedButtons = new Map();
function releaseButton(event) {
  pressedButtons.get(event.pointerId)?.classList.remove('is-pressed');
  pressedButtons.delete(event.pointerId);
}
function releaseButtons() {
  for (const button of pressedButtons.values()) button.classList.remove('is-pressed');
  pressedButtons.clear();
}
// Explicit pressed feedback survives captured touch gestures.
document.addEventListener('pointerdown', (event) => {
  const button = event.target.closest(
    '.actions button, #restart, #new-run, #result-options, #game-pause, #restock',
  );
  if (event.pointerType !== 'touch' || !button || button.disabled) return;
  button.classList.add('is-pressed');
  pressedButtons.set(event.pointerId, button);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  document.addEventListener(type, releaseButton);
}
const renderer = createRenderer(
  $('world'),
  () => game,
  () => station?.modal?.kind === 'delivery' ? null : selected,
  { Matter: window.Matter, isHolding: () => activePointer !== null,
    dividerPreview: () => gestureStart?.divider?.x },
);
function readBest() {
  recordTarget = records.best(game.vehicle.id);
}
readBest();

function paintStars(canvas, size, stars) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const width = size * 3 + 10;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  drawMasteryStars(ctx, width / 2, size / 2, size, stars);
}

function toast(message, warn = false) {
  risk.clear();
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').classList.toggle('warn', warn);
  $('toast').classList.add('visible');
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 1800);
}

function select(shape) {
  if (game.phase !== 'ready') return;
  if (selected?.shape.id !== shape.id) {
    selected = {
      shape,
      x: 180,
      y: game.top - Math.max(shape.height, shape.width) / 2 - 70,
      angle: 0,
      turns: 0,
      visualAngle: 0,
      dragging: false,
      age: 0,
      rotationHint: help.needed,
    };
    previewDrop(game, selected);
    sound.play('select');
  }
  document.querySelectorAll('.choice').forEach((button) => {
    const yes = button.dataset.shape === shape.id;
    button.classList.toggle('selected', yes);
    button.setAttribute('aria-pressed', String(yes));
  });
  if (!skill) onboarding.interact();
  risk.clear();
  renderer.clearWobble();
  updateUI();
}

function layoutChoices() {
  const shelf = $('bundle-shelf');
  if (shelf && game.bundles) {
    const { width, height } = shelf.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    shelf.width = Math.round(width * dpr);
    shelf.height = Math.round(height * dpr);
    const ctx = shelf.getContext('2d');
    ctx.scale(dpr, dpr);
    drawBundleShelf(ctx, game.bundles.shipments, 0, 0, width, height);
  }
  document.querySelectorAll('.choice').forEach((button) => {
    const canvas = button.querySelector('canvas');
    const shape = SHAPES.find((s) => s.id === button.dataset.shape);
    const bounds = drawChoice(canvas, shape);
    button.style.setProperty('--parcel-left', `${bounds.left}px`);
    button.style.setProperty('--parcel-top', `${canvas.offsetTop + bounds.top}px`);
  });
}

function renderChoices() {
  const version = game.bundles ? `${game.placed}:${game.lost}:${game.bundles.count}` : game.placed;
  if (choiceVersion === version) return;
  choiceVersion = version;
  $('choices').replaceChildren();
  if (game.bundles && !game.offers.length) {
    const shelf = document.createElement('canvas');
    shelf.id = 'bundle-shelf';
    shelf.setAttribute('aria-label', game.bundles.shipments.map(({shape, amount, pieces}) =>
      pieces ? `${pieces}件已交货 ¥${amount}` : `${shape.name}三件已送达 ¥${amount}`).join('，') || '本批货已装完');
    $('choices').append(shelf);
  }
  const upright = game.landingOrder?.upright;
  for (const shape of game.offers) {
    const freight = describeFreight(shape);
    const eligible = upright && canStand(shape);
    const button = document.createElement('button');
    button.className = shape.rare ? 'choice rare' : 'choice';
    button.classList.toggle('upright-choice', !!eligible);
    button.dataset.shape = shape.id;
    button.setAttribute('aria-pressed', 'false');
    const trait = game.bundles ? bundleTrait(game, shape) : eligible ? '可竖装' : freight.label;
    button.classList.toggle('ready-to-ship', !!game.bundles && /发货|凑成|新款/.test(trait));
    button.setAttribute('aria-label', freight.accessibleName + (game.bundles ? '，' + trait : eligible ? '，可竖装' : ''));
    button.innerHTML = `<canvas aria-hidden="true"></canvas><span class="choice-info" aria-hidden="true"><span class="value"><small>¥</small>${freight.value}</span><span class="freight-meta"><strong class="freight-name"></strong><span class="freight-trait"></span></span></span>`;
    button.querySelector('.freight-trait').textContent = trait;
    button.querySelector('.freight-name').textContent = freight.name;
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || activePointer !== null || game.phase !== 'ready') return;
      event.preventDefault();
      sound.unlock();
      activePointer = event.pointerId;
      gestureStart = {
        x: event.clientX,
        y: event.clientY,
        fromCard: true,
        confirm: game.bundles && selected?.shape === shape,
        moved: false,
        started: performance.now() / 1000,
      };
      select(shape);
      button.setPointerCapture(event.pointerId);
    });
    // Keep selection available through keyboard and assistive activation.
    button.addEventListener('click', (event) => {
      if (activePointer === null && game.phase === 'ready') {
        sound.unlock();
        if (game.bundles && event.detail === 0 && selected?.shape === shape) {
          if (confirmDrop(game, selected)) selected = null;
          updateUI();
          return;
        }
        select(shape);
      }
    });
    $('choices').append(button);
  }
  layoutChoices();
}

function updateUI() {
  $('current-car').textContent = game.vehicle.name;
  if (game.divider) {
    $('stage').tabIndex = 0;
    $('stage').setAttribute('aria-label', '装货区。可拖动挡板，也可用左右方向键移动挡板。');
  } else {
    $('stage').removeAttribute('tabindex');
    $('stage').setAttribute('aria-label', '装货区，拖动选好的货物，松手放下');
  }
  updateOrderHud();
  const score = game.score;
  if ($('score').textContent !== String(score)) {
    $('score').textContent = String(score);
    $('app').style.setProperty('--score-digits', String(score).length);
  }
  const shop = game.bundles?.shop;
  $('load-label').textContent = shop ? '店铺已收' : game.bundles ? '已送' : '已装';
  $('loaded').textContent = shop ? shopProgress(game.bundles) : String(game.bundles?.count ?? game.cargo.filter((p) => p.secured).length);
  $('load-unit').textContent = shop ? '' : game.bundles ? ' 单' : ' 件';
  $('restock').hidden = !canCloseShop(game) && !restockChoices(game).length;
  $('restock').textContent = shop ? '提前收工' : '补单 ×1';
  $('restock').disabled = activePointer !== null;
  $('lost-count').textContent = game.bundles && game.lost > 3 ? `掉落 ${game.lost} 件` : `掉落 ${game.lost}/3`;
  $('drop-status').setAttribute(
    'aria-label',
    `累计掉落 ${game.lost} 件，累计达到 3 件开始清点收工，留下的货照样结算`,
  );
  [...$('lives').children].forEach((el, i) => el.classList.toggle('used', i < game.lost));
  const ready = game.phase === 'ready';
  const order = game.landingOrder;
  const orderText = game.bundles && ready ? bundleHint(game, selected).join('。') : order
    ? [landingOrderLabel(order), landingOrderHint(order)].filter(Boolean).join('。')
    : game.roadProgress != null ? `发车，${game.route.name}` :
      shapeFitHint(game, selected) || packingHint(game, selected) || landingPreviewLabel(game.nextLandingSide);
  if ($('landing-order').textContent !== orderText) $('landing-order').textContent = orderText;
  const canRotate = ready && selected && !selected.cargo;
  $('rotate-cargo').disabled = !canRotate || activePointer !== null;
  $('rotate-cargo').hidden = !canRotate;
  const turn = Math.min(skill?.order ? skill.config.count : Infinity, Math.max(1, game.placed + (ready ? 1 : 0)));
  $('turn').textContent = `第 ${turn} 件`;
  $('turn').setAttribute('aria-label', `第${turn}次选择`);
  $('turn').hidden = !skill || !!skill.order;
  document.querySelectorAll('.choice').forEach((b) => (b.disabled = !ready));
  const checkout = describeCheckout(game, activePointer);
  shownBump = game.nextBump;
  const button = $('checkout');
  button.disabled = checkout.disabled;
  button.hidden = checkout.disabled && (!ready || !game.placed);
  button.firstElementChild.textContent = checkout.label;
  button.lastElementChild.textContent = checkout.amount ? `· ${checkout.amount}` : '';
  button.lastElementChild.hidden = !checkout.amount;
  button.setAttribute(
    'aria-label',
    checkout.amount ? `${checkout.label}，${shopButton(game) ? "交货奖金" : "当前本车运费"} ${checkout.amount}` : checkout.label,
  );
  $('checkout').dataset.waiting = String(!ready && !game.canBrake);
  button.dataset.driving = String(game.deliveryRun);
  const status = $('workbench-status');
  status.hidden = !$('rotate-cargo').hidden || !button.hidden;
  const statusText = ready ? game.bundles ? '点选货物或直接拖动' : '拖动货物上车' : checkout.label;
  if (status.textContent !== statusText) status.textContent = statusText;
  updateSkillHud();
  syncOnboarding();
}

function updateDrag(event) {
  if (event.pointerId !== activePointer || !gestureStart) return;
  if (Math.hypot(event.clientX - gestureStart.x, event.clientY - gestureStart.y) > 7)
    gestureStart.moved = true;
  const rect = $('stage').getBoundingClientRect();
  const inside =
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom &&
    event.clientX >= rect.left &&
    event.clientX <= rect.right;
  if (!inside || !gestureStart.moved) return;
  if (gestureStart.divider) {
    const point = renderer.worldPoint(event.clientX, event.clientY);
    gestureStart.divider.x = game.dividerLimit(point.x + gestureStart.divider.offset);
    return;
  }
  if (gestureStart.grabbed && selected !== gestureStart.grabbed) {
    selected = gestureStart.grabbed;
    for (const button of document.querySelectorAll('.choice.selected')) {
      button.classList.remove('selected');
      button.setAttribute('aria-pressed', 'false');
    }
  }
  if (!selected) return;
  gestureStart.point = {
    pointerId: event.pointerId,
    clientX: event.clientX,
    clientY: event.clientY,
  };
  const pos = renderer.heldPlacement(selected, event.clientX, event.clientY);
  selected.x = pos.x;
  selected.y = pos.y;
  selected.dragging = true;
}

$('stage').addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || activePointer !== null || game.phase !== 'ready') return;
  event.preventDefault();
  sound.unlock();
  const divider = grabDivider(game, renderer, event.clientX, event.clientY);
  const grabbed = divider ? null : grabCargo(game, renderer, event.clientX, event.clientY);
  if (!selected && !grabbed && !divider) {
    toast('先选下面的一件货');
    return;
  }
  activePointer = event.pointerId;
  gestureStart = {
    x: event.clientX,
    y: event.clientY,
    fromCard: false,
    grabbed,
    divider,
    moved: false,
    started: performance.now() / 1000,
    blank:
      !grabbed && !divider && event.clientY > $('stage').getBoundingClientRect().top + 65 &&
      emptyPlayfield(
        window.Matter,
        game,
        selected,
        renderer.worldPoint(event.clientX, event.clientY),
      ),
  };
  $('stage').setPointerCapture(event.pointerId);
  updateUI();
});
$('stage').addEventListener('keydown', event => {
  if (!game.divider || activePointer !== null || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  if (game.shiftDivider(game.divider.position.x + (event.key === 'ArrowLeft' ? -12 : 12))) updateUI();
  event.preventDefault();
});
document.addEventListener(
  'pointermove',
  (event) => {
    if (event.pointerId === activePointer) {
      event.preventDefault();
      updateDrag(event);
    }
  },
  { passive: false },
);
document.addEventListener('pointerup', (event) => {
  if (event.pointerId !== activePointer) return;
  const rect = $('stage').getBoundingClientRect();
  const inside =
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom;
  updateDrag(event);
  const divider = gestureStart.divider;
  const quickDrop = gestureStart.confirm &&
    event.target.closest?.('.choice')?.getBoundingClientRect();
  const shouldDrop = selected && inside && gestureStart.moved;
  const turn = inside && isRotationTap(gestureStart, performance.now() / 1000);
  activePointer = null;
  gestureStart = null;
  if (divider) {
    if (inside) game.shiftDivider(divider.x);
    updateUI();
    return;
  }
  if (quickDrop && event.clientX >= quickDrop.left && event.clientX <= quickDrop.right &&
      event.clientY >= quickDrop.top && event.clientY <= quickDrop.bottom && !selected?.dragging) {
    if (confirmDrop(game, selected)) selected = null;
    else toast('这里太挤了，换个位置试试', true);
    updateUI();
    return;
  }
  if (turn) {
    rotate();
    renderer.effect({ type: 'turn', ...renderer.worldPoint(event.clientX, event.clientY) });
  }
  if (shouldDrop) {
    const { cargo, shape, x, y, angle } = selected;
    const dropped = cargo ? game.moveCargo(cargo, x, y, angle) :
      skill ? skill.release(selected) : game.drop(shape.id, x, y, angle);
    if (dropped) {
      selected = null;
      document.querySelectorAll('.choice').forEach((b) => b.classList.remove('selected'));
    } else {
      if (cargo) selected = null;
      else selected.dragging = false;
      toast('这里太挤了，往上挪一点', true);
    }
  } else if (selected?.cargo) selected = null;
  else if (selected) selected.dragging = false;
  updateUI();
});
function cancelDrag(event) {
  if (event && event.pointerId !== activePointer) return;
  activePointer = null;
  gestureStart = null;
  if (selected?.cargo) selected = null;
  else if (selected) selected.dragging = false;
  updateUI();
}
document.addEventListener('pointercancel', cancelDrag);
document.addEventListener('lostpointercapture', cancelDrag);
function rotate() {
  if (!selected || game.phase !== 'ready') return;
  sound.unlock();
  selected.angle += Math.PI / 2;
  selected.turns++;
  const pos = renderer.heldPlacement(selected);
  selected.x = pos.x;
  selected.y = pos.y;
  previewDrop(game, selected);
  if (selected.dragging && gestureStart?.point) updateDrag(gestureStart.point);
  if (!skill) help.learn();
  selected.rotationHint = false;
  sound.play('rotate');
}
$('rotate-cargo').addEventListener('click', rotate);
function sendCargo(route) {
  if (game.checkout(route)) {
    if (game.driving) sound.play('departure');
    if (!skill) onboarding.interact();
    risk.clear();
    renderer.clearWobble();
    selected = null;
    cancelDrag();
    updateUI();
  }
}
$('checkout').addEventListener('click', () => {
  if (shopButton(game)) {
    if (game.sell()) {
      selected = null;
      cancelDrag();
    }
    return;
  }
  requestDeparture();
});
function requestDeparture() {
  if (game.driving && game.phase === 'closing') {
    if (game.brake()) sound.play('stable');
    updateUI();
    return;
  }
  if (game.deliveryRun && game.cargo.length) station.chooseDelivery(game, sendCargo);
  else sendCargo();
}

function showResult() {
  if (skill) {
    finishSkill();
    return;
  }
  if (resultProgress || game.phase !== 'finished') return;
  const freight = summarizeFreight(game);
  resultProgress = career.credit(runId, freight.score);
  const resultMastery = records.finish(game.vehicle.id, freight.score);
  const newBest = resultMastery.best > resultMastery.previousBest;
  const bundle = bundleReceipt(game);
  const stars = station.finishBundles(game);
  $('result-title').textContent = bundle?.title ?? (game.finishReason === 'loss' ? '这车先到这里' : game.driving ? '货到站了' : '今天就到这儿');
  $('result-subtitle').textContent = bundle?.subtitle ?? checkoutSubtitle({
    reason: game.finishReason, lost: freight.lost, landingBonus: game.landingBonus, fitBonus: game.fitBonus,
    deliveryRun: game.deliveryRun, driving: game.driving, roadLost: game.roadLost,
    roadBonus: game.roadBonus, routeName: game.route?.name, brakedBump: game.brakedBump,
  });
  $('result-score').textContent = String(freight.score);
  $('result-cargo').textContent = `${game.delivered} 件`;
  $('result-loss-row').hidden = !freight.lost;
  $('result-loss').textContent = `掉落 ${freight.lost} 件`;
  $('result-loss-detail').textContent = lossDetails(freight);
  const order = orderReceipt(transportProgress(game, window.Matter), orderRecords);
  p3.settle(runId, null, null, order?.completed);
  const objective = order ?? bundle ?? p3.live.challengeResult(p3.challenge, game);
  $('result-order').hidden = !objective;
  $('result-order').textContent = objective?.text ?? '';
  $('result-order').classList.toggle('complete', !!objective?.completed);
  const message = [resultProgress.newVehicle && '解锁' + resultProgress.newVehicle.name,
    stars?.gained ? `${game.bundles.shop?.name ?? '拼单'} +${stars.gained} 星` : newBest && '个人新纪录'].filter(Boolean).join(' · ');
  $('result-message').textContent = message;
  $('result-message').hidden = !message;
  $('restart').textContent = bundle?.swapLabel ?? (game.transportOrder || p3.challenge ? '同批货再试' : canPickShop(game) ? '接新订单' : '再装一车');
  $('new-run').textContent = '返回' + station.parentLabel;
  $('result-save').hidden = career.saved && resultMastery.saved && stars?.saved !== false;
  resultShare = resultShareData({ score: game.score, delivered: game.delivered, bundles: game.bundles?.count });
  resetShareFeedback();
  clearTimeout(toastTimer);
  $('toast').classList.remove('visible');
  if (!game.driving && departure.start(game.finishReason, game.cargo.length, renderer.reducedMotion))
    sound.play('departure');
  else revealResult();
}
function revealResult() {
  $('result').hidden = false;
  station.phase('classic-result');
  $('restart').focus({ preventScroll: true });
  sound.play('finished');
}
function restart(
  seed = game.seed, options = setupOptions(game), challenge = skill?.order ?? skill?.config.id,
  order = game.transportOrder?.id, liveToken = arguments.length === 0 ? p3.challenge : null,
) {
  const next = typeof challenge === 'object' && challenge
    ? startHaul(window.Matter, challenge)
    : challenge ? startSkill(window.Matter, challenge, career.snapshot) : null;
  if (challenge && !next) return;
  if (!challenge && !skill) career.flush();
  options = { ...availableSetup(career.snapshot, options), bundleRun: options.bundleRun, shop: options.shop, firstStop: options.firstStop };
  runId = newRunId();
  resultProgress = null;
  releaseButtons();
  sound.unlock();
  game.destroy();
  p3.begin(liveToken);
  skill = next;
  game = skill?.game ?? createLoadingGame(window.Matter, seed, liveToken ? { ...options, supplyVersion: 1 } : options, order);
  skillResult = null;
  skillSelection = null;
  station?.phase('classic-game');
  showCenter(null);
  $('skill-board').hidden = true;
  $('skill-result').hidden = true;
  dispatch = null;
  $('dispatch').hidden = true;
  $('transport-board').hidden = true;
  orderSelection = null;
  recordCelebrated = false;
  selected = null;
  activePointer = null;
  gestureStart = null;
  choiceVersion = -1;
  shownPhase = '';
  accumulator = 0;
  renderer.reset();
  updateAppearance();
  departure.reset();
  $('result').hidden = true;
  resultShare = null;
  resetShareFeedback();
  $('toast').classList.remove('visible');
  risk.reset();
  clearTimeout(toastTimer);
  onboarding.restart();
  readBest();
  renderChoices();
  updateUI();
}
$('restart').addEventListener('click', () => {
  if (game.transportOrder || p3.challenge) restart();
  else if (canPickShop(game)) station.shopActions(game, restart).main.run();
  else restart(freshSeed(game.seed));
});
$('result-options').addEventListener('click', () =>
  station.resultOptions(game.transportOrder || p3.challenge ? null : () => restart(), shareCurrentResult, station.shopActions(game, restart).extra),
);
$('new-run').addEventListener('click', () => station.returnFromRun());
$('dispatch-open').addEventListener('pointerdown', (event) => event.stopPropagation());
$('dispatch-open').addEventListener('click', openDispatch);
function openDispatch() {
  if (skill || departure.active || (game.placed > 0 && game.phase !== 'finished')) return;
  risk.clear();
  cancelDrag();
  releaseButtons();
  dispatch = setupOptions(game);
  if (resultProgress?.newVehicle) dispatch.vehicle = resultProgress.newVehicle.id;
  dispatch.preview = null;
  $('dispatch').hidden = false;
  $('skill-open').hidden = game.placed !== 0;
  updateDispatch();
  $('dispatch-close').focus({ preventScroll: true });
}
function updateDispatch() {
  const snapshot = career.snapshot;
  const cards = vehicleCards(snapshot, records.best);
  const preview = cards.find((vehicle) => vehicle.id === (dispatch.preview ?? dispatch.vehicle));
  document.querySelectorAll('[data-vehicle]').forEach((b) => {
    const vehicle = cards.find((v) => v.id === b.dataset.vehicle);
    const { unlocked, mastery } = vehicle;
    const current = unlocked && b.dataset.vehicle === game.vehicle.id;
    const chosen = unlocked && b.dataset.vehicle === dispatch.vehicle;
    const inspecting = !unlocked && preview === vehicle;
    b.setAttribute('aria-pressed', String(chosen));
    b.classList.toggle('vehicle-current', current);
    b.classList.toggle('vehicle-preview', inspecting);
    b.classList.toggle('locked', !unlocked);
    b.querySelector('small').textContent = loadingProfile(vehicle).style;
    const status = unlocked
      ? mastery.best ? `最佳 ¥${mastery.best}` : '纪录待创造'
      : `¥${vehicle.unlockAt} 或 ${vehicle.rescueGoal} 星`;
    b.querySelector('.vehicle-status').textContent = status;
    b.setAttribute('aria-label', [vehicle.name, loadingProfile(vehicle).intro, current ? '当前车辆' : '', inspecting ? '正在预览' : '', status,
      mastery && `${mastery.stars}/3 星，${mastery.level}`,
    ].filter(Boolean).join('，'));
    const stars = b.querySelector('.mastery-stars');
    stars.hidden = !unlocked;
    if (unlocked) paintStars(stars, 16, mastery.stars);
    const c = b.querySelector('.vehicle-art'),
      r = c.getBoundingClientRect(),
      dpr = Math.min(devicePixelRatio || 1, 2);
    c.width = r.width * dpr;
    c.height = r.height * dpr;
    const ctx = c.getContext('2d'),
      visual = vehiclePreview(vehicle),
      scale = Math.min((r.width - 18) / visual.width, (r.height * 0.9) / visual.height);
    ctx.scale(dpr, dpr);
    ctx.translate(r.width / 2, r.height * 0.66);
    ctx.scale(scale, scale);
    ctx.translate(-visual.center, -414);
    drawVehicle(ctx, vehicle);
  });
  const goal = garagePreviewGoal(snapshot, preview, garageStars(cards));
  $('dispatch-progress').textContent = goal.title;
  $('dispatch-record').textContent = goal.detail;
  $('dispatch-mastery-goal').textContent = goal.selected || '';
  $('dispatch-mastery-goal').hidden = !goal.selected;
  $('dispatch-meter').hidden = goal.ratio === null;
  $('dispatch-meter').value = goal.ratio ?? 0;
  $('dispatch-meter').setAttribute('aria-label', goal.meterName || '');
  $('dispatch-orders').disabled = $('dispatch-start').disabled = !preview.unlocked;
  $('dispatch-start').textContent = $('dispatch-start').disabled ? '尚未解锁' : '接活开工';
}
document.querySelectorAll('.vehicle-card').forEach((b) =>
  b.addEventListener('click', () => {
    if (!dispatch) return;
    const vehicle = vehicleCards(career.snapshot, records.best).find(({ id }) => id === b.dataset.vehicle);
    previewVehicle(dispatch, vehicle);
    updateDispatch();
  }),
);
$('dispatch-close').addEventListener('click', () => {
  dispatch = null;
  $('dispatch').hidden = true;
  lastTime = 0;
  accumulator = 0;
  (game.phase === 'finished' ? $('new-run') : $('dispatch-open')).focus({ preventScroll: true });
});
function startDispatch(order = null) {
  if (!dispatch || !canUseVehicle(career.snapshot, dispatch.preview ?? dispatch.vehicle)) return;
  career.prefer(dispatch);
  restart(freshSeed(game.seed), dispatch, null, order);
}
$('dispatch-start').addEventListener('click', () => startDispatch());
let ordersFromCenter = false;
$('dispatch-orders').addEventListener('click', () => openOrders(false));
function openOrders(fromCenter) {
  if ($('dispatch-orders').disabled) return;
  ordersFromCenter = fromCenter;
  $('transport-close').textContent = fromCenter ? '返回挑战中心' : '返回车库';
  orderSelection = null;
  $('dispatch').inert = true;
  $('transport-board').hidden = false;
  renderTransportBoard();
  $('transport-list').firstElementChild.focus({ preventScroll: true });
}
function renderTransportBoard() {
  const vehicle = vehicleCards(career.snapshot, records.best).find(({ id }) => id === dispatch.vehicle);
  $('transport-vehicle').textContent = `${vehicle.name} · ${loadingProfile(vehicle).intro}`;
  const orders = [
    { id: null, title: '自由搬运', detail: '自己决定装法和收工时机' },
    ...transportOrders(dispatch.vehicle),
  ];
  $('transport-list').replaceChildren(...orders.map((order, index) => {
    const button = document.createElement('button');
    button.dataset.transport = order.id ?? 'free';
    button.setAttribute('aria-pressed', String(order.id === orderSelection));
    const name = document.createElement('strong');
    name.textContent = order.title;
    const detail = document.createElement('span');
    detail.textContent = order.detail;
    button.append(name, detail);
    if (order.id && orderRecords.get(order.id)) {
      const badge = document.createElement('small');
      badge.textContent = `✓ 已完成 ${orderRecords.get(order.id)} 次`;
      button.append(badge);
    }
    button.addEventListener('click', () => {
      orderSelection = order.id;
      renderTransportBoard();
      $('transport-list').children[index].focus({ preventScroll: true });
    });
    return button;
  }));
  $('transport-start').textContent = orderSelection ? '接单开工' : '自由开工';
}
$('transport-start').addEventListener('click', () => {
  $('dispatch').inert = false;
  startDispatch(orderSelection);
});
$('transport-close').addEventListener('click', () => {
  $('transport-board').hidden = true;
  $('dispatch').inert = false;
  if (ordersFromCenter) {
    dispatch = null;
    $('dispatch').hidden = true;
    showCenter('home');
  } else $('dispatch-orders').focus({ preventScroll: true });
});
function updateOrderHud() {
  const hud = $('transport-hud');
  const status = transportProgress(game, window.Matter);
  if (!status && p3.challenge) {
    hud.hidden = false;
    hud.classList.add('with-navigation');
    hud.classList.remove('complete');
    hud.firstElementChild.textContent = p3.challenge.title;
    hud.lastElementChild.textContent = p3.challenge.description;
    return;
  }
  hud.hidden = !status;
  if (!status) return;
  hud.classList.add('with-navigation');
  hud.classList.toggle('complete', status.completed);
  const title = `${status.order.title} · ${status.count}/${status.order.count}`;
  const detail = status.completed ? '目标达成 · 收工确认' : status.detail;
  if (hud.firstElementChild.textContent !== title) hud.firstElementChild.textContent = title;
  if (hud.lastElementChild.textContent !== detail) hud.lastElementChild.textContent = detail;
}

function updateSkillHud() {
  $('skill-hud').hidden = !skill;
  if (!skill) return;
  const { config, progress, detail, canRetry } = skill;
  const line = detail || config.objective;
  const title = `${config.title} · ${progress}/${config.count}`;
  const node = $('skill-objective');
  if (node.dataset.title !== title || node.dataset.detail !== line) {
    node.dataset.title = title;
    node.dataset.detail = line;
    node.replaceChildren(
      Object.assign(document.createElement('strong'), { textContent: title }),
      Object.assign(document.createElement('span'), { textContent: line }),
    );
  }
  $('skill-quick-retry').hidden = !canRetry;
}

function renderSkillBoard() {
  const cards = skillCards(career.snapshot, skillRecords.get);
  $('skill-cards').replaceChildren(...cards.map((card, index) => {
    const { challenge, vehicle, unlocked, record } = card;
    const button = document.createElement('button');
    button.className = 'skill-card';
    button.dataset.skill = challenge.id;
    button.setAttribute('aria-pressed', String(challenge.id === skillSelection));
    const canvas = document.createElement('canvas');
    canvas.width = 164;
    canvas.height = 142;
    canvas.setAttribute('aria-hidden', 'true');
    drawSkillIllustration(canvas.getContext('2d'), { x: 0, y: 0, width: 164, height: 142 }, card);
    const copy = document.createElement('span');
    const status = !unlocked ? `¥${vehicle.unlockAt} 或 ${vehicle.rescueGoal} 星`
      : record ? `已完成 ${record.count} 次 · 最佳 ¥${record.best}` : '待挑战';
    for (const [tag, value] of [
      ['strong', challenge.title], ['span', challenge.summary], ['small', vehicle.name],
    ]) copy.append(Object.assign(document.createElement(tag), { textContent: value }));
    const mark = Object.assign(document.createElement('small'), { textContent: status });
    if (unlocked && record) mark.className = 'skill-completed';
    copy.append(mark);
    button.append(canvas, copy);
    button.addEventListener('click', () => {
      skillSelection = challenge.id;
      renderSkillBoard();
      $('skill-cards').children[index].focus({ preventScroll: true });
    });
    return button;
  }));
  const ready = cards.some((card) => card.challenge.id === skillSelection && card.unlocked);
  $('skill-start').disabled = !ready;
  $('skill-start').textContent = ready ? '开始挑战' : '车辆尚未解锁';
}

function showCenter(page) {
  centerPage = page;
  center.render(page && {
    page, invitation, order: page === 'invite' ? invitation.order : skill?.order,
    result: skillResult, message: invitation?.message,
  });
}
function openCenter() {
  if (game.placed || skill || departure.active) return;
  cancelDrag();
  releaseButtons();
  risk.clear();
  dispatch = null;
  $('dispatch').hidden = true;
  showCenter(invitation?.page ?? 'home');
}
function startChallenge(challenge) {
  if (!skill) {
    if (game.placed) return;
    freeRun = {
      seed: game.seed, options: setupOptions(game), selected,
      order: game.transportOrder?.id ?? null, liveToken: p3.challenge,
    };
  }
  restart(game.seed, freeRun.options, challenge);
}
async function useCenter(action) {
  if (action === 'transport' && transportPreviewEnabled && centerPage === 'home' && !transportOpening) {
    transportOpening = true;
    try {
      const { openTransport } = await import('../tools/transport-browser.mjs');
      if (centerPage === 'home') openTransport(p3Art, career.snapshot, () => showCenter('home'));
    } catch {
      const status = $('challenge-share-status');
      status.hidden = false;
      status.textContent = '运输体验暂时无法打开，请再试一次。';
    } finally { transportOpening = false; }
    return;
  }
  if (action === 'close') {
    if (centerPage === 'invalid' || centerPage === 'invite') invitation = null;
    showCenter(null);
    $('challenge-open').focus({ preventScroll: true });
  } else if (action === 'orders') {
    showCenter(null);
    openDispatch();
    openOrders(true);
  } else if (action === 'training') {
    showCenter(null);
    skillSelection = 'bridge';
    $('skill-board').hidden = false;
    renderSkillBoard();
    $('skill-start').focus({ preventScroll: true });
  } else if (action === 'daily') {
    startChallenge(dailyOrder());
  } else if (action === 'friend') {
    if (invitation?.page === 'invite') showCenter('invite');
    else startChallenge(friendOrder());
  } else if (action === 'accept') {
    const order = invitation.order;
    if (!currentFriendSeed(order.seed)) {
      invitation = EXPIRED_INVITATION;
      showCenter('invalid');
      return;
    }
    invitation = null;
    startChallenge(order);
  } else if (action === 'retry') {
    restart();
  } else if (action === 'leave') {
    station.returnFromRun();
  } else {
    showCenter(action);
  }
}
for (const id of ['skill-open', 'challenge-open']) {
  $(id).addEventListener('pointerdown', (event) => event.stopPropagation());
  $(id).addEventListener('click', openCenter);
}
$('skill-close').addEventListener('click', () => {
  skillSelection = null;
  $('skill-board').hidden = true;
  showCenter('home');
});
$('skill-start').addEventListener('click', () => {
  if (skillSelection && !skill && !game.placed) startChallenge(skillSelection);
});

function finishSkill() {
  if (skillResult) return;
  skillResult = skill.finish();
  if (!skillResult) return;
  station.phase('classic-result');
  p3.settle(runId, skill, skillResult);
  if (skill.order) {
    skillResult = { ...skillResult, ...haulingRecords.finish(skill.order, skillResult) };
    sound.play(skillResult.newBest ? 'record' : 'finished');
    showCenter('result');
    return;
  }
  const { completed, score, delivered, lost, message } = skillResult;
  const saved = !completed || skillRecords.complete(skill.config, score);
  $('skill-result-title').textContent = `${skill.config.title} · ${completed ? '已完成' : '未完成'}`;
  $('skill-result-title').classList.toggle('skill-stamp', completed);
  $('skill-result-reason').textContent = message;
  $('skill-result-delivered').textContent = `${delivered} 件`;
  $('skill-result-lost').textContent = `${lost} 件`;
  $('skill-result-score').textContent = `¥${score}`;
  $('skill-result-save').hidden = saved;
  $('skill-retry').textContent = completed ? '再挑战一次' : '重试';
  $('skill-result').hidden = false;
  $('skill-retry').focus({ preventScroll: true });
}

function leaveSkill() {
  if (!skill || !freeRun || activePointer !== null) return;
  const previous = freeRun;
  restart(previous.seed, previous.options, null, previous.order, previous.liveToken);
  freeRun = null;
  if (previous.selected) {
    selected = previous.selected;
    document.querySelectorAll('.choice').forEach((button) => {
      const matches = button.dataset.shape === selected.shape.id;
      button.classList.toggle('selected', matches);
      button.setAttribute('aria-pressed', String(matches));
    });
  }
  updateUI();
  showCenter('home');
}
for (const button of ['skill-exit', 'skill-quick-retry']) {
  $(button).addEventListener('pointerdown', (event) => event.stopPropagation());
}
$('skill-exit').textContent = '暂停';
$('skill-exit').addEventListener('click', () => station.pause());
$('skill-return').addEventListener('click', () => station.returnFromRun());
$('skill-retry').addEventListener('click', () => { if (skillResult) restart(); });
$('skill-quick-retry').addEventListener('click', () => {
  if (skill?.canRetry && activePointer === null) restart();
});

function resetShareFeedback() {
  $('share-status').hidden = true;
  $('share-status').textContent = '';
  $('share-copy').hidden = true;
  $('share-copy').value = '';
}
async function shareCurrentResult() {
  if (sharing || !resultShare || $('result').hidden) return;
  const currentResult = resultShare;
  sharing = true;
  resetShareFeedback();
  try {
    const outcome = await shareResult(currentResult, $('share-copy'));
    if (currentResult !== resultShare || $('result').hidden) return;
    if (outcome === 'copied' || outcome === 'manual') {
      $('share-status').textContent =
        outcome === 'copied' ? '战绩已复制，可以发给好友。' : '长按下方文案，复制给好友。';
      $('share-status').hidden = false;
      if (outcome === 'copied') $('result-options').focus({ preventScroll: true });
      else $('share-copy').scrollIntoView({ block: 'nearest' });
    }
  } finally {
    sharing = false;
  }
}

function handleEvents() {
  const events = game.drainEvents();
  let newIncome = false;
  for (const event of events) {
    let points = skill?.observe?.(event);
    const latest = game.parcels.at(-1);
    if (!skill && event.type === 'stable' && event.bridge && latest?.shape.id === 'long')
      points = bridgeContactPoints(game, latest);
    if (points?.length) renderer.effect({ type: 'skill-bridge', points });
    const guided = !skill && !game.bundles && onboarding.settle(event, game);
    if (!risk.observe(event, guided)) continue;
    if (event.type !== 'wobble' || risk.notice?.kind === 'wobble') renderer.effect(event);
    if (guided || risk.notice) $('toast').classList.remove('visible');
    if (event.type === 'wobble') sound.play('wobble', event.strength, event.heavy);
    if (event.type === 'shipment') {
      sound.play('rescue');
      sound.play('cash');
      navigator.vibrate?.(12);
      newIncome = true;
    }
    if (event.type === 'impact') {
      sound.play('impact', event.speed, event.heavy);
      if (event.speed > 4) navigator.vibrate?.(event.heavy ? 13 : 7);
    }
    if (event.type === 'drop' || event.type === 'move') {
      incomeAnimation?.cancel();
      sound.play('drop');
    }
    if (event.type === 'stable') {
      if (event.earned > 0) {
        newIncome = true;
        sound.play(event.closeCall || event.landing || event.fit ? 'rescue' : 'stable');
        sound.play('cash');
        if (event.closeCall || event.landing || event.fit) navigator.vibrate?.(7);
      }
      if (!skill && !recordCelebrated && recordProgress(game.score, recordTarget).exceeded) {
        recordCelebrated = true;
        sound.play('record');
      }
      renderChoices();
    }
    if (event.type === 'lost') {
      incomeAnimation?.cancel();
      sound.play('lost');
      selected = null;
      activePointer = null;
      gestureStart = null;
    }
    if (event.type === 'finished') showResult();
  }
  if (
    newIncome &&
    game.phase !== 'finished' &&
    (events.some(e => e.type === 'shipment') || game.score > Number($('score').textContent)) &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    incomeAnimation = document.querySelector('.earnings').animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(1)' }],
      { duration: 300 },
    );
  }
  if (events.length) {
    skill?.autoCheckout();
    updateUI();
  }
}

function visibleRiskNotice(balance = null) {
  const notice = activePointer === null ? risk.notice ?? balance : null;
  const message = notice?.lines.join('。') ?? '';
  if (message !== shownNotice) {
    shownNotice = message;
    $('risk-status').textContent = message;
  }
  return notice;
}

function animate(now) {
  const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.065) : 0;
  lastTime = now;
  if (!suspended) {
    surface.refresh();
    if (!p3.panel.active && station.animated) {
      station.animated.frame(now);
      stationSurface.draw();
    } else if (!p3.panel.active) stationSurface.refresh();
  }
  if (!suspended && !station.active && !station.page.startsWith('transport-') && !p3.panel.active && !dispatch && !skillSelection && !centerPage) {
    onboarding.advance(dt);
    risk.advance(dt);
    if (departure.advance(dt)) revealResult();
    accumulator += dt * 1000;
    while (accumulator >= STEP) {
      game.step(STEP);
      accumulator -= STEP;
    }
    handleEvents();
    if (shownPhase !== game.phase || shownBump !== game.nextBump) {
      shownPhase = game.phase;
      updateUI();
    }
    renderer.render(dt, now / 1000, departure.progress, syncOnboarding(),
      activePointer === null ? risk.notice : null);
    visibleRiskNotice(game.phase === 'ready' ? renderer.balanceNotice : null);
  }
  requestAnimationFrame(animate);
}
function suspendIfNeeded() {
  releaseButtons();
  suspended =
    document.hidden || matchMedia('(orientation:landscape) and (max-height:600px)').matches;
  cancelDrag();
  accumulator = 0;
  lastTime = 0;
  if (suspended) {
    station?.rush?.pause();
    risk.clear();
    renderer.clearWobble();
    visibleRiskNotice();
    incomeAnimation?.cancel();
    sound.pause();
  } else {
    sound.resume();
    if (!skill && !skillSelection && !centerPage) career.flush();
    if (centerPage === 'home') center.render({ page: 'home', invitation }, false);
  }
}
document.addEventListener('visibilitychange', suspendIfNeeded);
window.addEventListener('blur', () => {
  station?.rush?.pause();
  suspended = true;
  risk.clear();
  renderer.clearWobble();
  visibleRiskNotice();
  incomeAnimation?.cancel();
  sound.pause();
  releaseButtons();
  cancelDrag();
  accumulator = 0;
  lastTime = 0;
});
window.addEventListener('focus', suspendIfNeeded);
window.addEventListener('resize', () => {
  suspendIfNeeded();
  layoutChoices();
  if (dispatch && !skillSelection) updateDispatch();
});
renderChoices();
updateAppearance();
updateUI();
suspendIfNeeded();
$('app').classList.remove('loading');
$('app').setAttribute('aria-busy', 'false');
station = createStation({
  Matter: window.Matter,
  services: createLocalStationServices({
    career, records, haulingRecords, skillRecords, p3,
    transportEnabled: transportPreviewEnabled,
    storage: {
      keys: () => Object.keys(localStorage),
      read: (key) => localStorage.getItem(key),
      write: (key, value) => localStorage.setItem(key, value),
    },
  }),
  sound,
  ride: () => ride,
  changed: syncStation,
  async start(config) {
    if (config.kind === 'transport') {
      const { openTransport } = await import('../tools/transport-browser.mjs');
      ride = openTransport(
        p3Art,
        career.snapshot,
        (reselect) => {
          ride = null;
          if (reselect) station.reselect();
          else station.returnFromRun();
        },
        { ...config, phase: station.phase, pause: station.pause },
      );
    } else {
      freeRun = null;
      restart(
        freshSeed(game.seed),
        { vehicle: config.vehicle, bundleRun: config.kind === 'bundle', shop: config.shop },
        config.order ?? (config.kind === 'skill' ? config.choice : null),
        config.kind === 'order' ? config.choice : null,
        config.token ?? null,
      );
    }
  },
  shopOrder: () => game.bundles?.shop,
  retry: (transport) => (transport ? ride.restart() : restart()),
  exit: (transport) => {
    if (transport) ride.exit();
    else {
      cancelDrag();
      releaseButtons();
    }
  },
  share: async (text) => {
    try {
      if (navigator.share) await navigator.share({ text });
      else window.prompt('复制本周战绩', text);
    } catch {}
  },
  shop: (vehicle) => {
    shopVehicle = vehicle;
    surface.open('mon', document.activeElement);
    $('station-screen').inert = true;
  },
});
const stationView = createStationView(station, p3Art, p3.mon);
stationSurface = mountP3Panel(stationView, p3Art, undefined, 'station-screen');
function syncStation() {
  if (!stationSurface) return;
  const active = station.active;
  const screen = $('station-screen');
  const opener = document.activeElement instanceof HTMLButtonElement ? document.activeElement : undefined;
  $('app').dataset.page = station.page;
  screen.inert = p3.panel.active;
  screen.setAttribute('aria-label', station.modal?.title ?? (station.rush ? '小橘快跑，左右滑动吃金鱼、躲红箱，超载时撞飞红箱' : station.stackGame ? '叠箱快运，左右拖动瞄准，同数字相碰就合成' : station.garage ? '海港车库' : station.rescue ? '小橘别翻车，点掉纸箱，让小橘落在绿垫上' : '搬运站'));
  if (station.modal) {
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-modal', 'true');
    const description = station.modal.body ?? station.modal.lines?.join('');
    if (description) screen.setAttribute('aria-description', description);
    else screen.removeAttribute('aria-description');
  } else {
    for (const attribute of ['role', 'aria-modal', 'aria-description']) screen.removeAttribute(attribute);
  }
  ride?.paused(active);
  for (const el of $('app').children) {
    if (!['station-screen', 'p3-screen', 'loading', 'load-error', 'rotate-phone'].includes(el.id))
      el.inert = active || (station.page === 'classic-result' && el.id !== 'result' && !$('result').hidden);
  }
  if (active) {
    cancelDrag();
    releaseButtons();
    if (station.modal?.kind === 'delivery') renderer.render(0, performance.now() / 1000);
    accumulator = 0;
    lastTime = 0;
    if (screen.hidden) stationSurface.open(undefined, opener);
    else stationSurface.draw();
  } else stationSurface.close();
}
$('game-pause').onpointerdown = (e) => e.stopPropagation();
$('restock').onpointerdown = (e) => e.stopPropagation();
$('restock').onclick = () => {
  if (activePointer !== null) return;
  if (canCloseShop(game)) return requestDeparture();
  station.chooseRestock(game, () => {
    selected = null;
    updateUI();
  });
};
$('game-pause').onclick = () => station.pause();
document.addEventListener('keydown', (e) => {
  if (
    e.key === 'Escape' &&
    !e.defaultPrevented &&
    !p3.panel.active &&
    !ride &&
    station.page === 'classic-game'
  )
    station.pause();
});
if (invitation) station.invitation(invitation);
else if (location.hash === '#hook' || $('app').dataset.start === 'hook') station.openHook();
else if (location.hash === '#stack' || $('app').dataset.start === 'stack') station.openStack();
else if (location.hash === '#garage' || $('app').dataset.start === 'garage') station.openGarage();
else if (location.hash === '#rescue' || $('app').dataset.start === 'rescue') station.openRescue();
else if (!location.hash || location.hash === '#rush') station.openRush();
syncStation();
requestAnimationFrame(animate);
