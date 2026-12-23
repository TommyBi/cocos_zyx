# 成都足迹图层重建

[全亮重建图](chengdu-rebuilt-master.png) · [空景](review/empty.png) · [部分解锁示例](review/partial.png) · [43 个解锁图层](layers/manifest.json)

用户确认的 [图4](../chengdu-footprints-v6.png) 提供取景、布局、色彩和人物风格。重建由新画的天空、远处商区、地面、水面和低矮绿化开始。建筑外观、近景人物和行人密度随独立重绘有调整。完整重建图由实际运行所用的解锁图层回叠。

## 美术源件

- [图集](atlases/) 保存各次重绘输出。建筑、植被、人物、家具和道具各自有完整轮廓，遮挡处也画全。
- [独立 PNG](pieces/) 保存 56 张透明源件。三桌看戏茶席各由一张茶桌、两把竹椅和两张人物图组装。麻将桌有自己的四人四椅，糖画摊的摊位和人物也使用各自的源件。春熙路街牌和岔路牌分别显示在独立图层。
- [摆放配置](layout.cjs) 按实际地面和遮挡设置画布坐标、脚底影和绘制顺序。一个解锁组可合成多个源件。左前桌与岔路牌通过两张完整的透明图自然遮挡。
- [重建脚本](assemble.cjs) 读取独立透明源图、规范透明边、放置源件并生成无损底图和运行裁片。裁片和空景只读取新绘制的图层源。图4在这里用作美术参照。

## 解锁和试玩

共 43 项，保留原 32 项的 ID，新增 11 项。新增左侧大树、沿江花树、安顺廊桥、武侯祠红墙、锦里左／右街屋、草堂茅屋、草堂竹丛、木戏台、鹤鸣茶社和岔路牌。锦里匾额原解锁项扩展为完整牌楼与匾额，武侯祠匾额原项扩展为门楼与匾额。灯笼采用带底座的独立灯杆。开局三锁为锦里牌楼、左侧大树和草堂茅屋。

本机门票 100 颗、装饰合计 130 颗。旧试玩账号已购的装饰继续有效，原实付由存档保留。 [重建版从零试玩](http://127.0.0.1:7488/footprints-v4.html?city=chengdu&fresh=1) · [成都最后一锁](http://127.0.0.1:7488/footprints-v4.html?city=chengdu&completion=1)

## 复现验收

在仓库执行

```sh
node docs/art-sources/utopia-chengdu-20261130/rebuilt/assemble.cjs
node scripts/prepare-footprints-art.js chengdu docs/art-sources/utopia-chengdu-20261130/rebuilt/layers
```

固定画布为 942 × 1670。合成检查使用同一套运行裁片独立重读。真实 Cocos 核对 0/39/43 件和首页掠影，另在 390 × 844 与 320 × 568 下逐件隔离，交叉抽查糖画摊与店门人群、麻将单桌、春熙路牌与人流、相邻茶席与麻将、岔路牌与茶席、牌楼与远处游客及锦里多组行人。 [Cocos 合成报告](../../../../output/footprints-chengdu-rebuilt-20261130/compositing/results.json) · [独显组合报告](../../../../output/footprints-chengdu-rebuilt-20261130/interaction/isolations.json)

本地试玩入口完成门票、首批三件和刷新恢复验证。替换资源前后，原测试库的成都门票数量、解锁数量和累计实付一致。 [首批实点记录](../../../../output/footprints-chengdu-rebuilt-20261130/interaction/opening.json)
