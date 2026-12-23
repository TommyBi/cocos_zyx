/**
 * 提审与正式发布的流程回归。
 *
 * 检查规范是否仍接在唯一入口上，以及客户端源码是否仍按微信环境分流。
 * 构建和上传都会先执行本文件；失败时停止，不能改断言放过错误实现。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function read(repoRoot, relative) {
    return fs.readFileSync(path.join(repoRoot, relative), 'utf8');
}

function verifyReleaseProcedure(options = {}) {
    const repoRoot = options.repoRoot || path.resolve(__dirname, '..');
    const pkg = JSON.parse(read(repoRoot, 'package.json'));
    assert.equal(pkg.scripts['release:wechat'], 'npm run build:wechat && node scripts/upload-wechat.js',
        '提审上传入口被改动，禁止使用第二套构建或上传命令');
    assert.ok(pkg.scripts['check:release-procedure'].includes('verify-release-procedure.js'));
    assert.ok(pkg.scripts['check:production-release'].includes('verify-production-release.js'));
    assert.ok(pkg.scripts['check:wechat-release'].includes('verify-wechat-release.js'));

    const build = read(repoRoot, 'scripts/build-wechat.js');
    const upload = read(repoRoot, 'scripts/upload-wechat.js');
    assert.ok(build.indexOf('verify-release-procedure.js') >= 0
        && build.indexOf('verify-release-procedure.js') < build.indexOf('spawnSync(CREATOR_BIN'),
        '微信构建必须在启动 Creator 之前执行流程回归');
    assert.ok(build.includes('verify-wechat-release.js'), '微信构建结束前必须执行七环境产物门禁');
    assert.ok(upload.indexOf('verify-release-procedure.js') >= 0
        && upload.indexOf('verify-release-procedure.js') < upload.indexOf("require('miniprogram-ci')"),
        '上传必须先执行流程回归，才能读取私钥或联系微信');
    assert.ok(upload.indexOf('verify-wechat-release.js') >= 0
        && upload.indexOf('verify-wechat-release.js') < upload.indexOf("require('miniprogram-ci')"),
        '上传必须先重新执行产物门禁');
    const fortify = build.indexOf("'fortify-wechat.js'");
    assert.ok(fortify > build.indexOf("'prepare-wechat-build.js'") && fortify < build.indexOf("'check-wechat-gm.js'"),
        '微信深度保护必须在生成工程后、检查最终产物前执行');
    assert.ok(upload.includes('verifyProtection(buildRoot)') && upload.includes('minifyJS: true') && upload.includes('es6: true'),
        '微信上传必须验证加固结果并启用 ES5 转译与 JS 压缩');

    const productionGate = read(repoRoot, 'scripts/verify-production-release.js');
    assert.ok(productionGate.includes('verifyWechatRelease'), '正式发布检查必须重新执行冻结产物');
    assert.ok(productionGate.includes('--approved-by-user'), '正式发布检查必须要求用户明确授权');

    const agents = read(repoRoot, 'AGENTS.md');
    const policy = read(repoRoot, 'docs/release-policy.md');
    for (const required of [
        'npm run release:wechat -- <CLIENT_VERSION>',
        'npm run check:production-release -- <CLIENT_VERSION> --approved-by-user',
    ]) {
        assert.ok(agents.includes(required), `AGENTS.md 缺少强制命令 ${required}`);
        assert.ok(policy.includes(required), `发布规范缺少强制命令 ${required}`);
    }
    assert.ok(policy.includes('## 提审') && policy.includes('## 正式发布'), '发布规范缺少提审或正式发布流程');

    const cloud = read(repoRoot, 'assets/script/manager/CloudService.ts');
    const apiStart = cloud.indexOf('export function getApiBase');
    const apiEnd = cloud.indexOf('export function getEnvName');
    const apiBody = cloud.slice(apiStart, apiEnd);
    const envCheck = apiBody.indexOf("envVersion === 'develop' || envVersion === 'trial'");
    const stagingReturn = apiBody.indexOf('return STAGING_API_BASE');
    assert.ok(!cloud.includes('WECHAT_REVIEW_BUILD') && !cloud.includes('__ZYX_WECHAT_REVIEW_BUILD__'),
        '客户端重新引入了固定 Staging 的审核标记');
    assert.ok(envCheck >= 0 && stagingReturn > envCheck,
        '微信环境判断被移到 Staging 返回之后，存在把正式用户写进测试服的风险');
    assert.ok(apiBody.includes('return PRODUCTION_API_BASE'), '正式环境没有回到 Production');

    const friends = read(repoRoot, 'assets/script/manager/WeChatFriends.ts');
    assert.equal(
        friends.includes("getEnvName() === 'production' ? 'zyx_best_score_v1' : 'zyx_best_score_staging_v1'"),
        true,
        '好友成绩 key 不再随微信环境切换',
    );
    return { procedure: 'review-and-production', sourceRouting: 'runtime-wechat-envVersion' };
}

if (require.main === module) {
    try {
        const report = verifyReleaseProcedure();
        console.log(JSON.stringify(report));
        console.log('发布流程回归通过：提审与正式发布仍使用唯一入口，客户端源码按微信环境分流。');
    } catch (error) {
        console.error(`发布流程回归失败，禁止继续提审或正式发布：${error && error.message ? error.message : error}`);
        process.exitCode = 1;
    }
}

module.exports = { verifyReleaseProcedure };
