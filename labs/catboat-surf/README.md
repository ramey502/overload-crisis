# 借浪前进试玩版

从仓库根目录运行 `node labs/catboat-surf/build.mjs`，用微信开发者工具打开 `build/catboat-surf/wechatgame` 预览。浏览器可直接打开 `build/catboat-surf/index.html`。原版的构建入口和目录独立保留。试玩版复用原版的绘制与水声模块，不读取或写入存档。

手指滑到一侧的金色短线，再滑回中间或松手。船身回正后借力滑行。可以同侧连续发力，压得太深会减速。迎面的大浪到船边时回正，有机会腾空。浮标只用来观察速度。这一版没有翻船结算。

运行 `node --test tests/catboat-surf.test.mjs` 验证滑行、阻力、借浪和不同帧率下的推进效果。
