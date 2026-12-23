const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
let cloud;
let platform;
let store;
const waveCapabilities = ['bean-collection-progress', 'adaptive-combo-v2', 'bean-collection-1pct', 'bean-tool-shop', 'difficulty-ramp-2x', 'difficulty-pressure-v4', 'rising-rows-v5', 'balloon-rescue-v6', 'balloon-blast-v7', 'random-rescue-v8', 'rescue-scoring-v9', 'heart-rescue-v10', 'round-checkpoints-v1', 'revive-card-v11', 'round-tools-lightning-v12', 'rising-specials-lightning-v13', 'lightning-ten-rows-v15', 'round-tool-three-video-v14', 'reward-intents-v1', 'security-audit-v1', 'auto-rescue-v16', 'difficulty-waves-v17', 'scoring-waves-v18', 'tap-lightning-v19', 'round-tool-share-v20', 'short-opening-v21', 'remote-difficulty-v22', 'lightning-fifteen-rows-v23', 'progressive-ad-relief-v24', 'lightning-tool-v25', 'eight-row-rescue-v26', 'peak-wide-block-v27', 'delayed-wide-block-v28', 'action-opening-v29', 'score-wide-block-v30', 'score-assistance-v31', 'peak-row-width-v32', 'score-tier-rise-v33', 'top-space-rise-v34'];
test.before(() => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-cloud-'));
    try {
        execFileSync('npx', ['--yes', '-p', 'typescript@4.9.5', 'tsc', 'assets/script/manager/CloudService.ts', '--outDir', out, '--module', 'commonjs', '--target', 'es2017', '--skipLibCheck'], { stdio: 'pipe' });
    } catch (_) { /* Cocos 类型在独立编译时不可见，检查 JS 产物。 */ }
    store = new Map();
    global.cc = { sys: { localStorage: { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) } } };
    cloud = require(path.join(out, 'manager', 'CloudService.js'));
    platform = require(path.join(out, 'manager', 'PlatformAdapter.js'));
});
test.afterEach(() => { delete global.wx; delete global.location; delete global.CC_DEBUG; store.clear(); });

test('排行榜复用已保存授权，重启后仍生效，换账号不误用旧标记', () => {
    assert.equal(platform.hasWeChatProfileAuthorization('p1', ''), false);
    platform.rememberWeChatProfileAuthorization('p1');
    assert.equal(platform.hasWeChatProfileAuthorization('p1', ''), true);
    assert.equal(platform.hasWeChatProfileAuthorization('p2', ''), false);
    assert.equal(platform.hasWeChatProfileAuthorization('p2', 'https://avatar.example/a.png'), true);
    store.set('zyx_wechat_profile', 'corrupt');
    assert.equal(platform.hasWeChatProfileAuthorization('p1', ''), false);
});

function createUpdatePresenter() {
    const callbacks = { ready: [], failure: [] };
    return {
        callbacks,
        presenter: {
            showReady: callback => callbacks.ready.push(callback),
            showFailure: callback => callbacks.failure.push(callback),
        },
    };
}

test('Web 预览或不支持更新管理器时不影响启动', () => {
    const { presenter } = createUpdatePresenter();
    assert.doesNotThrow(() => platform.installWeChatForcedUpdate(presenter));
    global.wx = {};
    assert.doesNotThrow(() => platform.installWeChatForcedUpdate(presenter));
});

test('微信新版本就绪后通过游戏内弹窗确认更新，不依赖原生弹窗', () => {
    const handlers = {};
    const { callbacks, presenter } = createUpdatePresenter();
    let applyCount = 0;
    global.wx = {
        getUpdateManager: () => ({
            onUpdateReady: callback => { handlers.ready = callback; },
            onUpdateFailed: callback => { handlers.failed = callback; },
            applyUpdate: () => { applyCount += 1; },
        }),
    };
    platform.installWeChatForcedUpdate(presenter);
    assert.equal(typeof handlers.ready, 'function');
    assert.equal(typeof handlers.failed, 'function');
    handlers.ready();
    assert.equal(callbacks.ready.length, 1);
    assert.equal(applyCount, 0);
    callbacks.ready[0]();
    assert.equal(applyCount, 1);
});

test('微信更新失败后只能重新启动，重启失败会继续阻断', () => {
    const handlers = {};
    const { callbacks, presenter } = createUpdatePresenter();
    let restartCount = 0;
    global.wx = {
        getUpdateManager: () => ({
            onUpdateReady: callback => { handlers.ready = callback; },
            onUpdateFailed: callback => { handlers.failed = callback; },
        }),
        restartMiniProgram: options => {
            restartCount += 1;
            if (restartCount === 1) options.fail(new Error('restart failed'));
        },
    };
    platform.installWeChatForcedUpdate(presenter);
    handlers.failed();
    assert.equal(callbacks.failure.length, 1);
    callbacks.failure[0]();
    assert.equal(restartCount, 1);
    assert.equal(callbacks.failure.length, 2);
    callbacks.failure[1]();
    assert.equal(restartCount, 2);
});

test('应用新版本异常时改展示游戏内失败重试弹窗', () => {
    const handlers = {};
    const { callbacks, presenter } = createUpdatePresenter();
    global.wx = {
        getUpdateManager: () => ({
            onUpdateReady: callback => { handlers.ready = callback; },
            onUpdateFailed: () => undefined,
            applyUpdate: () => { throw new Error('apply failed'); },
        }),
    };
    platform.installWeChatForcedUpdate(presenter);
    handlers.ready();
    callbacks.ready[0]();
    assert.equal(callbacks.failure.length, 1);
});

test('Web 请求超时会取消，允许商城用原ID继续确认而非永久卡在确认中', async () => {
    const originalFetch = global.fetch;
    const originalSetTimeout = global.setTimeout;
    let signal;
    global.setTimeout = callback => originalSetTimeout(callback, 5);
    global.fetch = (_url, options) => {
        signal = options.signal;
        return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('request timed out'))));
    };
    try {
        await assert.rejects(cloud.cloudService.exchangeTool('timeout_same_id', 'hammer'), /timed out/);
        assert.equal(signal.aborted, true);
    } finally { global.fetch = originalFetch; global.setTimeout = originalSetTimeout; }
});

// ── 浏览器环境：统一走 Staging ──

test('浏览器 Web 预览默认连 Staging', () => {
    assert.equal(cloud.getApiBase(), 'https://staging-api.tcjstory.cn/v1/cocos-zyx');
    assert.equal(cloud.getEnvName(), 'staging');
    assert.equal(cloud.isLocalApiOverrideActive(), true);
});

test('浏览器忽略残留 localStorage override，仍走 Staging', () => {
    store.set('zyx_api_base_override', 'http://localhost:8080/v1/cocos-zyx/');
    assert.equal(cloud.getApiBase(), 'https://staging-api.tcjstory.cn/v1/cocos-zyx');
    assert.equal(cloud.getEnvName(), 'staging');
});

test('只有 Debug 本机页面显式 localApi=1 才可联调本机，远程/正式环境忽略', () => {
    global.CC_DEBUG = true;
    global.location = { hostname: 'localhost', search: '?localApi=1' };
    assert.equal(cloud.getApiBase(), 'http://127.0.0.1:8080/v1/cocos-zyx');
    global.location.hostname = 'example.com';
    assert.equal(cloud.getApiBase(), 'https://staging-api.tcjstory.cn/v1/cocos-zyx');
    global.location.hostname = '127.0.0.1';
    global.CC_DEBUG = false;
    assert.equal(cloud.getApiBase(), 'https://staging-api.tcjstory.cn/v1/cocos-zyx');
});

test('后端未支持进度规则时在扣体力前停止开局', async () => {
    const requests = [];
    global.wx = {
        getAccountInfoSync: () => ({ miniProgram: { envVersion: 'trial' } }),
        request: (options) => {
            requests.push(options.url);
            options.success({ statusCode: 200, data: { code: 0, data: { capabilities: [] } } });
        },
    };
    await assert.rejects(cloud.cloudService.startRound('incompatible'), /游戏服务更新中/);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].endsWith('/health'));
});

test('同次登录已确认开局协议时少一次探测，切环境或账号后仍需验证', async () => {
    const requests = [];
    let envVersion = 'develop';
    global.wx = {
        getAccountInfoSync: () => ({ miniProgram: { envVersion } }),
        request(options) {
            requests.push(new URL(options.url).pathname.split('/').pop());
            const rule = { rulesVersion: 34, collectionRule: 'progress_v2' };
            const result = options.url.endsWith('/players/bootstrap')
                ? { token: 'confirmed-token', profile: { playerId: 'p1' }, roundStart: { ...rule, resumeProtocol: 1, securityProtocol: 1 } }
                : options.url.endsWith('/health') ? { capabilities: [] } : { ...rule, sessionToken: 'session', roundId: 'round_x' };
            options.success({ statusCode: 200, data: { code: 0, data: result } });
        },
    };
    const client = new cloud.default();
    await client.bootstrap('', '');
    await client.startRound('round_x');
    assert.deepEqual(requests, ['bootstrap', 'start']);
    envVersion = 'release';
    await assert.rejects(client.startRound('round_y'), /游戏服务更新中/);
    envVersion = 'develop';
    store.set('zyx_cloud_token', 'different-token');
    await assert.rejects(client.startRound('round_z'), /游戏服务更新中/);
    assert.deepEqual(requests, ['bootstrap', 'start', 'health', 'health']);
});

test('新手完成提示只消费当前账号首次达标的写入回执，刷新、重复和切换账号不触发', async () => {
    const client = new cloud.default();
    const done = { id: 'beginner-checkin-1', title: '每日签到', reward: 1, progress: 1, target: 1 };
    const seen = [];
    client.onBeginnerCompleted = task => seen.push(task);
    store.set('zyx_cloud_token', 'original');
    let response = { beginnerCompleted: done };
    global.wx = { request(options) {
        options.success({ statusCode: 200, data: { code: 0, data: response } });
    } };
    const sign = () => client.claimTask('checkin', '2026-12-16');
    await client.getTasks();
    await sign();
    assert.deepEqual(seen, [done]);
    response = { ...response, duplicate: true };
    await sign();
    response = { beginner: done };
    await sign();
    response = { beginnerCompleted: done };
    const pending = sign();
    store.set('zyx_cloud_token', 'another');
    await assert.rejects(pending, err => err.businessCode === 'ACCOUNT_CHANGED');
    assert.deepEqual(seen, [done]);
});

test('任务提示展示异常不改变签到到账结果', async () => {
    const client = new cloud.default();
    const result = { awardedBeans: 1, beginnerCompleted: { id: 'beginner-checkin-1' } };
    global.wx = { request(options) {
        options.success({ statusCode: 200, data: { code: 0, data: result } });
    } };
    const savedWarn = cc.warn;
    try {
        cc.warn = () => {};
        client.onBeginnerCompleted = () => { throw new Error('scene destroyed'); };
        assert.deepEqual(await client.claimTask('checkin', '2026-12-16'), result);
    } finally { cc.warn = savedWarn; }
});

test('401 自动登录返回另一账号时不重放写请求', async () => {
    const requests = [];
    store.set('zyx_cloud_token', 'old-account');
    global.wx = { request(options) {
        requests.push(new URL(options.url).pathname.split('/').pop());
        if (options.url.endsWith('/players/bootstrap')) {
            options.success({ statusCode: 200, data: { code: 0, data: { token: 'new-account' } } });
        } else options.success({ statusCode: 401, data: { code: 401, message: 'expired' } });
    } };
    await assert.rejects(new cloud.default().exchangeTool('old-claim', 'reviveCard'), error => error.businessCode === 'ACCOUNT_CHANGED');
    assert.deepEqual(requests, ['exchanges', 'bootstrap']);
});

test('服务端缺少双倍升难能力时不扣体力开局', async () => {
    const requests = [];
    global.wx = { request(options) {
        requests.push(options.url);
        options.success({ statusCode: 200, data: { code: 0, data: { capabilities:
            ['bean-collection-progress', 'adaptive-combo-v2', 'bean-collection-1pct', 'bean-tool-shop'] } } });
    } };
    await assert.rejects(cloud.cloudService.startRound('unsupported_fast_ramp'), /游戏服务更新中/);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].endsWith('/health'));
});

test('服务端仍是V3时在扣体力前拦截V4新开局', async () => {
    const requests = [];
    global.wx = { request(options) {
        requests.push(options.url);
        options.success({ statusCode: 200, data: { code: 0, data: { capabilities:
            ['bean-collection-progress', 'adaptive-combo-v2', 'bean-collection-1pct', 'bean-tool-shop', 'difficulty-ramp-2x'] } } });
    } };
    await assert.rejects(cloud.cloudService.startRound('unsupported_pressure'), /游戏服务更新中/);
    assert.equal(requests.length, 1);
});

// ── 微信环境 ──

test('服务端仅支持V6单块投弹时，在扣体力前拦截V7新开局', async () => {
    const requests = [];
    global.wx = { request(options) {
        requests.push(options.url);
        options.success({ statusCode: 200, data: { code: 0, data: { capabilities:
            ['bean-collection-progress', 'adaptive-combo-v2', 'bean-collection-1pct', 'bean-tool-shop',
                'difficulty-ramp-2x', 'difficulty-pressure-v4', 'rising-rows-v5', 'balloon-rescue-v6'] } } });
    } };
    await assert.rejects(cloud.cloudService.startRound('unsupported_balloon_blast'), /游戏服务更新中/);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].endsWith('/health'));
});

test('微信正式版（release）使用 Production API', async () => {
    store.set('zyx_cloud_token', 'test-token');
    global.wx = {
        getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }),
        request: (options) => {
            if (options.url.endsWith('/health')) { options.success({ statusCode: 200, data: { code: 0, data: { capabilities: waveCapabilities } } }); return; }
            assert.equal(options.url, 'https://api.tcjstory.cn/v1/cocos-zyx/games/start');
            assert.equal(options.header.Authorization, 'Bearer test-token');
            assert.equal(options.data.rulesVersion, 34);
            options.success({ statusCode: 200, data: { code: 0, data: { roundId: 'test', sessionToken: 'test-session-token', collectionRule: 'progress_v2', rulesVersion: 34, stamina: { current: 29 } } } });
        },
    };
    assert.equal(cloud.getEnvName(), 'production');
    assert.equal(cloud.isLocalApiOverrideActive(), false);
    assert.equal((await cloud.cloudService.startRound('test')).stamina.current, 29);
});

test('同一提审正式包只按微信环境分流，残留审核全局标记不能固定 Staging', () => {
    let envVersion = 'release';
    global.wx = { request() {}, getAccountInfoSync: () => ({ miniProgram: { envVersion } }) };
    global.window = { __ZYX_WECHAT_REVIEW_BUILD__: true };
    try {
        assert.equal(cloud.getApiBase(), 'https://api.tcjstory.cn/v1/cocos-zyx');
        envVersion = 'trial';
        assert.equal(cloud.getApiBase(), 'https://staging-api.tcjstory.cn/v1/cocos-zyx');
        envVersion = 'develop';
        assert.equal(cloud.getApiBase(), 'https://staging-api.tcjstory.cn/v1/cocos-zyx');
    } finally { delete global.window; }
});

test('微信体验版（trial）使用 Staging API', async () => {
    store.set('zyx_cloud_token', 'test-token');
    global.wx = {
        getAccountInfoSync: () => ({ miniProgram: { envVersion: 'trial' } }),
        request: (options) => {
            if (options.url.endsWith('/health')) { options.success({ statusCode: 200, data: { code: 0, data: { capabilities: waveCapabilities } } }); return; }
            assert.equal(options.url, 'https://staging-api.tcjstory.cn/v1/cocos-zyx/games/start');
            options.success({ statusCode: 200, data: { code: 0, data: { roundId: 'test', sessionToken: 'test-session-token', collectionRule: 'progress_v2', rulesVersion: 34, stamina: { current: 29 } } } });
        },
    };
    assert.equal(cloud.getEnvName(), 'staging');
    assert.equal(cloud.isLocalApiOverrideActive(), true);
    assert.equal((await cloud.cloudService.startRound('test')).stamina.current, 29);
});

test('微信开发版（develop）使用 Staging API', async () => {
    store.set('zyx_cloud_token', 'test-token');
    global.wx = {
        getAccountInfoSync: () => ({ miniProgram: { envVersion: 'develop' } }),
        request: (options) => {
            if (options.url.endsWith('/health')) { options.success({ statusCode: 200, data: { code: 0, data: { capabilities: waveCapabilities } } }); return; }
            assert.equal(options.url, 'https://staging-api.tcjstory.cn/v1/cocos-zyx/games/start');
            options.success({ statusCode: 200, data: { code: 0, data: { roundId: 'test', sessionToken: 'test-session-token', collectionRule: 'progress_v2', rulesVersion: 34, stamina: { current: 29 } } } });
        },
    };
    assert.equal(cloud.getEnvName(), 'staging');
    assert.equal((await cloud.cloudService.startRound('test')).stamina.current, 29);
});

test('微信 getAccountInfoSync 不可用或环境未知时安全兜底到 Production', () => {
    global.wx = { request: () => {} };
    assert.equal(cloud.getApiBase(), 'https://api.tcjstory.cn/v1/cocos-zyx');
    assert.equal(cloud.getEnvName(), 'production');
    global.wx.getAccountInfoSync = () => ({ miniProgram: { envVersion: 'unexpected' } });
    assert.equal(cloud.getApiBase(), 'https://api.tcjstory.cn/v1/cocos-zyx');
    global.wx.getAccountInfoSync = () => { throw new Error('environment unavailable'); };
    assert.equal(cloud.getApiBase(), 'https://api.tcjstory.cn/v1/cocos-zyx');
});

test('V34客户端遇到只支持V33的服务不扣体力开局', async () => {
    store.set('zyx_cloud_token', 'test-token');
    const requests = [];
    global.wx = {
        getAccountInfoSync: () => ({ miniProgram: { envVersion: 'trial' } }),
        request: options => {
            requests.push(options.url);
            options.success({ statusCode: 200, data: { code: 0, data: { capabilities: waveCapabilities.filter(capability => capability !== 'top-space-rise-v34') } } });
        },
    };
    await assert.rejects(cloud.cloudService.startRound('needs_v34'), /游戏服务更新中/);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].endsWith('/health'));
});

test('资料更新只走独立接口并携带微信昵称头像', async () => {
    store.set('zyx_cloud_token', 'test-token');
    global.wx = {
        getAccountInfoSync: () => ({ miniProgram: { envVersion: 'trial' } }),
        request: (options) => {
            if (options.url.endsWith('/health')) { options.success({ statusCode: 200, data: { code: 0, data: { capabilities: ['bean-collection-progress', 'adaptive-combo-v2', 'bean-collection-1pct', 'bean-tool-shop', 'difficulty-ramp-2x', 'difficulty-pressure-v4', 'rising-rows-v5', 'balloon-rescue-v6', 'balloon-blast-v7', 'random-rescue-v8', 'rescue-scoring-v9', 'heart-rescue-v10', 'round-checkpoints-v1', 'revive-card-v11', 'round-tools-lightning-v12', 'rising-specials-lightning-v13', 'round-tool-three-video-v14', 'lightning-ten-rows-v15', 'reward-intents-v1', 'security-audit-v1'] } } }); return; }
            assert.equal(options.url, 'https://staging-api.tcjstory.cn/v1/cocos-zyx/players/profile');
            assert.deepEqual(options.data, { nickname: '微信玩家', avatarUrl: 'https://thirdwx.qlogo.cn/avatar.png' });
            options.success({ statusCode: 200, data: { code: 0, data: { profile: { nickname: '微信玩家' } } } });
        },
    };
    const profile = await cloud.cloudService.updateWeChatProfile('微信玩家', 'https://thirdwx.qlogo.cn/avatar.png');
    assert.equal(profile.nickname, '微信玩家');
});

test('微信建档携带一次性 loginCode，清缓存后 deviceId 改变仍提交微信身份', async () => {
    const bodies = [];
    let loginSeq = 0;
    global.wx = {
        getAccountInfoSync: () => ({ miniProgram: { envVersion: 'develop' } }),
        login: (options) => options.success({ code: `login_code_${++loginSeq}` }),
        request: (options) => {
            if (options.url.endsWith('/health')) { options.success({ statusCode: 200, data: { code: 0, data: { capabilities: ['bean-collection-progress', 'adaptive-combo-v2', 'bean-collection-1pct', 'bean-tool-shop', 'difficulty-ramp-2x', 'difficulty-pressure-v4', 'rising-rows-v5', 'balloon-rescue-v6', 'balloon-blast-v7', 'random-rescue-v8', 'rescue-scoring-v9', 'heart-rescue-v10', 'round-checkpoints-v1', 'revive-card-v11', 'round-tools-lightning-v12', 'rising-specials-lightning-v13', 'round-tool-three-video-v14', 'lightning-ten-rows-v15', 'reward-intents-v1', 'security-audit-v1'] } } }); return; }
            assert.equal(options.url, 'https://staging-api.tcjstory.cn/v1/cocos-zyx/players/bootstrap');
            bodies.push(options.data);
            options.success({ statusCode: 200, data: { code: 0, data: { token: `token_${loginSeq}`, profile: { playerId: 'stable_player' } } } });
        },
    };
    assert.equal((await cloud.cloudService.bootstrap('', '')).playerId, 'stable_player');
    store.clear();
    assert.equal((await cloud.cloudService.bootstrap('', '')).playerId, 'stable_player');
    assert.equal(bodies[0].loginCode, 'login_code_1');
    assert.equal(bodies[1].loginCode, 'login_code_2');
    assert.ok(bodies[0].deviceId);
    assert.ok(bodies[1].deviceId);
    assert.notEqual(bodies[0].deviceId, bodies[1].deviceId);
});

test('wx.login 失败时不发建档请求，不静默创建新的设备账号', async () => {
    let requested = false;
    global.wx = {
        login: (options) => options.fail({ errMsg: 'login:fail test' }),
        request: () => { requested = true; },
    };
    await assert.rejects(cloud.cloudService.bootstrap('', ''), /login:fail test/);
    assert.equal(requested, false);
});

test('已授权玩家直接读取微信资料，不重复创建原生授权按钮', async () => {
    let buttonCreated = false;
    global.wx = {
        getSetting: (options) => options.success({ authSetting: { 'scope.userInfo': true } }),
        getUserInfo: (options) => options.success({
            userInfo: { nickName: '  已授权玩家  ', avatarUrl: 'https://thirdwx.qlogo.cn/avatar.png' },
        }),
        createUserInfoButton: () => { buttonCreated = true; },
    };
    assert.deepEqual(await platform.requestWeChatUserProfile(), {
        nickName: '已授权玩家', avatarUrl: 'https://thirdwx.qlogo.cn/avatar.png',
    });
    assert.equal(buttonCreated, false);
});

test('未授权玩家使用全屏透明原生按钮，授权成功销毁按钮并收起底部说明层', async () => {
    let tap;
    let destroyed = 0;
    let sheetShown = 0;
    let sheetHidden = 0;
    let getUserProfileCalled = false;
    global.wx = {
        getSetting: (options) => options.success({ authSetting: { 'scope.userInfo': false } }),
        getUserInfo: () => { throw new Error('未授权时不得直接读取资料'); },
        getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
        createUserInfoButton: (options) => {
            assert.equal(options.type, 'text');
            assert.equal(options.text, '');
            assert.equal(options.style.left, 0);
            assert.equal(options.style.top, 0);
            assert.equal(options.style.width, 390);
            assert.equal(options.style.height, 844);
            assert.equal(options.style.backgroundColor, 'rgba(0,0,0,0)');
            assert.equal(options.style.borderWidth, 0);
            return { onTap: (callback) => { tap = callback; }, destroy: () => { destroyed++; } };
        },
        getUserProfile: () => { getUserProfileCalled = true; },
    };
    const pending = platform.requestWeChatUserProfile(() => {
        sheetShown++;
        return () => { sheetHidden++; };
    });
    tap({ userInfo: { nickName: '  微信玩家  ', avatarUrl: 'https://thirdwx.qlogo.cn/avatar.png' } });
    assert.deepEqual(await pending, { nickName: '微信玩家', avatarUrl: 'https://thirdwx.qlogo.cn/avatar.png' });
    assert.equal(destroyed, 1);
    assert.equal(sheetShown, 1);
    assert.equal(sheetHidden, 1);
    assert.equal(getUserProfileCalled, false);
});

test('原生授权拒绝返回真实错误并收起说明层，旧容器才使用 getUserProfile 兜底', async () => {
    let tap;
    let sheetHidden = 0;
    global.wx = {
        createUserInfoButton: () => ({ onTap: (callback) => { tap = callback; }, destroy: () => undefined }),
    };
    const denied = platform.requestWeChatUserProfile(() => () => { sheetHidden++; });
    tap({ errMsg: 'getUserInfo:fail auth deny' });
    await assert.rejects(denied, /auth deny/);
    assert.equal(sheetHidden, 1);
    global.wx = {
        getUserProfile: (options) => options.success({ userInfo: { nickName: '旧版玩家', avatarUrl: '' } }),
    };
    assert.deepEqual(await platform.requestWeChatUserProfile(), { nickName: '旧版玩家', avatarUrl: '' });
});

test('原生授权按钮创建异常时也清理底部说明层', async () => {
    let sheetHidden = 0;
    global.wx = {
        createUserInfoButton: () => { throw new Error('create button failed'); },
    };
    await assert.rejects(
        platform.requestWeChatUserProfile(() => () => { sheetHidden++; }),
        /create button failed/,
    );
    assert.equal(sheetHidden, 1);
});

test('Web 与无效微信昵称不会伪装授权成功', async () => {
    await assert.rejects(platform.requestWeChatUserProfile(), /不支持/);
    global.wx = { getUserProfile: (options) => options.success({ userInfo: { nickName: ' ', avatarUrl: '' } }) };
    await assert.rejects(platform.requestWeChatUserProfile(), /有效的微信昵称/);
});

test('账号切换后旧请求的成功回执和401均不能覆盖新账号或替新账号重试旧操作', async () => {
    for (const statusCode of [200,401]) {
        store.set('zyx_cloud_token','account-a-token');
        let finish;
        let count=0;
        global.wx={request(options){count++;finish=()=>options.success({statusCode,data:statusCode===200?{code:0,data:{profile:{playerId:'account-a'}}}:{code:401,message:'expired'}});}};
        const request=cloud.cloudService.exchangeTool('old_account_pending','hammer');
        store.set('zyx_cloud_token','account-b-token');
        finish();
        await assert.rejects(request,error=>error.businessCode==='ACCOUNT_CHANGED');
        assert.equal(count,1);
        assert.equal(store.get('zyx_cloud_token'),'account-b-token');
    }
});
