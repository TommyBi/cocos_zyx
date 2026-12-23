# 武汉 · 龟山把风筝托起来

华中路线第一站。2026-12-10 选定 E2 龟山场景，随后按用户要求将锅中食物修正为带壳小龙虾，E3 为当前制作母图。[E3 母图](../../docs/art-sources/utopia-wuhan-20261209/round-05/E3-hanyang-family-crayfish.png) · [逐点审画](../../docs/art-sources/utopia-wuhan-20261209/round-05/index.html) · [点亮分组](../../docs/art-sources/utopia-wuhan-20261209/round-05/production/README.md)

爸爸在左下草坡上松开双手，儿子握着线轴看向红燕子。右下的台阶间留出一块平整的小平台，妈妈蹲在水洼边，女儿抬起红雨靴。天上的客机拖着一道白色尾迹。远处的长江大桥、江上船只和树梢间的黄鹤楼串起武汉的秋日江景。画面采用组合取景。

## 20261210-r06 · 正式开放

2026-12-10 通过试玩后，武汉作为华中第一站开放。正式服与测试服都使用[七城快照](../../output/releases/20261210-wuhan-live-r05/cities.json)。本次沿用 r05 的画面、点亮顺序和定价，开篇为「过早了冇？走，我请客！」，点满 30 处后显示「白云悠悠过千年，你我何妨闲半天？」。门票 50 豆，21 处装饰共 130 豆，另有 9 处视频点。

[正式素材包](packages/20261210-r06/wuhan-20261210-r06.zip) · [游戏配置](packages/20261210-r06/config/game.json) · [正式服读回](../../output/releases/20261210-wuhan-live-r05/production-readback.json) · [测试服验收](../../output/releases/20261210-wuhan-live-r05/staging-accepted.json) · [正式素材回执](../../output/releases/20261210-wuhan-live-r05/art-library-receipt.json)

## 20261210-r05 · 江面倒影

[查看江面修正前后](review/20261210-r05/river-review.html) · [第 26 步](../../docs/art-sources/utopia-wuhan-20261209/round-05/production/progression/index.html?step=26) · [第 29 步](../../docs/art-sources/utopia-wuhan-20261209/round-05/production/progression/index.html?step=29) · [下载候选素材包](packages/20261210-r05/wuhan-20261210-r05.zip)

保留 E3 全亮画面和 30 组点亮配置。第 1 步白船带出近岸尾浪，第 26 步江心长船与右侧远船一起出现，第 29 步才出现长江大桥和水上的桥影。风筝线单独点亮时不再带出钢梁。[64 种显隐组合](../../docs/art-sources/utopia-wuhan-20261209/round-05/review/river-check.json) · [手机与 Cocos 验收](review/20261210-r05/README.md) · [压缩包核验](../../output/releases/20261210-wuhan-r05/archive-verified.json) · [私有素材库读回](../../output/releases/20261210-wuhan-r05/art-library-receipt.json)

本轮试玩使用[含上海的七城候选](../../output/releases/20261210-wuhan-live-r05/cities.json)，已核实与正式启用版本一致。旧包内六城对照记录仅用于复核武汉相对 r04 的变化。

## 20261210-r04 · 30 处点亮

[逐步预览](../../docs/art-sources/utopia-wuhan-20261209/round-05/production/progression/index.html) · [本机续玩](http://127.0.0.1:7632/footprints-v4.html?city=wuhan) · [独立新档试玩](http://127.0.0.1:7632/footprints-v4.html?city=wuhan&fresh=1) · [下载候选素材包](packages/20261210-r04/wuhan-20261210-r04.zip)

保留 E3 母图、原 12 个点亮 ID、开篇和寄语。新增两岸街景、楼院、云霞、水纹、树木和花丛等 18 组。48 处讲解归入 30 个点亮组及固定底景。视频占 30%，9 个视频点的原价共 18 豆，分给 18 个付豆点。整城含门票仍为 180 豆。旧版同一浏览器的武汉本机试玩存档可按已点亮项补回差价，原 12 处全亮可补回 74 豆。

[逐件定价](packages/20261210-r04/config/game.json) · [手机验收](review/20261210-r04/README.md) · [旧档实测](review/20261210-r04/migration.json) · [归档校验](../../output/releases/20261210-wuhan-30/archive-verified.json) · [私有 OSS 读回](../../output/releases/20261210-wuhan-30/art-library-receipt.json)

本版为当时的本地候选，正式服以 r06 记录为准。[六城候选快照](../../output/releases/20261210-wuhan-30/cities.json) · [资源摘要](review/20261210-r04/source-verified.json)

早期设计归档为 `20261210-r02`。包内 `wuhan/master/scene.png` 是 941 × 1672 的无字 E3 母图，`wuhan/design/round-05/index.html` 可离线审阅 37 处讲解和 12 组点亮设计。[E3 设计包](design/20261210-r02/wuhan-design-20261210-r02.zip) · [本版清单](design/20261210-r02/sources.json) · [OSS 读回记录](design/20261210-r02/oss-receipt.json)

上一版 `20261210-r01` 留存初选 E2 和五稿比选记录。[E2 归档清单](design/20261210-r01/sources.json)

## 本地 Cocos 试玩

双击[武汉试玩.command](武汉试玩.command)，从首页进入「足迹 → 华中 → 武汉」。首次试玩有 180 颗开心豆。门票 50 豆，21 个付豆点共 130 豆，9 个模拟视频点分布在第 2、5、8、11、14、17、20、23、27 步。存档保存在本机武汉试玩服务中，再次用同一浏览器打开入口可以接着玩。[试玩价格与顺序](../../server/src/footprints-content/wuhan.json) · [无损拆件复原记录](../../docs/art-sources/utopia-wuhan-20261209/round-05/production/runtime/pixel-check.json)

## 20261210-r03 候选版

开篇「过早了冇？走，我请客！」。全亮寄语「白云悠悠过千年，你我何妨闲半天？」。分享卡向下取景，保留草坡上的父子、红雨靴、水花和小龙虾锅。[开篇](review/20261210-r03/opening-table-first.png) · [寄语](review/20261210-r03/family-first-quote.png) · [分享卡](review/20261210-r03/family-first-share.jpg)

[下载候选素材包](packages/20261210-r03/wuhan-20261210-r03.zip)。解压后打开 `wuhan/design/round-05/index.html` 可离线审阅 37 处讲解，点「预览点亮效果」查看 12 组装饰。包内另有 7 份原稿和补画、3 段情境故事、无损图层、运行资源、价格与验收记录。[原稿索引](originals/index.json) · [逐件价格](packages/20261210-r03/config/game.json) · [验收记录](review/20261210-r03/README.md) · [解包核验](../../output/releases/20261210-wuhan-content/archive-verified.json)

私有 OSS 已读回并校验候选素材包。武汉候选快照基于广州开放时的五城版本，上海另有基于同一版本的候选快照。目标环境增加其他城市后，须在最新目录上合入武汉并复验。[私有 OSS 回执](../../output/releases/20261210-wuhan-content/art-library-receipt.json) · [候选快照](../../output/releases/20261210-wuhan-content/cities.json) · [资源与目录摘要](review/20261210-r03/source-verified.json)
