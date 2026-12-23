# 成都足迹 · 接地、尺度与遮挡复修

以[审定图2](../approved-v2/approved.png)为取景参考。用内建 ImageGen 重画标注涉及的红墙、石狮台基、锦里牌坊、右街屋和远景行人。新版仍使用独立透明图层与连续净景。

| 标记 | 改动与画面核对 |
| --- | --- |
| 1–3 | 红墙止于门洞外，右墙连接门柱。两座石狮连同完整石座落在台阶和铺砖交界，留出门洞和主要步行通道。 |
| 4–5 | 重画锦里双柱牌坊，分别调整左街屋和右街屋。两柱及顶檐独立成形，右侧灯笼接回相应屋檐，门洞通透。 |
| 6 | 小吃铺老板、顾客、蒸笼、柜台整体缩尺，柜脚回到铺面，人物高度靠近同段街巷游客。 |
| 7 | 春熙路牌杆底落在铺砖，和绿篱错开。 |
| 8 | 去掉武侯祠后方原先额外出现的楼排，保留锦里左侧沿巷的低街屋。 |
| 9 | 重新生成远处橱窗前的小尺度人群，沿同一落脚线排布，逐组核对前后二排人物体量。 |

保留 43 个解锁 ID、价格及已有进度。GM 重置由试玩者在城市内选择并确认，退回该城门票和装饰的实付豆。

## 素材和摆放验收

[按层全亮回叠](review/full.png) · [武侯祠层组合](review/shrine-landing.png) · [武侯祠生成记录](source/wuhou-prompts.json) · [锦里生成记录](source/jinli-prompts.md) · [远景人物生成记录](source/horizon-prompt.md)

组装后核对门洞、门墙接缝、牌坊与屋檐、路牌杆底、麻将与茶舍净距和人物图层复用。实际 Cocos 的局部与完整画面同时供人工对照图2。

```sh
node docs/art-sources/utopia-chengdu-20261130/layered-regeneration-v3/assemble.cjs
node docs/art-sources/utopia-chengdu-20261130/layered-regeneration-v3/verify-placement.cjs
node scripts/prepare-footprints-art.js chengdu docs/art-sources/utopia-chengdu-20261130/layered-regeneration-v3/layers
```

## 三次复看与实际试玩

1. 按图2看地标、路面动线、近中远的大小关系和人流分布。
2. 放大看门洞、狮座、屋檐、柜脚和路牌杆底。额外收窄两座石狮的底座，保住底部落点和进门踏步。
3. 在实际 Cocos 中看空景、阶段切换、全亮及 43 个单层与 18 组交叠。用三种显示尺寸验收。独立账号另实点取消和重置，核对退款、重新购票点亮和分享。

[大屏全亮](../../../../output/footprints-chengdu-20261201-geometry/584-全亮.png) · [摆放检查](../../../../output/footprints-chengdu-20261201-geometry/geometry.json) · [合成验收](../../../../output/footprints-chengdu-20261201-geometry/compositing.json) · [GM 重置](../../../../output/footprints-chengdu-20261201-geometry/gm.json) · [从零实点](../../../../output/footprints-chengdu-20261201-geometry/chengdu-all-ui.json)
