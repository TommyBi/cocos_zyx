'use strict';

// 对本地 Web Mobile 调试包做触摸回归。使用独立浏览器上下文，不读写玩家的会话。
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const out = path.resolve(process.env.QA_OUTPUT || 'output/activity-controls');
const port = Number(process.env.PREVIEW_PORT || 7498);
fs.mkdirSync(out, { recursive: true });

async function check(browser, width, height) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + port + '/?localApi=1&home=1');
    await page.evaluate(() => {
        window.findUI = function find(name, node = window.cc?.director?.getScene()) {
            if (!node || !node.activeInHierarchy) return;
            if (node.name === name) return node;
            for (const child of node.children) {
                const match = find(name, child);
                if (match) return match;
            }
        };
        window.night = () => findUI('nightGame')?.getComponent('NightGame');
        window.entry = () => findUI('activityConsole')?.getComponent(sp.Skeleton);
    });
    const shot = name => page.screenshot({ path: path.join(out, name + '-' + width + '.png') });
    const wait = name => page.waitForFunction(n => !!findUI(n), name, { timeout: 12000 });
    const position = (name, parent) => page.evaluate(([name, parent]) => {
        const node = findUI(name, parent ? findUI(parent) : undefined);
        const p = node.convertToWorldSpaceAR(cc.v2());
        return { x: p.x / cc.winSize.width * innerWidth, y: innerHeight * (1 - p.y / cc.winSize.height) };
    }, [name, parent]);
    const tap = async (name, parent) => {
        const { x, y } = await position(name, parent);
        await page.touchscreen.tap(x, y);
    };

    await wait('activityEntry');
    await page.evaluate(() => {
        const gm = findUI('gmFloatingBubble');
        if (gm) gm.active = false;
    });
    await page.waitForFunction(() => entry().getCurrent(0).animation.name === 'idle' && entry().findBone('hero').x < -17);
    await page.waitForFunction(() => entry().findBone('hero').y > 18);
    await page.waitForFunction(() => entry().findBone('hero').x > 17 && entry().findBone('hero').y === 15);
    assert.ok(await page.evaluate(() => {
        const label = findUI('label', findUI('activityEntry')), rail = findUI('homeFeatureRail');
        const title = label.getComponent(cc.Label);
        const center = label.convertToWorldSpaceAR(cc.v2());
        return title.string === '活动中心' && label.width <= 122 && title.fontSize === findUI('label', findUI('rankEntry')).getComponent(cc.Label).fontSize
            && center.y - label.height / 2 > rail.convertToWorldSpaceAR(cc.v2(0, rail.height / 2)).y
            && entry().findBone('handheld').rotation === 0;
    }));
    await shot('home');
    if (width === 320) await tap('label', 'activityEntry');
    else await tap('activityConsole');
    await wait('nightButtonsAction');
    await page.waitForTimeout(560);
    const rig = await page.evaluate(() => {
        const s = findUI('bannerSpine').getComponent(sp.Skeleton);
        return [s.getCurrent(0).animation.name, s.getCurrent(0).loop, s.findBone('coral').y];
    });
    assert.deepEqual(rig.slice(0, 2), ['idle', true]);
    await page.waitForFunction(y => Math.abs(findUI('bannerSpine').getComponent(sp.Skeleton).findBone('coral').y - y) > 4, rig[2]);
    await shot('drawer');
    const drawer = await page.evaluate(() => {
        const handle = findUI('closeActivities'), view = findUI('activityList'), card = findUI('nightButtons');
        const action = findUI('nightButtonsAction');
        const p = card.convertToNodeSpaceAR(action.convertToWorldSpaceAR(cc.v2()));
        return {
            handleInFront: handle.zIndex > view.zIndex,
            clipped: [view, findUI('picture', card)].every(n => n.getComponent(cc.Mask).type === cc.Mask.Type.IMAGE_STENCIL),
            text: action.getChildByName('label').getComponent(cc.Label).string,
            inside: Math.abs(p.x) + action.width / 2 < card.width / 2 && Math.abs(p.y) + action.height / 2 < card.height / 2,
        };
    });
    assert.deepEqual(drawer, { handleInFront: true, clipped: true, text: '整理心情', inside: true });
    const session = await page.context().newCDPSession(page);
    // 拉手向收起方向移动，点击范围保持不动。取消触摸后抽屉仍可再次收起。
    const handle = await position('closeActivities');
    assert.ok(handle.x > 0 && handle.x < width / 2 && handle.y > 0 && handle.y < height);
    assert.equal(await page.evaluate(() => findUI('pullTab', findUI('closeActivities')).x), 0);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [handle] });
    await page.waitForFunction(() => findUI('pullTab')?.x >= 5, null, { timeout: 3000 });
    assert.deepEqual(await position('closeActivities'), handle);
    await shot('drawer-pressed');
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await page.waitForFunction(() => findUI('pullTab')?.x === 0, null, { timeout: 3000 });
    await shot('drawer-restored');
    await tap('closeActivities');
    await page.waitForFunction(() => !findUI('activities') && !!entry(), null, { timeout: 3000 });
    await tap('activityConsole');
    await wait('nightButtonsAction');
    await page.waitForTimeout(560);
    assert.equal(await page.evaluate(() => findUI('pullTab').x), 0);
    console.log(width, height, '抽屉按压、取消复位、收起和重新打开通过');
    // 按住入口时键面下沉，取消后复位。整张横幅不跟着缩放或误入游戏。
    const point = await position('nightButtonsAction');
    const raised = await page.evaluate(() => findUI('nightButtonsAction').y);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.waitForFunction(y => findUI('nightButtonsAction').y <= y - 7, raised, { timeout: 3000 });
    assert.equal(await page.evaluate(() => findUI('nightButtons').scale), 1);
    await shot('pressed');
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await page.waitForFunction(y => findUI('nightButtonsAction')?.y === y, raised, { timeout: 3000 });
    assert.equal(await page.evaluate(() => !!night()), false);
    // 记录整盘角度，排除抽屉加载时间。用引擎的帧间隔检查 1 秒减速与回旋曲线。
    await page.evaluate(() => {
        const frames = window.spin = [];
        const sample = () => {
            const n = night();
            if (!n?.disc) return;
            frames.push([n.disc.angle, cc.director.getDeltaTime(), n.rack.angle, n.footer.angle, n.paperArea.scale]);
            if (!n.busy) cc.director.off(cc.Director.EVENT_AFTER_UPDATE, sample);
        };
        cc.director.on(cc.Director.EVENT_AFTER_UPDATE, sample);
    });
    await tap(width === 320 ? 'nightButtons' : 'nightButtonsAction');
    await wait('nightDisc');
    await tap('pin-0', 'plate-0');
    await page.waitForFunction(() => !!night() && !night().busy);
    const spin = await page.evaluate(() => window.spin);
    assert.equal(spin[0][0], 360);
    assert.equal(spin[spin.length - 1][0], 0);
    let elapsed = 0;
    const fixedScale = spin[0][4];
    for (const [angle, dt, rack, footer, scale] of spin.slice(1)) {
        elapsed += dt;
        assert.equal(rack, 0);
        assert.equal(footer, 0);
        assert.equal(scale, fixedScale);
        const t = Math.min(1, elapsed);
        const expected = t < .76 ? 370 * (1 - t / .76) ** 2 - 10 :
            -5 * (1 + Math.cos(Math.PI * (t - .76) / .24));
        assert.ok(Math.abs(angle - expected) < .1, JSON.stringify({ angle, expected, elapsed }));
    }
    const peak = Math.min(...spin.map(([angle]) => angle));
    assert.ok(peak >= -10.01 && peak < -7, '收尾需要回旋 ' + JSON.stringify(spin.map(([a,dt]) => [a,dt])));
    assert.ok(elapsed >= .999 && elapsed <= 1.001 + spin[spin.length - 1][1]);
    console.log('entry', { elapsed, peak, fixedScale });
    await page.waitForTimeout(300);
    const guidePin = () => page.evaluate(() => findUI('nightGuide')?.parent.name || null);
    await wait('nightGuide');
    assert.equal(await guidePin(), 'pin-0');
    const checkSign = async level => assert.ok(await page.evaluate(level => {
        const sign = findUI('shopSign'), title = findUI('心情收纳铺', sign);
        const frame = title.getComponent(cc.Sprite).spriteFrame;
        const counter = night().counter;
        return frame.textureLoaded() && Math.abs(title.width / title.height - frame.getRect().width / frame.getRect().height) < .05
            && counter.width === cc.winSize.width && counter.height === cc.winSize.height
            && sign.getComponentInChildren(cc.Label).string === '第 ' + level + ' 关';
    }, level));
    await checkSign(1);
    assert.equal(await page.evaluate(() => !!night().preview), false);
    const tips = await page.evaluate(() => {
        const game = night();
        const root = new cc.Node('testTips');
        game.footer.addChild(root);
        // 用独立提示条推进 45 秒的动画，不改变真实关卡、取块时间或游戏倍速。
        const sample = new game.tips.constructor(root, true);
        const paper = root.getChildByName('tipPaper');
        const rows = [];
        for (let i = 0; i < 9; i++) {
            const alphas = [];
            for (const dt of [.16, .84, 3.84, .16]) {
                sample.update(dt);
                if (paper.opacity !== 255 || paper.y !== 101) throw Error('提示底板发生变化');
                alphas.push(sample.text.node.opacity);
                if (dt === .84) {
                    if (sample.text.enableWrapText || !sample.text.string) throw Error('提示未单行显示');
                    rows.push([sample.text.string, sample.icon.active ? sample.current.icon : '']);
                }
            }
            if (!(alphas[0] > 0 && alphas[0] < 255 && alphas[1] === 255 &&
                alphas[2] > 0 && alphas[2] < 255 && alphas[3] === 0)) throw Error('淡入淡出异常 ' + alphas);
        }
        if (sample.text.string === rows[8][0]) throw Error('跨轮提示连续重复');
        sample.setStatus('轻点一张纸片，把它融化');
        sample.update(6);
        const override = [sample.text.string, sample.text.node.opacity, sample.icon.active];
        root.active = false;
        root.destroy();
        return { rows, override };
    });
    assert.equal(tips.rows[0][0], '同色心情块，三个装一篮');
    assert.equal(new Set(tips.rows.map(([text]) => text)).size, 9);
    assert.deepEqual(tips.rows.map(([, icon]) => icon).filter(Boolean).sort(), ['clear', 'hole', 'melt']);
    assert.ok(tips.rows.some(([text]) => text.includes('足迹')) && tips.rows.every(([text]) => !text.includes('通关')));
    assert.deepEqual(tips.override, ['轻点一张纸片，把它融化', 255, false]);
    assert.deepEqual(await page.evaluate(() => {
        const n = night();
        return [n.puzzle.total, new Set(n.puzzle.pins.flat()).size, ...n.plates.map(p => p.name)];
    }), [9, 3, '许愿星', '软枕', '四叶草']);
    await page.waitForFunction(() => findUI('nightGuide').children[0].scale < .93);
    await page.waitForFunction(() => findUI('nightGuide').children[0].scale > .98);
    await shot('game');
    // 等截图后的渲染恢复再测按压，避免截图读回占用动画的首个短帧。
    await page.waitForTimeout(400);

    // 第一关左上心情块只被星形盖住一角。只允许方钉缩放，不能移动板子或改变收集状态。
    await page.evaluate(() => {
        const game = night(), pin = game.buttons[1][2];
        const scales = window.scales = [pin.scale];
        const read = () => {
            scales.push(pin.scale);
            if (findUI('toast')) cc.director.off(cc.Director.EVENT_AFTER_UPDATE, read);
        };
        cc.director.on(cc.Director.EVENT_AFTER_UPDATE, read);
    });
    await tap('pin-2', 'plate-1');
    await wait('toast');
    await page.waitForFunction(() => findUI('toast')?.y === 0);
    // 截图读回可能长于提示的停留时间，先在提示可见时取位置。
    const result = await page.evaluate(() => {
        const n = night();
        return {
            min: Math.min(...scales), max: Math.max(...scales), origin: scales[0], scale: n.buttons[1][2].scale,
            blocked: n.physics.coveringPin(1, 2), left: n.puzzle.left(1).length,
            count: n.puzzle.count, sheet: n.sheets[1].scale, center: findUI('toast').x,
        };
    });
    assert.ok(result.min < result.origin && result.max > result.origin, JSON.stringify(result));
    assert.equal(result.scale, result.origin);
    assert.deepEqual([result.blocked, result.left, result.count, result.sheet, result.center], [0, 3, 0, 1, 0]);
    await shot('toast');
    await page.waitForFunction(() => !findUI('toast'));

    assert.equal(await guidePin(), 'pin-0');
    // 拖动只改朝向，指尖跟着目标，手腕保持竖直。
    const drag = async direction => {
        const arc = await page.evaluate(direction => Array.from({ length: 10 }, (_, i) => {
            const rad = (direction === 1 ? 140 + 10 * i : 230 - 10 * i) * Math.PI / 180;
            const p = night().field.convertToWorldSpaceAR(cc.v2(300 * Math.cos(rad), 300 * Math.sin(rad)));
            return { x: p.x / cc.winSize.width * innerWidth, y: innerHeight * (1 - p.y / cc.winSize.height) };
        }), direction);
        for (const [i, point] of arc.entries()) {
            await session.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [point] });
        }
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    for (const direction of [1, -1]) {
        await drag(direction);
        const angle = await page.evaluate(() => night().disc.angle);
        assert.ok(Math.abs(angle - (direction === 1 ? 90 : 0)) < .5, String(angle));
        assert.equal(await page.evaluate(() => night().puzzle.pins.flat().filter(c => c >= 0).length), 9);
        await page.waitForFunction(() => Math.abs(findUI('nightGuide').angle + night().disc.angle) < .01);
    }
    const pick = async (i, j) => {
        await page.waitForFunction(([i, j]) => {
            const n = night();
            return !n.busy && !n.pending && !n.reveals.length && n.physics.coveringPin(i, j) === -1;
        }, [i, j], { timeout: 5000 });
        await tap('pin-' + j, 'plate-' + i);
        await page.waitForFunction(([i, j]) => night().puzzle.pins[i][j] < 0 && !night().pending, [i, j]);
    };
    await page.evaluate(() => {
        window.expressions = new Set();
        window.trackFace = () => night().flights.forEach(f => window.expressions.add(f.expression));
        cc.director.on(cc.Director.EVENT_AFTER_UPDATE, window.trackFace);
    });
    await pick(0, 0);
    assert.equal(await guidePin(), null);
    await wait('nightGuide');
    assert.equal(await guidePin(), 'pin-1');
    assert.deepEqual(await page.evaluate(() => {
        cc.director.off(cc.Director.EVENT_AFTER_UPDATE, window.trackFace);
        return [...window.expressions].filter(Boolean);
    }), [1, 2, 3]);
    await page.waitForTimeout(520);
    await shot('guide-second');
    await pick(0, 1);
    await page.waitForFunction(() => !night().flights.length);
    assert.equal(await guidePin(), null);
    await shot('guide-done');
    // 重开后从第一步开始。跳过引导先取两块黄色时，同样结束提示。
    await tap('nightPause');
    await wait('nightRestart');
    await page.waitForTimeout(350);
    await tap('nightRestart');
    await wait('nightGuide');
    assert.equal(await guidePin(), 'pin-0');
    await pick(2, 0);
    await pick(2, 1);
    await page.waitForFunction(() => !night().flights.length);
    assert.equal(await guidePin(), null);
    await page.waitForTimeout(1350);
    assert.ok(await page.evaluate(() => {
        const n = night();
        return ![n.field, n.disc, n.paperArea].some(node => node.getComponent(cc.Mask))
            && !n.physics.bodies[2].joint.IsLimitEnabled();
    }));
    await shot('pivot');
    // 留一颗心情块作为支点，带着摆动板转完整一圈。检查每一帧的盘面大小与外缘。
    await page.evaluate(() => {
        const n = night(), sheet = n.sheets[2];
        window.boundary = { scales: new Set(), max: 0, frames: 0 };
        const trace = window.measure = () => {
            const m = window.boundary;
            m.frames++;
            m.scales.add(n.paperArea.scale);
            for (const p of n.plates[2].edge) {
                const local = n.field.convertToNodeSpaceAR(sheet.convertToWorldSpaceAR(cc.v2(p.x, p.y)));
                m.max = Math.max(m.max, local.mag() + 5.5 * n.paperArea.scale);
            }
        };
        cc.director.on(cc.Director.EVENT_AFTER_UPDATE, trace);
    });
    for (let turn = 0; turn < 4; turn++) {
        await drag(1);
        await page.waitForTimeout(280);
        if (turn === 1) await shot('turn');
    }
    await session.detach();
    const boundary = await page.evaluate(() => {
        cc.director.off(cc.Director.EVENT_AFTER_UPDATE, window.measure);
        return { ...window.boundary, scales: [...window.boundary.scales], left: night().puzzle.left(2).length };
    });
    console.log('swing', boundary);
    assert.deepEqual(boundary.scales, [fixedScale]);
    assert.equal(boundary.left, 1);
    assert.ok(boundary.frames > 8 && boundary.max > 350, JSON.stringify(boundary));
    // 先取齐没有盒子的第三色，验证暂存、回填和九块结算。
    await pick(2, 2);
    assert.equal(await page.evaluate(() => night().puzzle.holes.filter(c => c >= 0).length), 3);
    for (const plate of [0, 1]) for (let j = 0; j < 3; j++) await pick(plate, j);
    await wait('nightWon');
    assert.equal(await page.evaluate(() => night().tips.text.string), '收纳完成');
    assert.equal(await page.evaluate(() => findUI('nightMenu').getChildByName('label').getComponent(cc.Label).string), '收纳完成');
    assert.deepEqual(await page.evaluate(() => [night().version, night().puzzle.count, night().beans]), [9, 9, 2]);
    await page.waitForTimeout(410);
    assert.ok(await page.evaluate(() => {
        const chip = findUI('settlementMoodReward'), left = findUI('nightExit'), right = findUI('nightContinue');
        return left.y === right.y && left.x < right.x && !!findUI('moodBean_1', chip)
            && chip.getComponentInChildren(cc.Label).string === '×' + night().beans
            && [left, right].every(btn => btn.children.map(c => c.name).join() === 'paperFace,label');
    }));
    await shot('tutorial-won');
    await tap('nightContinue');
    await page.waitForFunction(() => night().puzzle.level === 2 && !night().busy);
    await checkSign(2);
    assert.equal(await guidePin(), null);
    // 第二关一次铺完，按板序实点，验证不用道具即可完成六篮并进入第三关。
    assert.deepEqual(await page.evaluate(() => {
        const n = night();
        return [n.puzzle.total, new Set(n.plates.map(p => p.depth)).size, n.plates.length, !!n.preview];
    }), [18, 3, 7, false]);
    await shot('intro2');
    const pins = await page.evaluate(() => night().puzzle.pins.map(row => row.length));
    for (const [plate, count] of pins.entries()) {
        for (let pin = 0; pin < count; pin++) await pick(plate, pin);
    }
    await wait('nightWon');
    await page.waitForTimeout(410);
    assert.deepEqual(await page.evaluate(() => [night().version, night().puzzle.count, night().beans,
        findUI('settlementMoodReward').getComponentInChildren(cc.Label).string]), [18, 18, 2, '×2']);
    await shot('intro2-won');
    console.log(width, height, '上手两关各到账 2 颗，9 和 18 次取块通关');
    await tap('nightContinue');
    await page.waitForFunction(() => night().puzzle.level === 3 && !night().busy);
    await checkSign(3);
    // 第五层有两张灰板，没有心情块、刚体或点击目标。在同一位置渐显后才可交互。
    const outlines = await page.evaluate(() => {
        const n = night();
        if (n.plates.length !== 8 || n.physics.bodies.length !== 8 || n.puzzle.pins.length !== 8) return [];
        return n.preview.children.filter(c => c.name === 'outline-4' && !c.children.length)
            .map(c => [c.x, c.y, c.angle]);
    });
    assert.equal(outlines.length, 2);
    await shot('preview');
    await page.evaluate(() => {
        const n = night(), frames = window.revealFrames = [];
        const trace = () => {
            if (!n.sheets[8]) return;
            const pin = n.buttons[8][0];
            frames.push([n.fades[8], pin.active ? pin.getComponent(cc.Graphics).fillColor.a : 0, pin.scale]);
            if (n.fades[8] === 1) cc.director.off(cc.Director.EVENT_AFTER_UPDATE, trace);
        };
        cc.director.on(cc.Director.EVENT_AFTER_UPDATE, trace);
    });
    for (let plate = 0; plate < 2; plate++) for (let j = 0; j < 3; j++) {
        await pick(plate, j);
        await page.waitForFunction(() => !night().pending && !night().busy && !night().flights.length);
    }
    await page.waitForFunction(() => night().sheets.length > 8 && !night().reveals.length && !night().flights.length);
    assert.equal(await page.evaluate(() => night().paperArea.scale), fixedScale);
    const promoted = await page.evaluate(() => {
        const n = night();
        return {
            poses: n.sheets.slice(8).map(c => [c.x, c.y, c.angle]),
            preview: n.preview.children.map(c => c.name),
            layers: Array.from(new Set(n.plates.filter((p, i) => n.puzzle.left(i).length).map(p => p.depth))),
            frames: window.revealFrames,
        };
    });
    assert.deepEqual(promoted.layers, [1, 2, 3, 4]);
    assert.deepEqual(promoted.poses, outlines);
    assert.deepEqual(promoted.preview, ['outline-5', 'outline-5', 'outline-5']);
    assert.ok(promoted.frames.some(([t, alpha]) => t > 0 && t < 1 && alpha > 0 && alpha < 255));
    assert.equal(promoted.frames.at(-1)[1], 255);
    assert.ok(promoted.frames.every(([, a], i, frames) => !i || a >= frames[i - 1][1]));
    console.log('preview promoted', promoted.frames.length, 'frames');
    await page.waitForTimeout(600);
    await shot('refill');
    await tap('nightPause');
    await wait('nightPaused');
    const pausedAt = await page.evaluate(() => night().tips.elapsed);
    await page.waitForTimeout(360);
    assert.equal(await page.evaluate(() => night().tips.elapsed), pausedAt);
    await shot('pause');
    await tap('nightContinue');
    await page.waitForFunction(() => !night().paused);
    await tap('nightPause');
    await page.waitForTimeout(380);
    await tap('nightExit');
    await wait('closeActivities');
    await page.waitForTimeout(330);
    await tap('closeActivities');
    await page.waitForFunction(() => !findUI('activities') && entry().getCurrent(0).loop);
    assert.deepEqual(errors, []);
    console.log(width, height, result);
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
