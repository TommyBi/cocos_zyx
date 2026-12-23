# 足迹触摸与折叠屏验证 · 2026-12-03

## 旧版复现与修正结果

本地 Cocos Web Mobile 运行真实游戏界面。用隔离账号准备指定的三个候选装饰，从屏幕坐标发送触摸，记录 Cocos 收到的装饰 ID。修正后的同一进度分别点击先行和后续装饰，并核对服务端回执。

| 城市 | 视口（CSS 像素） | 旧版点中前项却触发的后项 | 本地修正后 |
| --- | --- | --- | --- |
| 重庆 | 720 × 840，上下分区，各高 410 | 长江索道车厢 → 上方的秋叶树冠 | 两锁依次点亮。在同一存档中展开为方屏，二者各自可点。重新折叠，后项再次等待。[触摸回执与分区](sequence/chongqing-fixture.json) |
| 成都 | 320 × 568 | IFS 爬楼熊猫 → 秋日金枝 | 先点亮熊猫，再点亮金枝。[触摸回执](sequence/chengdu-fixture.json) |
| 昆明 | 720 × 720 | 飞过滇池的三只红嘴鸥 → 恒隆办公塔 | 先显示红嘴鸥。模拟中途关闭视频后仍显示同一把锁，进度与余额保留。看完后点亮红嘴鸥，再点亮办公塔。[触摸回执](sequence/kunming-fixture.json) |

[旧版重庆](before/chongqing-fixture.json) · [旧版成都](before/chengdu-fixture.json) · [旧版昆明](before/kunming-fixture.json) · [昆明先行锁画面](sequence/kunming-fixture.png) · [昆明后续锁画面](sequence/kunming-next.png)

## 全程解锁与覆盖范围

每城从零进度点到完成，轮换 320 × 568 窄屏、390 × 844 竖屏、280 × 653 外屏、720 × 720 方屏、800 × 600 横屏、840 × 720 左右分区、720 × 840 上下分区。每次点击前检查所有可见按钮的完整触区与所选分区边界，点击后核对装饰 ID、进度与豆余额。另在入城缩放动画中切换分区，检查新尺寸下的画面比例。

| 城市 | 回执 | 视频锁（网页模拟） |
| --- | --- | --- |
| [重庆](sequence/chongqing-full.json) | 48 / 48 | 10 |
| [成都](sequence/chengdu-full.json) | 43 / 43 | 9 |
| [昆明](sequence/kunming-full.json) | 32 / 32 | 7 |

每城使用独立数据库账号并预置其门票及全部装饰的预算，最终余额均为 0。物理铰链和微信原生广告仍需实体设备验证。宿主报告分区时，游戏选择较大的可用分区。仅报告整窗尺寸时，按整窗安全区布局。双屏设备可能有完全遮挡内容的铰链。[Android 折叠屏形态说明](https://developer.android.com/develop/adaptive-apps/guides/foldables/learn-about-foldables)

## 复验

- `npm test` 覆盖项目模块与服务端测试。新增的[锁点布局测试](../../scripts/tests/footprints-marker-layout.test.js)按七组视口遍历三城所有三件候选组合，并单独验证同点、交叠成链、开锁期间和安全边缘。
- [触摸测试脚本](check-ui.cjs)从项目根目录运行，设置 `PLAYWRIGHT_PATH` 为本机 Playwright 模块路径。参数 `before` 使用保存的旧 Web 构建并记录误点，参数 `sequence` 使用当前 Web 构建并要求全部通过。
- 实际场景与母图的合成对照分别在[重庆](compositing-chongqing/results.json)、[成都](compositing-chengdu/results.json)和[昆明](compositing-kunming/results.json)的报告中。当前改动属于本地工作区，已冻结的微信开发版为 `2026.12.03.02`。
