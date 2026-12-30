import { build } from 'esbuild';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = fileURLToPath(new URL('./', import.meta.url));
const root = path.resolve(here, '../..');
const native = path.join(root, 'minigame');
const out = path.join(root, 'build/catboat-crest-feel');
const wx = path.join(out, 'wechatgame');
const sky = 'assets/rescue-harbor.png';
const config = JSON.parse(await readFile(path.join(native, 'project.config.json'), 'utf8'));
config.projectname = '猫船 · 浪头接力 · 凭手感试玩';
config.description = '朝浪头滑，松手起跳';
if (process.env.ONE_MORE_APP_ID) config.appid = process.env.ONE_MORE_APP_ID;
await mkdir(path.join(wx, 'assets'), {recursive:true});
await copyFile(path.join(native, sky), path.join(wx, sky));
await copyFile(path.join(native, 'game.json'), path.join(wx, 'game.json'));
await writeFile(path.join(wx, 'project.config.json'), JSON.stringify(config, null, 2) + '\n');
// Reuse the two existing hosts and the unmodified gesture / jump code.
// Only this build substitutes the presentation used by play.mjs.
const original = path.resolve(here, '../catboat-crest');
const presentation = {
  name: 'crest-feel',
  setup(bundler) {
    bundler.onResolve({filter:/^\.\/view\.mjs$/}, args => {
      if (args.importer === path.join(original,'play.mjs')) return {path:path.join(here,'view.mjs')};
    });
  },
};
const opts = {bundle:true, format:'iife', target:'es2018', minify:true, plugins:[presentation]};
await build({...opts, entryPoints:[path.join(original, 'wechat.mjs')], outfile:path.join(wx, 'game.js')});
const data = 'data:image/png;base64,' + await readFile(path.join(native, sky), 'base64');
const browser = await build({...opts, entryPoints:[path.join(original, 'browser.mjs')],
  write:false, define:{ __HARBOR__:JSON.stringify(data) }});
const script = browser.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
await writeFile(path.join(out,'index.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<title>猫船 · 浪头接力 · 凭手感</title><style>body{margin:0;background:#103a5c;overflow:hidden}canvas{width:100vw;height:100vh;touch-action:none;display:block}</style>
<canvas></canvas><script>${script}</script></html>`);
console.log(out);
