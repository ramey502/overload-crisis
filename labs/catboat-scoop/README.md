# 猫船 · 回拉捞猫

独立的竖屏试玩版。镜头水平，船身左右摇摆。个人首航和原版相同，第一船送达后开启主动捞猫。滑向猫的一侧，抓住船沿后向回划，船舷抬起时猫翻上甲板。回拉可以和压船连成一笔，无需松手。单纯松手回中不能触发救援，启用重力操控时向回倾斜即可。

- `node labs/catboat-scoop/build.mjs` 生成 `build/catboat-scoop/index.html` 和 `build/catboat-scoop/wechatgame/`。
- `node --test tests/catboat-scoop.test.mjs` 对比首航，检查左右回拉、同帧抬手、进水翻船以及接驳。
- `adapter.mjs` 只在独立构建的内存里接入原版的登船、渲染、声音和触控。游戏仍使用原版 120 Hz 物理步进、原有船体、猫群和接驳规则。原版接口有变动时，检查构建锚点。
- 试玩存档使用单独的 catboat-scoop 前缀。原有的好友挑战与接手邀请仍走原流程。这个工程用于个人试玩，不会替换常规微信或 H5 构建。
