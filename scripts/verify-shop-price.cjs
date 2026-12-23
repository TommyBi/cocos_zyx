'use strict';
// PREVIEW_PORT=7458 QA_OUTPUT=output/shop-price node scripts/verify-shop-price.cjs
// 仅加载本地 Web Mobile 客户端。请求全部转入本进程的独立临时库。
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const origin = 'http://127.0.0.1:' + Number(process.env.PREVIEW_PORT || 7458);
const out = path.resolve(process.env.QA_OUTPUT || 'output/shop-price');
process.env.NODE_ENV = 'development';
process.env.ENABLE_GM_ROUTES = '1';

async function check(browser, server, width, height, balance) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true,
        deviceScaleFactor: 2, serviceWorkers: 'block' });
    page.setDefaultTimeout(12000);
    const errors = [], exchanges = [];
    let seeded = false, dropResponse = false;
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
        const { origin: host, pathname, search } = new URL(route.request().url());
        if (host !== origin) return route.abort();
        if (!pathname.startsWith('/v1/cocos-zyx/')) return route.continue();
        const response = await route.fetch({ url: server + pathname + search, maxRedirects: 0 });
        if (!response.ok()) errors.push(pathname + ' ' + response.status());
        if (pathname.endsWith('/players/bootstrap') && !seeded) {
            seeded = true;
            const json = await response.json();
            const seed = await fetch(server + '/v1/cocos-zyx/debug/profile', { method: 'POST', headers: {
                'content-type': 'application/json', authorization: 'Bearer ' + json.data.token },
                body: JSON.stringify({ moodBeanBalance: balance, totalMoodBeans: balance }) });
            json.data.profile = (await seed.json()).data.profile;
            return route.fulfill({ response, json });
        }
        if (pathname.endsWith('/shop/exchanges')) {
            exchanges.push({ request: route.request().postDataJSON(), reply: (await response.json()).data });
            if (dropResponse) {
                dropResponse = false;
                return route.abort('failed');
            }
        }
        return route.fulfill({ response });
    });
    await page.addInitScript(() => {
        window.findShop = function find(name, node = window.cc?.director?.getScene()) {
            if (!node || !cc.isValid(node, true) || (!(node instanceof cc.Scene) && !node.activeInHierarchy)) return;
            if (node.name === name) return node;
            for (const child of node.children) {
                const found = find(name, child);
                if (found) return found;
            }
        };
        window.shopText = name => findShop(name)?.getComponentsInChildren(cc.Label).map(l => l.string).join(' ') || '';
    });
    const visible = name => page.waitForFunction(n => !!findShop(n), name);
    // 旧窗口会留在场景中播放收起动画。等当前面板停靠后再计算触摸点。
    const settled = name => page.waitForFunction(n => {
        let node = findShop(n);
        while (node && node.name !== 'panel') node = node.parent;
        return !!node && node.opacity === 255 && Math.abs(node.scale - 1) < .001;
    }, name);
    const shot = name => page.screenshot({ path: path.join(out, name + '-' + width + '.png') });
    const tap = async (name, twice = false) => {
        await visible(name);
        const point = await page.evaluate(n => {
            const p = findShop(n).convertToWorldSpaceAR(cc.v2());
            return [p.x / cc.winSize.width * innerWidth, (1 - p.y / cc.winSize.height) * innerHeight];
        }, name);
        assert.ok(point[0] > 0 && point[0] < width && point[1] > 0 && point[1] < height, name);
        await page.touchscreen.tap(...point);
        if (twice) await page.touchscreen.tap(...point);
    };
    const checkShop = async (beans, count) => {
        await page.waitForFunction(() => !findShop('shopExchangeSuccess') && !findShop('button_返回商城'));
        await settled('shopCard_reviveCard');
        const state = await page.evaluate(() => ['stamina', 'reviveCard'].map(item => {
            const button = findShop('shopExchange_' + item);
            const price = findShop('shopPrice', button);
            const icon = findShop('shopCurrencyIcon', button);
            return { price: price.getComponent(cc.Label).string, color: [price.color.r, price.color.g, price.color.b],
                aligned: price.x < icon.x, labels: shopText('shopCard_' + item) };
        }));
        for (const [index, cost] of [3, 5].entries()) {
            assert.equal(state[index].price, String(cost));
            assert.equal(state[index].aligned, true);
            assert.deepEqual(state[index].color, beans < cost ? [189, 64, 53] : [40, 118, 56]);
        }
        assert.ok(state[1].labels.includes('已拥有 ' + count + ' 张'), state[1].labels);
    };
    const success = async (name, beans, count) => {
        await settled('shopRewardName');
        assert.equal(await page.evaluate(() => shopText('shopRewardName')), name + ' ×1');
        await shot('bought-' + name);
        await tap('button_收下');
        await checkShop(beans, count);
    };
    try {
        await page.goto(origin + '/?home=1&localApi=1');
        await page.waitForFunction(value => shopText('moodBeanCount') === String(value), balance);
        await page.waitForTimeout(550);
        await page.evaluate(() => {
            const bubble = findShop('gmFloatingBubble');
            if (bubble) bubble.active = false;
            cc.sys.localStorage.setItem('zyx_pending_tool_exchange',
                JSON.stringify({ playerId: 'another', item: 'reviveCard', actionId: 'another_purchase' }));
        });
        await tap('shopEntry');
        await checkShop(balance, 0);
        assert.equal(await page.evaluate(() => cc.sys.localStorage.getItem('zyx_pending_tool_exchange')), null);
        await shot('shop');
        if (balance === 4) {
            await tap('shopExchange_reviveCard');
            await settled('button_返回商城');
            assert.ok(await page.evaluate(() => shopText('panel').includes('兑换复活卡需要5颗开心豆')));
            assert.equal(exchanges.length, 0);
            await shot('insufficient');
            await tap('button_返回商城');
            await checkShop(4, 0);
        } else {
            if (balance === 8) {
                await tap('shopExchange_stamina', true);
                await success('体力', 5, 0);
                assert.equal(exchanges.length, 1);
                assert.equal(exchanges[0].reply.price, 3);
                assert.equal(exchanges[0].reply.profile.stamina.current, 11);
                dropResponse = true;
            }
            await tap('shopExchange_reviveCard', balance === 5);
            if (balance === 8) {
                await page.waitForFunction(() => shopText('shopExchange_reviveCard').includes('继续确认'));
                await shot('retry');
                await tap('shopExchange_reviveCard');
            }
            await success('复活卡', 0, 1);
            assert.equal(exchanges.length, balance === 5 ? 1 : 3);
            if (balance === 8) {
                assert.deepEqual(exchanges[1].request, exchanges[2].request);
                assert.equal(exchanges[2].reply.duplicate, true);
            }
            const last = exchanges.at(-1);
            assert.equal(last.request.item, 'reviveCard');
            assert.equal(last.reply.price, 5);
            assert.equal(last.reply.profile.inventory.reviveCard, 1);
            assert.equal(last.reply.profile.moodBeanBalance, 0);
            assert.equal(last.reply.profile.totalMoodBeans, balance);
            await shot('inventory');
        }
        assert.deepEqual(errors, []);
        console.log('PASS', width, height, '初始余额', balance, '请求', exchanges.length);
    } catch (e) {
        await shot('failed').catch(() => {});
        console.error(errors, await page.evaluate(() => window.cc?.director.getScene()?.getComponentsInChildren(cc.Label)
            .filter(l => l.node.activeInHierarchy).map(l => l.string)).catch(() => []));
        throw e;
    } finally {
        await page.close();
    }
}

(async () => {
    fs.mkdirSync(out, { recursive: true });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-shop-price-'));
    const api = await require('../server/src/index').start(path.join(dir, 'shop.sqlite'));
    const server = api.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    let browser;
    try {
        browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
        for (const phone of [[390, 844, 8], [320, 568, 4], [430, 932, 5]]) {
            await check(browser, 'http://127.0.0.1:' + server.address().port, ...phone);
        }
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve => server.close(resolve));
        fs.rmSync(dir, { recursive: true, force: true });
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
