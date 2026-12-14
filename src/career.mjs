import { VEHICLES, runSetup } from './routes.mjs';

export const CAREER_KEY = 'one-more-career-v1';
const validAmount = (n) => Number.isSafeInteger(n) && n >= 0;
const clampSum = (a, b) => Math.min(Number.MAX_SAFE_INTEGER, a + b);
let sequence = 0;
export const newRunId = () =>
  `${Date.now().toString(36)}-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export function canUseVehicle(career, id) {
  const vehicle = VEHICLES.find((v) => v.id === id);
  return (
    !!vehicle &&
    (career.total >= (vehicle.unlockAt || 0) ||
      (career.rescueStars ?? 0) >= (vehicle.rescueGoal ?? Infinity))
  );
}
export function availableSetup(career, options = {}) {
  const { scene, vehicle } = runSetup(options);
  return { scene: scene.id, vehicle: canUseVehicle(career, vehicle.id) ? vehicle.id : 'trolley' };
}
export function careerGoal(career) {
  const vehicle = VEHICLES.find((v) => !canUseVehicle(career, v.id));
  return vehicle
    ? {
        vehicle,
        remaining: vehicle.unlockAt - career.total,
        ratio: career.total / vehicle.unlockAt,
      }
    : { vehicle: null, remaining: 0, ratio: 1 };
}
export function normalizeCareer(raw, rescueStars = 0) {
  const data = raw && typeof raw === 'object' && raw.version === 1 ? raw : {};
  const state = {
    version: 1,
    total: validAmount(data.total) ? data.total : 0,
    runs: validAmount(data.runs) ? data.runs : 0,
    paid: Array.isArray(data.paid)
      ? [...new Set(data.paid.filter((id) => typeof id === 'string' && id.length <= 96))].slice(-64)
      : [],
    preferred: { scene: 'warehouse', vehicle: 'trolley' },
  };
  if (rescueStars) state.rescueStars = rescueStars;
  state.preferred = availableSetup(state, data.preferred || {});
  return state;
}
function applyPending(base, pending, preferred) {
  const next = { ...base, paid: [...base.paid], preferred: { ...base.preferred } };
  for (const [id, amount] of pending)
    if (!next.paid.includes(id)) {
      next.total = clampSum(next.total, amount);
      next.runs = clampSum(next.runs, 1);
      next.paid.push(id);
    }
  next.paid = next.paid.slice(-64);
  if (preferred) next.preferred = availableSetup(next, preferred);
  return next;
}

// The whole progression record is one write. Retrying failed writes replays only unpaid runs.
export function createCareer(storage, rescue) {
  // Read the validated puzzle book before validating the preferred vehicle.
  // A rescue unlock must never create freight income or a second star ledger.
  const read = () => normalizeCareer(storage.read(), rescue?.total);
  let base = normalizeCareer(),
    saved = true,
    preferred = null;
  const pending = new Map();
  try {
    base = read();
  } catch {
    saved = false;
  }
  const snapshot = () =>
    applyPending(rescue ? { ...base, rescueStars: rescue.total } : base, pending, preferred);
  const flush = () => {
    try {
      const latest = read();
      if (latest.runs >= base.runs && latest.total >= base.total) base = latest;
      const next = snapshot();
      const { rescueStars, ...record } = next;
      storage.write(record);
      base = next;
      pending.clear();
      preferred = null;
      saved = true;
    } catch {
      saved = false;
    }
    return saved;
  };
  return {
    rescue,
    get snapshot() {
      return snapshot();
    },
    get saved() {
      return saved;
    },
    flush,
    credit(id, amount) {
      const before = snapshot();
      if (typeof id !== 'string' || !id || id.length > 96 || !validAmount(amount))
        return { added: 0, before, after: before, newVehicle: null, newVehicles: [], saved };
      if (!before.paid.includes(id)) pending.set(id, amount);
      flush();
      const after = snapshot();
      const newVehicles = VEHICLES.filter(
        (v) => !canUseVehicle(before, v.id) && canUseVehicle(after, v.id),
      );
      const newVehicle = newVehicles.at(-1) || null;
      return { added: after.total - before.total, before, after, newVehicle, newVehicles, saved };
    },
    prefer(options) {
      preferred = availableSetup(snapshot(), options);
      flush();
    },
  };
}
