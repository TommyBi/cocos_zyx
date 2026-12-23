# 北京 · 胡同望国贸 · 第十二稿

2026-12-10 正式开放的华北首站。按第十一稿上圈出的两个区域调整。早期版本单独留档。[正式版素材与验收](../../../../city/beijing/README.md) · [51 处讲解](guide.html)

[拖动对照第十一稿](index.html)　[高清长图](hutong-to-guomao.png)　[新版天际线](skyline.png)　[预览 30 组解锁](production/progression/index.html)

## 画面和建筑

[鸟巢与水立方](olympic-green.png)位于双塔下方，银杏遮住场馆基座。用蓝色不规则气泡纹和交织的银灰色钢梁区分两座场馆。造型参考[北京旅游网的奥林匹克公园建筑介绍](https://s.visitbeijing.com.cn/index.php/line/990)。

[国贸新老楼群](guomao.png)依照[中国国贸官网实景](https://www.cwtc.com/gmxzl.html)重画。前排保留两栋深茶色老国贸写字楼和中间的横向酒店，后排区分 [A 座的收分和浅色冠部](https://www.som.com/projects/china-world-trade-center-3a/)与 [B 座层叠的斜面和顶端支撑](https://www.som.com/projects/china-world-trade-center-3b/)。前排两座楼之间仍可看到中国尊。官网照片仅供画师核对建筑造型，未作为游戏贴图。

同一画面汇集北京多个方向的地标，采用插画构图，空间和距离经过压缩。

## 点亮方式

| 顺序 | 沿用的元素 ID | 同时出现的景物 | 费用 |
|---|---|---|---|
| 03 | east-glass | 国贸前后五栋建筑 | 4 颗开心豆 |
| 14 | west-office | 中央广播电视塔和水立方 | 模拟视频 |
| 29 | east-tower | 奥林匹克塔和鸟巢 | 模拟视频 |

第 24 组中国尊沿用原有形象，修正下部和未解锁天空的交界。总数和定价沿用北京第十稿，30 组中 10 组视频、20 组共 90 颗开心豆，另计门票 50 颗。预览不接入真实广告或在线账户。

## 原稿和复核

[来源、尺寸与摘要](originals/index.json)记录了从第十一稿裁取的两处参考区域。两张新局部均用内置 ImageGen 编辑，保留[完整提示词](originals/prompts.json)。[合成脚本](production/assemble.cjs)读取第十稿的空景与第十一稿的原画和图层，依原图坐标复原，依赖 pngjs 和 FFmpeg。运行脚本后可离线打开对照与点亮页面。

[逐像素结果](production/review/pixels.json)中，改动范围外像素差为 0。无损底图加 30 个点亮层，逐像素复原差为 0。测试所用手机尺寸均由本机浏览器模拟。

[Cocos 合成验收](production/review/results.json)通过。覆盖 0、26、30 组，画幅为 320 × 568、390 × 844 和 1882 × 3344。首页预览抽查了起点、起点亮帧、中途和终点，复核进入缩放及 3 组解锁淡入。首页沿用原裁切，部分高楼塔冠随画面移动出框，完整构图见全景。

[320 宽顺序试玩](production/review/play-small.json)和 [390 宽换序试玩](production/review/play-large.json)均获得 30 星，包含模拟视频、分享卡预览、重进续玩与新档检查。[素材校验](production/review/artifacts.json)核对了全部 50 个运行文件、旧点亮 ID 和定价。
