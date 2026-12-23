'use strict';

// Run against a local Web Mobile preview with FFmpeg and Playwright installed.
// FOOTPRINTS_ORIGIN (default http://127.0.0.1:7486) selects the preview build.
// PLAYWRIGHT_PATH and CHROME_PATH can point to existing installations.
// QA_OUTPUT selects the evidence directory; FOOTPRINTS_NATIVE=1 also checks the source-size viewport.
// FOOTPRINTS_SCOPE=home or city limits the comparison to that surface.
// FOOTPRINTS_CITY selects a published city. For cities other than Chongqing, supply FOOTPRINTS_SOURCE_DIR
// (lossless art and its manifest.json) and FOOTPRINTS_MASTER (the approved full-scene PNG).
// PREVIEW_FOOTPRINTS_TRIAL=1 also enables local-only cities in the isolated QA server.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const repo = path.join(__dirname, '..');
const origin = new URL(process.env.FOOTPRINTS_ORIGIN || 'http://127.0.0.1:7486');
assert.ok(origin.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(origin.hostname)
    && origin.href === `${origin.origin}/`, 'FOOTPRINTS_ORIGIN must be a loopback HTTP origin');
const apiPrefix = '/v1/cocos-zyx';
const cityId = process.env.FOOTPRINTS_CITY || 'chongqing';
assert.match(cityId, /^[a-z0-9-]+$/);
assert.ok(cityId === 'chongqing' || (process.env.FOOTPRINTS_SOURCE_DIR && process.env.FOOTPRINTS_MASTER),
    'Set both FOOTPRINTS_SOURCE_DIR and FOOTPRINTS_MASTER for a city other than Chongqing');
const out = path.resolve(process.env.QA_OUTPUT || path.join(repo, 'output/footprints-compositing'));
const source = path.resolve(process.env.FOOTPRINTS_SOURCE_DIR || path.join(repo, 'server/src/footprints-art/chongqing-static-v2'));
const approved = path.resolve(process.env.FOOTPRINTS_MASTER
    || path.join(repo, 'docs/art-sources/utopia-chongqing-20261125/chaotianmen-dusk-matte-local-v6.png'));
const { canvas, bases, unlocks } = require(path.join(source, 'manifest.json'));
const full = unlocks.length;
assert.ok(full > 0, 'The source must contain unlockable decorations');
const cssViewports = [{ width: 390, height: 844, dpr: 2 }, { width: 320, height: 568, dpr: 2 }];
if (process.env.FOOTPRINTS_NATIVE === '1') cssViewports.push({ ...canvas, dpr: 1 });
const scope = process.env.FOOTPRINTS_SCOPE || 'all';
assert.ok(['all', 'city', 'home'].includes(scope), 'FOOTPRINTS_SCOPE must be all, city or home');
const windowArt = require(path.join(repo, 'server/src/footprints-art/v4', cityId, 'manifest.json')).window;
const windowSource = windowArt.sourceCrop;
assert.ok(scope === 'city' || windowSource, `${cityId}: add the lossless window crop to the published art manifest`);

// UI and decorative edge fading are outside the central art comparison. Allow small JPEG differences.
const bounds = { insetX: 12, insetY: 160, visibleToneDelta: 16, maxMeanError: 3, maxLargeErrorRatio: 0.002,
    maxEdgeOutlierRatio: 0.005, maxElementEdgeOutlierRatio: 0.01, edgeSampleNoise: 4 };
const windowBounds = { visibleToneDelta: 12, maxMeanError: 4, maxLargeErrorRatio: 0.01,
    opacityToneDelta: 2.5, maxOpacityErrorRatio: 0.005 };

function ffmpeg(args, input) {
    return execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...args], { input, maxBuffer: 64 * 1024 * 1024 });
}

function rgba(file, width, height) {
    const data = ffmpeg(['-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']);
    assert.equal(data.length, width * height * 4, `Unexpected image dimensions: ${file}`);
    return data;
}

function writeReference(file, sourcePixels, filter) {
    fs.writeFileSync(file, ffmpeg(['-f', 'rawvideo', '-video_size', `${canvas.width}x${canvas.height}`,
        '-pixel_format', 'rgba', '-i', 'pipe:0', ...(filter ? ['-vf', filter] : []),
        '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', 'pipe:1'], sourcePixels));
}

function putTile(scene, tile, pixels) {
    for (let y = 0; y < tile.height; y++) {
        let dst = ((tile.y + y) * canvas.width + tile.x) * 4;
        for (let x = 0; x < tile.width; x++, dst += 4) {
            const src = (y * tile.width + x) * 4;
            const alpha = pixels[src + 3] / 255;
            if (!alpha) continue;
            for (let channel = 0; channel < 3; channel++) {
                scene[dst + channel] = Math.round(pixels[src + channel] * alpha + scene[dst + channel] * (1 - alpha));
            }
            scene[dst + 3] = 255;
        }
    }
}

function readArtwork() {
    const base = Buffer.alloc(canvas.width * canvas.height * 4);
    for (const tile of bases) putTile(base, tile, rgba(path.join(source, tile.file), tile.width, tile.height));
    const inPaintOrder = unlocks.map((offer, index) => ({ ...offer, order: offer.paintOrder ?? index }))
        .sort((a, b) => a.order - b.order);
    const cutouts = new Map(inPaintOrder.map(({ id, layer }) => [id, {
        layer, pixels: rgba(path.join(source, layer.file), layer.width, layer.height),
    }]));
    function compose(ids) {
        const art = Buffer.from(base);
        const visible = new Set(ids);
        for (const [id, { layer, pixels }] of cutouts) {
            if (visible.has(id)) putTile(art, layer, pixels);
        }
        return art;
    }
    const master = rgba(approved, canvas.width, canvas.height);
    assert.ok(compose(cutouts.keys()).equals(master), 'Restoring every source slice must reproduce the approved master');
    return { cutouts, master, compose };
}

async function seedAccount(api, count) {
    async function request(route, payload, token) {
        const response = await fetch(api + route, {
            method: payload ? 'POST' : 'GET',
            headers: { 'content-type': 'application/json', 'X-Footprints-Video': '1', ...(token && { authorization: `Bearer ${token}` }) },
            body: payload && JSON.stringify(payload),
        });
        const result = await response.json();
        assert.equal(result.code, 0, `${route}: ${JSON.stringify(result)}`);
        return result.data;
    }
    const deviceId = `footprints-qa-${randomUUID()}`;
    const { token, profile } = await request('/players/bootstrap', { deviceId });
    const directory = await request('/footprints', null, token);
    const selected = directory.cities.find(city => city.id === cityId);
    assert.ok(selected?.available, `The local API must publish ${cityId}`);
    const cityRoute = `/footprints/cities/${cityId}`;
    let city = await request(cityRoute, null, token);
    assert.deepEqual(city.scene.canvas, canvas, 'Published and source canvas dimensions differ');
    assert.deepEqual(city.scene.unlocks.map(item => item.id).sort(), unlocks.map(item => item.id).sort(),
        'Published and source artwork IDs differ');
    // The QA runner can read server configuration locally. The API only returns current prices.
    const { prepareCities } = require('../server/src/footprints-cities');
    const config = prepareCities(undefined, { includeTrial: process.env.PREVIEW_FOOTPRINTS_TRIAL === '1' }).published.get(cityId);
    const budget = config.unlocks.reduce((sum, item) => sum + item.beanCost, config.entryCost);
    await request('/debug/profile', { moodBeanBalance: budget, totalMoodBeans: budget }, token);
    if (!city.owned) city = await request(`${cityRoute}/pass`, { expectedBeanCost: city.entryCost }, token);
    const visit = await request(`${cityRoute}/visits`, {}, token);
    assert.equal(visit.activeCityId, cityId);
    while (city.unlocked.length < count) {
        const oldCount = city.unlocked.length;
        const elementId = city.available[0];
        let intentId;
        if (config.offers.get(elementId).unlockMethod === 'video') {
            const intent = await request(`${cityRoute}/video-intents`, { elementId }, token);
            await new Promise(resolve => setTimeout(resolve, Math.max(0, intent.minClaimAt - Date.now())));
            await request('/games/reward-intents/complete', { intentId: intent.intentId }, token);
            intentId = intent.intentId;
        }
        city = await request(`${cityRoute}/unlocks`, { elementId, expectedBeanCost: city.prices[elementId], intentId }, token);
        assert.equal(city.unlocked.length, oldCount + 1, 'The fixture must buy exactly one decoration at a time');
    }
    return { token, deviceId, playerId: profile.playerId, ids: city.unlocked };
}

async function captureHome(page, viewport, stem, refUrl) {
    await page.waitForFunction(() => !!window.footprintsQaFind('footprintsDriftingScene'));
    const tintName = 'footprintsWindowTint';
    const motion = await page.evaluate(tintName => {
        const art = window.footprintsQaFind('footprintsDriftingScene');
        const tint = art.getChildByName(tintName);
        const pose = () => ({ x: art.x, y: art.y, opacity: tint ? 255 - tint.opacity : art.opacity });
        const from = pose();
        return new Promise(resolve => setTimeout(() => {
            const to = pose();
            cc.Tween.stopAllByTarget(art);
            if (tint) cc.Tween.stopAllByTarget(tint);
            resolve({ from, to, withTint: Boolean(tint), isWebGl: cc.game.renderType === cc.game.RENDER_TYPE_WEBGL });
        }, 1500));
    }, tintName);
    assert.ok(motion.isWebGl, 'The home compositing regression requires the WebGL renderer');
    assert.ok(Math.abs(motion.from.x - motion.to.x) + Math.abs(motion.from.y - motion.to.y) > 0.1, 'The real home window must drift');
    assert.notEqual(motion.from.opacity, motion.to.opacity, 'The real home window must vary its translucence');

    const clip = await page.evaluate(() => {
        const mask = window.footprintsQaFind('footprintsWindow');
        const [left, top] = window.footprintsQaPoint(mask, -mask.width / 2, mask.height / 2);
        const [right, bottom] = window.footprintsQaPoint(mask, mask.width / 2, -mask.height / 2);
        const x = Math.max(0, Math.ceil(left)), y = Math.max(0, Math.ceil(top));
        return { x, y, width: Math.min(innerWidth, Math.floor(right)) - x, height: Math.min(innerHeight, Math.floor(bottom)) - y };
    });
    assert.ok(clip.width > 0 && clip.height > 0, 'The home preview must have a visible mask');

    // Exercise three positions and opacities along the real tween. Also compare the same first
    // position at both alpha values to distinguish baked art halos from layered opacity artifacts.
    const poses = [
        { label: 'start', x: 16, y: 7, opacity: 238 },
        { label: 'start-opaque', x: 16, y: 7, opacity: 255 },
        { label: 'middle', x: 0, y: 0, opacity: 246 },
        { label: 'end', x: -16, y: -7, opacity: 255 },
    ];
    async function frame(pose, kind) {
        await page.evaluate(({ x, y, opacity, tintName }) => {
            const art = window.footprintsQaFind('footprintsDriftingScene');
            art.setPosition(x, y);
            const tint = art.getChildByName(tintName);
            if (tint) tint.opacity = 255 - opacity;
            else art.opacity = opacity;
            return new Promise(resolve => cc.director.once(cc.Director.EVENT_AFTER_DRAW, resolve));
        }, { ...pose, tintName });
        const file = `home-${stem}-${pose.label}-${kind}.png`;
        await page.screenshot({ path: path.join(out, file), clip });
        return file;
    }

    const captures = [];
    for (const pose of poses) captures.push({ pose, actual: await frame(pose, 'actual') });
    await page.evaluate(url => new Promise((resolve, reject) => {
        cc.assetManager.loadRemote(url, { ext: '.png' }, (error, texture) => {
            if (error) { reject(error); return; }
            const art = window.footprintsQaFind('footprintsDriftingScene');
            const node = new cc.Node('footprintsQaWindowReference');
            const sprite = node.addComponent(cc.Sprite);
            sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
            sprite.spriteFrame = new cc.SpriteFrame(texture);
            node.setContentSize(texture.width, texture.height);
            window.footprintsQaWindowChildren = art.children.filter(child => child.active
                && (child.name === 'footprintsWindowBase' || child.name === 'footprintsWindowElement'));
            for (const child of window.footprintsQaWindowChildren) child.active = false;
            art.insertChild(node, 0);
            resolve();
        });
    }), refUrl);
    for (const capture of captures) capture.expected = await frame(capture.pose, 'reference');
    await page.evaluate(() => {
        window.footprintsQaFind('footprintsQaWindowReference').destroy();
        window.footprintsQaWindowChildren.forEach(child => { child.active = true; });
        delete window.footprintsQaWindowChildren;
    });
    const { dpr } = viewport;
    return { viewport, width: clip.width * dpr, height: clip.height * dpr, clip, motion, captures };
}

async function capture(browser, api, fixture, viewport, referencePng, homeReferencePng) {
    const { width, height, dpr } = viewport;
    const stem = `${fixture.ids.length}-${width}x${height}@${dpr}`;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    let bootstrapPlayer;
    try {
        page.on('pageerror', error => errors.push(error.message));
        page.on('response', response => {
            if (response.status() >= 400 && new URL(response.url()).pathname.startsWith(apiPrefix)) {
                errors.push(`${response.status()} ${response.url()}`);
            }
        });
        const refUrl = new URL('/__footprints-compositing-reference.png', origin).href;
        const homeRefUrl = new URL('/__footprints-window-reference.png', origin).href;
        await page.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.href === refUrl) return route.fulfill({ path: referencePng, contentType: 'image/png' });
            if (url.href === homeRefUrl) return route.fulfill({ path: homeReferencePng, contentType: 'image/png' });
            if (url.origin !== origin.origin) return route.abort();
            if (url.pathname.startsWith(`${apiPrefix}/`)) {
                const gameRoute = url.pathname.slice(apiPrefix.length);
                const forwarded = { url: api + gameRoute + url.search, maxRedirects: 0 };
                if (gameRoute === '/players/bootstrap') {
                    // A fresh Cocos launch may clear preseeded browser keys during data-generation migration.
                    // Bind the isolated fixture through its real bootstrap so the game owns the ensuing session.
                    const request = route.request();
                    forwarded.headers = { ...request.headers(), authorization: `Bearer ${fixture.token}` };
                    forwarded.postData = { ...request.postDataJSON(), deviceId: fixture.deviceId };
                }
                const response = await route.fetch(forwarded);
                if (gameRoute === '/players/bootstrap') bootstrapPlayer = (await response.json()).data?.profile.playerId;
                return route.fulfill({ response });
            }
            return route.continue();
        });
        await context.addInitScript(() => {
            window.footprintsQaFind = function find(name, node = window.cc?.director?.getScene()) {
                if (!node || (!(node instanceof cc.Scene) && !node.activeInHierarchy)) return null;
                if (node.name === name) return node;
                for (const child of node.children) {
                    const match = find(name, child);
                    if (match) return match;
                }
                return null;
            };
            window.footprintsQaPoint = (node, x, y) => {
                const point = node.convertToWorldSpaceAR(cc.v2(x, y));
                const rect = document.querySelector('canvas').getBoundingClientRect();
                return [rect.left + point.x * rect.width / cc.winSize.width,
                    rect.top + (1 - point.y / cc.winSize.height) * rect.height];
            };
        });
        await page.goto(new URL('/?home=1&localApi=1', origin).href);
        const home = homeReferencePng ? await captureHome(page, viewport, stem, homeRefUrl) : null;
        if (home) assert.equal(bootstrapPlayer, fixture.playerId, 'The home preview must use the isolated QA account');
        if (scope === 'home') {
            assert.deepEqual(errors, [], 'The Cocos preview reported a runtime or API error');
            return { home };
        }
        async function click(name) {
            await page.waitForFunction(name => !!window.footprintsQaFind(name), name);
            const point = await page.evaluate(name => window.footprintsQaPoint(window.footprintsQaFind(name), 0, 0), name);
            await page.mouse.click(...point);
        }

        await click('footprintsEntry');
        await page.waitForFunction(({ count, cityId }) => {
            const panel = window.footprintsQaFind('footprintsOverlay')?._components.find(item => item.canvas?.full);
            return panel && !panel.loading && panel.city.id === cityId && panel.city.count === count;
        }, { count: fixture.ids.length, cityId });
        assert.equal(bootstrapPlayer, fixture.playerId, 'The client must use the isolated QA account');
        await click('footprintsCityAction');
        await page.waitForFunction(() => {
            const find = window.footprintsQaFind;
            return !find('footprintsOverviewBottom') && find('footprintsExploreHud')?.opacity === 255;
        });
        // Wait past the city zoom, then hide overlay-only nodes in this isolated browser context.
        await page.waitForTimeout(270);
        const scene = await page.evaluate(({ width, height }) => {
            const find = window.footprintsQaFind;
            for (const name of ['footprintsUI', 'footprintsLocks', 'footprintsCompletionQuote',
                'footprintsContinue', 'footprintsExploreShare', 'gmFloatingBubble']) {
                const node = find(name);
                if (node) node.active = false;
            }
            const art = find('footprintsArt');
            const prefix = 'footprintElement-';
            return new Promise(resolve => cc.director.once(cc.Director.EVENT_AFTER_DRAW, () => resolve({
                topLeft: window.footprintsQaPoint(art, -width / 2, height / 2),
                bottomRight: window.footprintsQaPoint(art, width / 2, -height / 2),
                isWebGl: cc.game.renderType === cc.game.RENDER_TYPE_WEBGL,
                ids: art.children.filter(node => node.active && node.name.startsWith(prefix))
                    .map(node => node.name.slice(prefix.length)).sort(),
            })));
        }, canvas);
        assert.ok(scene.isWebGl, 'The compositing regression requires the WebGL renderer');
        assert.deepEqual(scene.ids, [...fixture.ids].sort(), 'The real stage must draw each unlocked slice');
        const actual = `${stem}-actual.png`;
        const expected = `${stem}-reference.png`;
        await page.screenshot({ path: path.join(out, actual) });

        // Render the precomposited source as one tile with the same Cocos transform and GPU sampling.
        // This isolates per-layer seams from the scene zoom, viewport clipping and general filtering.
        await page.evaluate(url => new Promise((resolve, reject) => {
            cc.assetManager.loadRemote(url, { ext: '.png' }, (error, texture) => {
                if (error) { reject(error); return; }
                const art = window.footprintsQaFind('footprintsArt');
                for (const node of art.children) node.active = false;
                const reference = new cc.Node('footprintsQaReference');
                const sprite = reference.addComponent(cc.Sprite);
                sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
                sprite.spriteFrame = new cc.SpriteFrame(texture);
                reference.setContentSize(texture.width, texture.height);
                art.addChild(reference);
                cc.director.once(cc.Director.EVENT_AFTER_DRAW, resolve);
            });
        }), refUrl);
        await page.screenshot({ path: path.join(out, expected) });
        assert.deepEqual(errors, [], 'The Cocos preview reported a runtime or API error');
        return { home, city: { ...scene, width: width * dpr, height: height * dpr, viewport, actual, expected } };
    } catch (error) {
        const capture = `${stem}-failure.png`;
        await page.screenshot({ path: path.join(out, capture), timeout: 5000 }).catch(() => {});
        throw new Error(`${stem}: ${error.message}\nBrowser errors: ${JSON.stringify(errors)}\nCapture: ${capture}`, { cause: error });
    } finally {
        await context.close();
    }
}

function alphaAt(x, y, tile, pixels) {
    // Match linear sampling at source pixel centres. Outside the element is transparent.
    const u = x - tile.x - 0.5;
    const v = y - tile.y - 0.5;
    const left = Math.floor(u), top = Math.floor(v);
    const tx = u - left, ty = v - top;
    function at(col, row) {
        if (col < 0 || row < 0 || col >= tile.width || row >= tile.height) return 0;
        return pixels[(row * tile.width + col) * 4 + 3];
    }
    return (1 - ty) * (at(left, top) * (1 - tx) + at(left + 1, top) * tx)
        + ty * (at(left, top + 1) * (1 - tx) + at(left + 1, top + 1) * tx);
}

function measure(capture, cutouts) {
    const { width, height, viewport, topLeft, bottomRight } = capture;
    const [x0, y0] = topLeft.map(point => point * viewport.dpr);
    const [x1, y1] = bottomRight.map(point => point * viewport.dpr);
    const sx = (x1 - x0) / canvas.width, sy = (y1 - y0) / canvas.height;
    const xStart = Math.max(0, Math.ceil(x0 + bounds.insetX * sx));
    const yStart = Math.max(0, Math.ceil(y0 + bounds.insetY * sy));
    const xEnd = Math.min(width, Math.floor(x1 - bounds.insetX * sx));
    const yEnd = Math.min(height, Math.floor(y1 - bounds.insetY * sy));
    assert.ok(xEnd > xStart && yEnd > yStart, 'The city canvas must cover a measurable region');

    const actual = rgba(path.join(out, capture.actual), width, height);
    const expected = rgba(path.join(out, capture.expected), width, height);
    const toneOutliers = new Int8Array(width * height);
    let sumError = 0, largeErrors = 0;
    for (let y = yStart; y < yEnd; y++) for (let x = xStart; x < xEnd; x++) {
        const p = y * width + x, i = p * 4;
        const tone = 0.299 * (expected[i] - actual[i]) + 0.587 * (expected[i + 1] - actual[i + 1])
            + 0.114 * (expected[i + 2] - actual[i + 2]);
        sumError += Math.abs(tone);
        if (Math.abs(tone) > bounds.visibleToneDelta) largeErrors++;
        toneOutliers[p] = tone > bounds.visibleToneDelta ? -1 : Number(tone < -bounds.visibleToneDelta);
    }
    const total = (xEnd - xStart) * (yEnd - yStart);
    const edges = new Uint8Array(width * height);
    let edgePixels = 0, darkEdgePixels = 0, brightEdgePixels = 0;
    const elements = {};
    for (const id of capture.ids) {
        const { layer, pixels } = cutouts.get(id);
        const left = Math.max(xStart, Math.floor(x0 + layer.x * sx) - 2);
        const right = Math.min(xEnd, Math.ceil(x0 + (layer.x + layer.width) * sx) + 2);
        const top = Math.max(yStart, Math.floor(y0 + layer.y * sy) - 2);
        const bottom = Math.min(yEnd, Math.ceil(y0 + (layer.y + layer.height) * sy) + 2);
        let samples = 0, darkSamples = 0, brightSamples = 0;
        for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
            let minAlpha = 255, maxAlpha = 0;
            // A one-device-pixel band around the cutout's alpha boundary catches thin seams after rescaling.
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const alpha = alphaAt((x + dx + 0.5 - x0) / sx, (y + dy + 0.5 - y0) / sy, layer, pixels);
                minAlpha = Math.min(minAlpha, alpha);
                maxAlpha = Math.max(maxAlpha, alpha);
            }
            if (maxAlpha - minAlpha <= 24) continue;
            const p = y * width + x;
            samples++;
            darkSamples += Number(toneOutliers[p] === -1);
            brightSamples += Number(toneOutliers[p] === 1);
            if (edges[p]) continue;
            edges[p] = 1;
            edgePixels++;
            darkEdgePixels += Number(toneOutliers[p] === -1);
            brightEdgePixels += Number(toneOutliers[p] === 1);
        }
        elements[id] = { samples, darkSamples, brightSamples };
    }
    return { total, largeErrors, largeErrorRatio: largeErrors / total, meanToneError: sumError / total,
        edgePixels, darkEdgePixels, brightEdgePixels, elements };
}

function windowToneDiff(home, capture) {
    const { width, height } = home;
    const actual = rgba(path.join(out, capture.actual), width, height);
    const expected = rgba(path.join(out, capture.expected), width, height);
    const tones = new Float32Array(width * height);
    for (let pixel = 0; pixel < tones.length; pixel++) {
        const i = pixel * 4;
        tones[pixel] = 0.299 * (expected[i] - actual[i]) + 0.587 * (expected[i + 1] - actual[i + 1])
            + 0.114 * (expected[i + 2] - actual[i + 2]);
    }
    return tones;
}

function measureWindow(home) {
    const byPose = new Map(home.captures.map(capture => [capture.pose.label, windowToneDiff(home, capture)]));
    const frames = home.captures.map(capture => {
        const tones = byPose.get(capture.pose.label);
        let totalError = 0, darkPixels = 0, brightPixels = 0;
        for (const tone of tones) {
            totalError += Math.abs(tone);
            darkPixels += Number(tone > windowBounds.visibleToneDelta);
            brightPixels += Number(tone < -windowBounds.visibleToneDelta);
        }
        return { ...capture, meanToneError: totalError / tones.length,
            darkPixels, brightPixels, largeErrorRatio: (darkPixels + brightPixels) / tones.length };
    });
    const low = byPose.get('start');
    const opaque = byPose.get('start-opaque');
    // Same coordinates and texture in each screenshot. Remove the expected crossfade so luma
    // differences due to the crop/compression at both opacities cancel instead of hiding this error.
    let opacityErrors = 0;
    for (let i = 0; i < low.length; i++) {
        opacityErrors += Number(Math.abs(low[i] - opaque[i] * 238 / 255) > windowBounds.opacityToneDelta);
    }
    return { ...home, captures: frames, opacityErrors, opacityErrorRatio: opacityErrors / low.length };
}

async function main() {
    const artwork = readArtwork();
    fs.mkdirSync(out, { recursive: true });
    const report = { cityId, origin: origin.origin, bounds, windowBounds, results: [], homeResults: [], failures: [] };
    const reportFile = path.join(out, 'results.json');
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-footprints-compositing-'));
    let server, browser;
    try {
        // Route only loopback game requests into a fresh DB, leaving the preview and player saves alone.
        process.env.NODE_ENV = 'development';
        process.env.ENABLE_GM_ROUTES = '1';
        process.env.FOOTPRINTS_CDN = '0';
        const { start } = require('../server/src/index');
        const app = await start(path.join(scratch, 'test.sqlite'));
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
        const api = `http://127.0.0.1:${server.address().port}${apiPrefix}`;
        const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
        browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (fs.existsSync(systemChrome) ? systemChrome : undefined),
            headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
        const progressCounts = scope !== 'home' && full > 1 ? [0, Math.max(1, full - 4), full] : [0, full];
        for (const count of progressCounts) {
            const fixture = await seedAccount(api, count);
            const reference = path.join(scratch, `reference-${count}.png`);
            const sourcePixels = count === full ? artwork.master : artwork.compose(fixture.ids);
            if (scope !== 'home') writeReference(reference, sourcePixels);
            const homeReference = scope === 'city' || (count !== 0 && count !== full)
                ? null : path.join(scratch, `window-reference-${count}.png`);
            if (homeReference) {
                const { width, height, x, y } = windowSource;
                const filter = `crop=${width}:${height}:${x}:${y},scale=${windowArt.width}:${windowArt.height}:flags=lanczos`;
                writeReference(homeReference, sourcePixels, filter);
            }
            for (const viewport of cssViewports) {
                const stem = `${count}/${full} at ${viewport.width}x${viewport.height}@${viewport.dpr}`;
                const includeHome = viewport.dpr > 1 ? homeReference : null;
                if (!includeHome && scope === 'home') continue;
                const { city, home } = await capture(browser, api, fixture, viewport, reference, includeHome);
                if (home) {
                    const stats = measureWindow(home);
                    report.homeResults.push({ count, ...stats });
                    if (stats.opacityErrorRatio > windowBounds.maxOpacityErrorRatio) report.failures.push(`Home ${stem}: opacity does not blend the whole preview together`);
                    for (const frame of stats.captures) {
                        if (frame.meanToneError > windowBounds.maxMeanError || frame.largeErrorRatio > windowBounds.maxLargeErrorRatio) {
                            report.failures.push(`Home ${stem} ${frame.pose.label}: pixels diverge from the composed reference`);
                        }
                    }
                    console.log(`Home ${stem}: ${stats.captures.map(frame => `${frame.pose.label} ${frame.darkPixels} dark/${frame.brightPixels} bright`).join(', ')}; ${stats.opacityErrors} opacity outliers`);
                }
                if (!city) continue;
                const stats = measure(city, artwork.cutouts);
                report.results.push({ count, ...city, ...stats });
                if (stats.meanToneError > bounds.maxMeanError || stats.largeErrorRatio > bounds.maxLargeErrorRatio) {
                    report.failures.push(`${stem}: scene pixels diverge from the reference`);
                }
                if (Math.max(stats.darkEdgePixels, stats.brightEdgePixels) > stats.edgePixels * bounds.maxEdgeOutlierRatio) {
                    report.failures.push(`${stem}: edge halos across decorations`);
                }
                for (const [id, result] of Object.entries(stats.elements)) {
                    const allowed = Math.max(bounds.edgeSampleNoise, result.samples * bounds.maxElementEdgeOutlierRatio);
                    if (Math.max(result.darkSamples, result.brightSamples) > allowed) {
                        report.failures.push(`${stem}: edge halo on ${id}`);
                    }
                }
                console.log(`${stem}: mean tone error ${stats.meanToneError.toFixed(2)}, `
                    + `${stats.darkEdgePixels} dark and ${stats.brightEdgePixels} bright edge pixels`);
            }
        }
    } catch (error) {
        report.failures.push(error.stack || String(error));
    } finally {
        fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n');
        if (browser) await browser.close();
        if (server) await new Promise(resolve => server.close(resolve));
        fs.rmSync(scratch, { recursive: true, force: true });
    }
    assert.equal(report.failures.length, 0, `${report.failures[0] || ''}\nEvidence: ${reportFile}`);
    console.log(`Compositing verified. Evidence: ${reportFile}`);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
