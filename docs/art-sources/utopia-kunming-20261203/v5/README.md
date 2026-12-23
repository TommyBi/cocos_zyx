# 昆明《春城赶早》现代天际线与元素点击稿

2026-12-03。底稿采用用户本轮附图，对应[多街区 v3](../spring-city-v3.png)。[v5 无字整图](spring-city-v5.png) · [63 处互动标注](index.html) · [编号总图](annotated-map.png) · [机器可读元素表](elements.json)

## 远景怎样回应近景

- 恒隆广场办公塔的退台和斜切塔冠来自项目建筑资料。冷青色折线落在暖黄酒杯楼的弧形街角上方，给老城一个当代参照。设计团队提及云南石林地貌对建筑的启发。[KPF 项目说明](https://www.kpf.com/project/spring-city-66) · [执行建筑师的形体说明](https://www.wongtung.com/en/projects/spring-city-66/)
- 西山万达双塔的立面用曲线表达山茶花瓣。近景米线铺边的红山茶与远处双塔可以双向点读，一个看花形，一个看它怎样进入建筑设计。[万达商业规划院设计说明](https://www.wanda.cn/mobile/magazine/mobile/44/1182_info.html?icon=4&id=1182)
- 三幢楼脚埋进住宅和树冠，山脊上留出天空。它们与湖堤、铁路展棚在同一画中采用艺术压缩。奶黄红边展车承接附图中的铁路意象，文案将真实馆藏另作介绍。

## 如何看标注

打开互动标注，点原画编号或右侧名称，可看对应局部、介绍、反馈形式、声音或动作设计与资料出处。可按六个区域筛选，也可搜名称、编号、物件细节。隐藏编号能直接审画，点「放大看图」可在密集区域挑选。页面内置底图和元素快照，可以离线查看和导出 JSON。资料链接联网后打开。

63 个编号按可独立讲清的取景分组。远山与新城 9 处，翠湖与讲武堂 12 处，铁路与公交 9 处，光华街与卖花人 13 处，米线铺 12 处，乌铜作坊 8 处。成对建筑、同一组步行者以及随人物出现的衣物与工具列在组内细节中。编号总图左右两栏为名字，原画上的数字对应两栏，点击稿、依据和关联点在元素表中。

## 后续游戏绑定

按 `cityId + id` 绑定反馈，显示序号只用于看图。原画大小为 941 × 1672，坐标原点在左上，`anchor` 记录落点，`bounds` 记录局部取景的左、上、右、下边界。若在 Cocos 使用居中锚点，局部坐标为 `x = anchor[0] - 941 / 2`、`y = 1672 / 2 - anchor[1]`，再跟随原画节点的实际缩放与位移。人物、桌案与店面可以嵌套，热区同时命中时，审稿页优先采用距离触点最近的标注落点。游戏接入时按当时已点亮的可见物件开放反馈。

`feedback.copy` 是玩家读到的文案，`type` 和 `cue` 说明拟采用的表现，`includes` 记录同组细节，`sourceKeys` 对应资料，`related` 提供互相点读的 ID。历史资料、生活想象与人物对白在卡片内区分。声音文件和动画帧仍待制作。现有交互页演示定位、看局部、读介绍和关联跳转。

## 本轮复核

将 ImageGen 局部画稿按原画像素网格叠回。原图与 v5 在 RGB 像素上逐一对比，变化 14,383 像素，包围框为左 646、上 100、右 848、下 259，右下边界均不含。其余区域与用户附图逐像素一致。

使用单幅候选图临时挂载在本地隔离预览位，复查 Cocos WebGL 的 [320 × 568](review/city-320.png)、[390 × 844](review/city-390.png)。首页候选掠影取原画 x=78、y=12、宽 860、高 550，检查了 [320 移动起点](review/home-320-start.png)、[320 移动终点](review/home-320-end.png)、[390 移动起点](review/home-390-start.png)及[390 移动终点](review/home-390-end.png)。两端均能看到三座塔冠。[渲染记录](review/cocos-proof.json)

<details><summary>局部原画的 ImageGen 提示词</summary>

以用户附图右上裁幅为编辑目标。KPF 项目图片与万达商业规划院项目图用于参考造型。

```text
Precise localized background matte-painting edit. IMAGE 1 is the wide existing hand-painted crop and the only edit target. Keep the exact composition, edges and aspect ratio of this crop, including the original ridge line and lake, gulls and stone promenade. Images 2 and 3 are small architecture references ONLY. The finished art goes back into the UPPER RIGHT BACKGROUND of a much larger vertical illustration. Paint a distant group of EXACTLY THREE small real contemporary KUNMING towers in the existing CITY/LOW-RISE band in front of the lake, behind the foreground little houses and trees. Everything outside their silhouettes should match image 1. The three towers are city-depth structures, not on a mountain and not huge glass monuments on the lake. At left of this small group the single Kunming SPRING CITY 66 office tower from reference 2: cool muted bluish rectilinear tall slim body, characteristic ONE SIDE STEPS BACK to an obliquely clipped angular crown with a fine vertical pale edge. Place its center near 52% of the crop width; top at about 24% of the crop height (well below sky, backed by the mountain), visible base near 80%, hidden in the apartment strip. At right the two closely matched KUNMING XISHAN WANDA TWIN TOWERS from reference 3 (the TWO slender towers in the small blue day photo, not the large square hotel): tapered gently rounded shoulders, near-equal heights, obliquely slanted crowns, one pale bowed CAMELLIA-PETAL line following the curved edges of each blue-silver facade. Place them about 66% and 75% across the crop; their tops around 39% and 41% down; their bases are within the low houses, in front of a portion of the far-away promenade. Clearly leave a sliver of lake between towers. Keep original gulls to the left and walkers at the far right, preserve left 40 percent and rightmost 15 percent and the bottom 13 percent. Foreground trees overlap the architectural bases to ground them. Do not stretch the middle layer, relocate background, or add any other tall towers. Airy soft morning light and atmosphere: low contrast and very restrained slate blue, warm light from the upper left, absolutely matte opaque gouache, irregular soft small brush marks, hand-drawn 2D animation urban background on paper like image 1. Keep panel edges unchanged so the panel fits into the main picture. No words, names, numbers, logos, fake text, annotation or arrows. Output only the edited wide painting, precisely the same framing as image 1.
```

</details>

## 分层母版

[打开拆层审画页](production/index.html)可以切换空景、12 件点亮和完整画面，也可以单独开关任意一件。每件下的编号链接会打开原先对应的讲解卡。

定稿拆成 32 件透明画层。固定底景保留西山、滇池、翠湖水面、酒杯楼、灰瓦街巷、展棚、轨道与两间店的建筑。固定部分含 21 个讲解点，另外 42 个分属 32 件装饰。琴友和谱架一起出现，听众可单独入座。米线师傅带着铜锅、青花碗与佐料，后排食客、等餐人和近处木凳分别显现。乌铜匠人手里的墨盒跟随人物，桌上的银花瓶与圆盒可以分别点亮。遮挡处已补画，其中包括围巾后方的食客和花桶后方的石板路。

[图层与原图坐标](production/layers/manifest.json)给出每件的落点、透明 PNG 和绘制顺序。[63 项归属表](production/element-owners.json)沿用原讲解 ID。预览的点亮顺序仅用于审画。当前交付为本地拆件，游戏定价与上架另行确认。

### 验收记录

- 941 × 1672 的无损回叠与定稿相差 0 像素。[像素报告](production/review/pixel-check.json) · [空景、12 件与全景并排](production/review/progression.jpg)
- 在 390 × 844、320 × 568 两种手机视口及母图原尺寸，通过 Cocos WebGL 的 0、28、32 件合成回归。在两种手机视口复查了首页掠影的起点、中点、终点与透明度，以及真实点击讲武堂后的淡入帧。[游戏与首页截图](production/review/cocos-frames.jpg) · [进场缩放与解锁淡入](production/review/cocos-motion.jpg) · [检查结果](production/review/cocos-check.json)
- 从仓库根目录用装有 Pillow 和 NumPy 的 Python 运行 `python3 docs/art-sources/utopia-kunming-20261203/v5/production/assemble.py` 可重建图层与审画数据。启动项目的 Web Mobile 预览后，设置 `FOOTPRINTS_ORIGIN` 为本机地址，`PLAYWRIGHT_PATH` 为本机 Playwright 包路径，运行 `node docs/art-sources/utopia-kunming-20261203/v5/production/verify-cocos.cjs`。该命令在临时目录中使用项目原有的美术导出器、合成回归和单独的 SQLite 测试存档。完整截图落在 `output/kunming-v5-compositing/`。
