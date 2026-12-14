// Separate from freight records so changing the main mode never resets old stars.
const goals = [
  { label: '一车送达三单', achieved: (b) => b.count >= 3 },
  { label: '连续两手发货', achieved: (b) => b.bestChain >= 2 },
  { label: '不用补单，四单全清', achieved: (b) => b.count === 4 && !b.restocked },
];

export function createBundleStars(storage) {
  const session = new Map();
  const key = (vehicle, shop) =>
    'one-more-bundle-stars-v1-' + vehicle + (shop ? '-' + shop.id : '');
  function read(vehicle, shop) {
    const id = key(vehicle, shop);
    let flags = session.get(id) ?? 0;
    try {
      const stored = Number(storage.read(id));
      if (Number.isInteger(stored) && stored >= 0 && stored < 8) flags |= stored;
    } catch {}
    return flags;
  }
  function summary(flags, shop) {
    const labels = shop?.goals ?? goals.map((g) => g.label);
    const missing = labels.filter((_, i) => !(flags & (1 << i)));
    const count = goals.length - missing.length;
    return { count, next: missing[0] ?? '三星达成' };
  }
  function finish(game) {
    if (!game.bundles || game.phase !== 'finished') return null;
    const vehicle = game.vehicle.id;
    const { shop, sent, shipments } = game.bundles;
    const id = key(vehicle, shop);
    const previous = read(vehicle, shop);
    const earned = shop
      ? [sent >= shop.target, shipments.some((s) => s.units > shop.minimum), sent === 12]
      : goals.map((g) => g.achieved(game.bundles));
    let flags = previous;
    earned.forEach((achieved, index) => {
      if (achieved) flags |= 1 << index;
    });
    let saved = true;
    if (flags || previous) {
      session.set(id, flags);
      try {
        storage.write(id, String(flags));
      } catch {
        saved = false;
      }
    }
    return {
      ...summary(flags, shop),
      gained: summary(flags).count - summary(previous).count,
      saved,
    };
  }
  return { get: (vehicle, shop) => summary(read(vehicle, shop), shop), finish };
}
