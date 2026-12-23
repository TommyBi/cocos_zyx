/**
 * 微信小游戏 CI 上传：使用项目根目录的上传私钥（private.{appid}.key），
 * 走 miniprogram-ci 通道，不依赖开发者工具登录态。
 *
 * 唯一标准入口：npm run release:wechat -- <version> <desc>
 * 单独重传：node scripts/upload-wechat.js <version> <desc>
 * version 必须显式指定并与 CLIENT_VERSION 一致；上传前强制执行同包路由硬门禁。
 */
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

const APP_ID = 'wxdc39c78bfd045896';
const repoRoot = path.resolve(__dirname, '..');
const buildRoot = path.join(repoRoot, 'build', 'wechatgame');
const privateKeyPath = path.join(repoRoot, `private.${APP_ID}.key`);

if (!fs.existsSync(buildRoot)) {
    throw new Error('构建产物不存在，请先执行 npm run build:wechat');
}
const version = process.argv[2];
if (!version) {
    throw new Error('必须显式传入与 CLIENT_VERSION 一致的版本号；标准入口：npm run release:wechat -- <version> <desc>');
}
const desc = process.argv[3] || `烦恼排排消 ${version}`;

// 上传前先确认流程没有被换模型改掉，再重新执行实际产物。
execFileSync(process.execPath, [path.join(__dirname, 'verify-release-procedure.js')], {
    cwd: repoRoot,
    stdio: 'inherit',
});
execFileSync(process.execPath, [path.join(__dirname, 'verify-wechat-release.js'), version], {
    cwd: repoRoot,
    stdio: 'inherit',
});
require('./fortify-wechat').verifyProtection(buildRoot);
if (!fs.existsSync(privateKeyPath)) {
    throw new Error(`上传私钥不存在：${privateKeyPath}`);
}
const ci = require('miniprogram-ci');

(async () => {
    const project = new ci.Project({
        appid: APP_ID,
        type: 'miniGame',
        projectPath: buildRoot,
        privateKeyPath,
        ignores: ['node_modules/**/*'],
    });
    await ci.upload({
        project,
        version,
        desc,
        setting: { es6: true, minifyJS: true },
        onProgressUpdate: () => undefined,
    });
    console.log(`上传成功：${APP_ID} v${version}`);
    console.log('请到 mp.weixin.qq.com 版本管理查看体验版二维码或提交审核。');
})().catch((error) => {
    console.error(`上传失败：${error && error.message ? error.message : error}`);
    process.exit(1);
});
