/**
 * 正式发布前的冻结产物检查。
 *
 * 只重新执行审核通过时冻结的那一份微信包，不构建、不上传、不连接服务器。
 * 退出码 0：可以在微信后台发布该版本。
 * 退出码 2：产物正确，但正式后端记录还不是这个版本，不能先发前端。
 * 退出码 1：产物不能发布。
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { verifyWechatRelease } = require('./verify-wechat-release');

function sha256(filePath) {
    return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function compareBackend(clientVersion, productionRecord) {
    const productionVersion = productionRecord && productionRecord.approvedClientVersion || '';
    if (productionVersion !== clientVersion) {
        return { status: 'backend-pending', productionVersion };
    }
    return { status: 'ready', productionVersion };
}

function verifyProductionRelease(options = {}) {
    if (options.userApproved !== true) {
        throw new Error('正式发布缺少用户明确授权。用户明确说明审核通过并正式上线后，才可加上 --approved-by-user');
    }
    const clientVersion = options.clientVersion;
    if (!clientVersion) throw new Error('必须显式传入审核通过的客户端版本号');
    if (process.env.WECHAT_REVIEW_BUILD || process.env.__ZYX_WECHAT_REVIEW_BUILD__) {
        throw new Error('检测到固定 Staging 的审核标记，禁止正式发布');
    }

    const repoRoot = options.repoRoot || path.resolve(__dirname, '..');
    const record = options.releaseRecord || JSON.parse(
        fs.readFileSync(path.join(repoRoot, 'output', 'current-wechat-release.json'), 'utf8'));
    if (record.clientVersion !== clientVersion) {
        throw new Error(`版本 ${clientVersion} 不是当前提审记录 ${record.clientVersion || '未知'}，禁止换包发布`);
    }
    if (record.reviewBuild !== false || record.sameArtifactForReviewAndRelease !== true) {
        throw new Error('当前提审记录不是提审与正式共用的同一产物');
    }
    if (record.reviewApprovedReportedByUser !== true) {
        throw new Error('提审记录尚未记下用户确认审核通过，禁止正式发布');
    }

    const artifact = record.artifact || {};
    const directory = options.artifactDirectory || artifact.directory;
    if (!directory) throw new Error('提审记录缺少冻结产物目录');
    const hashes = options.artifactHashes || {
        gameJsSha256: sha256(path.join(directory, 'game.js')),
        mainModuleSha256: sha256(path.join(directory, 'assets', 'main', 'index.js')),
    };
    if (!artifact.gameJsSha256 || hashes.gameJsSha256 !== artifact.gameJsSha256) {
        throw new Error('冻结 game.js 与提审记录不一致，禁止换包发布');
    }
    if (!artifact.mainModuleSha256 || hashes.mainModuleSha256 !== artifact.mainModuleSha256) {
        throw new Error('冻结主模块与提审记录不一致，禁止换包发布');
    }

    const gate = options.skipArtifactExecution ? null : verifyWechatRelease({
        repoRoot: options.repoRoot || repoRoot,
        buildRoot: directory,
        expectedVersion: clientVersion,
    });
    let productionRecord = options.productionRecord;
    if (productionRecord === undefined) {
        const productionPath = path.join(repoRoot, 'output', 'current-production-release.json');
        productionRecord = fs.existsSync(productionPath)
            ? JSON.parse(fs.readFileSync(productionPath, 'utf8')) : null;
    }
    const backend = compareBackend(clientVersion, productionRecord);
    return {
        clientVersion,
        artifactDirectory: directory,
        gameJsSha256: hashes.gameJsSha256,
        mainModuleSha256: hashes.mainModuleSha256,
        routingVerified: Boolean(gate),
        ...backend,
    };
}

if (require.main === module) {
    try {
        const args = process.argv.slice(2);
        const report = verifyProductionRelease({
            clientVersion: args.find((arg) => !arg.startsWith('--')),
            userApproved: args.includes('--approved-by-user'),
        });
        console.log(JSON.stringify(report, null, 2));
        if (report.status === 'ready') {
            console.log(`正式发布检查通过：冻结产物 ${report.clientVersion} 与正式服记录一致，可以在微信后台发布这个版本。不要重新构建或换包。`);
            return;
        }
        console.error(`正式发布检查未完成：冻结产物 ${report.clientVersion} 路由正确，但正式服记录仍是 ${report.productionVersion || '空'}。先晋升本次提审已验收的同一 Staging 镜像，更新正式发布记录后重新执行本检查。现在不能在微信后台发布。`);
        process.exitCode = 2;
    } catch (error) {
        console.error(`正式发布检查失败，禁止发布：${error && error.message ? error.message : error}`);
        process.exitCode = 1;
    }
}

module.exports = { compareBackend, verifyProductionRelease };
