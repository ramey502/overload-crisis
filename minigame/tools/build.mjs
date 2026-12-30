import { readFile, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWechat } from '../../labs/catboat/build.mjs';
import { NATIVE_ART, nativeImageFile } from '../assets.mjs';

const output = fileURLToPath(new URL('../../build/wechatgame/', import.meta.url));
const active = await buildWechat(output);

// Remove only unmodified copies made by the old asset pipeline.
const previous = new Set(NATIVE_ART.map(nativeImageFile));
for (const file of await readdir(path.join(output, 'assets'), { withFileTypes: true })) {
  if (!file.isFile() || active.has(file.name) || !previous.has(file.name)) continue;
  const target = path.join(output, 'assets', file.name);
  const source = new URL('../assets/' + file.name, import.meta.url);
  if ((await readFile(target)).equals(await readFile(source))) await unlink(target);
  else console.warn('保留已修改的素材', target);
}
console.log('已生成猫船微信小游戏', output);
