> 2026-12-17 用户确认微信 `2026.12.17.02` 审核通过并授权发布配套后端。正式服已切到 `20261217-production-tasks-02`，与 Staging `20261217-staging-tasks-02b` 同一镜像。最终正式检查为 0，API 44、规则 34、库版本 20。原 26 张表全部保留，旧版每日四项与新版六项、收纳铺上手关、存档续玩和重复领奖均已验证。仅发布后端，尚未收到用户已发布本次前端的消息。前端沿用已通过审核的同一冻结包。服务器旧源码目录仍落后于实际镜像。[正式记录](../output/current-production-release.json) · [验收和回退](../output/releases/20261217-production-tasks-02/验收说明.md) · [微信冻结记录](../output/current-wechat-release.json)

> 2026-12-17 当前微信候选为 `2026.12.17.02`，已上传、冻结，尚未提交审核。Staging 为 `20261217-staging-tasks-02b`，正式服仍是 `20261217-production-tasks-01`，均为 API 44、规则 34、数据库版本 20。新版每日六项、收纳铺前两关、签到和奖励界面调整已进候选。微信模拟器验证过首页和六项任务，浏览器站点策略阻止访问公众平台，体验版指向和真机验收待核实。[提审说明](../output/releases/20261217-staging-tasks-02b/提审说明.md) · [当前候选](../output/current-wechat-release.json) · [正式记录](../output/current-production-release.json)。正式上线须在用户确认过审并明确授权后按[发布规范](release-policy.md)晋升本次验收的同一镜像，沿用同一冻结包。后端打包用明确的文件清单，切换前检查完整镜像，防止混入 macOS 隐藏文件。

> 2026-12-17 用户确认微信 `2026.12.17.01` 已过审并发布，正式后端 `20261217-production-tasks-01` 已晋升同一 Staging 镜像，API 44、规则 34、数据库版本 20。最终门禁返回 0。当前正式版每日四项。后续六项任务、收纳铺上手关和界面调整仍限本机。请从[当前记录](../output/current-production-release.json)、[正式验收与回退](../output/releases/20261217-production-tasks-01/验收说明.md)和[运行清单](../output/releases/20261217-production-tasks-01/runtime.sha256)核对基线。服务器旧源码目录落后，未用来重建。微信分发状态来自用户，未独立复验真机。

> 2026-12-17 本机 API 8133 已切换收纳铺上手关配置 7。第一关 9 块，第二关 3 层 18 块，每关 2 颗，第三关起保持原样。旧盘面重开切换新配置，已入账奖励不回收。[从首关试玩](http://127.0.0.1:7533/?localApi=1&home=1) · [原存档](http://localhost:7533/?localApi=1&home=1) · [调整与验证](night-buttons.md)。未更新 Staging 或正式服。

> 2026-12-17 [任务试玩](http://localhost:7533/?localApi=1&home=1) 使用 `build/task-rewards-20261217/final/web-mobile` 和本机 API 8133，沿用 `build/checkin-20261217/preview.sqlite`。任务奖励图标居中，数量使用乘号，新手详情仅保留居中的奖励框。签到和任务按钮增加按压回弹，签到上下均可领。每日任务保留四项，另从三项短任务中每天轮换两项，共 10 颗。查询与领奖带 `X-Daily-Tasks: 2` 返回六项，旧客户端继续获四项。[规则和验证](checkin-and-tasks.md)。仅本机，微信冻结版本未包含此次改动。

> 2026-12-17 微信开发版 `2026.12.17.01` 已上传、冻结。Staging 为 `20261217-staging-tasks-01`，API 44、规则 34、数据库版本 20。正式服仍为 `20261215-production-mood-shop-01`，API 43、数据库版本 18。未提交审核，尚未确认体验版指向或完成真机验收。[提审说明与回执](../output/releases/20261217-staging-tasks-01/提审说明.md) · [当前候选](../output/current-wechat-release.json)。旧局重放、十城快照和两档冻结首页验证通过。隔离验收挂载足迹目录时需保留 active 符号链接。审核通过且用户明确授权正式上线后，按发布规范检查、晋升同一 Staging 镜像并使用同一冻结包。

> 2026-12-17 主玩法首次复活改用固定两行的居中文案和加大的绿色主按钮，正下方居中显示纯文字「下次吧」。[正常试玩](http://localhost:7527/?localApi=1&home=1) 切至 `build/revive-20261217/web-mobile`，沿用 8127 和原有任务存档。[弹窗演示](http://localhost:7528/?localApi=1&autostart=1&toolVisuals=1&reviveDemo=1) 单独使用 8128 和 `build/revive-20261217/demo.sqlite`，模拟广告完成。用 `PREVIEW_PORT=7528 node scripts/verify-modal-audio.cjs` 复验。[触摸记录](../output/revive-20261217/browser-results.json)。未上传或部署，微信真实广告未验。

> 2026-12-16 本地增加七日签到、27 项新手任务和每日四项。Web Mobile 预览 7527 使用 `build/tasks-strip-20261216/web-mobile` 和本地 API 8127，独立库 `build/tasks-20261216/preview.sqlite`。服务端 API 44、规则 34、数据库版本 20，新增 `task_claims`、`task_clears` 和 `task_bombs`。旧存档的足迹和正式收纳铺进度有效，消行从本次功能启用后的有效结算开始计数。当前新手任务达标时由服务端在回执中附加 `beginnerCompleted`，客户端在原页面中央提示 2.1 秒，回首页点击打勾的横条直接领取。每日消除 500 行、引爆 100 枚炸弹、点亮 5 处、收纳铺通关 5 关各奖励 2 颗开心豆。顶部按已领奖励项数显示进度，数量角标叠在开心豆右下角。复活卡本地改为 5 豆，实际扣费取决于配套服务端，旧交易不重算。微信客户端版本与既有冻结包未动，尚未部署或上传，微信真机待验。[新账号试玩](http://localhost:7527/?localApi=1&home=1) · [原账号](http://127.0.0.1:7527/?localApi=1&home=1) · [功能说明](checkin-and-tasks.md) · [任务验收](../output/tasks-challenge-20261216/qa-final.log) · [商城验收](../output/shop-price-20261216/check.log)

> 2026-12-15 微信 `2026.12.15.01` 已由用户确认通过审核并发布。正式后端 `20261215-production-mood-shop-01` 已上线，使用同一 Staging 镜像，API 43、规则 34、数据库版本 18，十城内容未变。最终发布检查返回 0。后续从 [正式验收与回退](../output/releases/20261215-production-mood-shop-01/验收说明.md) 和 [当前记录](../output/current-production-release.json) 复核，勿用旧服务器源码目录重建。真机活动入口和真实激励视频未独立复验。

> 2026-12-15 提审准备时的开发候选 `2026.12.15.01` 已上传、冻结，Staging 使用 `20261215-staging-mood-shop-01`。正式环境未改动，未提交审核。微信模拟器加固版首页正常，自动点击活动中心未能打开抽屉，冻结的首页脚本在两档 Web 预览进入活动并播放音乐。体验版指向和真机入口、真实视频、震动尚待确认。详见[提审说明与备份](../output/releases/20261215-staging-mood-shop-01/提审说明.md)和[修复复验](mood-shop-cr-20261215.md)。本次隔离 Web 预览 7523 使用 `build/mood-shop-review/web-mobile` 和开发 API 8123，旧 7520 预览不含本轮修正。

> 2026-12-15 心情收纳铺已接入 M8 及选定音效。有声预览 7520 使用 `build/mood-shop-integrated/web-mobile`，与 7498 共用隔离开发 API 8118。当前有声版与 `build/mood-shop-audio-final/web-mobile` 构建一致。资源、录屏及复验见[活动说明](night-buttons.md)和[代码审查](mood-shop-cr-20261215.md)。视频奖励确认和过期等审查项仍待处理。未上传、部署或发布。

> 2026-12-15 本地 7498 已切到 `build/mood-shop-pull/web-mobile`，沿用开发 API 8118。活动抽屉使用 `drawerHandle`，点击节点仍为 `closeActivities`。在独立开发库运行 `scripts/verify-activity-controls.cjs` 验证按住、取消和再次收起。[录屏](../output/mood-shop-pull-20261215/pull.mp4) · [测试结果](../output/mood-shop-pull-20261215/test.log)。未上传或部署。

> 2026-12-15 此前本地 7498 使用 `build/mood-shop-portraits/web-mobile`，开发 API 8118 沿用 `build/night-mood/night.sqlite`。收纳榜接口新增 `footprintStars`，前 50 名与本人共用通用头像组件，保留活动自有圆章。[效果示例](../output/mood-shop-portraits-20261215/photos-390.png) · [活动说明](night-buttons.md)。未上传或部署。

> 2026-12-15 收纳铺震动已改源码，单独构建至 `build/mood-shop-audio/web-mobile`，原 7498 预览未替换。使用 `scripts/verify-mood-shop-haptics.cjs` 配合本地开发库复测。四首配乐、三组音效及结算原声都在[本地试听页](../output/mood-shop-audio-20261215/listen/v1.html)，等用户选定后再接入。[音源、动作时点及验证](../output/mood-shop-audio-20261215/README.md)。未上传或部署。

> 2026-12-15 此前本地 7498 使用 `build/mood-shop-endless/web-mobile`，开发 API 8118 沿用 `build/night-mood/night.sqlite`，仅本机开发进程启用 GM。收纳铺局内暂停键右侧的奖杯打开前 50 名，读取正式闯关记录。第 100 关后继续生成关卡。GM 可直接输入关号。客户端与服务端需配套，限流计数在进程内。详见[活动说明](night-buttons.md)及[局内排行榜示例](../output/mood-shop-endless-20261215/rank/demo-390.png)。未上传或部署。

> 2026-12-15 此前本地 7498 使用 `build/mood-shop-slots/web-mobile`，API 8118 沿用 `build/night-mood/night.sqlite`。本机开启 GM，倍速只影响盘面和自动取块。加满两格后按钮置灰，玩法提示待选。首关配置版本 4，其他关版本 5，客户端和服务端需配套。多片关卡时长增加，邻层混点的广告均值仍需关注。详见[活动说明](night-buttons.md)与[道具录屏](../output/mood-shop-speed-20261215/props.mp4)。未上传或部署。

> 2026-12-15 此前本地 7498 使用 `build/mood-shop-lab/web-mobile`，8118 沿用 `build/night-mood/night.sqlite`，仅本机开发进程启用 `ENABLE_GM_ROUTES=1`。收纳铺选关和自动推关从 GM 工具箱进入。独立开发库使用 `scripts/verify-mood-shop-gm.cjs` 复测五种策略。新活动卡片需提供循环 Spine，收纳铺拆件由 `scripts/build-mood-shop-banner.cjs` 生成。见[操作与验收](night-buttons.md)和[试玩录屏](../output/mood-shop-lab-20261215/shop-demo.mp4)。未部署、上传或发布。

> 2026-12-15 本地 7498 使用 `build/mood-shop-arrow/web-mobile`，隔离 API 8118 不变。横幅使用 ActivityControls.bannerAction，按钮随手指按压，点击仍由卡片统一接收。两档视口的取消、复位和入局已验证，未上传或部署。[按压效果](../output/mood-shop-arrow-20261215/entry.mp4)

> 2026-12-15 「心情收纳铺」本地 7498 使用 `build/mood-shop/web-mobile`，隔离 API 8118 继续使用 `build/night-mood/night.sqlite`。保留关号、Night 接口、进度和结算规则。首页分包按进入活动时机载入横幅、木柜台及独立透明店招。两档手机视口、首关结算与第 3 关模拟复活已验证，未上传或部署。[玩法与验收](night-buttons.md) · [入口和局内](../output/mood-shop-20261215/preview.png)

> 2026-12-15 本地 7498 使用 `build/night-handheld/web-mobile`，8118 使用原隔离数据库，未部署。活动入口换为掌机 Spine，首页资源路径和 UUID 不变。缓存填满即失败，只有 `revive` 奖励可以在满格时核销。复用主玩法复活视频位，凭证按活动局号、版本和用途区分。与满格同时清空的层在复活时补发。客户端与服务端需配套。详见[玩法与验收](night-buttons.md)。

> 2026-12-14 「烦恼不过夜」本地 7498 预览切到 `build/night-settlement/web-mobile`，8118 仍使用原隔离库，未部署。盘边无物理限位，同层同色。服务端最多下发四层可玩配置和一层 `preview` 轮廓。填满最后一格直接判负，开盒救场需在填满前操作。胜利逐关入账，关闭活动抽屉后合并播放主玩法飞豆动画。修改活动规则后，客户端和服务端需配套验证。详见[验收与复现](night-buttons.md)及[最新模拟](../output/night-settlement-20261214/rotation.md)。

> 2026-12-14 「烦恼不过夜」仅第一关升级为配置版本 4，首发两层，共三张板、九个心情块。第 2～100 关仍为版本 3，四层窗口不变。本机 7498 使用 `build/night-tutorial/web-mobile`，8118 沿用原隔离数据库。已验证首关引导、九块结算、第二关补层，未部署。[录屏](../output/night-tutorial-20261214/guide.mp4) · [活动文档](night-buttons.md)

> 2026-12-14 「烦恼不过夜」当前配置版本 3。7498 网页和 8118 隔离 API 本机联调，未部署。第 3 关起 26～28 层，重开旧局会重新生成布局并沿用奖励。四种取块策略与三种转盘方式共 3,600 局，详见[互动报告](../output/night-v3-20261214/index.html)和[复现步骤](night-buttons.md)。下方版本 2 数据仅供历史对照。

> 2026-12-14 本机 7498 已更新 1 秒入场与固定盘面，隔离 API 8118 开局计时已同步。单支点摆动限制见 `NightPhysics.ts`，新对照脚本见 `scripts/report-night-rotation.cjs`。上一版 900 局没有实际转盘。后续调难度请按[四种策略的 2,400 局对照](../output/night-spin-20261214/rotation.md)复核，尤其注意优先松开遮挡板的玩法。保留配置版本 2 与原订单规则，尚未部署。

> 2026-12-14 「烦恼不过夜」服务端关卡配置版本 2，已在本机 7498 预览和 8118 隔离 API 更新，未部署。保留旧局，异版本重开时重新生成布局并沿用奖励。满孔开新盒优先匹配暂存色。优先开盒的场均广告目标为简单 2、中等 3、困难 4，模拟结果与复现方法见[活动文档](night-buttons.md)。

> 2026-12-14 「烦恼不过夜」当前本地预览已移到 7498，隔离 API 8118，目录 `build/night-mood`。首批 100 关，四层滚动补发，开心豆仅由服务端结算。新增数据库版本 18，修改共享规则需运行 `npm run sync:engine`。详见[活动文档](night-buttons.md)与[900 局模拟](../output/night-100-20261214/report.md)。尚未上传或部署。

> 2026-12-14 本地 7496 已更新「烦恼不过夜」盘面。进关减速 1.5 秒，单指绕盘心拖动可以调整角度。物理世界使用盘面局部坐标，重力随角度反向调整。取消纸片矩形遮罩，右下紫板单钉摆动已在两种手机视口验收。[规则与录屏](night-buttons.md)

> 2026-12-14 本地 7496 的「活动中心」已接入首页分包 Spine 动画，按钮和裁切共用 `ActivityControls.ts`。遮挡反馈恢复为统一居中提示，播放前先回弹。触摸回归见 [verify-activity-controls.cjs](../scripts/verify-activity-controls.cjs)，[截图及说明](night-buttons.md)。未更新微信发布产物。

> 2026-12-14 本地 7496 试玩已更新「烦恼不过夜」遮挡与碰撞。四层纸片使用独立的 Box2D 世界，方钉为固定刚体，只有完全露出才能取。活动抽屉改为顶对齐横幅列表，后续从 `ActivityDrawer.ts` 的 `activities` 增加入口。新增物理回归测试与[本地录屏](night-buttons.md)。未改微信发布产物。

> 2026-12-14 微信 `2026.12.14.01` 已由用户确认审核通过并点击发布。正式后端已对齐，最终检查退出码 0。记录 `20261214-production-footprints-01` 关联原镜像 `20261210-shanghai-live-r05` 和十城快照 `20261213-hongkong-live-r01`。保留原 Compose、容器和数据卷。后续按 [正式验收记录](../output/releases/20261214-production-footprints-01/验收说明.md) 核对，勿用服务器旧源码目录重建。微信分发与真机表现未独立验证。「烦恼不过夜」仍仅本地试玩。

> 2026-12-14 「烦恼不过夜」仅在本地客户端接入，未改已冻结的微信开发版。独立 Web 试玩目录为 `build/night-preview/web-mobile`，本机端口 7496，隔离 API 8116。首页右侧「活动」进入，五组板形循环。两盒和三个道具使用现有道具视频位，网页为模拟观看，待微信真机验证。[玩法与验收](night-buttons.md)

> 2026-12-14 微信开发版 `2026.12.14.01` 已上传并冻结，任务 `4825755899426390028`。Staging 沿用 `20261210-shanghai-live-r05` 镜像和 `20261213-hongkong-live-r01` 十城快照。待选择体验版，真机复核足迹小芽书签、红点清零与切城流畅度。未提交审核，未变更 Production。后续正式发布沿用同一产物。[验收清单](../output/releases/20261214-staging-footprints-review-01/提审说明.md) · [发布约定](release-policy.md)

> 2026-12-13 足迹红点、首页「新」角标和切城过场仅在本地客户端实现，未上传、未部署。目录按正式可浏览城市计算，已读分环境、分玩家保存在本机。Web Mobile 已检查 320 × 568、390 × 844 两档尺寸，覆盖红点清零与新增、慢网连点、重试、回看、最后一锁、分享和继续出发。重新打开足迹仍读取目录。微信真机的显存和过场流畅度待复核。[运行说明](footprints-v4-runtime.md#资源加载与释放)

> 2026-12-13 香港正式开放。两环境使用[十城快照](../output/releases/20261213-hongkong-live-r01/cities.json)，SHA-256 为 `c31d9e4ac9efa7a47849f58a383abadbdb223b7fcad4d4fdcdcd2e96bb8087c2`。前九城逐项一致，实测旧进度、重复扣费、完整点亮、寄语与分享卡。正式服核验了 48 个 CDN 文件。此前九城快照 `9d6c4b688586c75095daf2b2f0df8739db5a2f9fcf2ef4b84ed6acf90c8dac67` 已备份到各环境发布目录，可按城市内容流程回退。[正式服读回](../output/releases/20261213-hongkong-live-r01/production-readback.json) · [测试服验收](../output/releases/20261213-hongkong-live-r01/staging-accepted.json) · [素材库回执](../output/releases/20261213-hongkong-live-r01/art-library-receipt.json)

> 2026-12-12 西安正式开放。两服现用 [20261212-xian-live-r01 九城快照](../output/releases/20261212-xian-live-r01/cities.json)，SHA-256 为 `9d6c4b688586c75095daf2b2f0df8739db5a2f9fcf2ef4b84ed6acf90c8dac67`。本次把西安加入原八城目录，保留原有服务镜像与微信客户端。购票、26 组点亮、存档重进及隔离回退测试已完成。回退目标为上一份八城快照 `d3b1993f98af2d593f6d3287bb9f4f8b01aa5c68d553d6088dfa731049259936`，备份见各环境发布记录。[正式服读回](../output/releases/20261212-xian-live-r01/production-readback.json) · [回退演练](../output/releases/20261212-xian-live-r01/transition.json)

> 2026-12-10 北京正式开放。测试服和正式服使用 `20261210-beijing-live-r02` 的[八城快照](../output/releases/20261210-beijing-live-r02/cities.json)，SHA-256 为 `d3b1993f98af2d593f6d3287bb9f4f8b01aa5c68d553d6088dfa731049259936`。服务镜像沿用 `20261210-shanghai-live-r05`，本次只更新城市数据与北京资源。下一座城市以线上实际目录为准。[正式服读回](../output/releases/20261210-beijing-live-r02/production-readback.json) · [素材回执](../output/releases/20261210-beijing-live-r02/art-library-receipt.json)

> 如需回退北京，先确认目标环境使用的仍是上述八城快照，再按[城市内容独立发布](footprints-v4-runtime.md#城市内容独立发布)在目标容器内执行 `node /app/src/footprints-release.js rollback 97efa502b24a4d197b253afbaa26ad62ddd7ba4ad0f3fe27bd05771ac9922b73` 恢复七城。保留玩家数据和两版资源，核对公开接口的 `X-Footprints-Revision`、服务状态与环境记录。

> 2026-12-10 武汉正式开放。内容版本 `20261210-wuhan-live-r05`，测试服和正式服均使用[七城快照](../output/releases/20261210-wuhan-live-r05/cities.json)，SHA-256 为 `97efa502b24a4d197b253afbaa26ad62ddd7ba4ad0f3fe27bd05771ac9922b73`。后端镜像沿用 `20261210-shanghai-live-r05`，微信客户端沿用 `2026.12.04.01`。服务器发布记录的 `cityContentReleaseId` 标识本次内容更新。武汉有 30 个点、9 处视频，含门票共 180 豆。北京仍在试玩，后续新增城市先读在线版本，保留所有已开放城市。[正式服读回](../output/releases/20261210-wuhan-live-r05/production-readback.json) · [测试服验收](../output/releases/20261210-wuhan-live-r05/staging-accepted.json) · [正式素材回执](../output/releases/20261210-wuhan-live-r05/art-library-receipt.json)

> 回退武汉前应确认目标环境仍在使用这份七城快照。按[城市内容独立发布](footprints-v4-runtime.md#城市内容独立发布)在目标容器内执行 `node /app/src/footprints-release.js rollback 7f0b00f6d241c92fe900dc162fc05a59f5e1f3f1a5149227e7de78efc86616a6`，核对公网响应头并同步内容记录。原六城快照和发布记录在 `/opt/tcjstory/apps/cocos-zyx/releases/20261210-wuhan-live-r05/backup-{staging,production}/`。保留玩家库，回退只切换城市内容。[正式服发布记录](../output/releases/20261210-wuhan-live-r05/production-release-record.json)

> 2026-12-10 上海正式开放。上海上线时的镜像版本为 `20261210-shanghai-live-r05`，Staging 和 Production 使用同一镜像和同一[六城快照](../output/releases/20261210-shanghai-live-r05/cities.json)，SHA-256 为 `7f0b00f6d241c92fe900dc162fc05a59f5e1f3f1a5149227e7de78efc86616a6`。镜像只替换 `src/footprints-cities.js`，支持三分之一和 30% 两种新配置，未配置的老城仍按 20% 校验。API 43、规则 34、schema 17 和微信客户端未变。武汉上线后仍沿用此镜像。[正式服读回](../output/releases/20261210-shanghai-live-r05/production-readback.json) · [测试服验收](../output/releases/20261210-shanghai-live-r05/staging-accepted.json) · [正式素材回执](../output/releases/20261210-shanghai-live-r05/art-library-receipt.json)

> 正式切换前的五城快照为 `819c1ca55a6269f21ea2fd6076b9cfa9927eade2ba9a25737dd28acbe295a52f`。若要回退此次开放，先核对线上仍是本次六城版本，再用现有容器的 `footprints-release.js rollback` 恢复五城，核对公网响应头后再按需回退镜像。数据库和镜像备份在 `/opt/tcjstory/backups/cocos-zyx-20261210-shanghai-live-r05/`。保留在线数据库和玩家后续进度。[正式服发布记录](../output/releases/20261210-shanghai-live-r05/production-release-record.json) · [数据核对](../output/releases/20261210-shanghai-live-r05/server-evidence/production-audit.json)

> 2026-12-10 北京《胡同望国贸》第十稿已归档为 `20261210-r01`。北京保留 `trialOnly`。本地候选从广州开放时的五城版本加入北京，30 组中 10 组看视频，含门票 140 豆。游戏环境尚未发布。经授权开放前先核对目标服务支持 `pricing.videoFraction` 的 `"1/3"`，并保留届时已开放的所有城市与点亮 ID。若目录有变，合并后重新冻结验收。[候选快照](../output/releases/20261210-beijing-r01/cities.json) · [验收记录](../city/beijing/README.md) · [私有素材库回执](../city/beijing/review/20261210-r01/oss-receipt.json)

> 2026-12-10 上海 r05 已修复跑者身后的护栏与石座接缝，保留旧版 14 个 ID。[护栏对照](../output/releases/20261210-shanghai-r05/promenade-comparison.png) · [旧档续玩](../output/releases/20261210-shanghai-r05/legacy.json) · [切换与回退](../output/releases/20261210-shanghai-r05/transition.json)

> 2026-12-09 广州已通过服务器内容更新上线，华南第一站开放。Staging 与 Production 使用同一份五城快照，摘要 `819c1ca55a6269f21ea2fd6076b9cfa9927eade2ba9a25737dd28acbe295a52f`。[正式服读回](../output/releases/20261209-guangzhou-content/production-readback.json) · [Staging 验收](../output/releases/20261209-guangzhou-content/staging-accepted.json)

> 2026-12-05 微信开发版 `2026.12.05.01` 已上传并冻结，待体验验收后提交审核。309 项客户端测试、105 项服务端测试和 Staging 验收通过，加固后的冻结包通过七环境路由复验。[提审说明](../output/releases/20261205-staging-avatar-review-01/提审说明.md) · [上传回执](../output/releases/20261205-staging-avatar-review-01/wechat-upload-receipt.json)

> 2026-12-04 17:52，Production 已晋升过审版 `2026.12.04.01` 对应的镜像，城市快照摘要为 `2f7264c6d119b17a3d29adbe5cc6ead2abf9e57b5aac311c6d0cfc823bbcd919`。正式库历史补星和门票核算已完成，开放服务后逐表核对了 21 张表。微信冻结包正式门禁通过，公众平台客户端发布状态待核实。[正式后端](../output/current-production-release.json) · [门禁回执](../output/releases/20261204-production-footprints/final-release-check.log)

> 2026-12-04 昆明城市页和点亮寄语已在 Staging 通过城市配置更新。正式发布时请核对并启用[本次验收的城市快照](../output/footprints-kunming-copy-20261204/cities.json)，摘要见 [Staging 接口回执](../output/footprints-kunming-copy-20261204/staging.json)。微信沿用冻结的 `2026.12.04.01`。

> 2026-12-04 最新微信开发版为 `2026.12.04.01`，已上传并冻结，待提交审核。Staging 已启用三城热更新快照、重庆免票、逐件计星和足迹榜；正式服当前仍为 API 41。正式发布需在审核通过且用户授权后，先晋升本次 Staging 镜像并验收正式库及三城快照，再复验同一冻结包。[当前候选](../output/current-wechat-release.json) · [提审与新增城市实测](../output/releases/20261204-staging-footprints-review-01/提审说明.md)

> 2026-12-04 当前本地为 API 43 / schema 17。重庆对所有账号免费，其他已上架城市每城 50 豆。本地 7496 试玩库已迁移，旧重庆实付按净额补退。线上发布与正式数据核算待授权。[新旧版本、断网和退款兼容](footprints-v4-runtime.md#重庆免票与线上线下数据兼容)

> 2026-12-04 本地已接入 API 42 / schema 16 的足迹自由选城、50 豆门票、花章进度、永久星数与足迹榜。迁移按真实元素和旧票实付补星、退差，已有重庆权益显式入库。生产与 Staging 尚未执行本次迁移，微信冻结候选为 `2026.12.03.03`。[本地验收](CHANGELOG.md) · [城市内容与数值](footprints-v4-runtime.md)

> 2026-12-03 本地首页足迹入口增高并与开始按钮居中对齐。点「待开放」站签和前往待开放下一站均提示「城市即将开放」，当前位置保留。六档首页布局、三城掠影及真实点击验收通过。微信候选仍为 `2026.12.03.03`。[本地试玩](http://127.0.0.1:7579/footprints-v4.html) · [截图及交互记录](../output/footprints-home-layout-20261203/)

> 2026-12-03 足迹三城内容配置与快照启用、回退工具已经本地验收。以后同玩法新城可复用现有客户端，首次使用需部署支持快照的后端。本次仅本地交付，Staging、Production 及微信候选 `2026.12.03.03` 仍沿用此前记录。[配置和操作](footprints-v4-runtime.md#城市内容独立发布) · [本地验收](../output/footprints-content-20261203/README.md)

> 2026-12-03 当前待提审开发版为 `2026.12.03.03`，微信上传任务 `4809908274722652167`。该版包含足迹重叠锁的顺序显示和新版打包设置。开发版已上传，冻结包已复验。微信真机加载耗时及真实广告待体验版验证。正式后端已运行同一昆明镜像，正式发布须在本版审核通过并获得授权后按发布规范复验。[提审说明](../output/releases/20261203-staging-locks-review-03/提审说明.md) · [发布规范](release-policy.md)

> 2026-12-03 用户确认审核通过并授权发布。正式后端已晋升昆明提审版本的同一镜像，三城视频解锁名额分别为重庆 10、成都 9、昆明 7。切换用时 5.5 秒，16 张表逐表一致，保留 350 个账号和 743 条续玩存档。微信冻结版 `2026.12.03.02` 的正式发布门禁已通过，公众平台发布状态待核实。[正式发布记录](../output/releases/20261203-production-kunming/release-record.json) · [冻结包复验](../output/releases/20261203-production-kunming/final-release-check.log)

> 2026-12-03 最新提审候选为 `2026.12.03.02`，微信上传任务 `4809694976311967744`。Staging 已验收昆明及三城 20% 向上取整的视频锁，公众平台状态为待提交审核。Production 当前为 `20261203-production-footprints-video`。审核通过且获得正式发布授权后，晋升本次验收的同一 Staging 镜像并复验冻结包。[提审记录](../output/releases/20261203-staging-kunming-review-02/release-record.json) · [代码审查](../output/releases/20261203-staging-kunming-review-02/CR.md)

> 2026-12-03 用户确认微信 `2026.12.03.01` 过审并授权正式发布。Production 已晋升同一 Staging 镜像，正式发布门禁为 0。旧客户端原价购买、新版视频解锁、历史进度与续玩已验收，微信公众平台发布状态待确认。[正式发布记录](../output/releases/20261203-production-footprints-video/release-record.json)

> 2026-12-03 足迹视频解锁的微信开发版 `2026.12.03.01` 已上传并冻结，任务号 `4809480313091538949`，待在公众平台提交审核。Staging 为 `20261203-staging-footprints-video-review-01`，切换前后 16 张表一致，旧版豆价、新版视频解锁和续玩通过验收。Production 当前为 `20261203-production-opening`。审核通过且获正式上线授权后，晋升本次 Staging 镜像，复核同一冻结产物。[提审说明](../output/releases/20261203-staging-footprints-video-review-01/提审说明.md) · [发布记录](../output/releases/20261203-staging-footprints-video-review-01/release-record.json)

> 2026-12-03 用户确认微信 `2026.12.02.01` 审核通过并授权上线后端。Production 已晋升过审镜像 `sha256:b6c177de24a3b46bac84ee4701ad2c973d89e0bd310b6c2fad6bf1d99309590d`。第 5、6 局及续玩通过生产副本演练，16 张表逐表一致。正式门禁退出码 0，微信客户端可发布同一过审版本。[正式发布记录与回退信息](../output/releases/20261203-production-opening/release-record.json)

> 2026-12-02 开局辅助分档已准备提审。微信开发版本 `2026.12.02.01`，上传任务号 `4808440800361725953`。Staging 为 `20261202-staging-opening-review-01` / API41 / V34 / schema15，实测第 5 局 15 步、第 6 局 10 步，切换前后 16 张表一致。待在公众平台提交审核。完整记录见[提审说明](../output/releases/20261202-staging-opening-review-01/提审说明.md)。

> 2026-12-02 用户确认微信 `2026.12.01.01` 已过审并授权后端上线。Production 已晋升同一审核镜像 `sha256:c8f728546c2fd76adde998cb59c742012d0d0610e78ad40451631377b7006ce7`，API41 / V34 / schema15。16 张表逐表一致。成都按二线档共 230 颗，重庆首站共 110 颗。正式发布门禁退出码 0，微信客户端待发布同一审核通过版本。备份、回退和验收见 `output/current-production-release.json`。

> 2026-12-01 成都足迹微信开发版本 `2026.12.01.01` 已上传，待在公众平台提交审核。Staging 镜像为 `sha256:c8f728546c2fd76adde998cb59c742012d0d0610e78ad40451631377b7006ce7`，生产当前仍为 11 月 29 日正式版。收到审核通过和正式上线授权后按项目规范晋升对应镜像及同一冻结包。当前提审事实见 `output/current-wechat-release.json` 和[提审说明](../output/releases/20261201-staging-chengdu-review-01/提审说明.md)。

> 2026-11-29 用户确认前端已发布并授权后端上线。Production `20261129-production-api41-footprints` 已晋升审核使用的同一 Staging 镜像，API41 / V34 / schema15。原有 13 张表逐表一致，保留 343 个账号、1,104 局和 553 条续玩存档。生产 HTTPS、足迹鉴权、GM 隔离、CDN 及共享网关已复核，冻结产物正式发布门禁退出码 0。当前镜像、备份和回滚记录见 `output/current-production-release.json`。

> 2026-11-29 足迹提审准备已完成。微信开发版本 `2026.11.29.01` 按标准命令通过双七环境门禁并上传，任务 `4804274922904764423`，待提交审核。Staging 为 `20261129-staging-footprints-review-01` / API41 / V34 / schema15，足迹 CDN 已验证，GM 接口返回 404，迁移前后 13 张原表一致。Production 当前为 API39。冻结产物与同一 Staging 镜像见 `output/current-wechat-release.json`，真机验收状态见 [提审说明](../output/releases/20261129-staging-footprints-review-01/提审说明.md)。

> 2026-11-28 足迹 V4 完成真实 Cocos 本地接入。试玩入口 `http://127.0.0.1:7486/footprints-v4.html`，隔离 API8099／API41／schema15，首次 35 豆。重庆是首期上架城市。稳定 ID 与素材按内容寻址、加载与 CDN 发布规则见 [足迹 V4 运行方案](footprints-v4-runtime.md)。仅本地构建。

> 2026-11-24 用户已确认微信 `2026.11.24.01` 审核通过并授权上线。Production 已晋升当次 Staging 的同一镜像，API39 / V34 / schema13，13 张表逐表一致，原 241 个账号、696 局、145 条续玩存档和 630 条结算保留。客户端兼容、线上健康、鉴权及两个 GM 404 已验收。正式发布门禁退出码 0，微信公众平台待点击发布同一审核通过版本。证据与备份入口在 `output/current-production-release.json`。

> 2026-11-24 最新提审准备已完成。微信开发版 `2026.11.24.01` 已通过标准 `release:wechat` 双七环境校验并上传，任务 `4796852568310300675`，待提交审核。Staging `20261124-staging-v34-review-01` / API39 / V34 / schema13 已通过 HTTPS 开局、续玩、幂等结算及高分防提前失败回归，原 105 个账号、395 局和各业务表保留。Production 仍是 API38 / V33。冻结包、Staging 镜像、备份和验收入口见 `output/current-wechat-release.json`，审核通过后仍按 `docs/release-policy.md` 晋升同一镜像并发布同一冻结包。

> 2026-11-21 提审与正式发布改为两套必跑检查。提审只使用 `npm run release:wechat -- <CLIENT_VERSION> "<说明>"`，构建前和上传前执行 `scripts/verify-release-procedure.js`，构建后与上传前仍执行七环境产物门禁。正式发布先执行 `npm run check:production-release -- <CLIENT_VERSION> --approved-by-user`：退出码 0 才能在微信后台发布冻结产物，退出码 2 必须先晋升同一 Staging 镜像，退出码 1 禁止发布。规范见 `docs/release-policy.md` 的「提审」「正式发布」。不要根据历史记录恢复固定 Staging 包。

> 2026-11-21 正式榜已按微信 openid 与 Staging 取较高分订正。6 个已有账号只改 `highest_single_game_score`，另新建 7 个有分账号；玩家 165→172，榜首为 YOYO-YIYI妈咪 41738，28660 现为第二。零分 Staging 账号和游客未导入，资产与对局未搬，Staging 未改。备份 `/opt/tcjstory/backups/cocos-zyx-score-merge-20261121`。下方“28660 最高分保持”是订正前的发布记录。

> 2026-11-21 最新正式发布：用户报告 `.06` 审核通过并明确授权后，Production 已完成 `20261121-production-api38-v33-clear-rounds`，API38 / V33 / schema13，与 Staging `20261121-staging-v33-review-14` 使用同一镜像 `sha256:5730ed6afb25…`。服务于 `2026-11-21T08:11:18Z` 完成切换，切换及清理 10.29 秒。事务清理 239 个 active 对局、93 个 checkpoint、11 个活动道具会话和 6 个活动奖励意图；随后实时只读复核仍全部为 0，165 个玩家、548 条历史结算、资产汇总及 28660 最高分保持，数据库完整性正常。Production 健康、鉴权、GM 隔离与共享服务通过；完整版本兼容性由同一镜像的 Staging 验收覆盖。当前入口 `output/current-production-release.json`，证据 `output/releases/20261121-production-api38-v33-clear-rounds/`。下一步仅是用户在微信后台发布同一个审核通过的 `2026.11.21.06` 产物，不得重新构建、换包或再次清理新对局。

> 2026-11-21 用户要求所有模型严格执行同一发布流程：`AGENTS.md` 与 `docs/release-policy.md` 已写死提审／正式同包规则，唯一构建上传入口为 `npm run release:wechat -- <CLIENT_VERSION> "<说明>"`。`scripts/verify-wechat-release.js` 在构建结束和上传前各执行一次，实际验证七种微信环境及好友 key，拒绝审核标记、版本不一致和缺省版本；禁止任何方式绕过。审核通过后先验收 Production，再发布同一审核通过产物。

> 2026-11-21 最新提审候选为微信开发版本 `2026.11.21.06`，已按唯一 `release:wechat` 标准入口重新干净构建并上传，任务 `4792407413457043462`；构建后和上传前两次七环境硬门禁均通过。用户明确指出不能使用此前 `.05` 提审，`.05` 已由 `.06` 替代并停止作为候选。提审与正式共用产物，不含审核标记，`develop/trial → Staging`，`release/未知/缺接口/异常 → Production`，好友 key 同步切换。Staging `20261121-staging-v33-review-14` / API38 / V33 / schema13 保持不变，客户端 286 项、服务端 86 项测试通过。入口 `output/current-wechat-release.json`，冻结产物 `output/releases/20261121-wechat-v33-routing-06/`，ZIP SHA-256 `6f80aba2dbbaf5676eb4acd6fe7619b42d515e4d121b0f081ca7b50cac0d7e7a`。Production 仍 `20261121-production-elapsed` / API37 / V32，未改；审核通过后先升级正式后端，再发布同一个 `.06` 产物。

> 2026-11-21 本地 V33 已核对并修复运行报错：超过 5000 分或第二轮减压回顶解锁四格，封顶普通排为 60% 四格／35% 三格／5% 短块；10000 分起常规涨行 1/2 交替，15000 分起固定双排。隔离预览必须显式设置 `DIFFICULTY_PROFILE_V33_PATH=docs/difficulty-v33-score-rise.json`（同时保留 V32 专用配置）。Scene 越界与 RepeatForever 嵌套刷屏已修复，284+85 测试、类型、双构建、GM 隔离和真实 Web 控制台通过，主包余 51 B。完整口径见 `docs/CHANGELOG.md` 顶部；仅本地，Production 仍 API37/V32。

> 2026-11-21 用户要求先修线上广告返回「保存时长异常」，再按正式方案上 Staging 并紧急提审。Production `20261121-production-elapsed` 已切换 3.75 秒，容器 `720e36ecac4a…`，镜像 `sha256:deab3ff60eec…`。保存时长允许超前墙钟 2 分钟。API37/schema13、GM 关闭、V32 配置和 28660 分保持。Staging `20261121-staging-v32-review-13` 使用同一镜像，容器 `94f4d5148f47…`，切换 2.98 秒。微信开发版本 `2026.11.21.01` 已上传，审核标记固定 Staging；前端从点击激励视频起冻结时长，关闭时扣掉观看和停留。说明 `output/releases/20261121-staging-v32-review-13/提审说明.md`。此前 Production `20261120-production-api37` 容器 `8f251e213da1…` 是这次热修前的版本。

> 2026-11-21 用户明确要求后端正式上线后，Production 已晋升 Staging 同一镜像：`20261120-production-api37`，API37/V32/schema13，容器 `8f251e213da1…`，镜像 `sha256:75a154bb94be…`。164 个账号保留，零分探针新增 13 次零分结算，28660 分仍在。最终切换 3.18 秒。该镜像随后被 `20261121-production-elapsed` 替换。微信提审包 `2026.11.20.12` 仍固定访问当时的 Staging；新的提审包是 `2026.11.21.01`。

> 2026-11-20 微信提审候选 `2026.11.20.12` 已上传并生成扫码预览，待用户提审。Staging `20261120-staging-v32-review-12` / V32 / API37 / schema13，仅 V32 新局读取加难专用出排配置。通过真实 HTTPS 开局、四格续局及 V5–V32 代表版本验收，原 87 账号与 345 局记录逐表一致。正式环境随后已升到 API37/V32。交付入口 `output/current-wechat-release.json`，说明位于 `output/releases/20261120-staging-v32-review-12/提审说明.md`。

> 2026-11-20 本地 Web 加难试玩 `2026.11.20.12` / V32 / API37。封顶且四格解锁后普通排采用 60% 四格、35% 三格、5% 短块。试玩 `http://127.0.0.1:7482/?localApi=1&home=1`，隔离 API8097，折线 `/difficulty-v32-harder.html`，报告 `/playtest-report.html`，配置 `docs/difficulty-v32-harder-peak.json`。32 局无广告终局中位 9,183 分、79 行，13 局达万分。16 局有广告全部跑到最终失败并严格重放，终局中位 36,737 分、30:54，每局广告中位 14 次。原始数据与候选对照位于 `build/preview-v32-harder-peak/`。

> 2026-11-20 本地 Web 试玩 `2026.11.20.11` / V32 / API37。封顶且四格块已解锁的普通排分三档，35% 四格、40% 三格、25% 短块，长块档每排仅一个长块。试玩 `http://127.0.0.1:7481/?localApi=1&home=1`，隔离 API8096。同源 `/difficulty-v32.html` 和 `/playtest-report.html`，配置 `docs/difficulty-v32-row-width.json`。无广告 32 局终局中位 12,934 分、104 行，20 局达万分。有广告 16 局逐局通过严格重放，终局中位 45,486 分、517 行，每局中位 13.5 次广告。原始数据位于 `build/preview-v32-row-width/`。

> 2026-11-20 本地 Web 试玩 `2026.11.20.10` / V31 / API36。封顶基础辅助率 5000 分 15%、6000 分 10%、7000 分起 5%，减压在当前档上最多加 20 个百分点。封顶后的广告清屏、气球、复活、广告魔法棒使用和广告闪电领取都会开启或重置本轮减压，回顶后下一次才进入下一轮。试玩 `http://127.0.0.1:7480/?localApi=1&home=1`，隔离 API8095。同源 `/difficulty-v31.html` 和 `/playtest-report.html`，配置 `docs/difficulty-v31-score-assistance.json`。无广告 32 局中位 91 行、20 局达万分。有广告 16 局终局中位 28:41、405 行，完整视频合计 218 次、单局中位 14 次。证据在 `build/preview-v31-score-assistance/`。

> 2026-11-20 本地 Web 试玩 `2026.11.20.09` / V30 / API35。前 15 次低难、第 20 次中档、第 28 次封顶。四格块在超过 5000 分或第二轮封顶后广告减压结束时解锁，随后封顶普通排四格概率 55%。配置见 `docs/difficulty-v30-score-wide.json`。试玩 `http://127.0.0.1:7479/?localApi=1&home=1`，隔离 API8094。同源 `/difficulty-v30.html` 和 `/playtest-report.html`。32 个种子无广告跑到死局中位 92.5 行，15 局达到 103 行。16 个有广告局共 208 次完整视频，每局中位 13 次、11–16 次，逐局严格重放通过。证据位于 `build/preview-v30-score-wide/`。

> 2026-11-20 本地 Web 试玩 `2026.11.20.08` / V29 / API34。恢复前 15 次有效操作低难、第 20 次中档、第 28 次封顶的开局曲线。封顶基础辅助排概率 15%，第二轮封顶后救场减压结束才允许封顶普通排带四格块。试玩 `http://127.0.0.1:7478/?localApi=1&home=1`，隔离 API8093。同源 `/difficulty-v29.html` 和 `/playtest-report.html`。普通及教学开局各 32 对，无广告普通局中位 108.5 行、25 局达到 80 行。有广告 16 局全部失败并通过严格重放，首次广告中位 3:11、61.5 行，四格首次出现中位 7:13、110 行。原始数据和验收位于 `build/preview-v29-action-opening/`。

> 2026-11-20 本地 Web 试玩 `2026.11.20.07` / V28 / API33。第二轮封顶后广告救场减压结束才解锁四格宽色块。头两轮分别消 6、5 行回顶，开局及未解锁时限三格。配置继续用 `docs/difficulty-v27-higher-peak.json`。试玩 `http://127.0.0.1:7477/?localApi=1&home=1`，隔离 API8092。同源 `/difficulty-v28.html`、`/playtest-report.html` 有全周期和 V27 对照。32 对无广告中位 64.5 行，13 局达到 80 行。16 局严格重放通过，首次广告中位 1:58、30 行，15 局见到四格块，首次出现中位 5:51、77 行。原始数据和验收证据位于 `build/preview-v28-delayed-wide/`。

> 2026-11-20 本地 Web 试玩 `2026.11.20.06` / V27 / API32。封顶基础辅助 15%，封顶普通排四格宽概率 55%。后端参数见 `docs/difficulty-v27-higher-peak.json`。试玩 `http://127.0.0.1:7476/?localApi=1&home=1`，隔离 API8091。前后三张对照指标与 16 局逐局明细在同源 `/playtest-report.html`，全周期比较在 `/difficulty-v27.html`，原始模拟和浏览器验收在 `build/preview-v27-higher-peak/`。16 局最终失败并逐局严格重放，首次广告中位 1:18、结束中位 54:32。模拟估时每次拖拽 3 秒、广告确认 5 秒。

> 2026-11-20 本地 Web 试玩 `2026.11.20.05` / V26 / API31。三道具统一哑光底板，间距加宽。倒计时清屏和普通热气球至少第 8 排，从本局第一次免等待，后续使用 20 秒冷却。入口 `http://127.0.0.1:7474/?localApi=1&home=1`，隔离 API8089。390×844 与 320×568 截图及真实棋盘验证位于 `build/preview-v26-rescue-eight/`。V25 试玩及原存档仍在 7473。

> 2026-11-20 本地 Web 试玩 `2026.11.20.04` / V25 / API30。累计消满 5 行封顶出排，首个自然闪电在 15 行，后续每 25 行。第三道具共用魔法棒视频位，原子确认并记录随机转化，限 5 次。入口 `http://127.0.0.1:7473/?localApi=1&home=1`，隔离 API8088，折线及验收证据在 `build/preview-v25-lightning-tool/`。269/82 项测试通过，真实浏览器验证 5 行封顶、广告关闭与完成、呼吸气泡、续玩和点按放电。微信提审候选仍为 V22。

> 2026-11-20 本地 Web 试玩 `2026.11.20.03` / V24 / API29。封顶前的广告救场照常兑现，出排继续爬坡，封顶后新开减压波段按 6→5→4→3→2 行递进。第 20 次有效广告救场结算锁封顶，现有广告救场每局最多 9 次，20 次通过边界测试。入口 `http://127.0.0.1:7472/?localApi=1&home=1`，隔离 API8087。真实棋盘两波 6/5 行与严格重放一致，证据在 `build/preview-v24-ad-relief/`。微信提审候选为此前 V22。

> 2026-11-20 本地 Web 试玩 `2026.11.20.02` / V23 / API28。累计每消满 15 行发一个闪电，其他出排参数使用 V22 默认值。入口 `http://127.0.0.1:7471/?localApi=1&home=1`，隔离 API8086；真实浏览器第 15 行在下一排看到预告，入场后刷新续玩成功。测试与预览产物在 `build/preview-v23-lightning/`。本轮只做本地试玩，用户体验后决定是否更新提审包。

> 2026-11-20 V22 提审候选已准备，微信开发版本 `2026.11.20.01` 已由 CI 上传并生成扫码预览，待提审。Staging 为 `20261120-staging-v22-review-01` / API27 / V22 / schema13，高难期救场默认 6 行减压。迁移保留原 84 账号、337 局及全部业务列。编译包四种环境固定访问 Staging，Production 当前 API26/V21。发布入口 `output/current-wechat-release.json`，说明 `output/releases/20261120-staging-v22-review-01/提审说明.md`。真机广告和审核端实际进入待实测。

> 2026-11-20 用户报告前端已发布并授权正式上线后，Production 已晋升 Staging 同一镜像：`20261120-production-api26`，API26/V21/schema12，容器 `7e9b7a6d5c5a…`，镜像 `sha256:f38d0176811c…`。164 个账号保留，零分探针新增 6 次零分结算，28660 分仍在。切换 4.52 秒。Staging 容器和网关未变。备份 `/opt/tcjstory/backups/cocos-zyx-production-20261120-production-api26`，入口 `output/current-production-release.json`。提审包 `2026.11.19.05` 若仍带审核标记，会继续访问 Staging；Staging 与 Production 现为同一镜像。

> 2026-11-19 提审候选已收口：`20261119-staging-v21-review-05` / 客户端 `2026.11.19.05` / API26 / V21 / schema12。Staging 已切换，78 账号与 329 局及全部业务表摘要保持；Production 仍 API20，网关未改。微信开发版本已由 CI 上传，总包 8,436,385 B，审核路由四种环境都进 Staging。尚未提交审核。请在公众平台选择该开发版本提审，不要上传优化前的 `build/wechatgame` 旧内容；当前 `build/wechatgame` 已与冻结目录逐文件对齐。说明 `output/releases/20261119-staging-v21-review-05/提审说明.md`，入口 `output/current-wechat-release.json`。正式上线仍须另打未固定 Staging 的包，并等审核通过后按 `docs/release-policy.md` 协调 Production。

> 2026-11-18 本地 V16 / API21 / schema12：普通救场从开局或退场后 20 秒自动检查，不符合再等 20 秒；从底部第 7 排起不看分数，倒计时清屏与普通气球交替，各最多 4 次。复用原救场效果，V15 及更早旧局不切规则，免费暖心气球优先。未部署、未上传。

> 2026-11-18 用户确认前端已审核通过发布后，明确授权Production升级，已完成 `20261118-production-api20-135431`：API20/V15/schema12，与Staging同一镜像。77镜像测试、真实库全表迁移演练、正式HTTPS V5–V15/续玩/奖励/双榜/鉴权通过；157账号及全部旧业务数据保留，28660分保持，仅复用零分探针验证。当前正式入口 `output/current-production-release.json`，说明 `output/releases/20261118-production-api20-135431/发布说明.md`。Staging/网关/其他服务不变，未改前端。下方Production仍API18/未晋升为历史状态；审核通过且用户明确正式上线的发布约定仍有效。

> 2026-11-18 用户纠正发布时序：新功能提审准备仅Staging；审核通过且用户明确正式上线后才协调兼容旧客户端的Production发布。历史“提审前必须升级Production”要求作废，以 `docs/release-policy.md` 为准。Production复查仍原API18/容器/镜像，未晋升。当前v05审核路由未实测，开发/体验走Staging不代表审核路径已验证，应补齐隔离验证而不是提前改生产。

> 2026-11-18 Staging已准备 `20261118-staging-v15-review-025145` / 微信v2026.11.18.05，API20/V15/schema12；开发版本已上传并生成扫码包，未提审。连击音量小幅增加，所有前述待验收优化均包含，原68玩家及全部旧行保持。本地235+77/镜像77测试、HTTPS V5–V15与双榜/续玩/奖励、CDN11文件通过。当前入口 `output/current-wechat-release.json`；说明 `output/releases/20261118-staging-v15-review-025145/发布说明.md`。Production仍API18/V13，提审准备不升级Production；正式发布窗口才协调配套API20后端。readyForSubmission=false的原因改为审核路由未验证与真机/后台待验收。真机广告/音乐中断/冷恢复待验收。

> 2026-11-18 最新本地候选 `v2026.11.18.04`：用户否定v2连击音色变尖、不再温柔可爱。四段重做v3，使用v1同一女声，统一自然音高，不做移调或固定音高拟合，移除叠音和铃音，柔化上中频；以节奏/力度区分层次。新路径避免旧缓存，效果页顶栏v04，音色仍待用户试听。13项音频回归、Web/微信构建及真实WebAudio输出证据 `output/combo-voice-v3-20261118/`，原始/配方 `docs/art-sources/audio/20261118/combo-voice-v3/`。继承V15/API20/schema12及下条功能，无后端改动、无部署/上传。

> 2026-11-18 本地候选 `v2026.11.18.03` / V15 / API20 / schema12：四级连击重做v2女声，降低首级并拉开级差，后两级增加轻叠音/温和短铃尾音，新资源路径；用户已确认v1可播放但层次不足。超越播放用户欢呼，头像二维纸彩带/彩纸/小金星同长2.873469秒且渐隐；倒计时清屏用新闪电声，暖心爆破用魔法棒声，music原件保留/effects原字节预载。新局10行一闪电，V12–V14旧局保留20行且可续玩；API20新增能力校验，结构不变。235客户端+76服务端全量、兼容测试所在7项、三尺寸真实WebAudio及动画、类型/双构建/GM隔离通过，当前服务端共77项。正常7467/效果7468 v03、隔离8085原预览库。仅本地，未部署/上传/CDN；真机和女声主观效果待验收。说明 `docs/rank-audio-v15-2026-11-18.md`，产物 `output/rank-audio-20261118/`。

> 2026-11-18 本地候选 `v2026.11.18.02`：广告关闭/微信音频中断结束恢复BGM，针对失效原生轨做一次缓存重建并复查；按住/拖拽显示淡色目标列，松开/锁输入立即清理，位于棋盘上色块下。Wow/Good/Great/Perfect 已生成并接入四级递进女声，备用欢呼/闪电声不接入；死亡最终结束停BGM、播用户结束声、1秒后弹结算，提交不延迟。233+76测试、类型/资源/双构建/GM隔离及三尺寸Web通过；真机广告和女声音色待验收。详情 `docs/audio-drag-2026-11-18.md`，证据 `output/audio-drag-20261118/`。继承下条V14/API19/schema12和隔离预览端口，无部署/上传/生产修改。

> 2026-11-18 本地候选`v2026.11.18.01` / V14 / API19 / schema12：领取后直接选道具目标，锤/棒各视频3次，新局普通救场CD30秒，首页开始/网络恢复直接续玩无普通提示，气球弹窗正文按钮净间距48。兼容V13及更早开局/恢复/重放，旧局棒1次/CD60秒。隔离8085、正常7467、效果7468；功能未部署、未上传微信。仅按用户授权修正生产原第三名“就不告诉你”8470→28660（现第一），只改一个分数字段，其他行字段完全一致，备份`/opt/tcjstory/backups/cocos-zyx-score-correction-20261118-0131`，证据`output/ux-fixes-20261118/`；生产镜像及发布指针不变。

> 2026-11-18 Production热修复 `20261118-production-reward-fix-0052`：修复严格重放误要求清屏补4排而拦截局内分享/视频；仍API18/schema12/V13，仅一处服务端判定，无前端重发。227+75及镜像75测试、故障局隔离副本、线上奖励/进度恢复观察通过，用户真机确认分享和视频均恢复，切换数据摘要完全一致。Staging尚未含本修复。以 `output/current-production-release.json` 和新发布说明为准。

> 2026-11-18 Production 已按用户授权升级 API18/schema12/V13（`20261118-production-api18-000901`），与 Staging 同镜像；154个旧玩家与全部旧记录保留，2人旧道具返51豆。227+73及实际镜像73测试、正式HTTPS V5–V13/续玩/奖励/双榜/隔离通过。入口 `output/current-production-release.json`，详见 `output/releases/20261118-production-api18-000901/发布说明.md`；用户报告前端已发布，Agent未改前端或独立核实正式版本。下方 Production仍API13、提审前升级 等描述均为此前历史状态。

> 2026-11-17 最新客户端 `v2026.11.17.08` / API18 / schema12 / V13：Staging 已是这版。当前规则必须使用安全协议；广告/分享/道具奖励先领取服务端意图，观察时间到了才能确认，不能代替广告平台验签。旧会话失效后不能保存或发奖，省略会话不能重开掉未结算局，并发保存不会回退更长进度。重放在限时工作线程。风险事件只供人工复核和离线导出，不自动封号。生产新登录要求微信，旧设备首次绑定须持有原令牌。本地提审包在 `output/releases/20261117-security-audit-173734/wechatgame.zip`，尚未上传或提审。正式版仍连 Production API13，提审前必须先升级正式后端。按钮不再叠加表情，追赶文案两侧线条脸保留。

> 2026-11-17 最新本地客户端 `v2026.11.17.07`：追赶末行“这怎么能忍！”两侧各一个可怜线条脸，行距52/正文框148；广告复活右侧加不服气脸，“不需要”右侧加灰心丧气脸，均可可棕手绘线条，保留视频图标。专用31/32不进入普通棋盘1–30随机表情。227+69测试、类型/双构建/GM隔离与三尺寸12场景通过，证据 `output/revive-expressions-20261117/`；V13/API17/schema11、声音、原动作与输入保护不变，未部署/上传。7466“追赶示例”可看。

> 2026-11-17 最新本地客户端 `v2026.11.17.06`：气球“棋盘太挤？我来炸个场！／随机投弹，炸开周围色块！”；广告复活用本局真实榜单最近目标、超越分差三行提示，长名省略/无自动短行，缺榜/榜首正确退化。视频/用卡均为对应图标+“复活”，卡片与左侧“下次吧”字体/缩放一致。227+69测试、类型、双构建/GM隔离及三尺寸12场景通过，证据 `output/modal-copy-20261117/`。V13/API17/schema11与原规则/声音/输入保护保持；未部署/上传。7466本地效果页新增“追赶示例”，示例小熊不会进入正常游戏或微信产物。

> 2026-11-17 最新本地客户端 `v2026.11.17.05`：复活卡左按钮“下次吧”（动作仍结算退出），复活卡/气球按钮96高、32净间距；气球新两行文案“给我一次机会，我将帮你重新找回自己！”，更大紧凑，帮帮我左视频/右可怜表情并存。用户sound_bomb/sound_sd原字节移入effects分包，分别接炸弹/放电，原件及退役音效留档 `docs/art-sources/audio/20261117/`；7466新增单独试听按钮。225+69测试、类型、双构建/GM隔离、三尺寸弹窗与音频字节一致验收通过，证据 `output/modal-audio-20261117/`。V13/API17/schema11与2/3秒/多触点保护不变，未部署/上传/改发布入口。

> 2026-11-17 最新本地客户端 `v2026.11.17.04`：放电与环绕离子缩为2/3秒，增加effects分包短点击声（炸弹点击/放电触发）。锁定时主动取消旧色块/道具拖拽，按初始触点ID隔离多指，停用/离开父节点丢弃过期事件；放电、炸弹尾部各自持有输入锁，防止逻辑先结束时穿透。225+69测试、类型检查、双构建/GM隔离与9组Web多触点仿真通过，证据 `output/lightning-input-20261117/`。仍是V13/API17/schema11，正常7465/演示7466刷新可见；未部署、上传或改发布入口。下条1秒为此前版本。

> 2026-11-17 最新本地候选 `v2026.11.17.03` / V13 / API17 / schema11：特殊块在下一排随机8列预告并随底部升起，不改已有块；闪电改紫色/薄荷白分叉标记与循环扫光，随机最多5块、长块拆分/单格击碎、电弧与目标游走离子持续1秒，炸弹/闪电连锁唯一计奖。广告按钮左侧视频图标，用卡/重试左侧复活卡图标。保留旧V12及此前恢复重放、数据代际及前序首页/道具/续玩；本地正常预览7465、效果体验7466、隔离API8084，旧8083未改。Staging仍API16、Production仍API13，未部署/上传/提审或更新微信入口。规则 `docs/gameplay-v13-2026-11-17.md`，验证与截图 `output/lightning-v13-20261117/`；后续先API17再发V13客户端，Web模拟不代表真机广告验收。

> 2026-11-17用户反馈后，本地前端候选 `v2026.11.17.02` 优化闪电格块体/高光/常亮大闪电，去掉圆片、提亮电弧及矢量加号，领奖确认后对应图标上方增加“点击使用”气泡。规则/后端无变化，Staging仍API16。真实交互预览7464、证据及扫码/ZIP在 `output/tool-visual-polish-20261117/`；仅扫码预览，未上传新开发版、提审或更新原发布指针。此前开发版 `.01` 不包含此次视觉修订。

> 2026-11-17已按用户授权部署Staging `20261117-gameplay-v12-132009`：v2026.11.17.01 / V12 / API16 / schema11，微信扫码与开发版本上传完成，未提审。原64玩家及全部旧局/结算/道具凭据保留，6个测试服账号旧工具共返24豆；仅新增两个归零隔离验收账号。Production仍API13、网关及其他服务不变，正式提审前须同步API16。当前入口 `output/current-wechat-release.json`，交付、备份和真实运行指纹见 `output/releases/20261117-gameplay-v12-132009/发布说明.md`。以下本地候选未部署描述为此前历史状态。

> 2026-11-17新增本地候选 `v2026.11.17.01` / V12 / API16 / schema11，尚未部署或上传。新增闪电格、锤3次分享/棒1次视频且资格绑定本局、独立广告位、普通救场各4次、主线自动/断网续玩。商城仅体力/复活卡；历史锤棒每件返3豆，迁移与凭据原子，不更换数据代际或重置旧玩家。旧V2–V11重放、V5–V11开局及既有首页/好友榜/复活卡均保留。交付与边界 `docs/gameplay-v12-2026-11-17.md`，证据 `output/gameplay-v12-20261117/`；旧发布指针未更新。

> 2026-11-17 Staging已发布 `20261117-revive-card-084636`：v2026.11.16.04 / V11 / API15 / 结构10，保存续玩和复活卡已可联调。原62玩家、282局、77结算、38道具流水完整保留；Production仍API13且未改。204客户端+66服务端及实际镜像66测试、线上购卡/用卡/恢复/最终结算与旧协议/双榜通过。微信99文件ZIP和临时扫码二维码见 `output/releases/20261117-revive-card-084636/发布说明.md`，入口 `output/current-wechat-release.json`；未上传开发版本或提审，正式发布前先升级Production至API15。本地7458已恢复。以下仅本地/未部署描述为历史记录。

> 2026-11-17 当前本地候选 `v2026.11.16.04`，V11/API15/结构10：用户已认可第二款复活卡，25豆换1张，商城四商品滑动列表。首次沿用广告/分享复活，再次失败有卡可消耗1张额外复活一次；无卡或本局已用卡则直接结算。服务端核验失败状态/前缀/会话/重放，扣卡、使用凭据和完整复活存档原子保存，结算核对凭据，丢响应及冷恢复不重复扣卡；V10保存局仍可恢复结算并保持一次复活。204客户端+66服务端、类型/引擎一致性、双构建/GM隔离及三尺寸真实隔离API界面流程通过，页面异常0。主包2.73MiB，effects2.88MiB、home3.74MiB。原7458/8080本地预览已更新且旧数据逐表完整保留；说明 `docs/revive-card-2026-11-17.md`，证据 `output/revive-card-20261116/`。未部署线上或上传微信，后续须先API15后端再前端；真机广告/杀进程/双设备待验收。下方待审美术及API14条目为历史状态。

> 2026-11-16 新需求待美术确认：复活卡售价25开心豆，每局首次仍广告复活，之后有卡可消耗一张额外复活一次、无卡直接结算，结算核验覆盖用卡。用户明确先审美术，再实现功能；候选和提示词在 `docs/ui-concepts/revival-card-20261116/`。目前仅设计图，未改玩法/商城/后端或接入资源。

> 2026-11-16 首页示意补充：棋盘与豆子间距约109→36设计像素，豆子下移11并按棋盘实际高度居中，移除示意区余额及刷新引用；顶部真实余额与飞入动画保留。类型检查、双构建/GM隔离、三尺寸布局和收集落点/摇晃复位通过，证据 `output/home-demo-layout-20261116/`（隔离模拟好友）。本地刷新可见，未上传或部署。

> 2026-11-16 结算局部优化：开心豆与数量按实测文字宽度紧凑居中，固定10设计像素间距，长数量整组适配；两种鼓励文案均移除末尾句号。类型检查、Web/微信构建、GM隔离与三尺寸×零豆/普通/五位数量九场景通过，证据 `output/settlement-spacing-20261116/`。本地预览刷新可见，未上传或部署。

# 烦恼排排消 · 当前工程交接

> 供新接手的 agent 快速了解：现状、架构、数据流、部署方式、踩过的坑。
> 更新时间：2026-10-29。

> 2026-11-16 最新本地候选 `v2026.11.16.03`：未结算局按完整操作本地保存、每100次同步，暂停/后台/网络恢复补存；API14/结构9新增round_checkpoints，不更改旧玩家数据或旧结算协议。恢复需要后端核验本地尾部和已确认前缀，按代次/幂等ID更新会话，旧会话保存/道具/结算拒绝；不额外扣体力，不在保存时发资产。启动温馨提示、暂停新增保存返回、原退出改名结算退出，恢复棋盘/随机状态/教学/连消/复活。203客户端+58服务端、类型/引擎一致性、真实API三尺寸续玩/结算验收通过。设计与边界 `docs/round-progress-2026-11-16.md`，证据 `output/round-progress-20261116/`；微信图片无损压缩依赖新增zopfli（requirements文件）。未部署或上传，正式上线须先后端API14再前端，手机杀进程/断网与双设备待验收。

> 2026-11-16 当前本地候选 `v2026.11.16.02`：个人信息卡收紧为666×122，顶部位置保留；开心豆在中、体力在最右，倒计时置于体力正下方，与等级经验同排。姓名实际27→34号、单行，等级经验上移，头像上下留白缩至15设计像素。类型检查、双构建/GM隔离和三尺寸×恢复中/满体力/长昵称九组合浏览器验收通过，证据 `output/profile-layout-20261116/`。本地预览 `http://127.0.0.1:7458/?localApi=1&home=1&friendsDemo=1`，榜单为示例数据，API8080使用隔离的本地预览库。未上传或部署。

> 2026-11-16 本地候选 `v2026.11.16.01`：首页示例收集终点已转换到棋盘缩放层，准确飞入右侧豆子后轻晃；好友榜438×460、标题居中“微信好友最高分”，398×320开放域改为触摸滑动，固定自身底栏，移除翻页/页码/刷新。每次创建首页读取一次，滑动/成绩写入成功/微信回前台不再拉榜；静止8fps、拖动30fps，共享Canvas主域定尺寸与子域兼容修复保留。195客户端测试、类型检查、双构建/GM隔离、三尺寸实际Web模拟通过，证据 `output/home-scroll-20261116/`。尚未手机验收、上传微信或部署，生产版本与发布入口未更新；旧条目中的翻页操作和462×500尺寸为历史状态。

> 2026-11-14 正式最新发布：用户报告v2026.11.14.13前端已发布后，Production已晋升Staging同镜像，三项均3豆兑换。发布 `20261114-production-shop3-201041`，当前正式入口 `output/current-production-release.json`；运行镜像与Staging一致，API13/V10/结构8及生产GM关闭配置保留。52镜像测试、正式完整协议/3豆报价/双榜通过。104个旧玩家与全部旧主键保留，1个在线玩家的新开局已按体力规则逐字段解释，其他旧行不变；备份/回退齐备。旧条目中“正式20/20/5待同步”是历史状态，以本条为准。验收脚本连续多局后现固定等待5.1秒，避免后开局尚未满时长。


> 2026-11-14 商城最新候选v2026.11.14.13：统一3豆换解压锤/魔法棒/1点体力；按钮仅价格、红绿状态、50px新角色、84px厚度、36px卡间距，服务器确认后弹“恭喜获得”并返回商城。发布 `20261114-shop-three-181631` 已更新Staging镜像 `sha256:373741f6da247069925efa3adf34a5c616533355f2f513143bcb2e3c947543ef`，冻结源与实际运行代码一致，58个旧玩家和全部旧业务行保留。195客户端+52服务端、实际镜像52测试及三尺寸真实Web交互通过。后端只改商品表，不改结构/API13/V10或数据代际。精确索引PNG压缩逐像素校验，不做有损量化。前后端包、扫码与CI状态见最新 `output/current-wechat-release.json`。**正式后端仍为20/20/5豆；验收通过后、提审前须同步新镜像，不能只发前端。** 手机本轮商城待用户验收，未提交审核。


> 2026-11-14 提审准备：用户已确认v12手机好友榜正常。发布 `20261114-friends-review-172243` 已将 `v2026.11.14.12` 上传微信开发版本，未提交审核；97文件与用户确认的扫码包完全一致。Staging复用API13/V10镜像，已完成一致性数据备份、运行镜像51测试、HTTPS协议和双榜对库验证；旧行全部保留，只新增隔离验收账号记录，所有服务容器和配置未变。开发/体验走Staging，release走Production，好友分数key隔离。不可变发布源及实际双环境代码与本地相同，历史共享server目录落后且未被运行容器使用，不得据此回退代码。交付入口 `output/current-wechat-release.json`，说明 `output/releases/20261114-friends-review-172243/提审说明.md`。后台隐私披露/官方隐私授权弹窗尚未登录核验，双好友账号互验尚待完成。

> 2026-11-14 更正及最新候选：v2026.11.14.12。v11真机好友榜全空白；上一条关于“主域尺寸只读、开放域设置宽高”的判断反了。实际微信工具内画布默认390×844，主域设置422×320后真实头像与已有1,750分恢复。v12明确主域先设置尺寸再发show、开放域仅绘制；保留无ellipse兼容。自身资料返回selfOpenId别名，新增同次托管的账号标记匹配自身，防重复入榜；不猜昵称/头像。195客户端+51服务端、类型检查、双构建与三尺寸模拟通过；重开微信工程v12后无需手动补丁，真实头像/1,750分/唯一自身记录/第1名正常，只读警告0。扫码ZIP及证据见 `output/wechat-friends-canvas-owner-20261114/`。真实手机与双好友复验仍待用户，新版未部署后端、未上传开发版本/提审。

> 2026-11-14 最新修复候选：v2026.11.14.11修复用户真机好友榜仅名次可见和只读Canvas警告。首页移除内置SubContextView的主域尺寸赋值，直接只读共享画布并8fps贴图；开放域移除ellipse依赖，头像失败不阻塞昵称/成绩，绘图栈finally恢复。194客户端+51服务端测试、双构建及三尺寸严格Canvas模拟通过；扫码预览与ZIP见 `output/wechat-friends-runtime-fix-20261114/`。真实微信好友结果待用户重扫本版复验，旧v10模拟验收不足以证明微信兼容。未部署后端或上传开发版本/审核，已发布版本入口不变。

> 2026-11-14 最新候选：v2026.11.14.10好友榜居中收拢为462×500、左右留入口，列表/头像放大，玩法示意位于标题与榜单之间。191客户端+51服务端测试、双构建、三尺寸带头像模拟通过；按用户要求已生成CI扫码预览及ZIP，见 `output/wechat-friends-centered-20261114/`。未上传开发版本/审核、未部署后端，真实微信关系链待真机体验。

> 2026-11-14 本地候选补充：v2026.11.14.09已实现首页微信开放域好友积分榜、邀请分享、紧凑演示布局和右下角版本号。好友榜口径为服务端确认的单局最高分；正式与体验key隔离。调研及真机步骤见 `docs/wechat-friends-integration-2026-11-14.md`。本地测试/构建和三尺寸模拟通过，尚未上传微信或真机验证，发布记录入口仍指向此前已交付版本。

> 2026-11-14 发布补充：客户端v2026.11.14.08已统一手绘角色，Staging已升级API13/V10/结构8，微信ZIP及扫码预览已生成。最新入口为 `output/current-wechat-release.json`；发布记录见 `output/releases/20261114-bean-icons-111748/发布说明.md`。下文中的周榜、旧程序豆子等描述为历史信息，当前实现以CHANGELOG最新条目为准。Production随后已按用户授权升级API13/V10，最新正式发布入口为 `output/current-production-release.json`，发布编号 `20261114-production-api13-141130`。

> 当前范围聚焦左右消除、结算、本周单局最高分排行榜，以及开心豆/经验收集与展示。旧秘境功能、资源和接口已从工程中移除；不得因此删除或重置玩家的生产数据。

## 1. 项目是什么

- Cocos Creator 2.4.13 小游戏「烦恼排排消」，TS 代码在 `assets/script/`，构建产物 `build/web-mobile` 与 `build/wechatgame`。
- 后端：Express + sql.js（WASM SQLite），`server/`，端口 8080，API 前缀 `/v1/cocos-zyx`。
- 构建采用消除主包与 `home` 首页分包。体力由服务端判定，规则见 [`stamina.md`](stamina.md)。

## 2. 核心概念与口径（重要，别搞混）

- **开心豆**（代码标识符仍是 `moodBean`）：1 个带表情色块消除 = 1 豆；同一色块同时给予 1 点经验。
- `moodBeanBalance` 是服务端确认的当前开心豆余额；待补传结算不预先计入余额，成功确认后才展示到账。
- 排行榜只显示服务端确认的本周单局最高分。
- 开新局须在线领取服务端开局凭证；已领取凭证的对局在途中掉线后仍可补传结算。以 [`stamina.md`](stamina.md) 为准。

## 3. 关键文件

| 文件 | 作用 |
|---|---|
| `assets/script/dataModule/MoodBeanConfig.ts` | 开心豆与本地待结算队列的集中配置 |
| `assets/script/dataModule/ZyxGameModule.ts` | 棋盘、余额、本局收集、本地进度与离线结算队列 |
| `assets/script/manager/CloudService.ts` | API 层；`PRODUCTION_API_BASE=https://api.tcjstory.cn/v1/cocos-zyx`；仅浏览器本机调试可用 `zyx_api_base_override`；微信包固定正式 HTTPS |
| `assets/script/zyxGame/MoodArt.ts` | 程序生成美术：`createMoodBean`/`createMoodBeanMascot`/`getMoodColor`，全部 `cc.Graphics`，无贴图 |
| `server/src/index.js` | 云档案、体力、结算、周榜与分享奖励 API |
| `server/src/economyConfig.js` | 服务端经济与风控参数 |
| `server/Dockerfile` `server/docker-compose.yml` | 部署（compose 项目 `tcjstory-cocos-zyx`，接 `tcjstory_gateway`，卷 `cocos_zyx_data`） |

## 4. 结算安全边界

- `bootstrap` 只提交身份资料，不接收客户端直接上报的资产绝对值。
- 一局结算先写本地待提交队列，再由单一工作器补传；服务端按玩家和 `roundId` 幂等确认并可靠落盘。
- 暂停菜单的“重新开始”放弃本局，不发放开心豆、经验或最高分。
- 体力由服务端校验。匿名设备标识可被重建；实物权益上线前需绑定可信身份并审计兑换。

> 2026-10-30 后端已发布，当前结构迁移与验证结果以 [发布记录](release-candidate-2026-10-30.md) 为准。

## 5. 部署（tcjstory.cn，按上线标准）

- 服务器：`root@8.134.218.234`，SSH 用密钥 `~/.ssh/chloeedu_tcjstory_deploy`（其它密钥都不行）。
- 目录 `/opt/tcjstory/apps/cocos-zyx/server`，`rsync -az --delete --exclude node_modules --exclude data --exclude .env` 上传。
- 构建启动：`docker compose up -d --build`（在服务器用 `setsid ... > /tmp/log 2>&1 &` 异步跑，SSH 直接跑会被 3 分钟超时杀掉；**pkill 的 pattern 不能匹配到自己 ssh 命令行，否则会自杀连接**）。
- Dockerfile 里 `npm config set registry https://registry.npmmirror.com`（不加会在 npm ci 卡死）。
- 网关：Caddyfile 已有 `handle /v1/cocos-zyx/*`（仅路由变化才运行 `/opt/tcjstory/bin/reload-gateway.sh`，不得直接重启共享网关）。
- 健康检查：`https://api.tcjstory.cn/v1/cocos-zyx/health`；Dawn 回归：`https://api.tcjstory.cn/health`。
- 生产数据卷包含玩家资产，不得因代码删减而清空；数据库结构变化应采用兼容迁移。
- 冒烟顺序：bootstrap 拿 token → 获取体力状态 → 授权开局 → 结算 → 查询排行榜（测试账号和请求格式见服务端测试）。

## 6. 构建与测试

- `npm test`（客户端模块测试与服务端 API 测试）。
- `npm run build:web` / `npm run build:wechat`（内部会先 `clean-build.js` + `validate-assets.js` 再调 Cocos Creator CLI）。
- `npm run open:wechat` 打开微信开发者工具；手机真机预览：点「预览」扫码。
- 类型检查：`npx -p typescript@4.9.5 tsc --noEmit -p tsconfig.json`。
- 资源校验：`scripts/validate-assets.js`。

## 7. 本地调试

- 服务端 `node server/src/index.js`（8080），Web `npm run serve:web`（7457）。
- 浏览器调试：往 `build/web-mobile/index.html` 注入 `localStorage.zyx_api_base_override` 指向本地 API（正式包绝不能带这个注入）。
- GM 只用于 Web Debug 本地调试；微信包及生产服务端不得暴露发放资产的 GM 入口。

## 8. 踩过的坑（别再犯）

1. **并行编辑同一文件会互相覆盖**：string_replace 同一文件必须串行，大改后 grep 验证最终内容，diff 输出不可尽信。
2. ssh+pkill 自杀、ssh 前台长跑被 3 分钟超时杀掉（用 setsid 后台 + 日志文件轮询）。
3. 服务器 8080/7457 被旧进程占用会假死；确认进程归属后再停止。
4. sql.js 数据库结构变更必须保留已有玩家资产和结算记录。

## 9. 当前待办/方向

- 当前重点是核心消除手感、体力、榜单及真机体验。
- 微信正式发布前：`api.tcjstory.cn` 需配进小程序后台合法域名。
- 开心豆外观见 `docs/mood-bean-visual-spec-v1.md`；体力规则见 `docs/stamina.md`。
