# 足迹城市素材库

香港已于 2026-12-13 正式开放。[制作记录](hongkong/README.md) · [正式包读回回执](../output/releases/20261213-hongkong-live-r01/art-library-receipt.json)

西安已于 2026-12-12 正式开放。[制作记录](xian/README.md) · [正式包读回回执](../output/releases/20261212-xian-live-r01/art-library-receipt.json)

北京已于 2026-12-10 正式开放。[制作记录](beijing/README.md) · [正式包读回回执](../output/releases/20261210-beijing-live-r02/art-library-receipt.json)

武汉已于 2026-12-10 正式开放。[制作记录](wuhan/README.md) · [正式包读回回执](../output/releases/20261210-wuhan-live-r05/art-library-receipt.json)

上海已于 2026-12-10 正式开放。[制作记录](shanghai/README.md) · [正式包读回回执](../output/releases/20261210-shanghai-live-r05/art-library-receipt.json)

贵阳已于 2026-12-05 正式开放。[设计包与制作记录](guiyang/README.md) · [正式包读回回执](../output/releases/20261205-guiyang-content/art-library-receipt.json)

每座城市有一个可以独立解压的 ZIP。解压后直接取高清原图做新设计，或按原画坐标重新合成游戏画面。[城市目录](index.json) · [OSS 存储回执](oss-receipt.json)

| 城市 | 本地 ZIP | 本版内容 |
| --- | --- | --- |
| 重庆 · 朝天门的傍晚 | [20261203-r02](chongqing/packages/20261203-r02/chongqing-20261203-r02.zip) | 48 个游戏元素、江岸与坡道的高清局部、提审候选资源和价格 |
| 成都 · 茶暖戏正好 | [20261203-r02](chengdu/packages/20261203-r02/chengdu-20261203-r02.zip) | 43 个游戏元素、戏台茶席及街巷的高清稿、提审候选资源和价格 |
| 昆明 · 春城赶早 | [20261203-r02](kunming/packages/20261203-r02/kunming-20261203-r02.zip) | 32 个拆件、63 处讲解、9 幅高清局部原稿，7 处视频锁和完整候选运行配置 |
| 贵阳 · 把贵阳画进本子里 | [20261205-r02](guiyang/packages/20261205-r02/guiyang-20261205-r02.zip) | 18 个拆件、44 处讲解、祖孙写生高清稿和正式运行配置 |
| 广州 · 等你收腔 | [20261209-r02](guangzhou/packages/20261209-r02/guangzhou-20261209-r02.zip) | 18 个拆件、40 处讲解及正式运行配置 |
| 上海 · 下班，去江边吹风 | [20261210-r06](shanghai/packages/20261210-r06/shanghai-20261210-r06.zip) | 正式运行配置，含 30 组点亮、10 个视频点、43 处讲解、7 份高清原稿及逐项定价预览 |
| 武汉 · 龟山把风筝托起来 | [20261210-r06](wuhan/packages/20261210-r06/wuhan-20261210-r06.zip) | 正式运行配置，含修复后的桥船倒影与尾浪。保留 30 组点亮、9 个视频点和 48 处讲解。[江面对照](wuhan/review/20261210-r05/river-review.html) |
| 北京 · 胡同望国贸 | [20261210-r02](beijing/packages/20261210-r02/beijing-20261210-r02.zip) | 第十二稿，含 30 组点亮、10 个视频点、51 处讲解、20 份原稿及补画和 3 则故事。[验收记录](beijing/README.md) |
| 西安 · 等面的时候 | [20261212-r01](xian/packages/20261212-r01/xian-20261212-r01.zip) | 西北首站 B7 母图、26 组拆件、高清原稿、书包遮挡修复和正式定价 |
| 香港 · 海风吹过相纸 | [20261213-r01](hongkong/packages/20261213-r01/hongkong-20261213-r01.zip) | 港澳台首站天星小轮母图，22 组拆件、53 处讲解、3 则故事及正式定价 |

## 取哪份文件

| 包内目录 | 内容与用途 |
| --- | --- |
| `master/scene.png` | 当版完整无字定稿。适合整城展示与重新取景。 |
| `originals/` | 高清局部和造型稿，保留原文件像素。索引列出尺寸、原始文件名、SHA-256 和关联拆件。 |
| `layers/` | 无损空景分块和透明拆件。`manifest.json` 给出源像素位置、绘制顺序、锁点与尺寸。 |
| `config/` | `city.json` 是城市入口，`elements.json` 按稳定 ID 查询拆件、简介、高清原稿及故事。`stories.json` 收录标为创作提案的延展故事。`game.json` 记录目录状态、点亮顺序和对应阶段的游戏配置。 |
| `design/`、`authoring/`、`notes/` | 设计稿、补画、遮挡关系、取材和制作记录。资料原文中的项目链接可在原工程查阅。 |
| `runtime/` | 提审候选和正式版本均包含游戏资源清单及其引用的文件，保留原有内容哈希文件名。 |
| `inventory.json` | 按包内路径列出文件字节数和 SHA-256，可在换机或交接时验证。 |

例如，昆明展棚原图是 `kunming/originals/railway-exhibition-hall.png`，尺寸为 1402 × 1122。用于画面回叠的配准稿是 `kunming/authoring/underpaint/museum.png`。点讲解可以沿 `config/element-owners.json` 从展棚、米轨客车或参观者的讲解 ID 找到对应底景或拆件，再从 `config/annotations.json` 读取文案、反馈与资料出处。[站台高清原图](kunming/originals/railway-exhibition-hall.png)

## 新增和更新一座城市

1. 在 `city/<city-id>/` 登记 `sources.json`。列出本次定稿、无损拆件目录、设计资料和明确的包内目标路径。城市与元素沿用工程里的稳定 ID，局部原稿按主体用小写英文和连字符命名，例如 `railway-exhibition-hall.png`。游戏导出文件沿用原清单中的名称。
2. 将选定的高清输入以原始字节保存在 `originals/`，在 `originals/index.json` 填入语义名称、尺寸、来源名、摘要和关联元素。把已有的逐点讲解表与归属表纳入映射；只有拆件讲解时，像重庆和成都一样在 `descriptions.json` 以拆件 ID 登记。故事用独立 ID，在 `stories.json` 关联讲解或元素。来源中的事实与新增创作分别标明。
3. 归档版本按 `YYYYMMDD-rNN` 排列。同一设计后续补图、更新故事或进入正式目录时递增版本。定稿使用 `design-approved`，提审候选使用 `review-candidate`，正式上线使用 `production`，打包时从项目城市配置读取实际顺序、价格、视频锁和当前资源。
4. 在仓库根目录运行 `python3 scripts/city-library.py pack`。需要 Python 3.9+、Pillow 和项目使用的 Node。脚本逐像素回叠母图、核对资源哈希和关联 ID，再写入 `city/<city-id>/packages/<revision>/`。ZIP 旁边另有配置 JSON，可独立读取。
5. 更新 OSS 用 `python3 scripts/city-library.py publish`。脚本使用项目本机的 OSS 配置，按版本写入私有对象。每个文件都从 OSS 源站读回核对 SHA-256，先完成各城的 ZIP 和配置，再写城市清单与整批目录快照。已有全库回执后，更新一座城可用 `python3 scripts/city-library.py publish --city kunming`，会把其他城市已核验的版本带入新目录。中断后可用同一命令续传。游戏提审与正式发布继续使用项目的发布入口。

OSS 根目录为 `oss://tcjstory-cocos-zyx/cocos-zyx/city/`。按城市和版本取 ZIP、`config/` 和 `archive.json`。跨城目录快照存放在 `catalogs/`，本次快照的完整对象键见本地回执。历史版本保留，游戏运行时继续读取原来的 `footprints/v4/` 资源路径。
