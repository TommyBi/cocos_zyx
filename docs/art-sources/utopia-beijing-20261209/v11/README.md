# 北京 · 胡同望国贸 · 第十一稿

本地审图稿，2026-12-10。以第十稿为底，修改天坛后方与国贸中景。保留旧稿、游戏配置和已归档的 r01。此稿未上传或发布。

[拖动对照](index.html)　[全景原图](hutong-to-guomao.png)　[两座观景塔](tv-and-olympic.png)　[国贸楼群](guomao.png)　[解锁预览](production/progression/index.html)

## 画面与点亮

以胡同为视点，把北京不同方向的地标组合到同一幅插画中。远处两座观景塔之间留出天空，天坛前保留成片银杏。国贸两座塔楼以深咖色玻璃和暖铜色侧光表现，中间的低层建筑让出中国尊，前排楼房保持原来的遮挡。

| 组 | 沿用 ID | 画面 | 实付 |
| --- | --- | --- | --- |
| 03 | east-glass | 国贸咖色双塔和中间的低楼 | 4 颗开心豆 |
| 14 | west-office | 中央广播电视塔 | 视频 |
| 29 | east-tower | 奥林匹克塔 | 视频 |

沿用第十稿的 30 组购买顺序、10 个视频位和 90 豆装饰总价。门票另计 50 豆。三个普通写字楼图层并入底图，其余 27 个图层原样保留。预览中的视频均为模拟。

## 造型参考

- [北京旅游网的中央广播电视塔介绍](https://s.visitbeijing.com.cn/attraction/120474)用于核对宫灯形塔楼和细长天线。
- [北京市政府的奥林匹克塔介绍](https://www.beijing.gov.cn/renwen/rwzyd/qxdw/shaozhcqychy/alpkt/202309/t20230921_3263694.html)用于核对五座高低错落的塔冠。合成时遮去局部生成稿额外的一处小平台。
- [中国国际贸易中心](https://www.cwtc.com/about.html)与[国贸写字楼二座](https://www.guomao2.cn/)用于核对楼群关系和幕墙。图中按远景比例简化楼层与屋面。

## 素材与复核

[局部原稿清单](originals/index.json)记录输入裁区、输出尺寸、稳定 ID 和 SHA-256。[局部重绘提示词](originals/prompts.json)对应两次 ImageGen 编辑。参考画面取自第十稿无损全景，截图中的标记仅定位选区。

在项目中运行 `node docs/art-sources/utopia-beijing-20261209/v11/production/assemble.cjs` 可用第十稿及本稿的两张局部原稿重建全景、无损图层和预览数据。需要 pngjs 和 FFmpeg。[像素检查](production/review/pixels.json)记录两块选区之外变化像素为 0，30 组无损复原差异为 0。

[Cocos 合成结果](production/review/results.json)覆盖空景、26 组和 30 组，检查了 320 × 568、390 × 844 与原画尺寸。首页掠影复核起点、最亮帧、中间和终点。实机画幅下的 WebGL 试玩记录见[小屏](production/review/play-small.json)和[长屏](production/review/play-large.json)。两组均在本地浏览器模拟，包含进入、三处解锁、完成、分享图预览和存档恢复。预览未连接线上账户或真实广告。
