# 成都足迹 · 独立原画图层

《锦江边的一碗茶》沿用审定图2的近景公园、中景锦里和武侯祠、远景春熙路构图。使用内建 ImageGen 分别绘制连续净景与 43 个解锁图层。图2提供地点、透视、尺度、笔触及人物动作参考。游戏资源由新绘的背景和带原生 Alpha 的元素图组成。

## 部件与摆放

- 舞台、两盏灯笼和变脸演员都有自己的透明素材。舞台有完整台口和台面，两盏灯之间透明，演员有独立的四肢、衣饰和靴底。
- 三桌茶客、麻将、添茶和两处街摊各自保留完整的人物、桌椅或摊位轮廓。灯笼和石狮用同组的分件坐标，左右各自贴合建筑。
- 透视、脚下位置和装饰锚点以 941 × 1671 的坐标记录。锦里右屋沿屋檐叠过牌楼的右脚，门洞保持通透。近处茶桌和椅脚按深度前后叠放。
- 43 个解锁 ID、报价、购买顺位和已有完成记录沿用现有配置。

[审定参考图2](../approved-v2/approved.png) · [新净景](review/empty.png) · [43 层全亮](review/full.png) · [演员与灯笼独显](review/actor-and-lanterns.png) · [组合戏台](review/stage-and-cast.png)

## 源文件和复现

图层输入采用存档的生成素材。多人组在透明排版的留白处输出各自组图。建筑预摆位、人物和道具尺寸以及层级统一记录于 `placements.json`。生成位置及所用素材见 `source/provenance.json`。

生成提示保留审定图的日式手绘、哑光纸感、柔和色温和既定视角，以干净天空、石板路、水面和园林作连续净景。透明道具保留主体、间隙、完整肢体和接触地面处，不带邻近建筑、路面或人群底色。标识按「锦里」「武侯祠」「鹤鸣茶社」「春熙路」落字。

```sh
node docs/art-sources/utopia-chengdu-20261130/layered-regeneration-v1/assemble.cjs
node scripts/prepare-footprints-art.js chengdu docs/art-sources/utopia-chengdu-20261130/layered-regeneration-v1/layers
```

视觉审核对照图2，能看到独立重绘带来的屋檐和人物姿态细节差异。运行合成检查以本版无损回叠图作同坐标参考，检查空景、39 件、全亮和首页掠影。单件和遮挡检查另覆盖灯笼、演员和空台，观察透明间隙与地面接触。

## 实际试玩验收

同一 Cocos 构建实测两档手机尺寸。通过 43 个独显、12 组组合、完成演出和 500 × 400 分享。合成脚本额外覆盖母图尺寸和首页明暗掠影。

[合成报告](../../../../output/footprints-chengdu-20261201-layers/compositing.json) · [独显报告](../../../../output/footprints-chengdu-20261201-layers/cases.json) · [戏台独显与组合](../../../../output/footprints-chengdu-20261201-layers/390-戏台与变脸.png) · [完成寄语](../../../../output/footprints-chengdu-20261201-layers/390x844-成都寄语与分享按钮.png)
