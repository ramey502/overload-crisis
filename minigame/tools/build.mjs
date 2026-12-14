import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile, readdir, stat, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildFlags } from '../../tools/p3-build-flags.mjs';
import { NATIVE_ART, nativeImageFile } from '../assets.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const lab = process.env.ONE_MORE_CART_LAB === '1';
const transportPreview = buildFlags.__ONE_MORE_TRANSPORT_PREVIEW__ && !lab;
let directory = process.env.ONE_MORE_P4_PREVIEW === '1' ? 'build/p4-preview' : 'build/wechatgame';
let entry = 'minigame/entry.mjs';
if (lab) {
  directory = 'build/transport-play-014';
  entry = 'tools/cart-lab-wechat.mjs';
} else if (transportPreview) {
  directory = 'build/transport-int-015';
  entry = 'tools/transport-preview-wechat.mjs';
}
const output = path.join(root, directory);
await mkdir(output, { recursive: true });
await build({
  entryPoints: [path.join(root, entry)],
  outfile: path.join(output, 'game.js'),
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2018',
  minify: true,
  legalComments: 'eof',
  define: { ...Object.fromEntries(Object.entries(buildFlags).map(([key,value]) => [key,String(value)])), __ONE_MORE_DEBUG__: process.env.ONE_MORE_DEBUG === '1' ? 'true' : 'false' },
});
const assetDir = path.join(output, 'assets');
const sourceAssets = path.join(root, 'minigame/assets');
const runtimeFiles = new Set(NATIVE_ART.filter(name => (buildFlags.__ONE_MORE_P3__ && buildFlags.__ONE_MORE_COSMETICS__) || name !== 'night-market').map(nativeImageFile));
await mkdir(assetDir, { recursive: true });
for (const name of await readdir(assetDir)) {
  if (!runtimeFiles.has(name))
    await rm(path.join(assetDir, name), { recursive: true, force: true });
}
for (const name of runtimeFiles) await cp(path.join(sourceAssets, name), path.join(assetDir, name));
await cp(path.join(root, 'minigame/game.json'), path.join(output, 'game.json'));
const config = JSON.parse(await readFile(path.join(root, 'minigame/project.config.json'), 'utf8'));
if (process.env.ONE_MORE_APP_ID) config.appid = process.env.ONE_MORE_APP_ID;
await writeFile(path.join(output, 'project.config.json'), JSON.stringify(config, null, 2) + '\n');
let bytes = 0;
async function count(dir) {
  for (const name of await readdir(dir)) {
    const file = path.join(dir, name),
      s = await stat(file);
    if (s.isDirectory()) await count(file);
    else bytes += s.size;
  }
}
await count(output);
console.log(
  `微信小游戏构建完成：${output}\nAppID：${config.appid}\n本地代码与素材：${(bytes / 1024 / 1024).toFixed(2)} MiB`,
);
