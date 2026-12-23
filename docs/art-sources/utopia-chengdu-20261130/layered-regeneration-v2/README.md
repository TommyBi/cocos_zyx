# 成都足迹 · 景深与落脚修订

以[审定图2](../approved-v2/approved.png)为布局参考，延续连续净景和独立透明原画。 [上一版本](../layered-regeneration-v1/README.md)

- 武侯祠重新生成了完整门楼和贴地台基。左右红墙翼各自摆位，墙面接入门楼，宽石阶正面接到铺砖。石狮和入祠游客按新台阶的有效边缘摆放。
- 春熙路远景分为橱窗前、广场和通往锦里的行进带。新增独立人物小组，先定落脚线，再定体量和方向。连接带绘在锦里屋檐和牌楼之后。锦里与武侯祠中景有 42 位独立角色，衣服、发型、动作和随身物各有区别。
- 四桌茶席与麻将组成前后错位的茶园。麻将整体往左收，保留桌椅、四位牌友和台阶外的通道。以 Alpha ≥ 64 计算，麻将和茶舍的最小共行横向净距为 55 个原生像素。
- 保留原来的 43 个解锁 ID、顺位、价格和已有进度。绘制层级按自然遮挡调整。

[全亮回叠](review/full.png) · [武侯祠门楼与台阶](review/shrine-landing.png) · [麻将与茶舍净距](review/mahjong-clearance.png)

## 源与验收

输入位于 `source`。新门楼、远景人群和中景人物使用内建 ImageGen 独立绘制。中景的具体人物、比例、落脚点及提示存入 [人物速查](source/midground-roster.json) 和 [中景提示](source/midground-prompts.md)。上层人群的 [构图提示](source/plaza-prompts.md) 和 [素材出处](source/provenance.json) 一并留档。

组装校验已标记人物层的源图重复、镜像及同一源区域的重复摆放。人物比例和相近衣着仍在全亮画面人工核对。运行合成在两档手机尺寸与原尺寸检查，分层的遮挡对照增加 584 × 903 视口。

```sh
node docs/art-sources/utopia-chengdu-20261130/layered-regeneration-v2/assemble.cjs
node docs/art-sources/utopia-chengdu-20261130/layered-regeneration-v2/verify-placement.cjs
node scripts/prepare-footprints-art.js chengdu docs/art-sources/utopia-chengdu-20261130/layered-regeneration-v2/layers
```

## Cocos 验收证据

实测 320 × 568、390 × 844 和 584 × 903 三种浏览器视口的全亮、43 个单层、15 组交叠与 500 × 400 分享。合成核对另外覆盖 941 × 1671 原图尺寸和两档手机视口的首页掠影。

[截图与合成报告](../../../../output/footprints-chengdu-20261201-depth/compositing.json) · [视口验收](../../../../output/footprints-chengdu-20261201-depth/visual-cases.json) · [净距与人物数据](../../../../output/footprints-chengdu-20261201-depth/geometry.json) · [全亮实景](../../../../output/footprints-chengdu-20261201-depth/584-全亮.png)
