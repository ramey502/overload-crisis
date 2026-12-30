# 浪头接力 · 自救对照版

独立试玩，沿用上一版浪头的航道、跳跃参数和空中预输入。正式救猫版和此前的借浪试玩版各自保留原入口和产物。

- 每次踩中浪头加一分。第一次踩空进水，下一跳踩中即可排水，已有分数保留。连续两次踩空翻船。
- 翻船后滑动便能瞄准新局第一跳，无需等翻船动画结束。重开不重复虚线教学，成绩仅统计本局。
- 从项目根目录运行 `node --test tests/catboat-crest-rescue.test.mjs` 检查规则和操控轨迹。
- 运行 `node labs/catboat-crest-rescue/build.mjs` 生成 `build/catboat-crest-rescue/index.html` 和 `build/catboat-crest-rescue/wechatgame/`。
