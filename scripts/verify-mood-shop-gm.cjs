'use strict';
// 只在本机 Web Debug、隔离的开发库中跑。用全新浏览器上下文，从悬浮入口触摸操作。
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const port = Number(process.env.PREVIEW_PORT || 7498);

async function checkExtraSlots(page, tap, wait, videos) {
    const slotState = () => page.evaluate(() => {
        const btn = game().footer.getChildByName('hole');
        return [game().puzzle.holes.length, btn.getComponent(cc.Button).interactable,
            btn.getComponentsInChildren(cc.Label).map(l => l.string)];
    });
    assert.deepEqual(await slotState(), [5, true, ['加一格']]);
    const startVideos = videos.length;
    for (const count of [6, 7]) {
        await tap('hole');
        await wait('button_模拟观看完成');
        await page.waitForTimeout(450);
        await tap('button_模拟观看完成');
        await page.waitForFunction(count => game().puzzle.holes.length === count && !game().busy, count, { timeout: 10000 });
        assert.deepEqual(await slotState(), [count, count < 7, ['加一格']]);
    }
    await tap('hole');
    await page.waitForTimeout(500);
    assert.equal(videos.length, startVideos + 2);
    assert.equal(await page.evaluate(() => game().watching), false);
    const round = await page.evaluate(() => game().roundId);
    await tap('nightPause');
    await wait('nightRestart');
    await page.waitForTimeout(400);
    await tap('nightRestart');
    await page.waitForFunction(id => game()?.roundId !== id && !game()?.busy && !!game()?.puzzle, round);
    assert.deepEqual(await slotState(), [5, true, ['加一格']]);
}

async function check(browser, policy, expected) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const errors = [], videos = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', request => {
        if (request.url().endsWith('/night/video')) videos.push(request.postDataJSON());
    });
    await page.goto('http://127.0.0.1:' + port + '/?home=1&localApi=1');
    await page.evaluate(() => {
        window.ui = function find(name, node = window.cc?.director?.getScene()) {
            if (!node || (!(node instanceof cc.Scene) && !node.activeInHierarchy)) return;
            if (node.name === name) return node;
            for (const child of node.children) {
                const match = find(name, child);
                if (match) return match;
            }
        };
        window.game = () => ui('nightGame')?.getComponent('NightGame');
    });
    const wait = name => page.waitForFunction(name => !!ui(name), name, { timeout: 45000 });
    const tap = async name => {
        const [x, y] = await page.evaluate(name => {
            const p = ui(name).convertToWorldSpaceAR(cc.v2());
            return [p.x * innerWidth / cc.winSize.width, innerHeight * (1 - p.y / cc.winSize.height)];
        }, name);
        await page.touchscreen.tap(x, y);
    };
    const open = async () => {
        await page.waitForFunction(() => !ui('modal'));
        await tap('gmFloatingBubble');
        await page.waitForFunction(() => !!ui('gmNightAuto'), null, { timeout: 4000 });
        await page.waitForTimeout(350);
    };
    await wait('activityEntry');
    await page.waitForTimeout(500);
    await open();
    if (!policy) {
        // 滚动时即使手指从加豆按钮开始，也不能发资源。
        const inventory = () => page.evaluate(() => ui('gm_资源补给').getComponentsInChildren(cc.Label)[1].string);
        const before = await inventory();
        const session = await page.context().newCDPSession(page);
        const drag = (type, points) => session.send('Input.dispatchTouchEvent', { type, touchPoints: points });
        await drag('touchStart', [{ x: 120, y: 548 }]);
        for (let y = 525; y >= 305; y -= 20) await drag('touchMove', [{ x: 120, y }]);
        await drag('touchEnd', []);
        await page.waitForTimeout(380);
        assert.equal(await inventory(), before);
        assert.ok(await page.evaluate(() => ui('gmList').getComponent(cc.ScrollView).getScrollOffset().y > 0));
        await tap('resetAccount');
        await wait('button_取消');
        await page.waitForTimeout(300);
        await tap('button_取消');
        await page.waitForTimeout(300);
        await open();
    }
    for (let i = 0; i < policy; i++) await tap('gmNightPolicy');
    await tap('gmChange1');
    await tap('gmChange1');
    const selectedSpeed = () => page.evaluate(() =>
        [1, 2, 4].filter(rate => ui('gmNightSpeed' + rate).getChildByName('selected').active));
    assert.deepEqual(await selectedSpeed(), [1]);
    const rate = policy === 1 ? 2 : 4;
    await tap('gmNightSpeed' + rate);
    assert.deepEqual(await selectedSpeed(), [rate]);
    await tap('gmNightAuto');
    await wait('button_模拟观看完成');
    await page.waitForTimeout(400);
    assert.equal(videos[0].reward, expected);
    assert.equal(await page.evaluate(() => game().playbackRate), rate);
    assert.equal(await page.evaluate(() => game().puzzle.level), 3);
    assert.ok(await page.evaluate(() => game().puzzle.lastHole || game().puzzle.full));
    const before = await page.evaluate(() => game().version);
    await tap('button_模拟中途关闭');
    await page.waitForTimeout(1600);
    assert.equal(await page.evaluate(() => game().version), before);
    assert.equal(await page.evaluate(() => game().playbackRate), 1);
    await open();
    assert.deepEqual(await selectedSpeed(), [rate]);
    assert.match(await page.evaluate(() => ui('gmAd0').getComponentInChildren(cc.Label).string), /未完成/);
    const effects = { hole: ['extraSlot'], clear: ['traySweep'], melt: ['nightMeltGuide', 'meltingPaper'] }[expected] || [];
    await page.evaluate(names => {
        window.toolFrames = new Set();
        window.traceTool = () => {
            for (const name of names) if (!window.toolFrames.has(name) && ui(name)) window.toolFrames.add(name);
        };
        cc.director.on(cc.Director.EVENT_AFTER_UPDATE, window.traceTool);
    }, effects);
    await tap('gmNightAds');
    await tap('gmNightAuto');
    await page.waitForFunction(v => game()?.version > v && !game().watching && !game().paused && !game().puzzle.selecting,
        before, { timeout: 20000 });
    assert.equal(videos[1].reward, expected);
    await page.waitForFunction(() => !game()?.effect && !game()?.flights.length);
    assert.deepEqual(await page.evaluate(() => {
        cc.director.off(cc.Director.EVENT_AFTER_UPDATE, window.traceTool);
        return [...window.toolFrames];
    }), effects);
    await open();
    assert.match(await page.evaluate(() => ui('gmAd0').getComponentInChildren(cc.Label).string), / · 完成$/);
    const switched = rate === 4 ? 2 : 4;
    await tap('gmNightSpeed' + switched);
    assert.deepEqual(await selectedSpeed(), [switched]);
    assert.equal(await page.evaluate(() => game().playbackRate), switched);
    await tap('gmNightSkip');
    await page.waitForFunction(() => game()?.puzzle?.level === 4 && game().version > 0);
    assert.equal(await page.evaluate(() => game().playbackRate), switched);
    await open();
    await tap('gmNightAuto');
    await page.waitForTimeout(650);
    assert.equal(await page.evaluate(() => game().playbackRate), 1);
    const paused = await page.evaluate(() => game().version);
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => game().version), paused);
    await open();
    for (let i = 0; i < 10; i++) await tap('gmChange10');
    const selectedLevel = () => page.evaluate(() => ui('gmLevel').getComponentInChildren(cc.Label).string);
    assert.equal(await selectedLevel(), '第 104 关');
    for (let i = 0; i < 4; i++) await tap('gmChange-1');
    await tap('gmNightJump');
    await page.waitForFunction(() => game()?.puzzle?.level === 100 && !game().busy);
    assert.equal(await page.evaluate(() => game().version), 0);
    await open();
    await tap('gmNightSkip');
    await page.waitForFunction(() => game()?.puzzle?.level === 101 && !game().busy);
    assert.equal(await page.evaluate(() => ui('shopSign').getComponentInChildren(cc.Label).string), '第 101 关');
    if (!policy) {
        await open();
        const enter = async value => {
            page.once('dialog', dialog => value === null ? dialog.dismiss() : dialog.accept(value));
            await tap('gmLevel');
        };
        for (const invalid of [null, '0', '1.2', '9007199254740992']) {
            await enter(invalid);
            assert.equal(await selectedLevel(), '第 101 关');
        }
        await enter('4294967297');
        assert.equal(await selectedLevel(), '第 4294967297 关');
        assert.equal(await page.evaluate(() => game().puzzle.level), 101);
        await tap('gmNightJump');
        await page.waitForFunction(() => game()?.puzzle?.level === 4294967297 && !game().busy);
        assert.equal(await page.evaluate(() => ui('shopSign').getComponentInChildren(cc.Label).string), '第 4294967297 关');
    }
    if (expected === 'hole') await checkExtraSlots(page, tap, wait, videos);
    assert.deepEqual(errors, []);
    console.log('通过', expected, '倍速', rate, '→', switched, '首次触发步数', before, '取消、模拟完成、跳关、暂停、第 100 → 101 关');
    await page.close();
}

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROME_PATH,
        args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    try {
        const rewards = [2, 'hole', 'clear', 'melt', 'revive'];
        for (let i = 0; i < rewards.length; i++) {
            if (process.env.POLICY == null || i === Number(process.env.POLICY)) await check(browser, i, rewards[i]);
        }
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
