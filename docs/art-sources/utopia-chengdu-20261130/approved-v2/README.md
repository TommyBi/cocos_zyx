# 成都足迹 · 图2原图还原

用户本轮附的图2是本版唯一验收母图。文件为 `exec-435d034a-6f1f-4e7b-a673-21ea437ef66f.png`，实画尺寸为 941 × 1671。装配前校验原文件 SHA-256。

[图2原件](approved.png) · [43 层全亮回叠](review/full.png) · [空景](review/empty.png) · [逐像素验收](review/check.json)

## 关键词与叠放

| 景深 | 关键词 | 提取的要素与叠放 |
| --- | --- | --- |
| 远景 | 春熙路、时尚与繁忙 | 商区立面和 IFS 熊猫设远景焦点。路牌与人流依距离错落，锦江廊桥在右侧辅助定位 |
| 中景 | 锦里市井、武侯祠历史 | 街巷连接春熙路，红墙、门楼、街屋和摊位沿街分层。糖画摊与店前游客允许自然交叠 |
| 近景 | 人民公园慢生活、草堂闲适 | 左侧茅屋竹丛，右侧鹤鸣茶社和变脸木戏台。观戏茶席、麻将、添茶前后错位，路牌引导左右，茶椅、手脚和壶杯要有明确接触 |

图2是构图、人物和笔触的验收基准。屋檐、路牌、摊棚和茶桌按原有空间叠放，单开时补齐显露的结构。仍可在红墙边行人独显图的发梢看到少量原背景边色。[制作弯路与后续规则](../../../footprints-city-playbook.md#成都复盘) · [数值评审表](../../../footprints-chengdu-economy.md)

## 可见像素和局部补画

全亮回叠的可见像素取自图2。街巷、人物可见五官、服装、姿态、灯笼和家具的原始位置参与回叠。两张净景只负责提供被撤去元素背后的天空、地面、房屋和水面。局部补画对齐未被遮挡的脸、衣服、桌椅和地砖，再用于被前景盖住的部分。

- 麻将桌和三桌茶席分别编组。独显时椅腿补到地面，相邻组按图2遮挡。 [麻将独显](review/individual/mahjong-table.png) · [相邻茶席](review/相邻茶席.png)
- 糖画摊与店门游客分开显示。补画被摊棚挡住的衣摆、裤腿和鞋。 [糖画摊独显](review/individual/sugar-art-stall.png) · [摊位与游客](review/糖画摊与店前人群.png)
- 春熙路牌和人物分层。岔路牌按图2位置叠在茶园前方。 [春熙路牌和行人](review/春熙路牌与行人.png) · [岔路牌和茶席](review/路牌与茶席.png)
- 左侧大树、红墙、两侧街屋、牌楼、草堂茅屋和竹丛、戏台与茶舍使用自己的图层。 [建筑层预览](review/建筑层.png)

保留现有 43 个装饰 ID 和试玩存档。复现时从 [布局](layout.cjs) 和 [补画文件](underpaint/) 生成无损底图和图层，再导出运行资源。

```sh
node docs/art-sources/utopia-chengdu-20261130/approved-v2/assemble.cjs
node scripts/prepare-footprints-art.js chengdu docs/art-sources/utopia-chengdu-20261130/approved-v2/layers
```

## 验收记录

重新读取两张底图和 43 张 PNG 图层。全亮重组与图2的全部 1,572,411 个 RGBA 像素一致。浏览器运行资源沿用游戏的 JPG 底图和独立 PNG 图层。

- 复核锦里街屋与行人、武侯祠门洞、茶席与戏台边缘。实际 Cocos 验收空景、39 件、43 件、三档显示尺寸和首页掠影。 [合成报告](../../../../output/footprints-chengdu-20261130-acceptance/compositing.json)
- 在 390 × 844 和 320 × 568 下分别显示 43 个单件，复查 8 组遮挡并验证完成分享。 [组合验收脚本](verify-cases.cjs) · [报告](../../../../output/footprints-chengdu-20261130-acceptance/individual.json)
- 从买票实际点亮 43 项，检查未点亮时可见的遮挡、重进和分享。铺砖的局部补画仍有少量色纹差。 [逐笔记录](../../../../output/footprints-chengdu-20261130-acceptance/chengdu-all-ui.json) · [24 件效果](../../../../output/footprints-chengdu-20261130-acceptance/阶段-24件.png)
