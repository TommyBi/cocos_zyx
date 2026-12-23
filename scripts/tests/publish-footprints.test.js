const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const { createRequire } = require('node:module');

const script = path.resolve(__dirname, '../publish-remote.js');
const localRequire = createRequire(script);
const project = path.resolve(__dirname, '../..');
const cityDirectory = path.join(project, 'server/src/footprints-art/v4/chengdu');
const manifest = fs.readFileSync(path.join(cityDirectory, 'manifest.json'));
const expected = JSON.parse(manifest).files;
const digest = body => crypto.createHash('sha256').update(body).digest('hex');
const scope = ['--city', 'chengdu', '--manifest-sha256', digest(manifest)];
const prefix = 'cocos-zyx/footprints/v4/chengdu/';

async function run(args, { existing = false, corruptReadback = false } = {}) {
    const sent = [], read = [], log = [], errors = [];
    const mockFs = Object.create(fs);
    const envPath = path.join(project, '.oss.local.env');
    mockFs.existsSync = file => file === envPath || fs.existsSync(file);
    mockFs.readFileSync = (file, ...rest) => file === envPath
        ? 'OSS_ACCESS_KEY_ID=test\nOSS_ACCESS_KEY_SECRET=test\n' : fs.readFileSync(file, ...rest);
    const fakeHttps = {
        request(options, callback) {
            const request = new EventEmitter();
            request.setTimeout = () => {};
            request.end = body => {
                assert.equal(options.method, 'PUT');
                assert.equal(options.host, 'tcjstory-cocos-zyx.oss-cn-beijing.aliyuncs.com');
                assert.equal(options.headers['x-oss-forbid-overwrite'], 'true');
                assert.equal(options.headers['x-oss-object-acl'], 'private');
                assert.equal(options.headers['Cache-Control'], 'public, max-age=31536000, immutable');
                assert.ok(options.path.startsWith('/' + prefix));
                const file = options.path.slice(1 + prefix.length);
                assert.equal(digest(body), expected[file]?.sha256);
                sent.push(file);
                const response = Readable.from([]);
                response.statusCode = existing ? 409 : 200;
                callback(response);
            };
            return request;
        },
    };
    const context = {
        require: name => name === 'https' ? fakeHttps : name === 'fs' ? mockFs : localRequire(name),
        __dirname: path.dirname(script), Buffer, AbortSignal,
        process: { argv: ['node', script, ...args], exit: code => { throw Error(errors.join('\n') || String(code)); } },
        console: { log: line => log.push(line), error: line => errors.push(line) },
        fetch: async (url, options) => {
            const address = new URL(url);
            assert.equal(address.origin, 'https://cdn.tcjstory.cn');
            assert.ok(address.pathname.startsWith('/' + prefix));
            assert.match(options.headers.Referer, /^https:\/\/servicewechat\.com\/.+\/page-frame\.html$/);
            const file = address.pathname.slice(1 + prefix.length);
            assert.ok(expected[file]);
            read.push(file);
            return { ok: true, status: 200, arrayBuffer: async () => corruptReadback ? Buffer.from('test') : fs.readFileSync(path.join(cityDirectory, file)) };
        },
    };
    await vm.runInNewContext(fs.readFileSync(script, 'utf8'), context, { filename: script });
    return { sent, read, log };
}

test('单城本地校验拒绝错版本、未知城市与越界参数', async () => {
    const checked = await run(['--footprints-check', ...scope]);
    assert.equal(checked.sent.length, 0);
    assert.equal(checked.read.length, 0);
    assert.ok(checked.log.some(line => line.includes('chengdu') && line.includes(String(Object.keys(expected).length))));
    await assert.rejects(run(['--footprints', '--city', 'chengdu', '--manifest-sha256', '0'.repeat(64)]), /清单版本不符/);
    await assert.rejects(run(['--footprints', '--city', 'unlisted-test-town']), /没有登记/);
    await assert.rejects(run(['--footprints', '--city', '../chongqing']), /城市 ID/);
    await assert.rejects(run(['--share', '--city', 'chengdu']), /仅接受足迹模式/);
    await assert.rejects(run(['--footprints', '--ctiy', 'chengdu']), /Unknown option/);
});

test('成都首次发布和重试只触及该城清单图片，并逐图读回', async () => {
    for (const existing of [false, true]) {
        const { sent, read, log } = await run(['--footprints', ...scope], { existing });
        assert.deepEqual([...sent].sort(), Object.keys(expected).sort());
        assert.deepEqual(read, sent);
        const status = existing ? 'existing ' : 'uploaded ';
        assert.equal(log.filter(line => line.startsWith(status)).length, Object.keys(expected).length);
    }
    await assert.rejects(run(['--footprints', ...scope], { existing: true, corruptReadback: true }), /CDN 资源校验失败/);
});
