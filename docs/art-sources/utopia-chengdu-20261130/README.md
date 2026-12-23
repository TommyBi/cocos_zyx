# 成都足迹《锦江边的一碗茶》

[当前试玩 · 接地、尺度与遮挡复修](layered-regeneration-v3/README.md) 对照九处标记重新检查全亮和单独叠放。 [上一版](layered-regeneration-v2/README.md) · [审定图2](approved-v2/README.md)

## 图4参考与上一轮试玩

[用户确认的图4定稿](chengdu-footprints-v6.png) · [0% 底图](layers-v6/base-review.png) · [部分点亮示意](layers-v6/partial-review.png) · [图层清单](layers-v6/manifest.json)

2026-11-30 用户以原图确认图4。附件与仓库母图逐字节一致，SHA-256 为 `5438db0dd1a08e2c495cbd8da68c780d2c5f6b3cde66fa2ce6f4952765be0e61`。

以成都长卷第二稿的人物比例、表情为参考，在保留连贯街巷、地标、岔路指示和三桌茶席的构图上精修当代便装。武侯祠花坛里的单独行人已经移除。戏台前的每组茶客坐在各自带盖碗的小桌旁。桌椅前后错开，台阶保持可见。

## 32 个解锁点

| 区域 | 数量 | 分组例子 |
| --- | ---: | --- |
| 春熙路 | 8 | 爬楼熊猫、春熙路街牌、六组人流 |
| 锦里 | 10 | 匾额、两组灯笼、糖画摊、蒸点心摊、五组游客 |
| 武侯祠 | 6 | 匾额、两尊石狮、四组人物 |
| 杜甫草堂 | 1 | 草堂小径上的两位游客 |
| 人民公园 | 7 | 戏台灯笼、变脸演员、三桌茶客、麻将桌、近景添茶 |
| **共计** | **32** | |

每桌茶席的人物、茶具、桌椅和接触影同组。麻将四位牌友和整套牌桌同组。近景的添茶两人、铜壶、茶具、点心和椅子同组。摊位的商贩、顾客、陈设和自身热气按可见遮挡合为一组。背景保留连贯地面、地标主体、固定门窗、戏台骨架、少量远处人流与前景双向路标。

## 叠放与重建

从底图向前绘制街区和远处人物、街边灯笼与游客、近处人物和摊位、戏台表演、前后茶席、近景添茶。路标的可见像素固定在底图，同它相交的茶席图层预留遮挡。清单的 `paintOrder` 表示绘制顺序。每项有独立 `layer` 矩形、透明 PNG 和 `marker` 坐标。购买顺序和试玩报价在后端配置维护。 [购买顺序](../../../server/src/footprints-cities.js) · [试玩报价](../../../server/src/footprints-pricing.json)

在仓库运行 `node docs/art-sources/utopia-chengdu-20261130/build-layers.cjs` 可从人物精修图、补画图和多边形选区重建无损底图与裁片。再运行 `node scripts/prepare-footprints-art.js chengdu docs/art-sources/utopia-chengdu-20261130/layers-v6` 生成成都专用的内容寻址资源。 [可编辑选区](cutout-layout.cjs) · [补画参考](clean-plate-v4.png)

导出后重新读取实际 PNG。32 件全叠回后，942 × 1670 的全幅像素与人物精修稿逐像素一致。 [源图复原结果](layers-v6/check.json)

## 本地试玩

本地试玩使用图4定稿 `chengdu-footprints-v6.png`。按二线档试算，门票 100 颗、32 件装饰合计 130 颗。首批提供锦里匾额、IFS 爬楼熊猫和戏台左后桌茶客。成都在西南路线位于重庆之后。 [从门票开始试玩](http://127.0.0.1:7488/footprints-v4.html?city=chengdu) · [成都最后一锁](http://127.0.0.1:7488/footprints-v4.html?city=chengdu&completion=1)

隔离 Web Mobile 试玩通过 `npm run verify:footprints-compositing`。真 Cocos WebGL 比对 390 × 844、320 × 568 和母图尺寸下的 0／28／32 件，并复核两档手机尺寸首页掠影。浏览器实点验证了门票、三锁、扣豆、重进、完成演出、分享图和重庆到成都。 [合成验收报告](../../../output/footprints-chengdu-local-20261130/compositing/results.json) · [实点验收](../../../output/footprints-chengdu-local-20261130/interaction/results.json)
