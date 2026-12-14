export const WAREHOUSE = { id: 'warehouse', name: '仓库接单', background: 'yard' };
export const VEHICLES = [
  {
    id: 'trolley',
    name: '经典推车',
    subtitle: '偏哪边就往哪边滚，先配平',
    deckWidth: 156,
    cargoBed: { type: 'rocker' },
    tier: 1,
    stageLabel: '基础箱形',
  },
  {
    id: 'flatbed',
    name: '宽板车',
    subtitle: '整块平板，左右都能放箱子',
    deckWidth: 212,
    cargoBed: { type: 'platform' },
    // The separate freight contracts and driving tests use removable supports.
    deliveryBed: { type: 'recess', opening: 82, height: 42 },
    tier: 1,
    stageLabel: '基础箱形',
  },
  {
    id: 'tricycle',
    name: '小三轮',
    subtitle: '深货斗，挡得住会滚的货',
    deckWidth: 236,
    railHeight: 16,
    railWidth: 8,
    cargoBed: { type: 'bin', width: 13, heights: [47, 33] },
    viewReach: 220,
    unlockAt: 300,
    rescueGoal: 6,
    tier: 2,
    stageLabel: '体积变化',
  },
  {
    // Keep the legacy ID so earned unlocks, vehicle choice and records survive.
    id: 'shortbed',
    name: '长货台搬运车',
    subtitle: '挡板能滑动，留空间也能挡货',
    deckWidth: 280,
    cargoBed: { type: 'divider', width: 12, height: 43, start: 226, min: 84, max: 276 },
    unlockAt: 1200,
    rescueGoal: 24,
    tier: 3,
    stageLabel: '重量重心',
  },
];
export function runSetup(options = {}) {
  return {
    scene: WAREHOUSE,
    vehicle: VEHICLES.find((v) => v.id === options.vehicle) || VEHICLES[0],
  };
}
export const setupOptions = (game) => ({
  scene: game.scene.id, vehicle: game.vehicle.id, ...(game.bundles ? { bundleRun: true } : {}),
  ...(game.bundles?.shop ? { shop: game.bundles.shop.id } : {}),
  ...(game.bundles?.firstStop ? { firstStop: game.bundles.firstStop } : {}),
});
export function recordKey(options) {
  const { scene, vehicle } = runSetup(options);
  return scene.id === 'warehouse' && vehicle.id === 'trolley'
    ? 'one-more-best'
    : `one-more-best-${scene.id}-${vehicle.id}`;
}

// Retired scenes keep their historical records. Never sum scores or overwrite their keys.
export function readVehicleRecord(read, options) {
  const { vehicle } = runSetup(options);
  let best = 0;
  for (const key of [recordKey(options), `one-more-best-market-${vehicle.id}`]) {
    try {
      const value = Number(read(key));
      if (Number.isSafeInteger(value) && value > best) best = value;
    } catch {}
  }
  return best;
}
