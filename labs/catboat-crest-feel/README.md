# 浪头接力 · 凭手感试玩

在仓库根目录执行 `node labs/catboat-crest-feel/build.mjs`，用微信开发者工具打开 `build/catboat-crest-feel/wechatgame`。离线试玩页在 `build/catboat-crest-feel/index.html`。这里的构建只为本版本替换画面模块，沿用 `labs/catboat-crest` 的微信与网页入口、触摸、航线、起跳、空中预输入和计分。

每次冷启动的第一跳保留完整教学，第二跳只有三个白色方向点，第三跳起没有落点预测。已经起跳时，手指操纵的是下一跳。取消触摸不消耗教学，落空也不会把教学带回来。金爪标记目的地。左右滑动决定方向，划幅决定距离，松手或滑回中间起跳。

`response.mjs` 只根据当前划幅和已落水的结果驱动船身、猫和水花。落水方向选对但越过浪沿时按过远反馈。擦边也计入连击，区别是会颠一下。原先的左右辅助和判定容差继续保留。

执行 `node --test tests/catboat-crest-feel.test.mjs tests/catboat-crest.test.mjs` 验证教学退出、连续跳跃、力度反馈、斜向落水、错过浪头后的恢复和多帧率表现。
