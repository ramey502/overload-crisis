// The crossing times are measured on the boat's simulation clock. Waiting on
// the title, pausing and watching the boat sink never advance the journey.
export const seas = [
  { id: 'harbor', name: '晴空港', at: 0, title: '见习水手' },
  { id: 'blue', name: '海豚湾', at: 7, title: '海豚领航员' },
  { id: 'sunset', name: '落日海', at: 15, title: '落日船长' },
  { id: 'moon', name: '月光湾', at: 24, title: '月光船长' },
  { id: 'rain', name: '风暴海', at: 34, title: '风暴船长' },
  { id: 'dawn', name: '晨曦海', at: 44, title: '传奇船长' },
];
const cycle = 48;
const blend = 2.5;
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

// The view cycles, but the title remembers the farthest point this voyage.
export function farthestSea(seconds) {
  let i = 0;
  while (i + 1 < seas.length && seconds >= seas[i + 1].at) i++;
  return seas[i];
}
export const captainTitle = seconds => farthestSea(seconds).title;

export function passage(seconds) {
  const t = seconds % cycle;
  let i = 0;
  while (i + 1 < seas.length && t >= seas[i + 1].at) i++;
  const area = i === 0 && seconds >= cycle ? seas[seas.length - 1] : seas[i];
  const next = seas[i + 1] || seas[1];
  const elapsed = t - area.at + (t < area.at ? cycle : 0);
  const until = next.at - t + (next.at < t ? cycle : 0);
  let from = area, to = area, mix = 0;
  if (until < blend) {
    to = next;
    mix = ease((blend - until) / (2 * blend));
  } else if (elapsed < blend && i) {
    from = i === 1 && seconds >= cycle ? seas[seas.length - 1] : seas[i - 1];
    mix = ease((blend + elapsed) / (2 * blend));
  }
  return { area, next, until, elapsed, from, to, mix };
}

// Let a set of swells break, then leave a short stretch of quieter water.
// Only the sea changes. No help based on player input, score or retries.
function rest(t, start, end, edge = 2) {
  return ease((t - start) / edge) * ease((end - t) / edge);
}

export function swellScale(seconds) {
  const t = seconds % cycle;
  if (seconds < 11) return 1;
  return 1 - .34 * rest(t, 11, 17) - .38 * rest(t, 20, 26) - .43 * rest(t, 28, 34)
    - .30 * rest(t, 36, 40) - .45 * ease((t - 40) / 4) - .45 * (1 - ease(t / 6));
}

// Weather has its own random stream. Drawing a forecast must never roll the
// dice, advance a cat's arrival or change a friend's replay.
function sample(sea) {
  sea.state = (Math.imul(sea.state, 1664525) + 1013904223) >>> 0;
  return sea.state / 4294967296;
}

function nextWind(sea, after) {
  const gusty = sea.condition === 2;
  const start = after + 4.8 + sample(sea) * (gusty ? 1.75 : 4.3);
  const side = sample(sea) < .5 ? -1 : 1;
  const duration = 1.45 + .65 * sample(sea);
  const squall = sample(sea) < (gusty ? .68 : .35);
  return {
    start, side, duration, squall,
    strength: (squall ? 1.85 : 1.15) + .45 * sample(sea),
  };
}

export function openSea(seed, condition = 0) {
  const sea = { state: (seed ^ 0xb62d9407) >>> 0, condition };
  sample(sea);
  sea.phase = (sample(sea) - .5) * 3.2;
  sea.period = .37 + sample(sea) * .26;
  sea.wind = nextWind(sea, 5);
  return sea;
}

export function updateWind(sea, seconds) {
  const end = sea.wind.start + sea.wind.duration;
  if (seconds >= end) sea.wind = nextWind(sea, end);
}

const unit = x => Math.min(1, Math.max(0, x));

export function swellAt(t, sea) {
  const blend = sea ? ease((t - 7) / 5) : 0;
  const shift = blend ? blend * (sea.phase + .48 * Math.sin(sea.period * t)) : 0;
  const wave = Math.sin(1.73 * t + .4 + shift) + .45 * Math.sin(3.43 * t - shift);
  const power = .21 + 1.18 * unit((t - 4) / 28) + 1.1 * unit((t - 3) / 58) + 1.55 * unit((t - 9) / 30);
  const swell = wave * power * swellScale(t);
  const wind = sea?.wind;
  if (!wind) return swell;
  const age = t - wind.start;
  // A squall is preceded by quieter water. Cats still arrive throughout.
  if (wind.squall && age < 0) return swell * (1 - .62 * rest(age, -2.8, 0, .9));
  if (age <= 0 || age >= wind.duration) return swell;
  // Ease out an opposing wave so the push at the peak always matches the
  // visible wind direction. The preview and the boat use this same function.
  const gust = Math.sin(Math.PI * age / wind.duration) ** 2;
  const shelter = wind.side * swell < 0 ? .89 : .42;
  return swell * (1 - shelter * gust) + wind.side * wind.strength * gust;
}
