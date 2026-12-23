// Run the official WeChat game protection tool before the GM and environment checks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { setTimeout: wait } = require('node:timers/promises');

const root = path.resolve(__dirname, '../build/wechatgame');
const configName = 'code.fortify.config.json';
const config = require('../settings/code.fortify.config.json');

function readProtected(dir, file, level) {
    const code = fs.readFileSync(path.join(dir, file), 'utf8');
    const marker = /\/\/WXAG_OBF_PLUGIN_BY_\(([a-zA-Z0-9+/=]+)\)/.exec(code);
    assert.ok(marker, file + ' 缺少微信加固标记');
    const metadata = JSON.parse(Buffer.from(marker[1], 'base64').toString('utf8'));
    assert.equal(metadata.obf_level, level, file + ' 加固等级错误');
    const sourceMap = JSON.parse(fs.readFileSync(path.join(dir, file + '.map'), 'utf8'));
    assert.ok(sourceMap.version === 3 && sourceMap.sources.length && sourceMap.mappings, file + ' 缺少有效的源码映射');
    new vm.Script(code, { filename: file });
    return crypto.createHash('sha256').update(code).digest('hex');
}

function verifyProtection(dir) {
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, configName))), config);
    const project = JSON.parse(fs.readFileSync(path.join(dir, 'project.config.json')));
    assert.ok(project.setting.es6 === true && project.setting.minified === true && project.setting.disableSWC === false);
    return config.obfuscation.tasks.flatMap(({ level, files }) => files.map(file => ({
        file, level, sha256: readProtected(dir, file, level),
    })));
}

async function fortify() {
    const keyFile = process.env.WECHAT_FORTIFY_KEY_FILE;
    const work = fs.mkdtempSync(path.join(path.dirname(root), 'wechat-fortify-'));
    const result = work;
    if (keyFile) {
        const secret = fs.realpathSync(keyFile);
        assert.ok(!secret.startsWith(root + path.sep), '加固密钥应在微信工程目录之外');
        const { protect } = require('minigame-code-fortify-cli');
        assert.ok(await protect(root, result, { secretConfigPath: secret }), '微信加固 CLI 失败');
    } else {
        // Isolate the IDE's original-script backups and workspace settings from the upload.
        fs.cpSync(root, work, { recursive: true });
        const cli = process.env.WECHAT_DEVTOOLS_CLI || '/Applications/wechatwebdevtools.app/Contents/MacOS/cli';
        console.log('在此工程的「游戏深度保护」中点击「全部加固」：' + work);
        try {
            execFileSync(cli, ['open', '--project', work, '--lang', 'zh'], { stdio: 'inherit' });
        } catch (_) {
            console.log('开发者工具未接受 CLI 打开请求，可在「项目 → 导入」打开上面的目录。');
        }
        const expires = Date.now() + 15 * 60 * 1000;
        while (true) {
            try {
                verifyProtection(work);
                break;
            } catch (error) {
                if (Date.now() >= expires) throw error;
                await wait(1000);
            }
        }
    }
    for (const { level, files } of config.obfuscation.tasks) {
        for (const file of files) {
            readProtected(result, file, level);
            fs.copyFileSync(path.join(result, file), path.join(root, file));
            fs.copyFileSync(path.join(result, file + '.map'), path.join(root, file + '.map'));
        }
    }
    console.log('微信深度保护已验证', JSON.stringify(verifyProtection(root)));
}

if (require.main === module) fortify().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { verifyProtection };
