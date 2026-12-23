# 成都 Staging 客户端验收

2026-12-01，在 390 × 844、设备像素比 2 的移动视口运行 Cocos WebGL 非调试构建。客户端显示 v2026.12.01.01，GM 控件关闭。专属 QA 新账号从教程点「暂停」「保存返回」，在首页点「足迹」，再点西南路线的「成都」。账号余额为 0，本轮验证到购票概览，显示「解锁 × 100」。Staging 的成都详情返回《茶暖戏正好》和 43 个解锁件。[首页](01-首页.png) · [西南路线](02-西南路线.png) · [成都购票概览](03-成都购票概览.png)

客户端直接请求 Staging HTTPS API。9 个游戏 API 请求均返回 200。图像请求使用项目登记的微信小游戏 Referer 读取真实 CDN 字节，并为本机浏览器展示添加跨域响应头。7 张图片的长度及 SHA-256 都与各城清单一致。成都购票图为 4,938 字节的 JPEG，SHA-256 为 `f7493c6c91a6a67684bec544ffcb45bdc5919ea9bfc936fd9736a74565f38ca2`。[CDN 图片](https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/chengdu/glass.f7493c6c91a6a676.jpg) · [HTTPS 请求、响应与构建摘要](results.json)

普通本机网页 Referer 的独立实测触发 CDN 防盗链 403，首页显示雾蓝灰底。微信 Referer 的复测只在浏览器测试进程内适配本机显示，不修改服务器或 CDN 配置。微信真机体验版仍需单独验证。[本机网页回退截图](localhost-referer-fallback.png) · [本机网页请求记录](localhost-referer-results.json)
