import { lazyNight } from '../src/theme-assets.mjs';
import { configureArt, uiRects } from '../src/art-textures.mjs';

import { P3_FLAGS } from '../src/p3-flags.mjs';

export const NATIVE_ART = [
  'yard-mobile',
  'rescue-quays',
  'parcels',
  'interface',
  'cargo-foam',
  'cargo-toolbox',
  'cargo-ballast',
  'cargo-stool',
  'cargo-pot',
  'cargo-basket',
  'cargo-fridge',
  'cargo-gramophone',
  'rescue-ships',
  'rescue-workshop',
  'rescue-stack',
  'rescue-coral',
  'rescue-island',
  'logo-overload',
  'rescue-cat',
  'rescue-badges',
  'rescue-cargo',
  'rescue-harbor',
  'rescue-harbor-sunset',
  'rescue-harbor-night',
  'rescue-route',
  ...(P3_FLAGS.cosmeticsEnabled ? ['night-market'] : []),
];

// The two large opaque backdrops use JPEG. Transparent sprites stay PNG.
export function nativeImageFile(name) {
  return name + (['rescue-quays', 'yard-mobile'].includes(name) ? '.jpg' : '.png');
}

export async function loadNativeArt(platform) {
  const baseArt = NATIVE_ART.filter((name) => name !== 'night-market');
  const loaded = await Promise.all(baseArt.map((name) => platform.image('assets/' + nativeImageFile(name))));
  const images = Object.fromEntries(baseArt.map((name, i) => [name, loaded[i]]));
  configureArt(
    images.parcels,
    platform.createCanvas,
    {
      foam: images['cargo-foam'],
      toolbox: images['cargo-toolbox'],
      ballast: images['cargo-ballast'],
      stool: images['cargo-stool'],
      pot: images['cargo-pot'],
      basket: images['cargo-basket'],
      fridge: images['cargo-fridge'],
      gramophone: images['cargo-gramophone'],
    },
    { fleet: images['rescue-ships'] },
  );
  const sprites = {};
  function slice(image, rect) {
    const canvas = platform.createCanvas();
    canvas.width = rect[2];
    canvas.height = rect[3];
    canvas.getContext('2d').drawImage(image, ...rect, 0, 0, rect[2], rect[3]);
    return canvas;
  }
  for (const [name, rect] of Object.entries(uiRects)) sprites[name] = slice(images.interface, rect);
  sprites.quays = images['rescue-quays'];
  sprites.stacks = [images['rescue-stack'], images['rescue-coral'], images['rescue-island']];
  sprites.logo = images['logo-overload'];
  sprites.badges = images['rescue-badges'];
  sprites.kitten = images['rescue-cat'];
  sprites.cargo = images['rescue-cargo'];
  sprites.piers = [
    images['rescue-harbor'],
    images['rescue-harbor-sunset'],
    images['rescue-harbor-night'],
    images['rescue-workshop'],
  ];
  sprites.route = images['rescue-route'];
  sprites.yard = images['yard-mobile'];
  return lazyNight(sprites, P3_FLAGS.cosmeticsEnabled, () =>
    platform.image('assets/night-market.png'),
  );
}
