import { lazyNight } from './theme-assets.mjs';
import { configureArt, uiRects } from './art-textures.mjs';

import { P3_FLAGS } from './p3-flags.mjs';

function image(name) {
  const asset = new Image();
  asset.src =
    typeof __ONE_MORE_IMAGES__ === 'undefined'
      ? new URL(`../assets/${name}.webp`, import.meta.url).href
      : __ONE_MORE_IMAGES__[name];
  return asset.decode().then(() => asset);
}

export async function loadArt(onThemeReady) {
  const [
    parcels,
    ui,
    yard,
    foam,
    toolbox,
    ballast,
    stool,
    pot,
    basket,
    fridge,
    gramophone,
    fleet,
    workshop,
    stack,
    coral,
    island,
    quays,
    logo,
    kitten,
    cargo,
    badges,
    harbor,
    sunset,
    nightPier,
    route,
  ] = await Promise.all([
    image('parcels'),
    image('interface'),
    image('yard'),
    image('cargo-foam'),
    image('cargo-toolbox'),
    image('cargo-ballast'),
    ...['stool', 'pot', 'basket', 'fridge', 'gramophone'].map((id) => image('cargo-' + id)),
    image('rescue-ships'),
    image('rescue-workshop'),
    image('rescue-stack'),
    image('rescue-coral'),
    image('rescue-island'),
    image('rescue-quays'),
    image('logo-overload'),
    ...['cat', 'cargo', 'badges', 'harbor', 'harbor-sunset', 'harbor-night', 'route'].map((id) =>
      image('rescue-' + id),
    ),
  ]);
  configureArt(
    parcels,
    undefined,
    { foam, toolbox, ballast, stool, pot, basket, fridge, gramophone },
    { fleet },
  );
  const art = {
    stacks: [stack, coral, island],
    quays,
    yard,
    logo,
    kitten,
    cargo,
    badges,
    piers: [harbor, sunset, nightPier, workshop],
    route,
  };
  art.piers.forEach((img, i) => {
    document.documentElement.style.setProperty('--pier-' + i, 'url("' + img.src + '")');
  });
  // Only wide displays request a panorama. Mobile and WeChat use the tall scenes.
  const panoramas = [];
  art.widePier = (chapter) => {
    if (panoramas[chapter] === undefined) {
      panoramas[chapter] = null;
      image(
        [
          'rescue-harbor-wide',
          'rescue-harbor-sunset-wide',
          'rescue-harbor-night-wide',
          'rescue-workshop-wide',
          'rescue-quays-wide',
        ][chapter],
      )
        .then((img) => {
          panoramas[chapter] = img;
        })
        .catch(() => {}); // Keep the portrait scene if the optional file is unavailable.
    }
    return panoramas[chapter];
  };
  for (const [name, rect] of Object.entries(uiRects)) {
    const sprite = exposeSprite(ui, name, rect);
    if (['plaque', 'primary', 'coin'].includes(name)) art[name] = sprite;
  }
  exposeSprite(logo, 'logo', [0, 0, logo.width, logo.height]);
  return lazyNight(art, P3_FLAGS.cosmeticsEnabled, () => image('night-market'), onThemeReady);
}

// Slice the atlases once, at startup. CSS then reuses the original artwork.
function exposeSprite(atlas, name, rect) {
  const canvas = document.createElement('canvas');
  canvas.width = rect[2];
  canvas.height = rect[3];
  canvas.getContext('2d').drawImage(atlas, ...rect, 0, 0, canvas.width, canvas.height);
  document.documentElement.style.setProperty(`--art-${name}`, `url("${canvas.toDataURL()}")`);
  return canvas;
}
