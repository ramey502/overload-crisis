import {
  freightRole,
  freightTier,
  openingPair,
  parcelParts,
  parcelBounds,
  createParcelBody,
  landingGeometry,
  parcelPose,
  parcelDimensions,
  parcelFreight,
  canStand,
  isUpright,
} from './shapes.mjs';
import { createTensionFeedback, bridgePlacement } from './feedback.mjs';
import { runSetup } from './routes.mjs';
import { expandedSupply, freight, geometryPair, packingFreight, packingPair } from './loading-freight.mjs';
import { floorLockTarget, shapeFit } from './shape-fits.mjs';
import { createSack } from './soft-freight.mjs';
import {createCargoBed} from './cargo-bed.mjs';
import { DELIVERY_ROUTES, roadMotion } from './delivery-routes.mjs';
import { loadMoment } from './load-balance.mjs';
import { sellToShop } from './shops.mjs';
import { createBundles, restockChoices } from './bundles.mjs';
export { SHAPES, parcelPose } from './shapes.mjs';
export const WIDTH = 360;
export const HEIGHT = 492;
export const DECK_Y = 414;

function loadOffset(cargo) {
  let mass = 0;
  let moment = 0;
  for (const parcel of cargo) {
    for (const body of parcel.soft?.nodes ?? [parcel.body]) {
      mass += body.mass;
      moment += (body.position.x - WIDTH / 2) * body.mass;
    }
  }
  return mass ? moment / mass : 0;
}

function occupiedSpan(part, top, bottom) {
  if (part.bounds.max.y <= top || part.bounds.min.y >= bottom) return null;
  let left = Infinity, right = -Infinity;
  const add = (x) => { left = Math.min(left, x); right = Math.max(right, x); };
  const vertices = part.vertices;
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i], b = vertices[(i + 1) % vertices.length];
    if (a.y >= top && a.y <= bottom) add(a.x);
    for (const y of [top, bottom]) {
      if ((a.y < y && b.y > y) || (b.y < y && a.y > y))
        add(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y));
    }
  }
  return Number.isFinite(left) ? { left, right } : null;
}

export function createGame(Matter, seed = Date.now(), options = {}) {
  const { scene, vehicle } = runSetup(options);
  const feedback = createTensionFeedback();
  const { Engine, Bodies, Composite, Events, Query, Sleeping } = Matter;
  const runSeed = seed >>> 0;
  const landingOrders = options.landingOrders === true;
  const geometryFreight = options.geometryFreight === true;
  const deliveryRun = options.deliveryRun === true;
  const cargoBed = deliveryRun ? vehicle.deliveryBed ?? vehicle.cargoBed : null;
  const bundles = options.bundleRun ? createBundles(options.shop, options.firstStop) : null;
  let lastPlacement = null;
  let movingCargo = false;
  let bank = 0, nextBankSample = 0, bankTarget = 0;
  let roadDirection = runSeed & 1 ? 1 : -1;
  const firstLandingSide = runSeed & 1 ? 1 : -1;
  let landingStreak = 0;
  let randomState = runSeed;
  const random = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  const engine = Engine.create({
    enableSleeping: true,
    positionIterations: 10,
    velocityIterations: 8,
  });
  engine.gravity.scale = 0.0015;
  const { deck, supports, divider } = createCargoBed(Bodies,vehicle,cargoBed,DECK_Y);
  Composite.add(engine.world,supports);
  const tier = freightTier(vehicle.tier);
  const opening = openingPair(runSeed, tier.level);
  const pairs = [options.orderOffers?.[0] ?? (deliveryRun ? packingPair(0, runSeed, opening, vehicle)
    : geometryFreight ? geometryPair(0, opening) : opening)];
  const shuffle = (items) => {
    const list = [...items];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const saferBag = shuffle(tier.safer.filter((shape) => !(geometryFreight ? opening : pairs[0]).includes(shape)));
  const specialBag = shuffle(tier.special);
  const draw = (bag, source, exclude, contrast = false) => {
    const eligible = (shape) =>
      shape !== exclude && (!contrast || freightRole(shape) !== freightRole(exclude));
    if (!bag.some(eligible)) bag.push(...shuffle(source.filter(eligible)));
    return bag.splice(bag.findIndex(eligible), 1)[0];
  };
  const expandedBag = [];
  const supply = options.expandedFreight && expandedSupply(
    vehicle,
    runSeed,
    shuffle,
    (source, special) => draw(expandedBag, source, special, true),
    random,
    options.supplyVersion,
  );
  function standardPair(round, allowSpecial = true) {
    const special =
      allowSpecial && tier.special.length > 0 && round >= 2 && (round - 2 + (runSeed % 5)) % 5 < 3;
    const contrast = round >= 2 && round % 4 !== 1;
    const a = draw(saferBag, tier.safer);
    const b = special
      ? draw(specialBag, tier.special, a, contrast)
      : draw(saferBag, tier.safer, a, contrast);
    return random() < 0.5 ? [a, b] : [b, a];
  }
  // Generate a given round only once, including when a preview has already read it.
  const offersAt = (round) => {
    if (round >= options.roundLimit) return [];
    if (options.skillOffers) return options.skillOffers[round % options.skillOffers.length];
    while (pairs.length <= round) {
      const current = pairs.length;
      const regular = options.orderOffers?.[current] ??
        (supply ? supply.pair(current, () => standardPair(current, current < 2)) : standardPair(current));
      pairs.push(deliveryRun && !bundles ? packingPair(current, runSeed, regular, vehicle) : geometryFreight ? geometryPair(current, regular) : regular);
    }
    return pairs[round];
  };
  function releaseShipment(game, { group, ...receipt }) {
    const items = group.map(p => ({ shape: p.shape, ...parcelPose(p) }));
    for (const p of group) {
      p.shipped = true;
      p.secured = true;
      Composite.remove(engine.world, p.soft ? [...p.soft.nodes, ...p.soft.constraints] : p.body);
    }
    for (const p of game.cargo)
      for (const piece of p.soft?.nodes ?? [p.body]) Sleeping.set(piece, false);
    game.events.push({ type: 'shipment', items, ...receipt });
    lastPlacement = null;
    movingCargo = false;
  }
  function place(game, shape, x, y, angle, previous = null) {
    if (!shape || ![x, y, angle].every(Number.isFinite)) return false;
    const position = game.placement(shape, x, y, angle, previous);
    const soft = shape.soft ? createSack(Matter, shape, position.x, position.y, angle) : null;
    const body = soft?.nodes[5] ?? createParcelBody(Matter, shape, position.x, position.y, angle);
    const parts = parcelParts({ body, soft });
    const others = game.cargo.filter(p => p !== previous);
    const obstacles = [...supports, ...others.flatMap(p => p.soft?.nodes ?? [p.body])];
    if (parts.some(part => Query.collides(part, obstacles).length)) return false;
    const parcel = previous ?? {
      shape, lost: false, secured: false, id: game.placed + 1, landingOrder: game.landingOrder,
    };
    if (previous) {
      Composite.remove(engine.world, previous.soft ? [...previous.soft.nodes, ...previous.soft.constraints] : previous.body);
      for (const p of others)
        for (const piece of p.soft?.nodes ?? [p.body]) Sleeping.set(piece, false);
      game.movedCargo = true;
    } else {
      game.parcels.push(parcel);
      game.placed++;
    }
    Object.assign(parcel, { body, soft, hitAt: -100 });
    body.plugin.parcel = parcel;
    for (const part of parts) part.plugin.parcel = parcel;
    Composite.add(engine.world, soft ? [...soft.nodes, ...soft.constraints] : body);
    lastPlacement = parcel;
    movingCargo = !!previous;
    game.phase = 'settling';
    game.phaseTime = 0;
    game.calmTime = 0;
    game.events.push({ type: previous ? 'move' : 'drop', parcel });
    if (bundles && !bundles.shop && !previous) {
      const shipment = bundles.dispatch(game, parcel);
      if (shipment) releaseShipment(game, shipment);
    }
    feedback.begin(game);
    return true;
  }
  const game = {
    seed: runSeed,
    scene,
    vehicle,
    tier: tier.level,
    pool: geometryFreight
      ? [...(supply?.pool ?? tier.pool), ...['wedge', 'hex', 'hammer', 'spool'].map(freight)]
      : deliveryRun ? [...new Set([...(supply?.pool ?? tier.pool), ...packingFreight])] : supply?.pool ?? tier.pool,
    geometryFreight,
    deliveryRun,
    bundles,
    cargoBed,
    divider,
    movedDivider: false,
    movedCargo: false,
    engine,
    deck,
    supports,
    pairs,
    parcels: [],
    phase: 'ready',
    placed: 0,
    lost: 0,
    elapsed: 0,
    calmTime: 0,
    phaseTime: 0,
    finishReason: null,
    driving: false,
    route: null,
    brakedBump: -1,
    roadStartLoss: 0,
    events: [],
    get offers() {
      return offersAt(this.placed);
    },
    get nextOffers() {
      return offersAt(this.placed + 1);
    },
    get cargo() {
      return this.parcels.filter((p) => !p.lost && !p.shipped);
    },
    get delivered() {
      return this.cargo.filter((p) => p.secured).length + (bundles?.sent ?? 0);
    },
    get roadProgress() {
      return this.driving && this.phaseTime < this.route.duration ? this.phaseTime / this.route.duration : null;
    },
    get nextBump() {
      if (!this.driving || this.phase !== 'closing') return -1;
      return this.route.bumps?.findIndex(({ hit }) => hit > this.phaseTime) ?? -1;
    },
    get canBrake() {
      return this.brakedBump < 0 && this.nextBump >= 0;
    },
    get nextBumpSide() {
      return (this.nextBump === 0 ? roadDirection : -roadDirection) > 0 ? '右' : '左';
    },
    get roadTilt() {
      return engine.gravity.x * 0.13;
    },
    get deckSlope() {
      return bank;
    },
    get roadLost() {
      return this.driving ? this.lost - this.roadStartLoss : 0;
    },
    get roadWarning() {
      if (DECK_Y - this.top >= 130) return '这车货叠得高，晃起来容易翻';
      const offset = loadOffset(this.cargo);
      if (Math.abs(offset) > this.vehicle.deckWidth * 0.1)
        return `货物偏${offset < 0 ? '左' : '右'}，颠簸容易掉货`;
      return '';
    },
    get freightScore() {
      return this.cargo.filter((p) => p.secured)
        .reduce((sum, p) => sum + parcelFreight(p), 0);
    },
    get roadBonus() {
      return this.phase === 'finished' && this.driving
        ? Math.floor(this.freightScore * (this.brakedBump < 0 ? this.route.premium : this.route.brakePremium)) : 0;
    },
    get score() {
      return this.freightScore + this.roadBonus + (bundles?.banked ?? 0);
    },
    get landingBonus() {
      return this.cargo.reduce((sum, p) => sum + (p.landingBonus ?? 0), 0);
    },
    get fitBonus() {
      return this.cargo.reduce((sum, p) => sum + (p.fitBonus ?? 0), 0);
    },
    get nextLandingSide() {
      if (!landingOrders || this.phase !== 'ready' || !this.placed || this.placed % 3 !== 0) return null;
      return firstLandingSide;
    },
    get landingOrder() {
      // Two alternating targets follow each free placement.
      const slot = this.placed % 3;
      if (!landingOrders || this.phase !== 'ready' || slot === 0 || (geometryFreight && this.placed < 3)) return null;
      const side = slot === 1 ? firstLandingSide : -firstLandingSide;
      const tier = Math.min(landingStreak, 3);
      const distance = Math.min(35, vehicle.deckWidth * 0.17) + tier * 3;
      const x = 180 + side * distance;
      const halfWidth = Math.min(24, vehicle.deckWidth * 0.105);
      const upright = slot === 2 && this.offers.some(canStand);
      return {
        side,
        left: x - halfWidth,
        right: x + halfWidth,
        prize: 12 + tier * 8 + (upright ? 8 : 0),
        streak: landingStreak,
        upright,
        nextUpright: slot === 1 && this.nextOffers.some(canStand),
      };
    },
    get top() {
      return Math.min(DECK_Y, ...this.cargo.map((p) => parcelBounds(p).min.y));
    },
    placement(shape, x, desiredY, angle, previous = null) {
      const { width, height } = parcelDimensions(shape, angle);
      x = Math.max(width / 2 + 6, Math.min(WIDTH - width / 2 - 6, x));
      const lockX = floorLockTarget(this, shape, angle);
      const lockAligned = lockX !== null && Math.abs(x - lockX) <= 9;
      if (lockAligned) x = lockX;
      // Only prevent dragging a new box through existing cargo. Height and overhang
      // are unrestricted: the physical support, rather than a guide, decides the outcome.
      const { landing, edge, bottom } = landingGeometry(shape, x, angle, [
        ...supports,
        ...this.cargo.filter(p => p !== previous).flatMap(parcelParts),
      ]);
      const supported = Number.isFinite(landing);
      const landingY = supported ? landing : DECK_Y - bottom;
      // Keep a small gap for the solver and the soft sack's rounded contact points.
      const clearance = deliveryRun ? 3 : 12;
      const lowestY = landingY - clearance;
      return {
        x,
        y: Math.min(desiredY, lowestY),
        width,
        height,
        landingY,
        surface: edge?.y ?? DECK_Y,
        guide: edge && { x: edge.x, y: edge.y - clearance },
        supported,
        lockAligned,
      };
    },
    drop(id, x, y, angle = 0) {
      if (this.phase !== 'ready') return false;
      const shape = this.offers.find((s) => s.id === id);
      return place(this, shape, x, y, angle);
    },
    sell() {
      const shipment = sellToShop(this);
      if (!shipment) return false;
      releaseShipment(this, shipment);
      this.phase = 'settling';
      this.phaseTime = this.calmTime = 0;
      feedback.begin(this);
      return true;
    },
    restock(shape) {
      if (!restockChoices(this).includes(shape)) return false;
      // This replaces one turn, never the following pair or a previous receipt.
      if (!place(this, shape, 180, 0, 0)) return false;
      bundles.restocked = true;
      return true;
    },
    cargoAt(point) {
      if (!deliveryRun || this.phase !== 'ready') return null;
      const bodies = this.cargo.flatMap(p => p.soft?.nodes ?? [p.body]);
      return Query.point(bodies, point).at(-1)?.plugin.parcel ?? null;
    },
    dividerAt({ x, y }) {
      return divider && this.phase === 'ready' && Math.abs(x - divider.position.x) <= 15 &&
        y >= divider.bounds.min.y - 9 && y <= DECK_Y;
    },
    dividerLimit(target) {
      if (!divider || !Number.isFinite(target)) return null;
      const current = divider.position.x;
      const margin = cargoBed.width / 2 + 1;
      let left = cargoBed.min, right = cargoBed.max;
      for (const p of this.cargo) {
        for (const part of parcelParts(p)) {
          const occupied = occupiedSpan(part, divider.bounds.min.y + 1, DECK_Y);
          if (!occupied) continue;
          if (occupied.right <= current) left = Math.max(left, occupied.right + margin);
          else if (occupied.left >= current) right = Math.min(right, occupied.left - margin);
          else return current;
        }
      }
      return Math.max(Math.min(left, current), Math.min(Math.max(right, current), target));
    },
    shiftDivider(target) {
      if (!divider || this.phase !== 'ready') return false;
      const x = this.dividerLimit(target);
      if (x == null || Math.abs(x - divider.position.x) < 1) return false;
      Matter.Body.setPosition(divider, { x, y: divider.position.y });
      this.movedDivider = true;
      if (!this.cargo.length) return true;
      for (const parcel of this.cargo)
        for (const body of parcel.soft?.nodes ?? [parcel.body]) Sleeping.set(body, false);
      this.phase = 'settling';
      this.phaseTime = 0;
      this.calmTime = 0;
      this.events.push({ type: 'move' });
      feedback.begin(this);
      return true;
    },
    moveCargo(parcel, x, y, angle) {
      if (!deliveryRun || this.phase !== 'ready' || !this.cargo.includes(parcel)) return false;
      return place(this, parcel.shape, x, y, angle, parcel);
    },
    checkout(route = 'smooth') {
      if (this.phase !== 'ready' || this.placed === 0) return false;
      if (deliveryRun && !Object.hasOwn(DELIVERY_ROUTES, route)) return false;
      this.phase = 'closing';
      this.finishReason = 'checkout';
      this.driving = deliveryRun && this.cargo.length > 0;
      this.route = this.driving ? DELIVERY_ROUTES[route] : null;
      this.roadStartLoss = this.lost;
      if (this.driving) {
        const cargo = this.cargo;
        const offset = loadOffset(cargo);
        if (!this.route.bumps && Math.abs(offset) > 8) roadDirection = Math.sign(offset);
        for (const parcel of cargo)
          for (const body of parcel.soft?.nodes ?? [parcel.body]) Sleeping.set(body, false);
      }
      this.phaseTime = 0;
      this.calmTime = 0;
      return true;
    },
    brake() {
      if (!this.canBrake) return false;
      this.brakedBump = this.nextBump;
      return true;
    },
    lose(parcel) {
      if (parcel.lost || parcel.shipped) return;
      parcel.lost = true;
      this.lost++;
      Composite.remove(engine.world, parcel.soft ? [...parcel.soft.nodes, ...parcel.soft.constraints] : parcel.body);
      this.events.push({ type: 'lost', parcel });
    },
    step(dt = 1000 / 60) {
      // Stable loads wait for the next decision. A long look at the forecast
      // must have exactly the same outcome as an immediate tap.
      if (this.phase === 'finished' || (bundles && this.phase === 'ready')) return;
      const seconds = dt / 1000;
      this.elapsed += seconds;
      this.phaseTime += seconds;
      const road = this.roadProgress;
      const gravity = engine.gravity;
      if (cargoBed?.type === 'rocker') {
        if (this.elapsed >= nextBankSample) {
          const moment = loadMoment(this, Query);
          bankTarget = Math.sign(moment) * Math.min(0.32, Math.max(0, Math.abs(moment) - 0.13) * 0.49);
          nextBankSample = this.elapsed + 0.04;
        }
        bank += (bankTarget - bank) * Math.min(1, seconds * 7);
      }
      if (road === null) {
        gravity.x = bank;
        gravity.y = 1;
      } else {
        const motion = roadMotion(this.route, this.phaseTime, roadDirection, this.brakedBump);
        gravity.x = motion.x + bank;
        gravity.y = motion.y;
      }
      // Preserve the contact-accuracy fix for stable high stacks.
      Engine.update(engine, dt / 2);
      Engine.update(engine, dt / 2);
      for (const p of this.cargo) {
        const { x, y } = p.soft ? parcelPose(p) : p.body.position;
        if ((p.soft ? parcelBounds(p).min.y : y) > HEIGHT + 48 || x < -200 || x > WIDTH + 200)
          this.lose(p);
      }
      if (this.lost >= 3 && this.phase !== 'closing') {
        this.phase = 'closing';
        this.phaseTime = 0;
        this.calmTime = 0;
      }
      if (this.lost >= 3) this.finishReason = 'loss';
      const wobble = feedback.sample(this);
      if (wobble) this.events.push(wobble);
      const calm = road === null && this.cargo.every((p) => p.soft
        ? p.soft.nodes.every(node => node.isSleeping || node.speed < 0.28)
        : p.body.isSleeping || (p.body.speed < 0.22 && p.body.angularSpeed < 0.006));
      this.calmTime = calm ? this.calmTime + seconds : 0;
      if (
        ['settling', 'closing'].includes(this.phase) &&
        this.calmTime > (landingOrders || deliveryRun ? 0.32 : 0.55) &&
        this.phaseTime > (landingOrders || deliveryRun ? 0.5 : 0.7)
      ) {
        const latest = lastPlacement;
        const oldFit = latest?.fitBonus ?? 0;
        const fit = latest && (!latest.secured || movingCargo) ? shapeFit(this, latest) : null;
        if (fit || movingCargo) latest.fitBonus = fit?.prize ?? 0;
        const extra = movingCargo ? Math.max(0, (fit?.prize ?? 0) - oldFit) : 0;
        let landing = null;
        let missedLanding = null;
        if (latest?.landingOrder && !latest.secured) {
          const { left, right, prize, upright } = latest.landingOrder;
          const { x, y, angle } = parcelPose(latest);
          const inZone = x >= left && x <= right;
          const hit = !latest.lost && inZone && (!upright || isUpright(parcelDimensions(latest.shape, angle)));
          if (!hit && !latest.lost && (inZone || landingStreak > 0))
            missedLanding = inZone ? 'orientation' : 'zone';
          landingStreak = hit ? landingStreak + 1 : 0;
          if (hit) {
            latest.landingBonus = prize;
            landing = { x, y, prize, streak: landingStreak, upright };
          }
        }
        const earned = this.cargo
          .filter((p) => !p.secured)
          .reduce((sum, p) => sum + parcelFreight(p), extra);
        const closeCall = feedback.settled(this);
        const bridge = this.cargo.some((p) => !p.secured && bridgePlacement(this, p));
        for (const p of this.cargo) p.secured = true;
        if (this.phase === 'closing') {
          this.phase = 'finished';
          this.events.push({ type: 'finished' });
        } else {
          this.phase = 'ready';
          this.phaseTime = 0;
          this.events.push({ type: 'stable', count: this.cargo.length, earned, closeCall, bridge, landing, missedLanding, repositioned: movingCargo,
            fit: fit && (!movingCargo || extra > 0) ? { ...fit, ...parcelPose(latest) } : null });
        }
        lastPlacement = null;
        movingCargo = false;
      }
    },
    drainEvents() {
      return this.events.splice(0);
    },
    destroy() {
      Events.off(engine);
      Composite.clear(engine.world, false);
      Engine.clear(engine);
    },
  };
  Events.on(engine, 'collisionStart', (event) => {
    for (const pair of event.pairs) {
      const a = pair.bodyA.parent || pair.bodyA,
        b = pair.bodyB.parent || pair.bodyB;
      const speed = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
      if (speed < 0.8) continue;
      const parcel = a.plugin.parcel || b.plugin.parcel;
      if (!parcel) continue;
      parcel.hitAt = game.elapsed;
      game.events.push({
        type: 'impact',
        x: parcelPose(parcel).x,
        y: parcelBounds(parcel).max.y,
        speed: Math.min(speed, 13),
        heavy: parcel.shape.mass >= 8,
      });
    }
  });
  return game;
}
