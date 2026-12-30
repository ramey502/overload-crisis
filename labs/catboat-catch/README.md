# 猫船 · 猫跳我接

个人试玩使用独立的 catboat-catch 存档，保留原来的竖屏正面镜头和第一关。外海的猫在救生圈上蹲下后主动跳。船向来猫的方向稍微倾斜，猫越过船沿便能直接落船。大橘跳得低，白猫跳得高。压过头或迎得稍晚时有机会扒住船舷。显著错位、船舷扫过太快或者回拉超时，猫落回圈中漂走，下一只猫接着进场。

- 运行 `node labs/catboat-catch/build.mjs` 生成 `build/catboat-catch/index.html` 和 `build/catboat-catch/wechatgame/`。
- 运行 `node --test tests/catboat-catch.test.mjs` 对比首航，并检查直接落船、补救、漏接、连续操作和接驳计数。
- 构建复用 catboat、catboat-scoop 和 catboat-grip 的模块。试玩包在构建时接入新判定，保留之前的构建入口。好友挑战和接手邀请仍走原版规则。

最初两次外海接猫会提示方向，擦边补救窗口为 0.58 秒，随后为 0.46 秒。允许贴近抓船沿时略提前回拉。已接到的猫落船时才进入船上人数，只有实际送达才增加原有送达成绩。
