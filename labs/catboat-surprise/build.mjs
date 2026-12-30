import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { scoopPlugin } from './adapter.mjs';

const root = fileURLToPath(new URL('../../',import.meta.url));
const out = path.join(root,'build/catboat-surprise');
const wx = path.join(out,'wechatgame');
const native = path.join(root,'minigame');
const files = {harbor:'rescue-harbor.png',sunset:'rescue-harbor-sunset.png',moon:'rescue-harbor-night.png',
  badges:'rescue-badges.png',logo:'logo-overload.png',music:'catboat-tide.wav',cover:'catboat-cover.jpg'};
const art = {}, web = {};
await mkdir(path.join(wx,'assets'),{recursive:true});
for (const [key,name] of Object.entries(files)) {
  const asset = 'assets/'+name;
  art[key] = asset;
  await copyFile(path.join(native,asset),path.join(wx,asset));
  if (key !== 'cover') web[key] = 'data:'+(key==='music'?'audio/wav':'image/png')+';base64,'+
    await readFile(path.join(native,asset),'base64');
}
async function bundle(entry, images) {
  const result = await build({entryPoints:[path.join(root,entry)],plugins:[scoopPlugin],bundle:true,
    write:false,format:'iife',target:'es2018',minify:true,define:{
      __CATBOAT_BUNDLED__:'true',__CATBOAT_SCENES__:'false',__ART__:JSON.stringify(images),
      __CATBOAT_REWARD__:'""',__CATBOAT_REWARD_PERCENT__:'0',__ONE_MORE_DEBUG__:'false',
    }});
  return result.outputFiles[0].text;
}
const config = JSON.parse(await readFile(path.join(native,'project.config.json'),'utf8'));
if (process.env.ONE_MORE_APP_ID) config.appid = process.env.ONE_MORE_APP_ID;
config.projectname = '猫船 · 惊喜猫船 · 独立试玩';
config.description = '大橘带一窝，浪花送猫来，偶遇海豚帮忙';
await writeFile(path.join(wx,'project.config.json'), JSON.stringify(config,null,2)+'\n');
await copyFile(path.join(native,'game.json'),path.join(wx,'game.json'));
await writeFile(path.join(wx,'game.js'),await bundle('minigame/entry.mjs',art));
const entry = 'labs/catboat/web.mjs';
const script = (await bundle(entry,web)).replace(/<\/script/gi,'<\\/script');
const icon = './assets/brand/icon-catboat-64.png';
const html = (await readFile(path.join(root,'index.html'),'utf8'))
  .replace(icon,'data:image/png;base64,'+await readFile(path.join(root,icon),'base64'))
  .replace('<script type="module" src="./'+entry+'"></script>',()=>'<script>'+script+'</script>');
if (html.includes('src="./'+entry+'"')) throw Error('离线入口未打包');
await writeFile(path.join(out,'index.html'),html);
console.log(out);
