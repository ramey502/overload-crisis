# 猫船 · 抓稳啦

独立的竖屏捞猫预览。直接使用上一版的登船判定和输入。压船时猫从救生圈攀向船舷，抓住时显示双爪并触发木声和短震。慢拉时猫攀上甲板，快拉时翻滚落船。水花、邻猫让位和船身短促下沉只影响演出。外海前两只不触发单爪险情，之后只在同侧船舷向外越过进水线时触发，两次至少间隔六次救援。不会额外掉猫或改变计分。

在仓库根目录运行以下命令。

- `node labs/catboat-grip/build.mjs` 生成 `build/catboat-grip/index.html` 和 `build/catboat-grip/wechatgame/`。
- `node --test tests/catboat-grip.test.mjs` 对比旧版逐帧状态，验证连续回拉、快速松手和单爪触发条件。

构建依赖 `labs/catboat-scoop` 和 `labs/catboat`，扩展只作用于内存中的独立包。微信和网页各用独立的 catboat-grip 存档前缀。首次进入会从第一关开始。原来的好友挑战和接手邀请延续原有路径。
