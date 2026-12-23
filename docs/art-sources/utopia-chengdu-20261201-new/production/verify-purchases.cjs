'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = path.resolve(__dirname, '../../../..');
const output = path.resolve(process.env.QA_OUTPUT || path.join(root, 'output/footprints-chengdu-rebuild-20261201/purchases'));
const origin = new URL(process.env.FOOTPRINTS_ORIGIN || 'http://127.0.0.1:7519');
assert.equal(origin.protocol, 'http:');
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname), 'The test spends the isolated browser’s local trial balance');
const { prepareCities } = require(path.join(root, 'server/src/footprints-cities'));
const city = prepareCities(undefined, { includeTrial: true }).published.get('chengdu');
const expectedOrder = city.unlocks.map(offer => offer.id);
const expectedPrices = Object.fromEntries(city.unlocks.map(offer => [offer.id, offer.beanCost]));
const viewport = process.env.FOOTPRINTS_QA_WIDTH === '320' ? { width: 320, height: 568 } : { width: 390, height: 844 };
const payable = '/v1/cocos-zyx/footprints/cities/chengdu';
const budget = 230;
const milestones = new Set([1, 3, 12, 24, 36, 42]);

function waitResponse(page, suffix, method) {
    return page.waitForResponse(res => res.request().method() === method &&
        new URL(res.url()).pathname === payable + suffix, { timeout: 20000 });
}

function queuePurchase(page, suffix, body) {
    return waitResponse(page, suffix, 'POST').then(async res => {
        const received = res.request().postDataJSON();
        if (body.elementId && city.offers.get(body.elementId).unlockMethod === 'video') {
            assert.ok(received.intentId, 'Video unlocks require a viewing receipt');
            delete received.intentId;
        }
        assert.deepEqual(received, body, 'The UI must pay the displayed price');
        assert.equal(res.status(), 200, suffix);
        const result = await res.json();
        assert.equal(result.code, 0, suffix);
        return result.data;
    });
}

function ready(page, expected) {
    return page.waitForFunction(expected => {
        const p = window.footprintUiTest.panel();
        return p?.city?.id === 'chengdu' && !p.loading && !p.busy && p.canvas &&
            (expected.owned === undefined || p.city.owned === expected.owned) &&
            (expected.exploring === undefined || p.exploring === expected.exploring) &&
            (expected.count === undefined || p.city.count === expected.count) &&
            (expected.visible === undefined || p.canvas.painted?.size === expected.visible);
    }, expected);
}

async function point(page, name) {
    await page.waitForFunction(id => {
        const n = window.footprintUiTest.find(id);
        return n && n.opacity >= 245 && (n.getComponent(cc.Button)?.interactable ?? true);
    }, name);
    return page.evaluate(id => window.footprintUiTest.point(id), name);
}

async function click(page, name) {
    const [x, y] = await point(page, name);
    assert.ok(x >= 0 && x < viewport.width && y >= 0 && y < viewport.height, name + ' is in viewport');
    await page.mouse.click(x, y);
}

async function save(page, name) {
    await page.screenshot({ path: path.join(output, name + '.png') });
}

async function addUiProbe(context) {
    await context.addInitScript(() => {
        function find(name, root = window.cc?.director?.getScene()) {
            if (!root || (!(root instanceof cc.Scene) && !root.activeInHierarchy)) return null;
            if (root.name === name) return root;
            for (const child of root.children) {
                const match = find(name, child);
                if (match) return match;
            }
            return null;
        }
        window.footprintUiTest = {
            find,
            panel() { return find('footprintsOverlay')?._components.find(c => c.canvas); },
            point(name) {
                const p = find(name).convertToWorldSpaceAR(cc.v2(0, 0));
                const r = document.querySelector('canvas').getBoundingClientRect();
                return [r.left + p.x * r.width / cc.winSize.width, r.top + (1 - p.y / cc.winSize.height) * r.height];
            },
        };
    });
}

function priceWindow(next, purchased) {
    const window = expectedOrder.filter(id => !purchased.includes(id)).slice(0, 3);
    assert.deepEqual(next.available, window);
    assert.deepEqual(next.prices, Object.fromEntries(window.map(id => [id, expectedPrices[id]])));
}

async function checkBrowserPrices(page, state) {
    await page.waitForFunction(ids => ids.every(id => {
        const n = window.footprintUiTest.find('footprintLock-' + id);
        return n && n.opacity >= 245 && n.getComponent(cc.Button)?.interactable;
    }), state.available);
    const ui = await page.evaluate(ids => {
        const { find } = window.footprintUiTest;
        const labels = ids.map(id => {
            const marker = find('footprintLock-' + id);
            const label = find('footprintsPrice', marker);
            const video = find('videoGlyph', marker);
            if (!!label === !!video) throw new Error('Expected one price or video icon on ' + id);
            return [id, video ? 0 : Number(label.getComponent(cc.Label).string)];
        });
        return {
            prices: Object.fromEntries(labels),
            balance: Number(find('footprintsBalance').getComponent(cc.Label).string),
        };
    }, state.available);
    assert.deepEqual(ui.prices, state.prices);
    assert.equal(ui.balance, state.profile.moodBeanBalance);
}

async function main() {
    await fs.mkdir(output, { recursive: true });
    const browser = await chromium.launch({
        executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        headless: true,
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const report = { origin: origin.origin, viewport, startingBalance: budget, purchases: [], errors: [] };
    let page;
    try {
        const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
        await addUiProbe(context);
        page = await context.newPage();
        page.setDefaultTimeout(25000);
        page.on('pageerror', error => report.errors.push(error.message));
        const funding = [];
        page.on('request', req => {
            if (new URL(req.url()).pathname === '/v1/cocos-zyx/debug/profile' && req.method() === 'POST') {
                funding.push(req.postDataJSON().moodBeanBalance);
            }
        });
        await page.goto(new URL('/footprints-v4.html?city=chengdu&fresh=1', origin).href);
        await page.waitForURL(/localApi=1/);
        await click(page, 'footprintsEntry');
        const lockedPromise = waitResponse(page, '', 'GET');
        await click(page, 'footprintsStop-chengdu');
        const locked = (await (await lockedPromise).json()).data;
        await ready(page, { owned: false, count: 0 });
        assert.equal(locked.entryCost, 100);
        assert.equal(locked.scene.unlocks.length, 43);
        assert.equal(locked.profile.moodBeanBalance, budget);
        assert.deepEqual(locked.available, []);
        assert.equal(await page.evaluate(() =>
            Number(window.footprintUiTest.find('footprintsCityPrice').getComponent(cc.Label).string.split(' ').at(-1))), city.entryCost);
        await save(page, '00-门票');

        const pass = queuePurchase(page, '/pass', { expectedBeanCost: city.entryCost });
        await click(page, 'footprintsCityAction');
        let state = await pass;
        assert.equal(state.owned, true);
        assert.equal(state.profile.moodBeanBalance, budget - city.entryCost);
        report.pass = { paid: city.entryCost, balance: state.profile.moodBeanBalance };
        priceWindow(state, []);
        await ready(page, { owned: true, count: 0 });
        // Record the framebuffer while the real Cocos tween is running, before the
        // WebGL drawing buffer is cleared for the following frame.
        await page.evaluate(() => {
            const frames = window.footprintMotionFrames = {};
            const capture = () => {
                const panel = window.footprintUiTest.panel();
                const art = panel?.canvas?.art;
                if (!art || !panel.exploring) return;
                const scale = art.scale / panel.fit;
                const alpha = panel.canvas.painted.get('jinli-plaque')?.opacity;
                const store = (key, value) => {
                    if (!frames[key]) frames[key] = { value, png: cc.game.canvas.toDataURL('image/png') };
                };
                if (scale > 1.004 && scale < 1.010) store('entry', scale);
                if (alpha > 85 && alpha < 185) store('reveal', alpha);
                if (frames.entry && frames.reveal) cc.director.off(cc.Director.EVENT_AFTER_DRAW, capture);
            };
            cc.director.on(cc.Director.EVENT_AFTER_DRAW, capture);
        });
        await click(page, 'footprintsCityAction');
        await ready(page, { exploring: true, count: 0, visible: 0 });
        await checkBrowserPrices(page, state);
        await save(page, '01-首批三锁');

        const paid = [];
        for (let i = 1; i <= expectedOrder.length; i++) {
            const elementId = state.available[i === 1 ? 1 : 0];
            const expectedBeanCost = state.prices[elementId];
            if (i === 1) assert.equal(elementId, expectedOrder[1], 'Second lock is intentionally first');
            const oldBalance = state.profile.moodBeanBalance;
            const paidResponse = queuePurchase(page, '/unlocks', { elementId, expectedBeanCost });
            await click(page, 'footprintLock-' + elementId);
            if (city.offers.get(elementId).unlockMethod === 'video') {
                await page.waitForTimeout(230);
                await click(page, 'button_模拟观看完成');
            }
            state = await paidResponse;
            paid.push(elementId);
            assert.equal(state.profile.moodBeanBalance, oldBalance - expectedBeanCost, elementId);
            assert.equal(state.duplicate, false);
            assert.deepEqual([...state.unlocked].sort(), [...paid].sort(), elementId);
            priceWindow(state, paid);
            report.purchases.push({ step: i, id: elementId, price: expectedBeanCost,
                balance: state.profile.moodBeanBalance, next: state.available, nextPrices: state.prices });
            if (i < expectedOrder.length) {
                await ready(page, { exploring: true, count: i, visible: i });
                await checkBrowserPrices(page, state);
                if (milestones.has(i)) await save(page, '阶段-' + i + '件');
            }
            if (i % 12 === 0) console.log('已实点 ' + i + ' 件，余额 ' + state.profile.moodBeanBalance);
        }
        assert.equal(state.profile.moodBeanBalance, 0);
        assert.equal(report.purchases.reduce((sum, item) => sum + item.price, 0), 130);
        const frames = await page.evaluate(() => window.footprintMotionFrames);
        report.motion = {};
        for (const key of ['entry', 'reveal']) {
            assert.ok(frames[key]?.png.startsWith('data:image/png;base64,'), key + ' must be captured mid-tween');
            const bytes = Buffer.from(frames[key].png.split(',')[1], 'base64');
            assert.ok(bytes.length > 20000, key + ' must contain a rendered scene');
            await fs.writeFile(path.join(output, key + '.png'), bytes);
            report.motion[key] = frames[key].value;
        }
        const share = page.locator('#footprintsSharePreview');
        await ready(page, { exploring: true, count: expectedOrder.length, visible: expectedOrder.length });
        await click(page, 'footprintsExploreShare');
        await share.waitFor();
        report.share = await share.locator('img').evaluate(async node => {
            await node.decode();
            return [node.naturalWidth, node.naturalHeight];
        });
        assert.deepEqual(report.share, [500, 400]);
        await save(page, '02-分享成品');
        await share.getByRole('button', { name: '关闭' }).click();
        await save(page, '03-四十三件全亮');

        await page.reload({ waitUntil: 'domcontentloaded' });
        const reloadedPromise = waitResponse(page, '', 'GET');
        await click(page, 'footprintsEntry');
        const reloaded = (await (await reloadedPromise).json()).data;
        await ready(page, { owned: true, count: expectedOrder.length, visible: expectedOrder.length });
        assert.equal(reloaded.profile.moodBeanBalance, 0);
        assert.equal(reloaded.owned, true);
        assert.deepEqual([...reloaded.unlocked].sort(), [...expectedOrder].sort());
        assert.deepEqual(reloaded.available, []);
        assert.deepEqual(reloaded.prices, {});
        await click(page, 'footprintsCityAction');
        await ready(page, { exploring: true, count: expectedOrder.length, visible: expectedOrder.length });
        assert.equal(await page.evaluate(() =>
            (window.footprintUiTest.find('footprintsLocks')?.children || []).filter(n => n.active).length), 0);
        await save(page, '04-重新进入');
        assert.deepEqual(funding, [budget], 'One fresh trial funding and no subsequent top-up');
        assert.deepEqual(report.errors, []);
        report.reloaded = { owned: true, unlocked: reloaded.unlocked.length, balance: reloaded.profile.moodBeanBalance };
        report.initialFunding = funding;
        console.log(JSON.stringify({ pass: report.pass, count: report.purchases.length,
            reloaded: report.reloaded, share: report.share, errors: report.errors }));
    } catch (error) {
        report.failure = error.stack;
        if (page) await save(page, '失败现场').catch(() => {});
        throw error;
    } finally {
        await fs.writeFile(path.join(output, 'chengdu-all-ui.json'), JSON.stringify(report, null, 2) + '\n');
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
