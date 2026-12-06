import { SHAPES } from './shapes.mjs';
import { SACK_FIT_PRIZE } from './shape-fits.mjs';

const byId = new Map(SHAPES.map((shape) => [shape.id, shape]));
export const freight = (id) => byId.get(id);

const dailyManifests = [
  [['square', 'stool'], ['small', 'hammer'], ['sack', 'pot'], ['basket', 'spool'], ['hex', 'toolbox'], ['long', 'ballast']],
  [['square', 'basket'], ['small', 'pot'], ['sack', 'hammer'], ['stool', 'spool'], ['hex', 'ballast'], ['long', 'toolbox']],
  [['square', 'stool'], ['small', 'tall'], ['sack', 'pot'], ['basket', 'hammer'], ['hex', 'spool'], ['long', 'toolbox']],
];

export function dailyFreight(seed) {
  return dailyManifests[seed % dailyManifests.length].map(pair => pair.map(freight));
}

export const dailyFreightCeiling = Math.max(...dailyManifests.flat(2).map(id =>
  freight(id).value + (id === 'sack' ? SACK_FIT_PRIZE : 0)));

export function geometryPair(round, pair) {
  if (round === 1) return [freight('wedge'), freight('hex')];
  const special = ['wedge', 'wedge', 'hex', 'hammer', 'spool'][round % 7];
  return special ? [freight(special), pair[0]] : pair;
}

const bulkyOpeners = ['pot', 'tall', 'hammer'].map(freight);
const fitFreight = ['sack', 'stool', 'hex', 'hammer', 'spool', 'basket'].map(freight);
export const packingFreight = [...new Set([...fitFreight, ...bulkyOpeners, freight('small')])];

const truckOpenings = {
  flatbed: [['small', 'long'], ['long', 'basket']],
  tricycle: [['square', 'spool'], ['small', 'pot']],
  shortbed: [['hex', 'long'], ['small', 'hammer']],
};

export function packingPair(round, seed, pair, vehicle) {
  const opening = truckOpenings[vehicle.id]?.[round];
  if (opening) return opening.map(freight);
  if (round === 0) return [freight('square'), pair.find(shape => shape.id !== 'square')];
  if (round === 1) return [freight('small'), bulkyOpeners[seed % bulkyOpeners.length]];
  if (round === 2) return [freight('sack'), bulkyOpeners[(seed + 1) % bulkyOpeners.length]];
  if (round === 3) return [freight('long'), freight('stool')];
  if (round === 4) return [freight('hex'), freight('spool')];
  if (round % 3 === 0 || pair.some(shape => shape.rare)) return pair;
  const item = fitFreight[(seed + Math.floor(round * 2 / 3)) % fitFreight.length];
  const other = pair.find(shape => shape !== item);
  return seed % 2 ? [item, other] : [other, item];
}

export function packingHint(game, selection) {
  if (!game.deliveryRun || game.phase !== 'ready') return '';
  if (selection?.cargo && !game.movedCargo) return '抽走支撑，上面的货会跟着动';
  if (selection?.shape.soft) return `麻袋从缝上方放下，卡住两侧 +¥${SACK_FIT_PRIZE}`;
  if (!selection && !game.placed) {
    const tip = { rocker: '窄车会往较重的一侧倾', recess: '小件放槽里，长件搭两边',
      bin: '用两侧高挡边兜住货', divider: '拖动橙色挡板，给货物分舱' }[game.cargoBed?.type];
    if (tip) return tip;
  }
  if (!selection && game.placed === 2 && game.cargo.length === 2 && !game.movedCargo)
    return '车上的货也能拖动';
  const next = game.nextOffers.map(shape => shape.name);
  return next.length ? `下一轮 · ${next.join(' / ')}` : '';
}

const profiles = {
  trolley: {
    style: '窄板平衡',
    intro: '窄板平衡 · 居中叠稳',
    safe: ['square', 'flat', 'long'],
    specials: ['pot'],
    advanced: ['pot', 'long'],
    pace: [null, null, 'special', null, null, null],
    begins: 4,
  },
  flatbed: {
    style: '两侧铺装',
    intro: '宽板铺底 · 留出两侧支撑',
    safe: ['square', 'flat', 'long', 'small'],
    specials: ['stool', 'pot', 'basket'],
    advanced: ['stool', 'pot', 'long'],
    pace: ['special', null, 'special', null, 'special'],
    begins: 2,
  },
  tricycle: {
    style: '利用挡边',
    intro: '利用挡边 · 轻件穿插',
    safe: ['square', 'flat', 'long', 'small'],
    specials: ['foam', 'basket', 'stool', 'pot'],
    advanced: ['tall', 'stool', 'basket', 'pot'],
    pace: ['special', 'special', null, 'special', null],
    begins: 2,
  },
  shortbed: {
    style: '分散重货',
    intro: '长货台 · 分开摆放重货',
    safe: ['square', 'flat', 'long', 'small', 'foam', 'tall'],
    specials: ['heavy', 'toolbox', 'ballast', 'ballast', 'pot', 'basket'],
    advanced: ['ballast', 'toolbox', 'heavy', 'long'],
    opening: ['basket', 'pot'],
    late: ['fridge', 'gramophone'],
    pace: ['special', null, 'special', 'late', 'special', null],
    begins: 2,
  },
};

export function loadingProfile(vehicle) {
  return profiles[vehicle.id];
}

const classicFreeV2 = {
  ...profiles.trolley,
  specials: ['pot', 'basket'],
  advanced: ['pot', 'basket', 'long'],
  pace: ['special', null, 'special', null, null, 'special'],
};

export function expandedSupply(vehicle, seed, shuffle, saferDraw, random, version = 1) {
  const profile = version >= 2 && vehicle.id === 'trolley' ? classicFreeV2 : loadingProfile(vehicle);
  const safe = profile.safe.map(freight);
  const specials = profile.specials.map(freight);
  const palettes = {
    special: specials,
    advanced: profile.advanced.map(freight),
    opening: (profile.opening ?? profile.specials).map(freight),
    late: (profile.late ?? []).map(freight),
  };
  let previous = null;
  const bags = {};

  function freightLane(round) {
    const index = round - profile.begins + (seed % profile.pace.length);
    const base = profile.pace[index % profile.pace.length];
    if (round < 4) return base && 'opening';
    if (round < 10) return base;
    // Slots alternate between vehicle staples and its more demanding options.
    // Even in long runs one of the two offers always remains a familiar shape.
    if (round >= 15 && profile.late && round % 6 === 5) return 'late';
    return base === 'special' && (round >= 15 || index % 2 === 0) ? 'advanced' : base;
  }
  return {
    pool: [...new Set([...safe, ...Object.values(palettes).flat()])],
    pair(round, drawSafe) {
      if (round < profile.begins) return drawSafe();
      const lane = freightLane(round);
      if (!lane) return drawSafe();
      if (!bags[lane]?.length) bags[lane] = shuffle(palettes[lane]);
      const index = bags[lane].findIndex((shape) => shape !== previous);
      const special = bags[lane].splice(Math.max(0, index), 1)[0];
      previous = special;
      const easy = saferDraw(safe, special);
      return random() < 0.5 ? [easy, special] : [special, easy];
    },
  };
}
