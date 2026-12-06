const WAVE_TIME = 1.35;
const HALF_WAVE = WAVE_TIME / 2;

export const DELIVERY_ROUTES = {
  smooth: { name: '平路', duration: WAVE_TIME, shake: 0.28, lift: 0, premium: 0, detail: '轻晃 · 原价结算' },
  shortcut: {
    name: '颠簸近路', duration: 2.8, premium: 0.3, brakePremium: 0.15,
    bumps: [
      { start: 0.56, hit: 0.97, shake: 0.6, lift: 0.15 },
      { start: 1.79, hit: 2.06, shake: 0.75, lift: 1.6 },
    ],
    detail: '直过 +30% · 刹车 +15%',
  },
};

export function roadMotion(route, elapsed, direction, brakedBump) {
  let progress = elapsed / route.duration;
  let strength = 1;
  let { shake, lift } = route;
  if (route.bumps) {
    const index = route.bumps.findIndex(({ start }) => elapsed >= start && elapsed < start + HALF_WAVE);
    if (index < 0) return { x: 0, y: 1 };
    const bump = route.bumps[index];
    progress = (index + (elapsed - bump.start) / HALF_WAVE) / 2;
    ({ shake, lift } = bump);
    if (index === brakedBump) strength = 0.27;
  }
  const sway = Math.sin(progress * 2 * Math.PI) * Math.sin(progress * Math.PI);
  return { x: direction * sway * shake * strength, y: 1 - Math.abs(sway) * lift * strength };
}
