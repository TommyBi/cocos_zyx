# 成都《茶暖戏正好》正式拆件

画面从茶园前排望向街口。视线经过近景添茶、麻将、戏台与糖画摊，再穿过锦里牌坊，落到远处的春熙路。画面左侧的武侯祠从独立门道进入。街口横枋题「锦里」，右侧蒸笼铺题「蒸坊」。[9:16 游戏母图](approved.png) · [牌匾放大图](plaque-detail.png) · [两处牌面与附件的像素比对](plaque.md)

戏台左侧的蓝灰衣人已按圈选移除。两位行人与摄影茶客之间露出原木花栏、绿叶和脚下石板。[本次局部修订与验证](../../../../output/footprints-chengdu-stage-person-removal-20261201/README.md)

## 素材与叠放

43 件沿用已有的购买 ID、顺位与单价。绘制次序按画面深度单独设置。点亮牌坊时，两根柱子和两座石础一同出现。戏台与其背后的摊位共用同一个街面坐标，各自保存被对方挡住的部分。人物的手、袖口、鞋底和竹椅边缘在各自图层上，牌友和添茶两人分别与本桌家具组成整件。

| 素材 | 可查看的内容 |
| --- | --- |
| [远景](sky/) | 春熙路楼宇、橱窗、IFS 熊猫和两侧树冠 |
| [街巷](upper/) | 武侯祠、锦里牌坊、街屋、灯笼、摊位与街上行人 |
| [茶园](lower/) | 草堂、戏台、演员、观众、麻将与前景添茶 |
| [花木与铺地](gardens/) | 庭树、园石、花圃及落在石板上的银杏叶 |
| [合成源文件](layers/manifest.json) | 两张底图及 43 张透明 PNG 的坐标、尺寸、绘制顺序和锁点 |

[净景](review/empty.png) · [按顺位点亮前 12 件](review/partial.png) · [全亮像素记录](review/pixel-check.json) · [遮挡面补画记录](补画记录.md)

## 本地试玩与复查

[从购票开始](http://127.0.0.1:7519/footprints-v4.html?city=chengdu&fresh=1) · [最后一锁](http://127.0.0.1:7519/footprints-v4.html?city=chengdu&completion=1) · [多轮画面复核](../../../../output/footprints-chengdu-rebuild-20261201/visual-review.md) · [每件价格](../../../footprints-chengdu-economy.md)

在仓库根目录运行以下两条命令可重做游戏素材。第一条需要 Pillow 和 NumPy，并会重新读回所有 PNG 与母图比对。第二条生成供城市服务读取的带版本文件名素材和首页掠影。试玩服务启动时读取生成后的清单。

```sh
python3 docs/art-sources/utopia-chengdu-20261201-new/production/assemble.py
node scripts/prepare-footprints-art.js chengdu docs/art-sources/utopia-chengdu-20261201-new/production/layers
```

合成复查使用项目命令 `npm run verify:footprints-compositing`，设置 `PREVIEW_FOOTPRINTS_TRIAL=1`、`FOOTPRINTS_CITY=chengdu`、本地 `FOOTPRINTS_ORIGIN`、`FOOTPRINTS_SOURCE_DIR`、`FOOTPRINTS_MASTER`，以及 `FOOTPRINTS_NATIVE=1`。独显、跨件组合及真实购买另见[遮挡复查脚本](verify-independent.cjs)和[购票、点亮与恢复脚本](verify-purchases.cjs)。
