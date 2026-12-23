'use strict';

// Local-only visual review, including states that cannot be reached by the first
// unlock window. Uses the real Cocos sprites after buying the last decoration.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const manifest = require('./layers/manifest.json');
const pairs = require('./review-cases.json');
const origin = new URL(process.env.FOOTPRINTS_ORIGIN || 'http://127.0.0.1:7498');
assert.ok(origin.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(origin.hostname));
const root = path.resolve(process.env.QA_OUTPUT || 'output/footprints-chengdu-20261201-geometry/cases');
fs.mkdirSync(root, { recursive: true });

async function click(page, name) {
    await page.waitForFunction(id => {
        const node = window.layerCheckFind(id);
        return node && (node.getComponent(cc.Button)?.interactable ?? true);
    }, name);
    const point = await page.evaluate(id => window.layerCheckPoint(window.layerCheckFind(id), 0, 0), name);
    await page.mouse.click(...point);
}

async function checkPage(browser, viewport) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await context.addInitScript(() => {
            window.layerCheckFind = function find(name, root = window.cc?.director?.getScene()) {
                if (!root || (!(root instanceof cc.Scene) && !root.activeInHierarchy)) return null;
                if (root.name === name) return root;
                for (const child of root.children) {
                    const match = find(name, child);
                    if (match) return match;
                }
                return null;
            };
            window.layerCheckPoint = (node, x, y) => {
                const p = node.convertToWorldSpaceAR(cc.v2(x, y));
                const r = document.querySelector('canvas').getBoundingClientRect();
                return [r.left + p.x * r.width / cc.winSize.width, r.top + (1 - p.y / cc.winSize.height) * r.height];
            };
        });
        await page.goto(new URL('/footprints-v4.html?city=chengdu&completion=1', origin).href);
        await page.waitForURL(/localApi=1/);
        await click(page, 'footprintsEntry');
        await page.waitForFunction(lastCount => {
            const p = window.layerCheckFind('footprintsOverlay')?._components.find(c => c.canvas?.full);
            return p?.city?.id === 'chengdu' && !p.loading && p.city.count === lastCount;
        }, manifest.unlocks.length - 1);
        await click(page, 'footprintsCityAction');
        await click(page, 'footprintLock-foreground-tea');
        await click(page, 'footprintsExploreShare');
        const share = page.locator('#footprintsSharePreview');
        await share.waitFor();
        const size = await share.locator('img').evaluate(async node => {
            await node.decode();
            return [node.naturalWidth, node.naturalHeight];
        });
        assert.deepEqual(size, [500, 400]);
        await share.getByRole('button', { name: '关闭' }).click();
        await page.screenshot({ path: path.join(root, viewport.width + '-全亮.png') });

        const kinds = [
            ['空景', []],
            ...pairs,
            ...manifest.unlocks.map(item => ['独显-' + item.id, [item.id]]),
        ];
        for (const [name, ids] of kinds) {
            const visible = await page.evaluate(ids => {
                const scene = window.layerCheckFind('footprintsArt');
                const prefix = 'footprintElement-';
                const chosen = new Set(ids);
                for (const name of ['footprintsUI', 'footprintsLocks', 'footprintsCompletionQuote',
                    'footprintsContinue', 'footprintsExploreShare', 'gmFloatingBubble']) {
                    const overlay = window.layerCheckFind(name);
                    if (overlay) overlay.active = false;
                }
                const elements = scene.children.filter(node => node.name.startsWith(prefix));
                elements.forEach(node => { node.active = chosen.has(node.name.slice(prefix.length)); });
                return new Promise(resolve => cc.director.once(cc.Director.EVENT_AFTER_DRAW,
                    () => resolve(elements.filter(n => n.active).map(n => n.name.slice(prefix.length)).sort())));
            }, ids);
            assert.deepEqual(visible, [...ids].sort(), name);
            // Save the full phone image for cross-over cases, and a bounded close-up
            // for each isolated asset to make physical contours easy to review.
            const file = path.join(root, viewport.width + '-' + name + '.png');
            const tile = ids.length === 1 && name.startsWith('独显-') ? manifest.unlocks.find(i => i.id === ids[0]).layer : null;
            if (!tile) {
                await page.screenshot({ path: file });
                continue;
            }
            const [a, b] = await page.evaluate(canvas => {
                const art = window.layerCheckFind('footprintsArt');
                return [window.layerCheckPoint(art, -canvas.width / 2, canvas.height / 2),
                    window.layerCheckPoint(art, canvas.width / 2, -canvas.height / 2)];
            }, manifest.canvas);
            const sx = (b[0] - a[0]) / manifest.canvas.width;
            const sy = (b[1] - a[1]) / manifest.canvas.height;
            const x = Math.max(0, Math.floor(a[0] + tile.x * sx - 12));
            const y = Math.max(0, Math.floor(a[1] + tile.y * sy - 12));
            const right = Math.min(viewport.width, Math.ceil(a[0] + (tile.x + tile.width) * sx + 12));
            const bottom = Math.min(viewport.height, Math.ceil(a[1] + (tile.y + tile.height) * sy + 12));
            await page.screenshot({ path: file, clip: { x, y, width: right - x, height: bottom - y } });
        }
        assert.deepEqual(errors, []);
        return { viewport, individual: manifest.unlocks.length, combinations: pairs.length, share: size, errors };
    } finally {
        await context.close();
    }
}

async function main() {
    const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const browser = await chromium.launch({
        executablePath: process.env.CHROME_PATH || (fs.existsSync(systemChrome) ? systemChrome : undefined),
        headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    try {
        const results = [];
        for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 584, height: 903 }]) {
            results.push(await checkPage(browser, viewport));
            console.log(JSON.stringify(results.at(-1)));
        }
        fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(results, null, 2) + '\n');
    } finally {
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
