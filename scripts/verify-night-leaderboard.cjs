'use strict';

// 对本地 Web Mobile 构建做触摸回归。登录、头像和所有游戏 API 都在浏览器中模拟。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { generate, initial, view, execute } = require('../server/src/nightLevels');
const origin = 'http://127.0.0.1:' + Number(process.env.PREVIEW_PORT || 7498);
const output = path.resolve(process.env.QA_OUTPUT || 'output/night-leaderboard');
fs.mkdirSync(output, { recursive: true });

const me = { rank: 0, level: 0, nickname: '桃桃', avatarUrl: '', footprintStars: 17, isSelf: true };
const names = ['周末收纳小能手', '云朵', '阿橙', '今晚想在海边散步的小猫', '小树', '布丁', '夏日晴空', '小满'];
function standings(size, rank) {
    const list = Array.from({ length: size }, (_, i) => ({
        rank: i + 1, level: [12345678, 9876543, 2345678, 1234567][i] || 7654 - i * 103,
        nickname: names[i % names.length] + (i < names.length ? '' : i + 1),
        footprintStars: [123, 0, 56, 20, 6, me.footprintStars][i] ?? i,
        avatarUrl: i % 4 === 1 ? origin + '/__qa/avatar.png' : '', isSelf: i + 1 === rank,
    }));
    if (rank && rank <= size) list[rank - 1].nickname = me.nickname;
    return { list, self: list[rank - 1] || { ...me, rank, level: rank ? 135 : 0 } };
}

async function check(browser, width, height) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(9000);
    const serverTime = new Date().toISOString();
    const profile = {
        playerId: 'rank-ui-test', nickname: me.nickname, avatarUrl: '', level: 1, experience: 0, gameCount: 3,
        moodBeanBalance: 0, totalMoodBeans: 0, highestSingleGameScore: 0, footprintStars: me.footprintStars,
        stamina: { current: 10, max: 10, regenSeconds: 300, serverTime, nextRecoveryAt: null, shareAvailableToday: true },
    };
    const demo = standings(50, 6);
    const players = ['云朵', '糖炒栗子', '七月', '晚风', '小树', me.nickname, '青柠', '小满', '南风知意', '可可'];
    demo.list.forEach((row, i) => {
        row.level = [200, 150, 130, 122, 118, 115, 108, 103, 97, 92][i] || 110 - i * 2;
        row.nickname = players[i] || row.nickname;
        row.avatarUrl = '';
    });
    const boards = { empty: standings(0, 0), few: standings(2, 2), full: standings(50, 87), demo };
    const errors = [], requests = [];
    let mode = 'empty';
    let level = 3, plan, state;
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
        const request = route.request(), url = new URL(request.url());
        if (url.pathname === '/__qa/avatar.png') return route.fulfill({
            path: path.resolve(__dirname, '../assets/bundles/game/images/formal/footprint_star.png'),
        });
        if (!url.pathname.startsWith('/v1/cocos-zyx/')) {
            return url.origin === origin ? route.continue() : route.abort();
        }
        const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        let data = { profile };
        if (url.pathname.endsWith('/players/bootstrap')) data = { token: 'rank-ui-test-token', profile, serverTime };
        else if (url.pathname.endsWith('/leaderboards')) data = { entries: [], self: { rank: null, bestScore: 0, onBoard: false } };
        else if (url.pathname.endsWith('/footprints/home')) data = { glimpse: null };
        else if (url.pathname.endsWith('/night/start')) {
            plan = generate(level, 20261215);
            state = initial(plan);
            data = { ...view(plan, state, 0), roundId: 'rank-ui-' + level, version: 0, profile };
        } else if (url.pathname.endsWith('/night/step')) {
            // 使用首关九块的真实消除规则走到结算，全部状态仅保留在本脚本。
            const { roundId, version, action } = request.postDataJSON();
            const shown = state.shown;
            if (level !== 1 || !execute(plan, state, action)) errors.push('非预期的取块操作');
            data = { ...view(plan, state, shown), roundId, version: version + 1 };
            if (state.puzzle.won) Object.assign(data, { beans: plan.beans, profile, credited: false });
        } else if (url.pathname.endsWith('/night/leaderboard')) {
            requests.push([request.method(), mode]);
            if (mode === 'failed') return route.fulfill({ status: 503, headers, json: { code: 503, message: '暂时无法加载' } });
            data = boards[mode];
        } else if (url.pathname.includes('/night/')) errors.push('误触游戏接口 ' + url.pathname);
        return route.fulfill({ headers, json: { code: 0, data } });
    });
    await page.goto(origin + '/?localApi=1&home=1', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
        window.ui = function find(name, node = window.cc?.director?.getScene()) {
            if (!node?.activeInHierarchy) return;
            if (node.name === name) return node;
            for (const child of node.children) {
                const match = find(name, child);
                if (match) return match;
            }
        };
        window.ng = () => ui('nightGame')?.getComponent('NightGame');
        window.rankScroll = () => ui('nightRankScroll').getComponent(cc.ScrollView);
    });
    const wait = name => page.waitForFunction(name => !!ui(name), name);
    const point = (name, fraction = .5, parent) => page.evaluate(([name, y, parent]) => {
        const n = ui(name, parent ? ui(parent) : undefined);
        const p = n.convertToWorldSpaceAR(cc.v2((.5 - n.anchorX) * n.width, (y - n.anchorY) * n.height));
        return { x: p.x * innerWidth / cc.winSize.width, y: (1 - p.y / cc.winSize.height) * innerHeight };
    }, [name, fraction, parent]);
    const tap = async (name, parent) => {
        const p = await point(name, .5, parent);
        await page.touchscreen.tap(p.x, p.y);
    };
    const shot = name => page.screenshot({ path: path.join(output, name + '-' + width + '.png') });
    const labels = name => page.evaluate(name => ui(name).getComponentsInChildren(cc.Label)
        .filter(label => label.node.activeInHierarchy).map(label => label.string).join('|').replace(/\s/g, ''), name);
    const checkPortrait = async (name, entry) => {
        if (entry.avatarUrl) await page.waitForFunction(name => !!ui('avatarImage', ui(name)), name);
        const info = await page.evaluate(name => {
            const frame = ui('nightRankAvatar', ui(name));
            const band = ui('avatarStarBand', frame);
            return {
                frame: !!ui('travelPortrait', frame)?.getComponent(cc.Sprite)?.spriteFrame,
                star: !!ui('footprintStar', band)?.getComponent(cc.Sprite)?.spriteFrame,
                count: ui('count', band)?.getComponent(cc.Label)?.string,
                image: !!ui('avatarImage', frame), fallback: !!ui('placeholder', frame),
            };
        }, name);
        assert.deepEqual(info, { frame: true, star: true, count: String(entry.footprintStars),
            image: !!entry.avatarUrl, fallback: !entry.avatarUrl }, name);
    };
    const open = async (state, ready) => {
        mode = state;
        await tap('nightRankEntry');
        await wait('nightRankPopup');
        await wait(ready);
        await page.waitForTimeout(350);
        assert.equal(await page.evaluate(() => ng().paused), true);
    };
    const close = async () => {
        await tap('nightRankClose');
        await page.waitForFunction(() => !ui('nightRankPopup') && !!ui('nightRankEntry') && !ng().paused);
    };

    await wait('activityEntry');
    await page.evaluate(() => { const gm = ui('gmFloatingBubble'); if (gm) gm.active = false; });
    await tap('activityEntry');
    await wait('nightButtonsAction');
    await page.waitForTimeout(450);
    assert.equal(await page.evaluate(() => !!ui('nightRankEntry')), false);
    await shot('drawer');
    await tap('nightButtonsAction');
    await page.waitForFunction(() => ng()?.puzzle?.level === 3 && !ng().busy && !!ui('nightRankEntry'));
    const entry = await point('nightRankEntry');
    assert.ok(entry.x > 0 && entry.x < width / 2 && entry.y > 0 && entry.y < height / 3);
    await shot('entry');
    await open('demo', 'nightRankRow-50');
    assert.doesNotMatch(await labels('nightRankPanel'), /前50名|通关先后/);
    for (const [index, stage] of [200, 150, 130].entries()) {
        const name = 'nightRankRow-' + (index + 1);
        assert.ok((await labels(name)).includes('第' + stage + '关'));
        await checkPortrait(name, demo.list[index]);
        assert.ok(await page.evaluate(name => {
            const row = ui(name), icon = ui('rankMedal', row), frame = ui('nightRankAvatar', row);
            const band = ui('avatarStarBand', frame);
            // 圆章和彩带贴住木框右下角，底部星数所在的区域完整留出。
            return !!icon.getComponent(cc.Graphics) && icon.y < frame.y && icon.y > frame.y + band.y &&
                icon.x - 25 < frame.width / 2 && icon.x - 20 > band.width / 2;
        }, name));
    }
    await checkPortrait('nightRankRow-4', demo.list[3]);
    await checkPortrait('nightRankRow-6', demo.self);
    await checkPortrait('nightRankSelf', demo.self);
    assert.ok(Math.abs((await point('nightRankRow-9', 0)).y - (await point('nightRankScroll', 0)).y) < .5);
    assert.match(await labels('nightRankSelf'), /第6名.*第115关/);
    await shot('demo');
    await close();

    await open('empty', 'nightRankEmpty');
    await checkPortrait('nightRankSelf', boards.empty.self);
    assert.match(await labels('nightRankSelf'), /尚未上榜/);
    assert.equal(await page.evaluate(() => !!ui('nightRankRow-1')), false);
    await shot('empty');
    await close();

    await open('few', 'nightRankRow-2');
    await checkPortrait('nightRankRow-2', boards.few.self);
    await checkPortrait('nightRankSelf', boards.few.self);
    assert.ok(await page.evaluate(() => !!ui('vacancy-3') && !ui('nightRankRow-3') &&
        !!ui('placeholder', ui('nightRankRow-1')) && !ui('placeholder', ui('nightRankRow-2'))));
    assert.match(await labels('nightRankSelf'), /第2名/);
    assert.match(await labels('nightRankRow-2'), /桃桃/);
    await shot('few');
    await close();

    await open('failed', 'nightRankRetry');
    await shot('failed');
    mode = 'full';
    await tap('nightRankRetry');
    await wait('nightRankRow-50');
    await page.waitForFunction(() => !ui('nightRankRetry') && !ui('nightRankLoading'));
    assert.ok(await page.evaluate(() => Array.from({ length: 50 }, (_, i) => !!ui('nightRankRow-' + (i + 1))).every(Boolean)));
    assert.match(await labels('nightRankRow-1'), /12345678/);
    assert.match(await labels('nightRankRow-4'), /今晚想在海边散\.\.\./);
    assert.match(await labels('nightRankRow-4'), /第1234567关/);
    await checkPortrait('nightRankRow-6', boards.full.list[5]);
    await checkPortrait('nightRankSelf', boards.full.self);
    const self = await labels('nightRankSelf');
    assert.match(self, /第87名/);
    assert.match(self, /第135关/);
    const fixed = await point('nightRankSelf');
    const podium = await point('nightRankRow-1'), firstRow = await point('nightRankRow-4');
    assert.ok(fixed.y > 0 && fixed.y < height);
    await shot('full');

    const session = await page.context().newCDPSession(page);
    const touch = (type, p) => session.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
    const from = await point('nightRankScroll', .18), to = await point('nightRankScroll', .82);
    await touch('touchStart', from);
    for (let i = 1; i <= 12; i++) await touch('touchMove', { x: from.x, y: from.y + (to.y - from.y) * i / 12 });
    await touch('touchEnd');
    await session.detach();
    await page.waitForFunction(() => rankScroll().getScrollOffset().y > 20 && !rankScroll().isAutoScrolling());
    assert.deepEqual(await point('nightRankSelf'), fixed);
    assert.deepEqual(await point('nightRankRow-1'), podium);
    assert.ok((await point('nightRankRow-4')).y < firstRow.y);
    assert.equal(await labels('nightRankSelf'), self);
    await shot('scrolled');
    await page.evaluate(() => rankScroll().scrollToBottom(0));
    await checkPortrait('nightRankRow-50', boards.full.list[49]);
    await close();

    const checkMenu = async name => {
        await wait(name);
        await page.waitForTimeout(350);
        assert.equal(await page.evaluate(name => !!ui('nightRankEntry', ui(name)) || !!ui('nightMenuRank'), name), false);
        await shot(name);
        await tap('nightExit');
        await page.waitForFunction(() => !!ui('nightButtonsAction') && !ui('nightGame'));
    };
    await tap('nightPause');
    await checkMenu('nightPaused');
    level = 1;
    await tap('nightButtonsAction');
    await page.waitForFunction(() => ng()?.puzzle?.level === 1 && !ng().busy);
    for (let plate = 0; plate < 3; plate++) for (let pin = 0; pin < 3; pin++) {
        await page.waitForFunction(([i, j]) => !ng().pending && !ng().busy && ng().physics.coveringPin(i, j) === -1,
            [plate, pin]);
        await tap('pin-' + pin, 'plate-' + plate);
        await page.waitForFunction(([i, j]) => ng().puzzle.pins[i][j] < 0 && !ng().pending, [plate, pin]);
    }
    await checkMenu('nightWon');
    await tap('closeActivities');
    await page.waitForFunction(() => !ui('activities') && !!ui('activityEntry'));
    assert.deepEqual(requests, ['demo', 'empty', 'few', 'failed', 'full'].map(name => ['GET', name]));
    assert.deepEqual(errors, []);
    console.log(width, height, '局内入口、暂停恢复、普通榜、空榜、少量玩家、失败重试、前 50、榜外、滚动和结算通过');
    await page.close();
}

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROME_PATH,
        args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    try {
        await check(browser, 320, 568);
        await check(browser, 390, 844);
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
