# 提审与正式发布约定

2026-11-21，用户要求提审和正式发布分成两套必跑流程。换模型时不得另写步骤。下文“历史发布记录”只保留事实，不能当作操作依据，也不能恢复“固定 Staging 提审包”或“单独正式路由包”。

## 提审

这一阶段只准备 Staging 和微信审核候选，不修改 Production。

1. 按本节执行。客户端继续读取微信 `envVersion`：`develop/trial` 走 Staging，`release`、未知、缺接口和读取异常走 Production。禁止把任一环境地址写死，禁止添加审核标记。
2. 执行 `npm test`。发布流程回归失败就停止，先恢复规范再继续。
3. 部署并验收 Staging，确认旧客户端、续玩和结算仍可用。Production 保持当前正式版本。
4. 唯一上传命令是 `npm run release:wechat -- <CLIENT_VERSION> "<说明>"`。版本号必须与客户端 `CLIENT_VERSION` 相同。命令会在构建前执行流程回归，构建结束后和上传前各执行一次七环境产物门禁。
5. 冻结本次产物及哈希。正式发布必须使用这一份，不能另打正式包。

微信打包默认启用游戏深度保护、JS 编译为 ES5 和上传时压缩 JS，保留 SWC 可用。开发者工具的深度保护勾选状态对应官方 codeFortify 扩展。构建按 `settings/code.fortify.config.json` 保护首页分包的业务脚本，当前使用低强度混淆。配有已在小游戏后台登记的加固凭证时，将 `WECHAT_FORTIFY_KEY_FILE` 指向工程外的专用配置文件，即可由官方 CLI 自动加固。使用开发者工具时，在构建打开的独立工程中点击「游戏深度保护 → 全部加固」。标准入口验证加固标记和源码映射后继续 GM、七环境检查和上传。[微信游戏深度保护说明](https://developers.weixin.qq.com/minigame/dev/devtools/codeprotect.html)

## 正式发布

只有用户明确说明该版本审核通过并要求正式上线，才进入本节。

1. 执行 `npm run check:production-release -- <CLIENT_VERSION> --approved-by-user`。它重新执行冻结产物，不重新构建，也不上传。退出码 1 表示禁止发布。
2. 退出码 2 表示产物路由正确，但正式后端记录还不是这个版本。先备份，再把本次提审已验收的同一 Staging 镜像晋升到 Production，验收旧客户端、历史数据和未结算局，然后重新执行同一检查。
3. 退出码 0 后，才在微信后台发布这个审核通过的版本。禁止重新打包、换包、改路由，或用新提审包代替线上回退。

## 唯一标准流程（所有 Agent／模型强制执行）

2026-11-21，用户要求把同包环境分流写死在项目发布流程中。本节覆盖所有历史文档中与之冲突的“固定 Staging 提审包”“单独正式路由包”等做法。

1. **同一产物。** 提审包就是后续正式发布包，版本号和产物内容不得因提审、审核通过或正式发布而改变。禁止 `WECHAT_REVIEW_BUILD`、`__ZYX_WECHAT_REVIEW_BUILD__` 及任何替代审核标记。
2. **唯一运行时路由。** `develop/trial` 使用 Staging 和 `zyx_best_score_staging_v1`；`release`、未知环境、缺少环境接口及读取异常使用 Production 和 `zyx_best_score_v1`。不得通过编译参数、全局变量或手工补丁覆盖。
3. **唯一微信构建上传命令。** 执行 `npm run release:wechat -- <与 CLIENT_VERSION 完全相同的版本号> "<发布说明>"`。上传版本不得使用默认时间戳，也不得与客户端内部版本不一致。
4. **两道自动硬门禁。** `npm run build:wechat` 在构建结束前执行 `scripts/verify-wechat-release.js`；`scripts/upload-wechat.js` 在任何私钥读取和网络上传之前再次执行。门禁必须直接运行实际编译产物，验证 `develop/trial/release/unknown/missing/missingMethod/throws` 的 API、好友 key 和环境名，并拒绝旧审核标记。
5. **禁止绕过。** 任何 Agent 不得删除或弱化门禁，不得直接调用 miniprogram-ci、手工修改构建产物后上传，或通过开发者工具绕开统一入口。门禁失败只能修正实现并重新构建，不能修改断言迁就错误产物。
6. **提审只准备 Staging。** 新功能先部署并验收 Staging；提交审核不授权修改 Production。审核未通过、撤回或用户未决定上线时，Production 继续服务现有正式版本。
7. **正式发布顺序。** 审核通过且用户明确正式上线后，先部署并验收兼容旧客户端、历史数据和未结算局的 Production 后端，再在微信后台发布同一审核通过版本。不得重新构建、换包或更改路由。
8. **线上事故。** 优先停止发布或回退到已知正常的正式版本，再修复、重建和验收。重新上传开发版本不等于线上止血，不得用新提审替代回退。

## 历史发布记录（仅作事实追溯，不得覆盖上述硬规则）

当前事实（2026-11-20）：用户报告新前端已发布，并明确授权 Production 正式上线。已完成 `20261120-production-api26`，正式 API26/V21/schema12，与 Staging `20261119-staging-v21-review-05` 同一镜像。164 个旧账号保留，旧局仍按各自规则运行。此前 Production 为 API20 的记录是本次升级前的状态。

2026-11-20 提审候选 `2026.11.20.01` 通过 `WECHAT_REVIEW_BUILD=1` 在微信入口固定使用 Staging。已用实际编译包验证开发、体验、正式标记和环境获取异常四种路由，审核员实际进入流程待验证。正式路由构建按微信环境识别选择后端，默认正式环境和异常走 Production。本轮测试服为 API27/V22，Production 为 API26/V21。

2026-11-20 最新提审候选为 `2026.11.20.12`，固定连接 API37/V32 的 Staging，已验证上述四种路由。V32 新局读取专用加难出排配置，旧局按开局版本继续。微信开发版本已上传，待用户在公众平台提审。

2026-11-21，用户明确要求把后端发布到 Production。已完成 `20261120-production-api37`，正式 API37/V32/schema13，与当时 Staging `20261120-staging-v32-review-12` 同一镜像。164 个旧账号保留，旧局仍按各自规则运行。该状态已被同日的时长热修替换。

2026-11-21，用户要求立即修复线上广告返回的保存时长，并把前后端的正式修复部署到 Staging、打包提审。Production `20261121-production-elapsed` 只放宽保存时长 2 分钟，API37/schema13 和 V32 配置不变。Staging `20261121-staging-v32-review-13` 使用同一镜像。提审包 `2026.11.21.01` 固定访问 Staging，并在客户端冻结激励视频期间的本局时长。

2026-11-21，V33 动态辅助独立开关最新提审候选为 `2026.11.21.06`，Staging 已发布 `20261121-staging-v33-review-14` / API38 / V33 / schema13。旧 `.04` 固定 Staging 的做法已废止；`.05` 虽路由正确，但属于硬门禁落地前上传的候选，用户要求按最新流程重打后已由 `.06` 替代，不再选择 `.05` 提审。`.06` 通过唯一 `release:wechat` 入口完成干净构建、构建后与上传前两次七环境硬门禁并上传，任务 `4792407413457043462`。Production 未随提审变更，仍 API37/V32；审核通过后先协调 Production，再发布同一个 `.06` 产物。

2026-11-21，用户报告 `.06` 审核通过并明确授权正式上线及清空残局后，Production 已完成 `20261121-production-api38-v33-clear-rounds`：API38 / V33 / schema13，与审核对应 Staging 同一镜像。事务清理 239 个 active 对局、93 个 checkpoint 及其活动会话；实时只读复核残局和 checkpoint 均为 0，165 个玩家、548 条历史结算、资产和 28660 最高分保留。后续只需在微信后台发布同一个 `.06` 审核通过产物，不得重新打包或再次执行清理；当前事实入口为 `output/current-production-release.json`。
