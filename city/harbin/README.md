# 哈尔滨 · 下着雪，吃根冰棍

## 2026-12-11 本机游戏试玩

[连看选城和全亮文案](http://127.0.0.1:7671/harbin.html?step=29&view=station) 会从哈尔滨选城页开始。点「前往 哈尔滨」，再点最后一把 9 豆锁即可看完。选城页与分享卡共用「就今儿吧，松花江边见！」。全亮后显示两行寄语。

> 咱俩说了八百回“改天见”，  
> 今天零下二十度，谁也没说改天。

[小屏实拍](../../output/harbin-trial/copy-320.png) · [长屏实拍](../../output/harbin-trial/copy-390.png) · [分享卡](../../output/harbin-trial/copy-share-390.jpg)

双击 [哈尔滨试玩.command](哈尔滨试玩.command) 或在项目根目录运行 `node city/harbin/trial.cjs`。启动器复用 `build/web-mobile` 的 Cocos 构建，本机端口为 7671 和 8271。首次打开会发放 180 颗测试豆并买好 50 豆通行票，剩余 130 豆可点亮全城。30 组中有 9 个视频点，选择「模拟观看完成」即可继续。

[继续试玩](http://127.0.0.1:7671/harbin.html) · [新开空景](http://127.0.0.1:7671/harbin.html?step=0) · [半城](http://127.0.0.1:7671/harbin.html?step=15) · [冰激凌亭亮起前](http://127.0.0.1:7671/harbin.html?step=26) · [最后一锁](http://127.0.0.1:7671/harbin.html?step=29) · [全亮](http://127.0.0.1:7671/harbin.html?step=30)

普通入口保留本机进度。带 `step` 的链接每次创建独立的测试存档。想从购票开始，可从 [游戏首页](http://127.0.0.1:7671/footprints-v4.html?city=harbin&fresh=1) 进入「足迹 → 东北 → 哈尔滨」。城市源配置保留 `trialOnly`，仅本机试玩快照开放，价格沿用设计草案。没有变更线上环境。

[游戏截图对照](../../output/harbin-trial/harbin-preview.png) · [无损拆件](../../docs/art-sources/utopia-harbin-20261211/round-05/production/runtime/layers/manifest.json) · [补画与提示词](../../docs/art-sources/utopia-harbin-20261211/round-05/production/plates/README.md) · [Cocos 合成检查](../../output/harbin-trial/cocos/results.json)

## 设计归档

[审图页](../../docs/art-sources/utopia-harbin-20261211/round-05/index.html) · [30 组点亮计划](../../docs/art-sources/utopia-harbin-20261211/round-05/production/groups.html) · [三则延展故事](stories.json) · [选稿与制作记录](../../docs/art-sources/utopia-harbin-20261211/README.md)

设计版本 `20261211-r01` 收录 A5 母图、五轮原稿与调整依据、56 条讲解、8 处固定底景、30 组点亮计划、补画说明、9 个视频点的预算草案与离线检查记录。价格暂按二线档计算。没有游戏运行资源，未变更服务端城市或价格目录。补画、透明拆件和游戏验收另起版本。

[下载设计包](design/20261211-r01/harbin-design-20261211-r01.zip) · [来源与哈希](design/20261211-r01/sources.json) · [私有 OSS 读回记录](design/20261211-r01/oss-receipt.json)

解压后打开 `harbin/design/round-05/index.html`。不用启动服务器，只有外部资料链接需要联网。
