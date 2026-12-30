import { passage } from './route.mjs';

// Only a completed delivery brings something home. These bits never enter
// the voyage, its random stream, the score, or a friend's rescue snapshot.
const hammock = 1, lamp = 2, driftwood = 4, flag = 8;
const finds = { sunset: hammock, moon: lamp, rain: driftwood };

export function savedKeepsakes(stored, island, bestClears) {
  const bits = stored?.keepsakes;
  const items = island && Number.isInteger(bits) && bits >= 0 && bits < 16 ? bits & 7 : 0;
  // The existing personal record is authoritative, including on old saves.
  return items | (bestClears > 0 ? flag : 0);
}

export function rememberDelivery(log, event) {
  const area = passage(event.at).area.id;
  log.keepsakes |= (finds[area] || 0) | (event.clear ? flag : 0);
}

export function homeScene(log, sailedWith = log.keepsakes, now = Date.now()) {
  const bits = log.keepsakes;
  const hour = Math.floor(now / 3600000 + 8) % 24;
  return {
    hammock: !!(bits & hammock), lamp: !!(bits & lamp),
    driftwood: !!(bits & driftwood), flag: !!(bits & flag),
    night: hour >= 18 || hour < 6,
    // A return visit can reveal a new routine. Reopening the same save
    // repeatedly doesn't reshuffle the beach or use a gameplay seed.
    routine: (log.day + Math.floor(log.island / 4)) % 3,
    fresh: bits & ~sailedWith,
  };
}

export function souvenirLine(fresh) {
  if (fresh & driftwood) return '风暴海的漂流木上岸啦！';
  if (fresh & lamp) return '月光湾的星星灯亮啦！';
  if (fresh & hammock) return '落日海的帆布变成吊床啦！';
}
