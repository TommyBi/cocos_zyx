const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { verifyWechatRelease } = require('../verify-wechat-release');
const { verifyReleaseProcedure } = require('../verify-release-procedure');
const { verifyProductionRelease } = require('../verify-production-release');

const repoRoot = path.resolve(__dirname, '..', '..');
const clientVersion = fs.readFileSync(path.join(repoRoot, 'assets', 'script', 'GameMainScene.ts'), 'utf8')
    .match(/const\s+CLIENT_VERSION\s*=\s*['"]([^'"]+)['"]/)[1];

function writeFixture(route, marker) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-release-fixture-'));
    fs.mkdirSync(path.join(dir, 'assets', 'main'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'game.js'), `${marker ? '__ZYX_WECHAT_REVIEW_BUILD__\n' : ''}require('./ccRequire');\n`);
    const env = route === 'hardcoded-staging'
        ? "function env(){ return 'staging'; }"
        : `function env(){
            try {
              var info = wx.getAccountInfoSync && wx.getAccountInfoSync();
              var version = info && info.miniProgram ? info.miniProgram.envVersion : 'release';
              if (version === 'develop' || version === 'trial') return 'staging';
              return 'production';
            } catch (error) { return 'production'; }
          }`;
    fs.writeFileSync(path.join(dir, 'assets', 'main', 'index.js'), `window.__require=function(modules,cache){
      function load(name){ if(!cache[name]){ var module={exports:{}}; cache[name]=module; modules[name][0](function(){}, module, module.exports);} return cache[name].exports; }
      return load;
    }({
      CloudService:[function(require,module,exports){
        ${env}
        exports.clientVersion='${clientVersion}';
        exports.getApiBase=function(){ return env()==='staging' ? 'https://staging-api.tcjstory.cn/v1/cocos-zyx' : 'https://api.tcjstory.cn/v1/cocos-zyx'; };
        exports.getEnvName=env;
      },{}],
      WeChatFriends:[function(require,module,exports){
        exports.friendScoreKey=function(){ return window.__require('CloudService').getEnvName()==='production' ? 'zyx_best_score_v1' : 'zyx_best_score_staging_v1'; };
      },{}]
    },{},[]);
    `);
    return dir;
}

test('发布流程回归确认唯一入口仍接在构建、上传和源码分流上', () => {
    const report = verifyReleaseProcedure({ repoRoot });
    assert.equal(report.sourceRouting, 'runtime-wechat-envVersion');
});

test('实际产物门禁放行按微信环境分流的包，并拒绝写死 Staging 或审核标记', () => {
    const routed = verifyWechatRelease({ repoRoot, buildRoot: writeFixture('routed', false), expectedVersion: clientVersion });
    assert.equal(routed.routing.release, 'https://api.tcjstory.cn/v1/cocos-zyx');
    assert.equal(routed.routing.develop, 'https://staging-api.tcjstory.cn/v1/cocos-zyx');
    assert.throws(
        () => verifyWechatRelease({ repoRoot, buildRoot: writeFixture('hardcoded-staging', false), expectedVersion: clientVersion }),
        /环境路由不符合同一包发布标准/,
    );
    assert.throws(
        () => verifyWechatRelease({ repoRoot, buildRoot: writeFixture('routed', true), expectedVersion: clientVersion }),
        /旧审核标记/,
    );
});

test('正式发布检查拒绝缺授权、错版本和被替换的冻结产物', () => {
    const record = {
        clientVersion: '2026.11.21.06',
        reviewBuild: false,
        sameArtifactForReviewAndRelease: true,
        reviewApprovedReportedByUser: true,
        artifact: { directory: '/approved', gameJsSha256: 'game', mainModuleSha256: 'main' },
    };
    const base = {
        userApproved: true,
        clientVersion: '2026.11.21.06',
        releaseRecord: record,
        artifactDirectory: '/approved',
        artifactHashes: { gameJsSha256: 'game', mainModuleSha256: 'main' },
        skipArtifactExecution: true,
        productionRecord: { approvedClientVersion: '2026.11.21.06' },
    };
    assert.equal(verifyProductionRelease(base).status, 'ready');
    assert.throws(() => verifyProductionRelease({ ...base, userApproved: false }), /明确授权/);
    assert.throws(() => verifyProductionRelease({ ...base, clientVersion: '2026.11.21.05' }), /禁止换包/);
    assert.throws(() => verifyProductionRelease({
        ...base,
        releaseRecord: { ...record, reviewBuild: true },
    }), /同一产物/);
    assert.throws(() => verifyProductionRelease({
        ...base,
        artifactHashes: { gameJsSha256: 'changed', mainModuleSha256: 'main' },
    }), /game\.js/);
    assert.equal(verifyProductionRelease({
        ...base,
        productionRecord: { approvedClientVersion: '2026.11.21.05' },
    }).status, 'backend-pending');
});

test('已审核且正式后端对齐的冻结产物可以通过正式发布检查', () => {
    const directory = writeFixture('routed', false);
    const hash = relative => createHash('sha256').update(fs.readFileSync(path.join(directory, relative))).digest('hex');
    const report = verifyProductionRelease({
        repoRoot,
        clientVersion,
        userApproved: true,
        releaseRecord: {
            clientVersion,
            reviewBuild: false,
            sameArtifactForReviewAndRelease: true,
            reviewApprovedReportedByUser: true,
            artifact: {
                directory,
                gameJsSha256: hash('game.js'),
                mainModuleSha256: hash('assets/main/index.js'),
            },
        },
        productionRecord: { approvedClientVersion: clientVersion },
    });
    assert.equal(report.status, 'ready');
    assert.equal(report.routingVerified, true);
    assert.equal(report.clientVersion, clientVersion);
});

test('正式发布命令在缺少授权或版本错误时失败', () => {
    const script = path.join(repoRoot, 'scripts', 'verify-production-release.js');
    const missing = spawnSync(process.execPath, [script, clientVersion], { encoding: 'utf8' });
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /明确授权/);
    const wrong = spawnSync(process.execPath, [script, '1999.01.01.01', '--approved-by-user'], { encoding: 'utf8' });
    assert.equal(wrong.status, 1);
    assert.match(wrong.stderr, /禁止换包/);
});
