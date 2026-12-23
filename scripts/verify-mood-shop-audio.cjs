'use strict';
// 本机 Web Debug，隔离开发账号。录制浏览器实际输出，不合成配音，也不修改音频增益。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const port = Number(process.env.PREVIEW_PORT || 7498);
const out = process.env.QA_OUTPUT;
async function check(browser) {
    const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
    });
    const errors = [];
    page.on('pageerror', (e) => {
        console.error(e);
        errors.push(e.message);
    });
    page.on('console', (m) => {
        if (m.type() === 'error' || /音效|背景音乐/.test(m.text())) console.log(m.text().slice(0, 220));
    });
    page.on('response', (r) => {
        if (r.status() >= 400) console.log('http', r.status(), new URL(r.url()).pathname);
    });
    if (out) {
        fs.mkdirSync(out, { recursive: true });
        await page.addInitScript(() => {
            const original = AudioNode.prototype.connect;
            AudioNode.prototype.connect = function (dest, ...args) {
                if (dest === this.context.destination) {
                    window.audioDest ||= this.context.createMediaStreamDestination();
                    if (window.audioDest.context === this.context) original.call(this, window.audioDest);
                }
                return original.call(this, dest, ...args);
            };
        });
    }
    await page.goto('http://127.0.0.1:' + port + '/?localApi=1&home=1');
    await page.evaluate(() => {
        window.ui = function find(name, n = window.cc?.director.getScene()) {
            if (!n || (!(n instanceof cc.Scene) && !n.activeInHierarchy)) return;
            if (n.name === name) return n;
            for (const c of n.children) {
                const x = find(name, c);
                if (x) return x;
            }
        };
        window.shop = () => ui('nightGame')?.getComponent('NightGame');
    });
    const wait = (name) => page.waitForFunction((n) => !!ui(n), name, { timeout: 12000 });
    const sleep = (ms) => page.waitForTimeout(ms);
    const tap = async (name, parent) => {
        const xy = await page.evaluate(
            ([n, p]) => {
                const t = ui(n, p ? ui(p) : undefined).convertToWorldSpaceAR(cc.v2());
                return [(t.x / cc.winSize.width) * innerWidth, (1 - t.y / cc.winSize.height) * innerHeight];
            },
            [name, parent]
        );
        await page.touchscreen.tap(...xy);
        console.log('tap', name, parent || '');
        await sleep(90);
    };
    const settle = () =>
        page.waitForFunction(
            () => shop()?.puzzle && !shop().pending && !shop().busy && !shop().watching && !shop().flights.length,
            null,
            { timeout: 6500 }
        );
    const snap = async (name) => {
        if (out) await page.screenshot({ path: out + '/' + name + '.jpg', quality: 89 });
    };
    await wait('activityEntry');
    await sleep(550);
    await page.evaluate(() => {
        window.audio = __require('AudioManager').audioManager;
        window.settings = __require('GameSettings').gameSettings;
        window.sounds = [];
        const engine = cc.audioEngine;
        const play = engine.play;
        engine.play = function (clip, loop, volume, ...rest) {
            const id = play.call(this, clip, loop, volume, ...rest);
            sounds.push([clip.name, loop, volume, Math.round(performance.now()), id, clip.duration]);
            return id;
        };
    });
    try {
        await tap('activityEntry');
        await wait('nightButtons');
        await sleep(470);
        await tap('nightButtonsAction');
        await wait('pinField');
        await settle();
        await page.waitForFunction(
            () => audio.currentMusic === 'moodShop' && cc.audioEngine.isMusicPlaying(),
            null,
            { timeout: 5000 }
        );
        await snap('board');
        // 模拟原生视频对音轨的打断，保留非零起点以检查延时恢复。
        const pos = () => page.evaluate(() => cc.audioEngine.getCurrentTime(audio.musicAudioId));
        await sleep(470);
        const before = await pos();
        await page.evaluate(() => cc.game.emit('zyx:reward-video', true));
        await sleep(180);
        assert.equal(await page.evaluate(() => cc.audioEngine.isMusicPlaying()), false);
        await page.evaluate(() => cc.game.emit('zyx:reward-video', false));
        await sleep(520);
        assert.ok(before > 0.3 && (await pos()) > before, '广告后配乐应从原位置续播');

        await tap('nightPause');
        await wait('nightPaused');
        await sleep(310);
        assert.equal(await page.evaluate(() => cc.audioEngine.isMusicPlaying()), false);
        await snap('pause');
        await tap('nightContinue');
        await sleep(300);
        assert.equal(await page.evaluate(() => cc.audioEngine.isMusicPlaying()), true);
        await page.evaluate(() => settings.setSoundEnabled(false));
        assert.equal(await page.evaluate(() => cc.audioEngine.isMusicPlaying()), false);
        await page.evaluate(() => settings.setSoundEnabled(true));
        if (process.env.QA_REWARD_RETRY === '1') {
            // 同一次完播依次丢弃准备、确认、核销的成功回包，验证三个阶段均复用原请求。
            const requests = { prepare: [], confirm: [], step: [] };
            for (const [key, url] of Object.entries({
                prepare: '**/night/video', confirm: '**/games/reward-intents/complete', step: '**/night/step',
            })) {
                await page.route(url, async route => {
                    const list = requests[key];
                    list.push(route.request().postDataJSON());
                    if (list.length !== 1) return route.continue();
                    const reply = await route.fetch();
                    assert.equal(reply.status(), 200);
                    const { data } = await reply.json();
                    if (key === 'confirm') assert.equal(data.completed, true);
                    if (key === 'step') assert.equal(data.version, 1);
                    await route.abort('connectionreset');
                });
            }
            await tap('hole', 'nightTools');
            await wait('button_模拟观看完成');
            await sleep(490);
            await tap('button_模拟观看完成');
            for (const key of Object.keys(requests)) {
                for (let i = 0; i < 120 && !requests[key].length; i++) await sleep(100);
                assert.equal(requests[key].length, 1);
                await wait('button_重试');
                await sleep(440);
                assert.deepEqual(await page.evaluate(() =>
                    [!!ui('button_模拟观看完成'), shop().version, shop().puzzle.holes.length]), [false, 0, 5]);
                await tap('button_重试');
                for (let i = 0; i < 60 && requests[key].length < 2; i++) await sleep(100);
                assert.equal(requests[key].length, 2);
                console.log('重试', key);
            }
            await settle();
            for (const pair of Object.values(requests)) {
                assert.equal(pair.length, 2);
                assert.deepEqual(pair[0], pair[1]);
            }
            assert.equal(requests.confirm[0].intentId, requests.step[0].action.intentId);
            assert.deepEqual(await page.evaluate(() =>
                [shop().version, shop().puzzle.holes.length, sounds.filter(s => s[0] === 'mood_slot').length]), [1, 6, 1]);
            assert.deepEqual(errors, []);
            console.log('完播一次，丢包三次，扩容一次');
            return;
        }
        if (out)
            await page.evaluate(() => {
                const stream = cc.game.canvas.captureStream(30);
                stream.addTrack(audioDest.stream.getAudioTracks()[0]);
                const rec = (window.rec = new MediaRecorder(stream, {
                    mimeType: 'video/webm;codecs=vp8,opus',
                    videoBitsPerSecond: 4400000,
                    audioBitsPerSecond: 192000,
                }));
                const chunks = [];
                window.done = new Promise((resolve) => {
                    rec.onstop = async () => {
                        const data = await new Blob(chunks).arrayBuffer(),
                            reader = new FileReader();
                        reader.onload = () => resolve(reader.result.split(',')[1]);
                        reader.readAsDataURL(new Blob([data]));
                    };
                });
                rec.ondataavailable = (e) => chunks.push(e.data);
                rec.start();
            });
        const use = async (prop) => {
            await tap(prop, 'nightTools');
            await wait('button_模拟观看完成');
            await sleep(490);
            await tap('button_模拟观看完成');
            await settle();
            await sleep(240);
        };
        const pick = async (i, j) => {
            await tap('pin-' + j, 'plate-' + i);
            await page.waitForFunction(([i, j]) => shop().puzzle.pins[i][j] < 0, [i, j], { timeout: 4000 });
            await settle();
            await sleep(110);
        };
        await sleep(620);
        await pick(2, 0);
        await pick(2, 2);
        await pick(2, 1);
        await use('hole');
        await use('clear');
        await pick(0, 0);
        await pick(0, 2);
        await pick(0, 1);
        await use('melt');
        await wait('nightMeltGuide');
        await sleep(550);
        await tap('nightMeltGuide');
        await settle();
        await sleep(300);
        for (let i = 0; i < 8; i++) {
            const next = await page.evaluate(() => {
                const g = shop(),
                    p = g.puzzle;
                if (p.won) return null;
                for (let i = 0; i < p.pins.length; i++)
                    for (const j of p.left(i)) if (g.physics.coveringPin(i, j) < 0) return [i, j];
            });
            if (!next) break;
            await pick(...next);
        }
        await wait('nightWon');
        await sleep(2840);
        await snap('win');
        if (out)
            fs.writeFileSync(
                out + '/capture.webm',
                Buffer.from(
                    await page.evaluate(() => {
                        rec.stop();
                        return done;
                    }),
                    'base64'
                )
            );
        const rows = await page.evaluate(() => sounds);
        assert.ok(rows.some(([k, loop]) => k === 'music_mood_shop' && loop));
        assert.equal(rows.filter((row) => row[0] === 'mood_pick').length, 6);
        assert.equal(rows.filter((row) => row[0].startsWith('mood_drop')).length, 9);
        const last = rows.at(-1);
        assert.equal(last[0], 'sound_huanhu');
        assert.equal(last[2], 0.75 * (await page.evaluate(() => settings.soundVolume)));
        assert.equal(await page.evaluate(() => cc.audioEngine.isMusicPlaying()), false);
        for (const key of [
            'mood_pick',
            'mood_drop1',
            'mood_drop2',
            'mood_drop3',
            'mood_slot',
            'mood_melt',
            'mood_sweep6',
        ])
            assert.ok(
                rows.find((r) => r[0] === key),
                key
            );
        await tap('nightContinue');
        await page.waitForFunction(() => shop()?.puzzle.level === 2 && !shop().busy);
        await settle();
        assert.equal(await page.evaluate(() => cc.audioEngine.isMusicPlaying()), true);
        await tap('nightPause');
        await sleep(350);
        await tap('nightExit');
        await sleep(560);
        assert.equal(await page.evaluate(() => audio.currentMusic), 'main');
        assert.deepEqual(errors, []);
    } finally {
        console.log(
            'state',
            await page.evaluate(() => [
                audio.currentMusic,
                audio.gamePaused,
                cc.audioEngine.isMusicPlaying(),
                window.audioDest?.context.state,
                shop()?.puzzle?.holes,
                shop()?.puzzle?.pins,
                sounds,
            ])
        );
        await snap('end');
    }
}
(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROME_PATH,
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    try {
        await check(browser);
    } finally {
        await browser.close();
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
