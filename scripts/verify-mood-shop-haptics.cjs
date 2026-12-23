'use strict';
// 本机 Web Debug 与开发库。只在调用平台短震动的瞬间提供微信接口，视频仍走网页模拟。
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const port = Number(process.env.PREVIEW_PORT || 7498);

async function check(browser, width, height) {
    const page = await browser.newPage({viewport: {width, height}, isMobile: true, hasTouch: true, deviceScaleFactor: 2});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + port + '/?localApi=1&home=1');
    await page.evaluate(() => {
        window.ui = function find(name, node = window.cc?.director.getScene()) {
            if (!node || (!(node instanceof cc.Scene) && !node.activeInHierarchy)) return;
            if (node.name === name) return node;
            for (const child of node.children) {
                const found = find(name, child);
                if (found) return found;
            }
        };
        window.board = () => ui('nightGame')?.getComponent('NightGame');
    });
    const wait = name => page.waitForFunction(n => !!ui(n), name);
    const sleep = ms => page.waitForTimeout(ms);
    const settle = () => page.waitForFunction(() => board()?.puzzle && !board().pending && !board().busy && !board().flights.length);
    await wait('activityEntry');
    await sleep(650);
    await page.evaluate(() => {
        window.log = [];
        const adapter = __require('PlatformAdapter'), original = adapter.vibrateShortLight;
        adapter.vibrateShortLight = () => {
            window.wx = {vibrateShort: ({type}) => log.push([type, board()?.pending, board()?.puzzle?.count])};
            try { original(); } finally { delete window.wx; }
        };
        window.settings = __require('GameSettings').gameSettings;
        settings.setVibrationEnabled(true);
    });
    const read = () => page.evaluate(() => log.splice(0));
    const point = (name, parent) => page.evaluate(([n, p]) => {
        const pt = ui(n, p ? ui(p) : undefined).convertToWorldSpaceAR(cc.v2());
        return [innerWidth * pt.x / cc.winSize.width, innerHeight * (1 - pt.y / cc.winSize.height)];
    }, [name, parent]);
    const tap = async (name, parent, count = 1) => {
        await page.touchscreen.tap(...await point(name, parent));
        await sleep(70);
        const calls = await read();
        console.log(width, name, calls);
        assert.deepEqual(calls.map(c => c[0]), Array(count).fill('light'), name);
        if (name.startsWith('pin') && count) assert.equal(calls[0][1], false);
    };
    await tap('activityEntry');
    await wait('nightButtons');
    await sleep(540);
    const session = await page.context().newCDPSession(page);
    const [x, y] = await point('nightButtonsAction');
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    assert.deepEqual(await read(), []);
    assert.equal(await page.evaluate(() => !!board()), false);
    await tap(width === 390 ? 'nightButtonsAction' : 'nightButtons');
    await wait('pinField');
    await settle();
    assert.equal(await page.evaluate(() => board().puzzle.level), 1);
    // 点击空处、关闭震动时的按钮。
    await page.touchscreen.tap(1, height / 2);
    assert.deepEqual(await read(), []);
    await page.evaluate(() => settings.setVibrationEnabled(false));
    await tap('clear', 'nightTools', 0);
    await page.evaluate(() => settings.setVibrationEnabled(true));
    await tap('clear', 'nightTools');
    for (const prop of ['hole', 'melt']) {
        await tap(prop, 'nightTools');
        await wait('button_模拟中途关闭');
        await sleep(420);
        await tap('button_模拟中途关闭');
        await page.waitForFunction(() => !board().watching);
        await sleep(360);
    }
    for (const slots of [6, 7]) {
        await tap('hole', 'nightTools');
        await wait('button_模拟观看完成');
        await sleep(450);
        await tap('button_模拟观看完成');
        await page.waitForFunction(n => board().puzzle.holes.length === n && !board().busy, slots);
        assert.deepEqual(await read(), []);
    }
    await tap('hole', 'nightTools', 0);
    assert.equal(await page.evaluate(() => board().watching), false);
    // 拉长回包时间，取块必须立即反馈。落盒无额外震动，满盒后每颗在入篮帧震一次。
    await page.route('**/night/step', async route => {
        await new Promise(resolve => setTimeout(resolve, 230));
        await route.continue();
    });
    for (const plate of [0, 1]) {
        if (plate) await page.evaluate(() => settings.setVibrationEnabled(false));
        for (const pin of [0, 2, 1]) {
            await tap('pin-' + pin, 'plate-' + plate, plate ? 0 : 1);
            await page.waitForFunction(([i, j]) => board().puzzle.pins[i][j] < 0, [plate, pin], {timeout: 4500});
            await settle();
            const arrivals = await read();
            console.log(width, 'basket', arrivals);
            assert.deepEqual(arrivals.map(c => c[0]), pin === 1 && !plate ? ['light', 'light', 'light'] : []);
        }
    }
    assert.deepEqual(errors, []);
    await page.close();
}

(async () => {
    const browser = await chromium.launch({executablePath: process.env.CHROME_PATH ||
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
    try {
        await check(browser, 390, 844);
        await check(browser, 320, 568);
    } finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode = 1;});
