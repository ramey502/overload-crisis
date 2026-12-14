import { build } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { buildFlags } from './p3-build-flags.mjs';

// Keep the same entry and local art for the hosted site and the portable game.
const read = (path) => readFile(path, 'utf8');
const data = async (path, type) =>
  'data:image/' + type + ';base64,' + (await readFile(path)).toString('base64');
const names = (await readdir('assets')).filter(
  (name) =>
    name !== 'rescue-fleet.webp' &&
    /^(cargo-.*|rescue-.*|interface|yard|parcels|logo-overload|night-market)\.webp$/.test(name),
);
const images = {};
for (const name of names.sort()) images[name.slice(0, -5)] = await data('assets/' + name, 'webp');
const icon = await data('assets/brand/icon-overload-512.png', 'png');
const style = (await read('style.css')).replaceAll('./assets/yard.webp', images.yard);
const physics = await read('node_modules/matter-js/build/matter.min.js');
const { outputFiles } = await build({
  entryPoints: ['src/game.mjs'],
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'esm',
  minify: true,
  target: 'es2022',
  legalComments: 'eof',
  define: {
    ...Object.fromEntries(Object.entries(buildFlags).map(([key, value]) => [key, String(value)])),
    __ONE_MORE_IMAGES__: JSON.stringify(images),
  },
});
const script = (source) => source.replace(/<\/script/gi, '<\\/script');
const html = (await read('index.html'))
  .replace('./assets/brand/icon-overload-512.png', icon)
  .replace(/^\s*<link rel="preload" as="image".*$/gm, '')
  .replace('<link rel="stylesheet" href="./style.css" />', () => `<style>${style}</style>`)
  .replace(
    '<script src="./node_modules/matter-js/build/matter.min.js"></script>',
    () => `<script>${script(physics)}</script>`,
  )
  .replace(
    '<script type="module" src="./src/game.mjs"></script>',
    () => `<script type="module">${script(outputFiles[0].text)}</script>`,
  );
if (/<(?:script|link)[^>]+(?:src|href)="\./.test(html))
  throw Error('External asset in portable game');
await mkdir('build/h5', { recursive: true });
await writeFile('build/h5/index.html', html);
console.log('build/h5/index.html · ' + (Buffer.byteLength(html) / 1024 / 1024).toFixed(2) + ' MiB');

await writeFile(
  'build/h5/garage.html',
  html
    .replace('<main id="app"', '<main data-start="garage" id="app"')
    .replace('超载危机 · 叠箱快运', '超载危机 · 海港车库')
    .replace(
      '三港同车，18 种动物混装。同号相碰升一级，集齐三冠继续挑战！',
      '换上喜欢的车，挑战日班、晚班和夜班。',
    ),
);

await writeFile(
  'build/h5/hook.html',
  html
    .replace('<main id="app"', '<main data-start="hook" id="app"')
    .replace('超载危机 · 叠箱快运', '超载危机 · 最后一钩'),
);
await writeFile(
  'build/h5/stack.html',
  html.replace('<main id="app"', '<main data-start="stack" id="app"'),
);
await writeFile(
  'build/h5/rescue.html',
  html
    .replace('<main id="app"', '<main data-start="rescue" id="app"')
    .replace('超载危机 · 叠箱快运', '超载危机 · 小橘别翻车')
    .replace(
      '三港同车，18 种动物混装。同号相碰升一级，集齐三冠继续挑战！',
      '拆掉纸箱，让小橘落在绿垫上。',
    ),
);
