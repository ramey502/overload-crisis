import { createBundleStars } from './bundle-stars.mjs';
import { VEHICLES } from './routes.mjs';
import { canUseVehicle } from './career.mjs';
import { skillCards } from './skill-challenges.mjs';
import { currentFriendSeed, dailyOrder, friendOrder, ROUNDS } from './hauling-challenges.mjs';
import { transportOrders } from './transport-orders.mjs';

// Both clients supply their existing local repositories. Screens read synchronous snapshots.
export function createLocalStationServices({
  career,
  records,
  haulingRecords,
  skillRecords,
  p3,
  transportEnabled,
  storage,
}) {
  return {
    storage,
    profile: career,
    records: {
      classic: records,
      bundleStars: createBundleStars(storage),
      hauling: haulingRecords,
      skills: skillRecords,
      trips: () => transportRecords(storage),
    },
    config: {
      vehicles: VEHICLES,
      rounds: ROUNDS,
      canUseVehicle,
      skillCards,
      dailyOrder,
      friendOrder,
      currentFriendSeed,
      transportOrders,
      transportEnabled,
      cosmeticsEnabled: p3.flags.cosmeticsEnabled,
    },
    activities: p3.live,
    inventory: p3.mon,
  };
}

function transportRecords(storage) {
  const rows = [];
  let keys;
  try {
    keys = storage.keys();
  } catch {
    return rows;
  }
  if (!Array.isArray(keys)) return rows;
  for (const key of keys) {
    if (typeof key !== 'string') continue;
    const [prefix, rule, mode, vehicle, seed, supply, model, profile, route, outcome, ...extra] =
      key.split('/');
    const car = VEHICLES.find((v) => v.id === vehicle);
    if (
      prefix !== 'one-more-transport-preview-v1' ||
      mode !== 'C' ||
      !car ||
      !/^\d+$/.test(seed) ||
      !route ||
      extra.length ||
      (outcome && outcome !== 'retained')
    )
      continue;
    try {
      const raw = storage.read(key);
      const record = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const amount = outcome ? record?.last : record?.amount;
      if (!Number.isSafeInteger(amount) || amount < 0) continue;
      rows.push({
        vehicle,
        seed,
        rule,
        supply,
        model,
        profile,
        route,
        amount,
        retained: !!outcome,
      });
    } catch {
      /* A damaged record does not hide the rest of the shelf. */
    }
  }
  return rows;
}
