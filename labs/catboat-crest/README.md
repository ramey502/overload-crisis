# 猫船 · 浪头接力

在仓库根目录运行 `node labs/catboat-crest/build.mjs`。微信开发者工具打开 `build/catboat-crest/wechatgame`，离线网页版打开 `build/catboat-crest/index.html`。这个入口独立于猫船原版和借浪前进版，不读写存档，也不接入广告、分享或上报。

从屏幕中间向金爪所在一侧滑。划得越远，落点越远。虚线变黄时松手，或直接滑回中间。回收过程中稍停可以修正距离。起跳后金爪移到下一道可达的浪头，可以提前划出下一跳。落空只断连击，仍可继续划。

- `motion.mjs` 负责浪距、落点、惯性和空中输入。首段有右、左、左三次落点，方便对比远近和同侧连跳。后续采用固定种子，便于对比不同手势。
- `boat.mjs`、`ocean.mjs` 和 `view.mjs` 使用 Canvas 绘制斜后视角。船体、座位和猫共用投影，落点提示和实际起跳共用计算。
- `node --test tests/catboat-crest.test.mjs` 验证连续起跳、落空补救、不同帧率和重复划动。
