/**
 * 微信提审／正式发布共用的硬门禁。
 *
 * 任何上传前都必须直接执行实际编译产物，证明同一个包只按微信运行时环境分流。
 * 禁止通过新增构建参数、审核标记或另一套路由包绕过本文件。
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FORBIDDEN_REVIEW_MARKER = '__ZYX_WECHAT_REVIEW_BUILD__';
const STAGING_API_BASE = 'https://staging-api.tcjstory.cn/v1/cocos-zyx';
const PRODUCTION_API_BASE = 'https://api.tcjstory.cn/v1/cocos-zyx';
const STAGING_FRIEND_KEY = 'zyx_best_score_staging_v1';
const PRODUCTION_FRIEND_KEY = 'zyx_best_score_v1';
const EXPECTED_ROUTES = Object.freeze({
    develop: [STAGING_API_BASE, STAGING_FRIEND_KEY, 'staging'],
    trial: [STAGING_API_BASE, STAGING_FRIEND_KEY, 'staging'],
    release: [PRODUCTION_API_BASE, PRODUCTION_FRIEND_KEY, 'production'],
    unknown: [PRODUCTION_API_BASE, PRODUCTION_FRIEND_KEY, 'production'],
    missing: [PRODUCTION_API_BASE, PRODUCTION_FRIEND_KEY, 'production'],
    missingMethod: [PRODUCTION_API_BASE, PRODUCTION_FRIEND_KEY, 'production'],
    throws: [PRODUCTION_API_BASE, PRODUCTION_FRIEND_KEY, 'production'],
});

function readClientVersion(repoRoot) {
    const scenePath = path.join(repoRoot, 'assets', 'script', 'GameMainScene.ts');
    const source = fs.readFileSync(scenePath, 'utf8');
    const match = source.match(/const\s+CLIENT_VERSION\s*=\s*['"]([^'"]+)['"]/);
    assert.ok(match, `无法从 ${scenePath} 读取 CLIENT_VERSION`);
    return match[1];
}

function verifyWechatRelease(options = {}) {
    const repoRoot = options.repoRoot || path.resolve(__dirname, '..');
    const buildRoot = options.buildRoot || path.join(repoRoot, 'build', 'wechatgame');
    const read = (relative) => fs.readFileSync(path.join(buildRoot, relative), 'utf8');
    const boot = read('game.js');
    const compiled = read('assets/main/index.js').trimEnd();
    const clientVersion = readClientVersion(repoRoot);
    const expectedVersion = options.expectedVersion || clientVersion;

    assert.equal(expectedVersion, clientVersion,
        `上传版本 ${expectedVersion} 与 CLIENT_VERSION ${clientVersion} 不一致`);
    assert.ok(compiled.includes(clientVersion), `编译产物不包含当前 CLIENT_VERSION ${clientVersion}，禁止上传旧包`);
    assert.ok(!boot.includes(FORBIDDEN_REVIEW_MARKER), 'game.js 携带固定 Staging 的旧审核标记');
    assert.ok(!compiled.includes(FORBIDDEN_REVIEW_MARKER), '编译模块携带固定 Staging 的旧审核标记');

    const autoExecute = compiled.lastIndexOf('},{},[');
    assert.ok(autoExecute > 0 && compiled.endsWith(']);'), '微信主模块结构异常，无法执行发布路由验证');
    const moduleDefinitions = `${compiled.slice(0, autoExecute)}},{},[]);`;
    const routing = {};
    const friendScoreKeys = {};
    const environmentNames = {};

    for (const environment of Object.keys(EXPECTED_ROUTES)) {
        let ranLoader = false;
        const wx = { request() {} };
        if (environment !== 'missingMethod') {
            wx.getAccountInfoSync = () => {
                if (environment === 'throws') throw new Error('environment unavailable');
                if (environment === 'missing') return {};
                return { miniProgram: { envVersion: environment === 'unknown' ? 'unexpected' : environment } };
            };
        }
        const context = vm.createContext({
            // 即使外部残留旧全局标记，也不得改变同包环境路由。
            window: { boot() {}, [FORBIDDEN_REVIEW_MARKER]: true },
            wx,
            cc: { _RF: { push() {}, pop() {} }, view: {}, sys: {}, macro: {} },
            __globalAdapter: { init() {}, adaptEngine() {} },
            require(name) {
                if (name === './ccRequire') {
                    ranLoader = true;
                    vm.runInContext(moduleDefinitions, context, { timeout: 2000 });
                }
            },
        });
        vm.runInContext(boot, context, { timeout: 3000 });
        assert.ok(ranLoader, '微信入口未加载主模块');

        const cloud = context.window.__require('CloudService');
        const friends = context.window.__require('WeChatFriends');
        const actual = [cloud.getApiBase(), friends.friendScoreKey(), cloud.getEnvName()];
        assert.deepEqual(actual, EXPECTED_ROUTES[environment],
            `${environment} 环境路由不符合同一包发布标准`);
        routing[environment] = actual[0];
        friendScoreKeys[environment] = actual[1];
        environmentNames[environment] = actual[2];
    }

    return {
        version: clientVersion,
        sameArtifactForReviewAndRelease: true,
        reviewMarkerAbsent: true,
        legacyMarkerCannotOverrideRoute: true,
        routing,
        friendScoreKeys,
        environmentNames,
    };
}

if (require.main === module) {
    try {
        const report = verifyWechatRelease({ expectedVersion: process.argv[2] || undefined });
        console.log(JSON.stringify(report, null, 2));
        console.log('微信发布硬门禁通过：提审与正式共用同一产物，所有运行环境路由正确。');
    } catch (error) {
        console.error(`微信发布硬门禁失败，禁止构建或上传：${error && error.message ? error.message : error}`);
        process.exitCode = 1;
    }
}

module.exports = {
    EXPECTED_ROUTES,
    FORBIDDEN_REVIEW_MARKER,
    PRODUCTION_API_BASE,
    STAGING_API_BASE,
    verifyWechatRelease,
};
