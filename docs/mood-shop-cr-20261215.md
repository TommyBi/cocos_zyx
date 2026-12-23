# 心情收纳铺代码审查 · 2026-12-15

## 修复复验

以下四项已修复。首轮复现记录保留在下方，便于对照。

- 完整观看后的确认失败可在原局重试。凭证未返回时只重试准备，已拿到凭证就重复确认原 ID，核销丢包复用原动作。退出本局或账号改变后停止重试。[浏览器实测](../output/mood-shop-review-20261215/verified-retry.log)连续丢失三次成功回包，只看一次视频，最终为版本 1、六格、一次加格音效。中途关闭不发奖。
- 同一步已确认的凭证在有效期边界可继续使用，过期且未消费时重新签发并重新校验。过期 ID 不能确认新视频。满格优先提示失败，普通局缺失、空值及非法动作均在计时前拒绝。[接口测试](../server/test/night-guard.test.js)
- 第三关起调整中间三层的摆放，按方钉和纸边预留收尾空间。四盒都打开且只剩一格空位时，加格同时将最左两块直接收进提篮。其余加格仍只扩容。局内不根据视频次数改动摆法。
- [三种子 3,600 局](../output/mood-shop-review-20261215/final-matrix/rotation.md)全通过。中等关混点均值 3.01～3.04，困难关 4.01～4.03，均在既定 0.1 次容差内。另跑[第 101～110 关 60 局](../output/mood-shop-review-20261215/extended/)。均值不代表任何单局的次数上限。
- [自动测试](../output/mood-shop-review-20261215/test-final.log)客户端 334 项、服务端 131 项通过。各端零失败、零跳过。并行预览时出现音频互斥和动画等待超时，分开复测后[音频](../output/mood-shop-review-20261215/isolated/mood-shop-audio.log)、[五种 GM 策略](../output/mood-shop-review-20261215/serial/mood-shop-gm.log)、[震动调用](../output/mood-shop-review-20261215/mood-shop-haptics.log)、[活动入口](../output/mood-shop-review-20261215/activity-controls.log)、[排行榜](../output/mood-shop-review-20261215/night-leaderboard.log)通过。微信真机广告与震感仍待验收。

## 初次审查范围

审查对象为当时工作区的本地 Web Mobile 客户端和开发服务。覆盖首页入口、局内物理与回填、飞行和音效、暂停、广告与复活、关卡生成、结算入账、排行榜、GM 隔离及本地资源。使用新建的本地浏览器测试账号与内存数据库。客户端音频已接入，活动奖励、服务端规则、难度和生产环境均未改动。

**建议先解决已看完视频却拿不到奖励的问题，再进入发布验收。** 确认丢包和过期凭证属于同一条奖励链的不同故障。模拟测试和审查结果如下。

## 首轮审查记录（修复前）

### P1 · 完播确认回包丢失，玩家要再看一次广告

[取奖励](../assets/bundles/home/NightGame.ts#L744) · [展示视频与准备凭证](../assets/script/manager/ShareReward.ts#L195) · [确认接口](../assets/script/manager/CloudService.ts#L422) · [复现记录](../output/mood-shop-integrated-20261215/review-after.log)

在首关点击加格并完整观看模拟视频。测试让服务端处理确认请求，收到 200 和 completed=true 后只丢弃发给客户端的响应。盘面仍为五格、版本 0，没有重试入口。再点加格会第二次弹出视频，第二次完成后才变成六格、版本 1。

客户端只有在确认调用返回后才把凭证交给取奖励步骤。出现网络异常时直接解除忙碌状态，下一次点击从展示广告开始。加格、开盒、清空、融化和复活共用此路径。对照试验中，普通取块的操作回包丢失后可用原动作重试，计数和点击音都只有一次。

建议在收到完整观看回调后保存本局、本版本、本奖励的待确认凭证。临时网络错误允许重新确认同一凭证，成功后再以原动作核销一次。切账号、换局及版本变化时清理。验收应分别覆盖准备失败、完播确认丢包、核销回包丢失和用户中途关闭。只在已完整观看且服务端确认有效时发奖。

### P2 · 已完成但未核销的凭证过期后，同一步无法重新申请有效凭证

[凭证复用](../server/src/rewardSecurity.js#L14) · [核销](../server/src/nightActivity.js#L129) · [内存数据库验证](../output/mood-shop-integrated-20261215/round-review.log)

同一局保持相同版本，模拟服务端已确认完播但没有核销，推进时钟到 15 分钟有效期之后。再次申请仍得到相同 ID、已完成标记和已过期时间。客户端跳过完成请求，服务端核销返回 409 和 REWARD_PROOF_INVALID。失败页只能复活或放弃本局，继续点复活尤其可能重复遇到此问题。

建议明确区分已发奖、可继续核销、已过期未核销三种情况。已过期未核销应进入明确的补偿或重新签发流程，保留已消费凭证的幂等语义。需要覆盖有效期边界、连续重试和不同局之间的隔离。

### P2 · 跨层混点的视频次数高于现有目标

[关卡生成](../server/src/nightLevels.js#L46) · [模拟器](../scripts/simulate-night.cjs) · [本次统计](../output/mood-shop-integrated-20261215/box2d/summary.json) · [原有目标](night-buttons.md)

使用 Creator 2.4.13 的 Box2D 和同一组关卡种子，各跑 1～110 关一次。两种策略均频繁转盘，220 局全部完成。下表为前 100 关的场均视频次数。

| 难度 | 样本关数 | 目标 | 优先开盒 | 邻层混点 | 混点单局最高 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 引导 | 2 | 0 | 0 | 0 | 0 |
| 简单 | 24 | 2 | 2 | 2 | 2 |
| 中等 | 24 | 3 | 3 | 3.38 | 5 |
| 困难 | 50 | 4 | 4 | 4.40 | 6 |

中等和困难偏差超过原报告的 0.1 次容差。第 101～110 关同样能通关，混点中等和困难平均 3.25 和 4.67 次。样本采用固定策略和单一随机种子，不能推断线上玩家的观看量。建议先核查出现第 5、6 次视频前的订单与暂存颜色，再用项目现有多种子、四策略、三种转盘方式的完整矩阵复验。本次未改变验收阈值。

### P3 · 缺少动作时返回内部错误

[操作计时](../server/src/nightActivity.js#L18) · [动作验证](../server/src/nightActivity.js#L123) · [离线验证](../output/mood-shop-integrated-20261215/round-review.log)

在隔离的内存数据库中，普通关卡有效版本缺少动作时，计时逻辑先读 action.type，导致 500。客户端会把它当作进度暂时无法确认并提示重试。建议在计时之前完成结构检查，返回现有的 NIGHT_BAD_ACTION，保持正常回执重试不变。应补测缺失值、空值及合法动作重试。

## 本轮已修复

M8 在广告或切后台恢复时曾从头播放。延迟恢复在首次续播后 150 毫秒又重建音轨。[修正前](../output/mood-shop-integrated-20261215/review-before.log)从 2.25 秒回到 0.27 秒，[修正后](../output/mood-shop-integrated-20261215/review-after.log)从 2.28 秒续播到 2.70 秒。现在网页复用音轨，微信需要重建时保留可读取的播放位置。[实现](../assets/script/manager/AudioManager.ts#L175) · [单元测试](../scripts/tests/audio-manager.test.js)

## 已验证与边界

- [自动测试](../output/mood-shop-integrated-20261215/tests-final.log)通过客户端 334 项、服务端 129 项，失败和跳过均为 0。包含同色多订单、补层、满格、凭证归属、重试、通关入账、排行、GM 测试局隔离和引擎同步。TypeScript、[资源检查](../output/mood-shop-integrated-20261215/assets.log)及 [Web Mobile 构建](../output/mood-shop-integrated-20261215/build-final.log)通过。
- 320 × 568 与 390 × 844 视口检查了[活动入口和局内](../output/mood-shop-integrated-20261215/controls.log)、[震动调用](../output/mood-shop-integrated-20261215/haptic.log)、[排行榜空态、前 50、本人、失败重试及滚动](../output/mood-shop-integrated-20261215/rank.log)。排行榜展示用模拟数据，接口另有服务端测试。
- [五种 GM 策略](../output/mood-shop-integrated-20261215/gm.log)覆盖开盒、加格、清空、融化、复活，包含视频取消、完成、倍速切换、暂停、重开和 100 到 101 关。GM 跳关验证与自然通关模拟分开执行。
- [首关有声录屏](../output/mood-shop-integrated-20261215/preview.mp4)采集游戏画布和浏览器的音频输出。[最终播放记录](../output/mood-shop-integrated-20261215/final/capture.log)记录了六次取块和九次落篮。[音量及解码长度](../output/mood-shop-integrated-20261215/audio.json)与[主旋律重混](../output/mood-shop-integrated-20261215/render.log)已检查。结算的欢呼和失败声复用排排消两份原件。首关录制覆盖胜利，失败及复活另由 GM 和音频单测覆盖。
- 未连接微信真实广告、未测原生音轨位置恢复、低端机表现、真实震动手感和弱网 CDN 冷启动。没有执行提审、上传、服务端部署或正式发布。
