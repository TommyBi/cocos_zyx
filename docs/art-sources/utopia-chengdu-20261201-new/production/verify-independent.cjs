'use strict';

// Run the existing real-Cocos individual/overlap review against this city's
// current master. Its historical fixture paths are relative to the runner.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const layers = path.join(__dirname, 'layers');
const manifest = require(path.join(layers, 'manifest.json'));
const previous = path.resolve(__dirname, '../../utopia-chengdu-20261130/layered-regeneration-v3');
const cases = [
    ['两处匾额与蒸笼铺', ['jinli-plaque', 'jinli-houses-right', 'steamer-stall']],
    ['戏台与演员', ['opera-stage', 'opera-performer', 'opera-lanterns']],
    ['后排三人茶席', ['opera-stage', 'opera-tea-back']],
    ['左右两席与花栏', ['opera-tea-left', 'opera-tea-right', 'heming-teahouse']],
    ['观众就席', ['opera-stage', 'opera-performer', 'opera-lanterns', 'opera-tea-back', 'opera-tea-left', 'opera-tea-right']],
    ['麻将与添茶', ['mahjong-table', 'foreground-tea', 'pink-city-tree']],
    ['完整茶园', ['opera-stage', 'heming-teahouse', 'opera-performer', 'opera-lanterns', 'opera-tea-back', 'opera-tea-left', 'opera-tea-right', 'mahjong-table', 'foreground-tea', 'park-wayfinding']],
    ['糖画摊旁的母女', ['sugar-art-stall', 'jinli-near-pair', 'jinli-houses-right', 'shop-browsers']],
    ['祠门与石狮', ['wuhou-plaque', 'wuhou-red-wall', 'shrine-lions', 'shrine-wall-visitors']],
    ['牌坊与街巷行人', ['jinli-plaque', 'jinli-houses-left', 'jinli-distant-walkers', 'shrine-gate-visitors', 'street-link-walkers']],
    ['草堂与竹径行人', ['dufu-cottage', 'dufu-bamboo', 'west-plaza-walkers', 'cottage-walkers', 'park-wayfinding']],
    ['春熙路与行道树', ['anshun-bridge', 'chunxi-sign', 'ifs-panda', 'left-tree', 'east-plaza-far']],
    ['摊位与前景戏台', ['sugar-art-stall', 'jinli-near-pair', 'steamer-stall', 'jinli-houses-right', 'opera-stage']],
    ['两段檐口挂灯', ['jinli-houses-right', 'jinli-houses-left', 'gateway-lanterns', 'shop-lanterns', 'opera-stage', 'opera-lanterns']],
    ['全城净画', manifest.unlocks.map(item => item.id)],
];

async function verifyLiveArt(origin) {
    const bootstrap = await fetch(new URL('/v1/cocos-zyx/players/bootstrap', origin), {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deviceId: 'device_footprints_review_' + crypto.randomUUID() }),
    });
    assert.equal(bootstrap.status, 200);
    const { data: { token } } = await bootstrap.json();
    const response = await fetch(new URL('/v1/cocos-zyx/footprints/cities/chengdu', origin), {
        headers: { authorization: 'Bearer ' + token },
    });
    assert.equal(response.status, 200);
    const { data: { scene } } = await response.json();
    assert.deepEqual(scene.canvas, manifest.canvas, '运行游戏须使用本次画布');
    assert.equal(scene.title, manifest.title);
    const offers = new Map(scene.unlocks.map(item => [item.id, item]));
    assert.equal(offers.size, 43);
    for (const item of manifest.unlocks) {
        const live = offers.get(item.id);
        assert.ok(live, item.id);
        assert.deepEqual(live.marker, item.marker, item.id);
        for (const key of ['x', 'y', 'width', 'height']) assert.equal(live.layer[key], item.layer[key], item.id);
    }
    // Interior PNGs are exported without the top/bottom screen-feather pass.
    // Checking their content hashes detects a stale preview with the same IDs.
    for (const id of ['jinli-plaque', 'opera-stage', 'mahjong-table']) {
        const item = manifest.unlocks.find(entry => entry.id === id);
        const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(layers, item.layer.file))).digest('hex');
        assert.equal(offers.get(id).layer.file, id + '.' + hash.slice(0, 16) + '.png');
    }
}

async function main() {
    const origin = new URL(process.env.FOOTPRINTS_ORIGIN || 'http://127.0.0.1:7519');
    assert.ok(origin.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(origin.hostname));
    const known = new Set(manifest.unlocks.map(item => item.id));
    assert.equal(known.size, 43);
    for (const [label, ids] of cases) for (const id of ids) assert.ok(known.has(id), label + ' / ' + id);
    await verifyLiveArt(origin);
    const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'chengdu-cocos-layer-review-'));
    try {
        fs.copyFileSync(path.join(previous, 'verify-cases.cjs'), path.join(sandbox, 'verify-cases.cjs'));
        fs.mkdirSync(path.join(sandbox, 'layers'));
        fs.copyFileSync(path.join(layers, 'manifest.json'), path.join(sandbox, 'layers/manifest.json'));
        fs.writeFileSync(path.join(sandbox, 'review-cases.json'), JSON.stringify(cases));
        const result = spawnSync(process.execPath, [path.join(sandbox, 'verify-cases.cjs')], {
            stdio: 'inherit',
            env: {
                ...process.env,
                FOOTPRINTS_ORIGIN: origin.origin,
                PLAYWRIGHT_PATH: process.env.PLAYWRIGHT_PATH || require.resolve('playwright'),
                QA_OUTPUT: process.env.QA_OUTPUT || path.resolve('output/footprints-chengdu-rebuild-20261201/independent'),
            },
        });
        if (result.error) throw result.error;
        assert.equal(result.status, 0, 'Cocos 独显及交叠验收');
    } finally {
        fs.rmSync(sandbox, { recursive: true, force: true });
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
