'use strict';

// 从仓库根目录运行。只读冻结目录和本地 Web Mobile，证据写在本脚本旁。
// PLAYWRIGHT_PATH=... PREVIEW_BUILD_DIR=build/staging-tasks-02-20261217/web-mobile node output/releases/20261217-staging-tasks-02b/frozen-check.cjs output/releases/.../wechatgame-v...
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = process.cwd();
const web = fs.realpathSync(process.env.PREVIEW_BUILD_DIR || 'build/staging-tasks-02-20261217/web-mobile');
const frozen = fs.realpathSync(process.argv[2] || process.env.FROZEN_DIR ||
    'output/releases/20261217-staging-tasks-01/wechatgame-v2026.12.17.01');
const file = 'subpackages/home/game.js';
const home = fs.readFileSync(path.join(frozen, file));
const sha256 = crypto.createHash('sha256').update(home).digest('hex');
const protection = require(path.join(root, 'scripts/fortify-wechat')).verifyProtection(frozen);
assert.equal(protection.find(x => x.file === file)?.sha256, sha256);
const receipt = path.join(path.dirname(frozen), 'fortification.json');
const expected = process.env.FROZEN_HOME_SHA256 || (fs.existsSync(receipt) &&
    JSON.parse(fs.readFileSync(receipt, 'utf8')).find(x => x.file === file)?.sha256);
assert.ok(expected, '请先提供冻结目录同级 fortification.json，或设置 FROZEN_HOME_SHA256 为加固日志中的哈希');
assert.equal(sha256, expected, '首页脚本与加固记录不一致');
const webMain = fs.readFileSync(path.join(web, 'assets/main/index.js'), 'utf8');
const webVersion = webMain.match(/CLIENT_VERSION\s*=\s*['"]([0-9.]+)['"]/)?.[1] || 'unknown';
const version = path.basename(frozen).replace(/^wechatgame-v/, '');
assert.ok(fs.readFileSync(path.join(frozen, 'assets/main/index.js'), 'utf8').includes(version), '冻结目录名须与包内版本一致');
const output = fs.mkdtempSync(path.join(__dirname, 'evidence-'));
console.log(JSON.stringify({ output, frozen, version, sha256, web, webVersion, scope: '冻结首页脚本 + 本地 Web 主程序 + 临时开发 API' }));

async function phone(browser, origin, width, height) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2,
        hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    page.setDefaultTimeout(25000);
    const api = origin + '/v1/cocos-zyx/';
    const errors = [], claims = [];
    let loads = 0, blocked = 0;
    page.on('console', msg => {
        if (msg.type() === 'error' || msg.type() === 'warning') console.error('browser',msg.type(),msg.text().slice(0,160).replace(/[a-zA-Z0-9_-]{20,}/g,'[redacted]'));
    });
    page.on('requestfailed', req=>console.error('failed',new URL(req.url()).pathname,req.failure()?.errorText));
    page.on('response', r=>{if(r.url().startsWith(api)) console.log('api',new URL(r.url()).pathname,r.status())});
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {
        if (r.url().startsWith(api) && !r.ok()) errors.push(new URL(r.url()).pathname + ' ' + r.status());
    });
    await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin) { blocked++; return route.abort(); }
        if (url.pathname.startsWith('/v1/cocos-zyx/')) {
            if (req.url() === api + 'tasks/claim') claims.push(req.postDataJSON().id);
            return route.continue();
        }
        if (/^\/assets\/home\/index(?:\.[a-f0-9]+)?\.js$/.test(url.pathname)) {
            loads++;
            return route.fulfill({ contentType: 'application/javascript', body: home });
        }
        const relative = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
        const local = path.resolve(web, '.' + relative);
        if (!local.startsWith(web + path.sep) || !fs.existsSync(local) || !fs.statSync(local).isFile()
            || !fs.realpathSync(local).startsWith(web + path.sep)) return route.fulfill({ status: 404 });
        return route.fulfill({ path: local });
    });
    await page.addInitScript(() => {
        // Web Debug 的本地 API 默认是 8080。与项目预览服务器一样，将它映射回页面的独占端口。
        const original = window.fetch;
        window.fetch = function (input, options) {
            if (typeof input === 'string' && input.startsWith('http://127.0.0.1:8080/v1/cocos-zyx/')) {
                input = location.origin + input.slice('http://127.0.0.1:8080'.length);
            }
            return original.call(this, input, options);
        };
        window.findUI = function find(name, node = window.cc?.director?.getScene()) {
            if (!node || !cc.isValid(node, true) || (!(node instanceof cc.Scene) && !node.activeInHierarchy)) return;
            if (node.name === name) return node;
            for (const child of node.children) {
                const match = find(name, child);
                if (match) return match;
            }
        };
        window.readLabel = name => findUI(name)?.getComponentsInChildren(cc.Label)
            .map(l => l.string).join('').replace(/\s/g, '') || '';
    });
    const shot = name => page.screenshot({ path: path.join(output, name + '-' + width + '.png') });
    const visible = (name, show = true) => page.waitForFunction(([name, show]) => !!findUI(name) === show, [name, show]);
    const label = (name, value) => page.waitForFunction(([name, value]) => readLabel(name) === value, [name, String(value)]);
    const tap = async (name, times = 1) => {
        await visible(name);
        const [x, y] = await page.evaluate(name => {
            const p = findUI(name).convertToWorldSpaceAR(cc.v2());
            return [innerWidth * p.x / cc.winSize.width, innerHeight * (1 - p.y / cc.winSize.height)];
        }, name);
        assert.ok(x > 0 && x < width && y > 0 && y < height, name);
        for (let i = 0; i < times; i++) await page.touchscreen.tap(x, y);
    };
    const response = async (endpoint, act) => {
        const [r] = await Promise.all([page.waitForResponse(api + endpoint), act()]);
        const body = await r.json();
        assert.equal(body.code, 0, endpoint + ' ' + (body.errorCode || body.message || ''));
        return body.data;
    };
    const open = async (button, panel) => {
        await tap(button);
        await visible(panel);
        await page.waitForTimeout(500);
    };
    const close = async panel => { await tap('taskClose'); await visible(panel, false); };
    const enter = async () => {
        const count = loads;
        const data = await response('tasks', () => page.goto(origin + '/?localApi=1&home=1'));
        await visible('beginnerEntry');
        await label('moodBeanCount', data.profile.moodBeanBalance);
        assert.equal(loads, count + 1, '本次页面必须且只加载一次冻结首页');
        await page.evaluate(() => { const gm = findUI('gmFloatingBubble'); if (gm) gm.active = false; });
        await page.waitForTimeout(800);
        return data;
    };
    try {
        const first = await enter();
        assert.equal(first.profile.moodBeanBalance, 0);
        assert.equal(first.checkin.signed, false);
        assert.equal(first.beginner.id, 'beginner-clear-1');
        assert.equal(first.daily.length,6);
        const short={score:3000,rounds:3,collect:300};
        assert.equal(new Set(first.daily.slice(0,2).map(t=>t.kind)).size,2);
        assert.ok(first.daily.slice(0,2).every(t=> t.kind in short && t.target===short[t.kind] && t.reward===1 && !t.claimed && !t.progress));
        assert.deepEqual(Object.fromEntries(first.daily.slice(2).map(t => [t.kind, t.target])), { clear: 500, bomb: 100, element: 5, night: 5 });
        assert.ok(first.daily.slice(2).every(t => t.reward === 2 && !t.claimed && !t.progress));
        await shot('home');
        await open('checkinEntry', 'checkinPanel');
        await shot('checkin');
        assert.doesNotMatch(await page.evaluate(()=>readLabel('checkinPanel')),/共得|再开一轮|签满7天/);
        const target=width===390?'checkinDay7':'checkinAction';
        const signed = await response('tasks/claim', () => tap(target, 2));
        assert.equal(signed.daily.length,6);
        assert.ok(signed.checkin.signed && signed.awardedBeans === 1 && signed.profile.moodBeanBalance === 1);
        await page.waitForFunction(() => findUI('checkinAction')?.getComponent(cc.Button)?.interactable === false);
        await label('moodBeanCount', 1);
        await tap('checkinAction');
        await visible('toast', false);
        await shot('signed');
        await close('checkinPanel');
        await open('dailyEntry', 'dailyPanel');
        await label('dailyRewardProgress', '奖励已领0/6');
        for (const task of first.daily) await label('dailyAction_' + task.kind, '前往');
        const badges=await page.evaluate(tasks=>tasks.map(t=>{
            const tile=findUI('taskReward',findUI(t.id)), bean=tile.children.find(c=>c.getComponent(cc.Sprite));
            const count=findUI('rewardBadge',tile).getComponentInChildren(cc.Label).string;
            return [bean.x,bean.y,count];
        }),first.daily);
        assert.deepEqual(badges,first.daily.map(t=>[0,0,'×'+t.reward]));
        await shot('daily');
        await close('dailyPanel');
        await open('beginnerEntry', 'beginnerPanel');
        await label('beginnerAction', '前往');
        assert.deepEqual(await page.evaluate(()=>{
            const prize=findUI('beginnerPrize'),tile=findUI('taskReward',prize);
            return [prize.x,tile.x,readLabel('beginnerPrize')];
        }),[0,0,'×1']);
        await shot('beginner');
        const via = width === 390 ? 'beginnerAction' : 'dailyAction_bomb';
        if (via !== 'beginnerAction') {
            await close('beginnerPanel');
            await open('dailyEntry', 'dailyPanel');
        }
        const started = await response('games/start', () => tap(via));
        assert.ok(started.isTutorial);
        await visible('game');
        await page.waitForFunction(() => {
            window.gameQA = cc.director.getScene().getComponentsInChildren(cc.Component).find(c => c.pieceLayer && c.hammerButton);
            return gameQA && !gameQA.locked && gameQA.tutorialStep === 0;
        });
        await page.waitForTimeout(650);
        await shot('game');
        // 仅棋盘的两步跟随游戏原有教学指令，按钮全部使用屏幕触摸，服务端照常核验完整回放。
        for (const step of [0, 1]) {
            await page.waitForTimeout(1600);
            await page.evaluate(i => {
                const move = __require('ZyxGameModule').zyxGameModule.getTutorialMove(i);
                gameQA.movePiece(move.id, move.offset);
            }, step);
            await page.waitForFunction(i => !gameQA.locked && gameQA.tutorialStep === i + 1, step);
        }
        await page.waitForTimeout(1200);
        await open('pauseButton', 'button_结算退出');
        console.log('before settlement',await page.evaluate(()=>({active:!!gameQA.onRoundFinished,ready:!!cc.director.getScene().getComponentsInChildren(cc.Component).find(c=>c.cloudProfileReady),hasId:!!cc.director.getScene().getComponentsInChildren(cc.Component).find(c=>c.activeRoundId)})));
        const settled = await response('games/settlements', () => tap('button_结算退出'));
        assert.ok(settled.accepted && settled.roundId === started.roundId);
        await visible('button_返回');
        await page.waitForTimeout(550);
        await shot('settled');
        await tap('button_返回');
        await visible('beginnerEntry');
        await label('beginnerProgress', '1/1');
        await visible('settlementRewardReturn', false);
        await page.waitForTimeout(950);
        await shot('beginner-ready');
        const earned = await response('tasks/claim', () => tap('beginnerEntry'));
        assert.equal(earned.awardedBeans, first.beginner.reward);
        assert.equal(earned.profile.moodBeanBalance, settled.settlement.profile.moodBeanBalance + first.beginner.reward);
        assert.equal(earned.beginner.id, 'beginner-element-1');
        assert.equal(earned.daily.find(t => t.kind === 'clear').progress, 2);
        await label('moodBeanCount', earned.profile.moodBeanBalance);
        await label('beginnerProgress', '0/1');
        await visible('toast', false);
        await open('dailyEntry', 'dailyPanel');
        await page.waitForFunction(() => readLabel('daily-clear').includes('2/500'));
        await shot('daily-after');
        const restored = await enter();
        assert.equal(restored.profile.playerId, first.profile.playerId);
        assert.equal(restored.profile.moodBeanBalance, earned.profile.moodBeanBalance);
        assert.ok(restored.checkin.signed);
        assert.deepEqual(restored.beginner, earned.beginner);
        assert.deepEqual(restored.daily, earned.daily);
        assert.deepEqual(claims, ['checkin', first.beginner.id]);
        assert.deepEqual(errors, []);
        const record = { width, height, loads, sha256, via, target, dailyCount: first.daily.length, badges, signed: true, clears: 2, settled: true,
            claims, balance: restored.profile.moodBeanBalance, restored: true, blocked, errors };
        console.log(JSON.stringify(record));
        return record;
    } catch (error) {
        console.error('after',await page.evaluate(()=>({reported:gameQA?.settlementReported, pending:__require('ZyxGameModule').zyxGameModule.getPendingRoundSettlements().length})).catch(()=>null));
        await shot('failure').catch(() => {});
        console.error({ width, loads, blocked, errors, claims });
        throw error;
    } finally { await page.close(); }
}

(async () => {
    const temp = fs.mkdtempSync(path.join(__dirname, 'private-'));
    let browser, server;
    try {
        const db = path.join(temp, 'scratch.sqlite');
        Object.assign(process.env, { NODE_ENV: 'development', ENABLE_GM_ROUTES: '0', DB_PATH: db,
            FOOTPRINTS_CONTENT_DIR: temp, FOOTPRINTS_CDN: '0', PREVIEW_FOOTPRINTS_TRIAL: '0' });
        // 服务端自动读取当前目录 .env，故只在新的空目录中载入。
        process.chdir(temp);
        const app = await require(path.join(root, 'server/src/index')).start(db);
        process.chdir(root);
        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const origin = 'http://127.0.0.1:' + server.address().port;
        browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            headless: true, args: ['--disable-background-networking', '--disable-component-update', '--use-angle=swiftshader',
                '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
        const results = [];
        for (const [w, h] of [[390, 844], [320, 568]]) results.push(await phone(browser, origin, w, h));
        fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({ version, webVersion, sha256, results }, null, 2));
    } finally {
        process.chdir(root);
        try { if (browser) await browser.close(); } finally {
            if (server) await new Promise(done => server.close(done));
            fs.rmSync(temp, { recursive: true, force: true });
        }
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
