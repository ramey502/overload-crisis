import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sceneAppId } from './branches.mjs';

const here = fileURLToPath(new URL('./', import.meta.url));
const root = path.resolve(here, '../..');
const source = path.join(root, 'minigame');
const files = {
  harbor: 'rescue-harbor.png', sunset: 'rescue-harbor-sunset.png', moon: 'rescue-harbor-night.png',
  badges: 'rescue-badges.png', logo: 'logo-overload.png', music: 'catboat-tide.wav',
};

async function bundle(entry, art, adUnitId = '', percent = 0, appId) {
  const result = await build({
    entryPoints: [path.join(root, entry)],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2018',
    minify: true,
    define: {
      __CATBOAT_BUNDLED__: 'true',
      __CATBOAT_SCENES__: String(appId === sceneAppId),
      __ART__: JSON.stringify(art),
      __CATBOAT_REWARD__: JSON.stringify(adUnitId),
      __CATBOAT_REWARD_PERCENT__: String(percent),
      __ONE_MORE_DEBUG__: String(process.env.ONE_MORE_DEBUG === '1'),
    },
  });
  return result.outputFiles[0].text;
}

// The local server, portable file and production image all use this exact page.
export async function renderPage() {
  const art = {};
  for (const [key, name] of Object.entries(files)) {
    const bytes = await readFile(path.join(source, 'assets', name));
    const type = name.endsWith('.wav') ? 'audio/wav' : 'image/png';
    art[key] = 'data:' + type + ';base64,' + bytes.toString('base64');
  }
  const template = await readFile(path.join(root, 'index.html'), 'utf8');
  const favicon = './assets/brand/icon-catboat-64.png';
  const icon = await readFile(path.join(root, favicon), 'base64');
  const entry = 'labs/catboat/web.mjs';
  const script = (await bundle(entry, art)).replace(/<\/script/gi, '<\\/script');
  const html = template.replace(favicon, 'data:image/png;base64,' + icon).replace(
    `<script type="module" src="./${entry}"></script>`,
    () => `<script>${script}</script>`,
  );
  if (!html.includes('data:image/png;base64,' + icon) || /<(?:script|link|img)\b[^>]*(?:src|href)="(?!data:)/i.test(html))
    throw new Error('离线页面包含外部依赖，无法打包');
  return html;
}

export async function buildH5(output = path.join(root, 'build/h5')) {
  const html = await renderPage();
  await mkdir(output, { recursive: true });
  const file = path.join(output, 'index.html');
  await writeFile(file, html);
  console.log(`${file} · ${(Buffer.byteLength(html) / 1024).toFixed()} KiB`);
}

export function rewardConfig(env, requireAds = false) {
  const adUnitId = env.CATBOAT_REWARDED_AD_ID?.trim() || '';
  if (!adUnitId) {
    if (requireAds) throw new Error('缺少 CATBOAT_REWARDED_AD_ID，请先在微信流量主后台创建激励视频广告位');
    return { adUnitId, percent: 0 };
  }
  if (!/^adunit-[a-zA-Z0-9]+$/.test(adUnitId)) throw new Error('激励视频广告位 ID 格式错误');
  const percent = Number(env.CATBOAT_REWARDED_PERCENT ?? (requireAds ? 100 : 10));
  const min = requireAds ? 1 : 0;
  if (!Number.isInteger(percent) || percent < min || percent > 100)
    throw new Error(`CATBOAT_REWARDED_PERCENT 须为 ${min} 到 100 之间的整数`);
  return { adUnitId, percent };
}

export async function buildWechat(output = path.join(root, 'build/wechatgame')) {
  const { adUnitId, percent } = rewardConfig(process.env, process.argv.includes('--require-ads'));
  const wechatFiles = { ...files, cover: 'catboat-cover.jpg' };
  const art = {};
  for (const [key, name] of Object.entries(wechatFiles)) art[key] = 'assets/' + name;
  const config = JSON.parse(await readFile(path.join(source, 'project.config.json'), 'utf8'));
  if (process.env.ONE_MORE_APP_ID) config.appid = process.env.ONE_MORE_APP_ID;
  const script = await bundle('minigame/entry.mjs', art, adUnitId, percent, config.appid);
  await mkdir(path.join(output, 'assets'), { recursive: true });
  for (const asset of Object.values(art)) {
    await copyFile(path.join(source, asset), path.join(output, asset));
  }
  await copyFile(path.join(source, 'game.json'), path.join(output, 'game.json'));
  await writeFile(path.join(output, 'project.config.json'), JSON.stringify(config, null, 2) + '\n');
  await writeFile(path.join(output, 'game.js'), script);
  if (percent) console.log(`微信激励视频已配置，分配比例 ${percent}%，实际加载情况需真机验证`);
  else console.log('微信激励视频已关闭，' + (adUnitId ? '分配比例 0%' : '未配置广告位'));
  return new Set(Object.values(wechatFiles));
}

// Keep the standalone preview command without duplicating either entry point.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const output = path.join(here, 'build');
  await buildH5(output);
  await buildWechat(path.join(output, 'wechatgame'));
  console.log('已生成网页版和微信预览工程', output);
}
