# 上海 · 下班，去江边吹风

## 20261210-r06 正式开放

2026-12-10 起，在「足迹 → 华东 → 上海」购票。门票 50 颗开心豆，10 组各 4 颗，10 组各 5 颗，另有 10 组看视频点亮。全城合计 140 颗，收集 30 颗星。正式版保留 r05 的画面、点亮顺序与文案。

[正式素材包](packages/20261210-r06/shanghai-20261210-r06.zip) · [线上配置](packages/20261210-r06/config/game.json) · [正式服读回](../../output/releases/20261210-shanghai-live-r05/production-readback.json) · [私有 OSS 回执](../../output/releases/20261210-shanghai-live-r05/art-library-receipt.json)

华东第一站。2026-12-09 确认滨江 B v6 母图，设计版 20261209-r01 包含 38 处讲解、14 组点亮设计、选稿记录及 7 份原稿索引。[逐点审画](../../docs/art-sources/utopia-shanghai-20261209/v6/index.html) · [分组与遮挡](../../docs/art-sources/utopia-shanghai-20261209/v6/production/README.md)

[下载设计包](design/20261209-r01/shanghai-design-20261209-r01.zip) 后可打开上海包内的 shanghai/design/v6/index.html 离线审画。master/scene.png 为冻结整图，config/ 保存讲解、归属、分组和创作故事。[原稿清单](originals/index.json) · [OSS 读回记录](design/20261209-r01/oss-receipt.json)

## 本地 Cocos 试玩

运行 [上海试玩.command](上海试玩.command)，在游戏首页选择「足迹 → 华东 → 上海」。试玩账户自带 180 豆。门票 50 豆，20 组装饰合计 90 豆，另外 10 组用本地模拟视频点亮。点亮后重进可继续。[逐步查看价格与画面](../../docs/art-sources/utopia-shanghai-20261209/v6/production/progression/index.html) · [试玩配置](../../server/src/footprints-content/shanghai.json)

运行用的 30 张透明拆件按由远及近的顺序合成，两块底景保留母图像素尺寸。前景手指和自拍组使用有、无自拍人物的两版原画校正交叠。四态图从左到右为都隐藏、只显自拍、只显前景、两组同显。[拆件清单](../../docs/art-sources/utopia-shanghai-20261209/v6/production/runtime/layers/manifest.json) · [四态对照](../../output/shanghai-trial/overlap-four-states.jpg) · [Cocos 合成报告](../../output/releases/20261210-shanghai-r05/cocos/results.json)

## 20261210-r05 中景护栏与石座

原先移除跑者后，步道中段露出另一版石座，接缝处错开约 7 像素。现在沿整跨护栏统一校正透视，四位跑者各自带走鞋影，衣物遮住身后的横杆。空景和每次点亮都与上一版对照，正常顺序下从第 22 步起逐像素相同。定稿母图、30 个点亮 ID、顺序、定价和文案保持不变。

[游戏内修复前后](../../output/releases/20261210-shanghai-r05/promenade-comparison.png) · [六个阶段](../../output/releases/20261210-shanghai-r05/promenade-stages.png) · [逐步核对](../../output/releases/20261210-shanghai-r05/promenade-check.json) · [32 种组合](../../output/releases/20261210-shanghai-r05/runner-combinations.png) · [素材 ZIP](packages/20261210-r05/shanghai-20261210-r05.zip) · [私有 OSS 读回](../../output/releases/20261210-shanghai-r05/art-library-receipt.json)

## 20261210-r04 三十组点亮

四位跑者、两只猫和陆家嘴三座高楼都能分别点亮。10 组各 4 豆，10 组各 5 豆，10 组看视频，含门票共 140 豆。沿用原 14 个点亮 ID，旧版满星存档保留 14 星和余额，可继续点亮 16 组。

蓝衣跑者的边缘不再带出看江人的半张脸。跑者与岸边人群的 32 种显隐组合均已核对，前景栏杆在空景和 30 步中保持对位。全亮无损合成与 B v6 母图逐像素一致。

[跑者修复前后](../../output/releases/20261210-shanghai-r04/runner-comparison.png) · [32 种组合](../../output/releases/20261210-shanghai-r04/runner-combinations.png) · [顺序点亮](../../output/releases/20261210-shanghai-r04/play-small.json) · [换序点亮](../../output/releases/20261210-shanghai-r04/play-large.json) · [旧档衔接](../../output/releases/20261210-shanghai-r04/legacy.json) · [素材 ZIP](packages/20261210-r04/shanghai-20261210-r04.zip) · [私有 OSS 读回](../../output/releases/20261210-shanghai-r04/art-library-receipt.json)

## 20261210-r03 滨江底景修正

前景两人还未点亮时，扶手、立柱和横杆连续，步道上不再留有发丝。露台椅脚随食客出现。离线预览和游戏沿用同一套无损拆件，14 组全亮后与 B v6 母图逐像素一致。简介、寄语、解锁顺序和价格沿用上一版。

[双猫阶段前后对照](../../output/releases/20261210-shanghai-r03/rail-comparison.png) · [逐步对位检查](../../output/releases/20261210-shanghai-r03/rail-check.json) · [320 像素宽 Cocos 截图](../../output/releases/20261210-shanghai-r03/step-2-320.png) · [Cocos 合成报告](../../output/releases/20261210-shanghai-r03/cocos/results.json)

[修正版 ZIP](packages/20261210-r03/shanghai-20261210-r03.zip) · [六城候选快照](../../output/releases/20261210-shanghai-r03/source-verified.json) · [顺序点亮](../../output/releases/20261210-shanghai-r03/play-small.json) · [换序点亮](../../output/releases/20261210-shanghai-r03/play-large.json) · [私有 OSS 读回回执](../../output/releases/20261210-shanghai-r03/art-library-receipt.json)

## 20261210-r02 候选版

城市简介为「侬好呀！欢迎侬来上海！」。点亮 14 组后显示两行寄语。[城市入口](../../output/releases/20261210-shanghai-content/station-390.png) · [完成画面](../../output/releases/20261210-shanghai-content/complete-390.png) · [分享卡](../../output/releases/20261210-shanghai-content/share-390.jpg)

[素材 ZIP](packages/20261210-r02/shanghai-20261210-r02.zip) 中的 `shanghai/design/v6/index.html` 可以离线审画，通过「预览解锁过程」查看每组价格、视频点和累计花费。包内保留 7 份高清原稿、38 处讲解及 2 段延展故事。[素材核对记录](../../output/releases/20261210-shanghai-content/archive-verified.json) · [逐件配置](packages/20261210-r02/config/game.json) · [私有 OSS 读回回执](../../output/releases/20261210-shanghai-content/art-library-receipt.json)

六城候选快照基于广州开放时的五城版本。320 × 568 按顺序点亮，390 × 844 调换首轮和末轮顺序。两轮均验证首件重进、全城续玩、14 星和新档。[候选快照摘要](../../output/releases/20261210-shanghai-content/source-verified.json) · [顺序点亮](../../output/releases/20261210-shanghai-content/play-small.json) · [换序点亮](../../output/releases/20261210-shanghai-content/play-large.json) · [合成验收](../../output/releases/20261210-shanghai-content/cocos/results.json)
