'use strict';

// 只从本机 Web Mobile 预览加载客户端。所有游戏请求转入临时端口和空库，每档使用全新会话。
// PREVIEW_PORT=7458 QA_OUTPUT=output/tasks node scripts/verify-tasks.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const origin = 'http://127.0.0.1:' + Number(process.env.PREVIEW_PORT || 7458);
const endpoint = origin + '/v1/cocos-zyx/tasks';
const out = path.resolve(process.env.QA_OUTPUT || 'output/tasks');
fs.mkdirSync(out, { recursive: true });

async function withPhone(browser, apiOrigin, width, height, run) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    page.setDefaultTimeout(15000);
    const errors = [], claims = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', request => {
        if (request.url() === endpoint + '/claim') claims.push(request.postDataJSON());
    });
    await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        if (!url.pathname.startsWith('/v1/cocos-zyx/')) return route.continue();
        const response = await route.fetch({ url: apiOrigin + url.pathname + url.search, maxRedirects: 0 });
        if (!response.ok()) errors.push(url.pathname + ' ' + response.status());
        return route.fulfill({ response });
    });
    await page.addInitScript(() => {
        window.findUI = function find(name, node = window.cc?.director?.getScene()) {
            if (!node || !cc.isValid(node, true) || (!(node instanceof cc.Scene) && !node.activeInHierarchy)) return;
            if (node.name === name) return node;
            for (const child of node.children) {
                const found = find(name, child);
                if (found) return found;
            }
        };
        window.nodeText = node => node?.getComponent(cc.Label)?.string || node?.getComponentsInChildren(cc.Label)
            .filter(label => label.node.activeInHierarchy).map(label => label.string).join(' ') || '';
        window.labels = name => nodeText(findUI(name));
        window.rewardBadgeText = tile => {
            const badge = tile?.getChildByName('rewardBadge');
            const bean = tile?.children.find(n => n.getComponent(cc.Sprite));
            if (!badge?.activeInHierarchy || !bean?.activeInHierarchy || badge.x <= 0 || badge.y >= 0
                || !badge.getBoundingBoxToWorld().intersects(bean.getBoundingBoxToWorld())) {
                throw Error('数量角标需叠在开心豆图标右下方 ' + tile?.name);
            }
            if (bean.x !== 0 || bean.y !== 0) throw Error('开心豆需在奖励框内居中 ' + tile.name);
            const rect = bean.getComponent(cc.Sprite).spriteFrame.getRect();
            if (Math.abs(bean.width / bean.height - rect.width / rect.height) > .001) {
                throw Error('开心豆需按素材比例显示 ' + tile.name);
            }
            return nodeText(badge).replace(/\s/g, '');
        };
    });
    const shot = name => page.screenshot({ path: path.join(out, name + '-' + width + '.png') });
    const visible = (name, shown = true) => page.waitForFunction(([n, shown]) =>
        !!findUI(n) === shown, [name, shown]);
    const enabled = (name, value) => page.waitForFunction(([n, v]) =>
        findUI(n)?.getComponent(cc.Button)?.interactable === v, [name, value]);
    const text = name => page.evaluate(n => labels(n), name);
    const position = async name => {
        await visible(name);
        const pos = await page.evaluate(n => {
            const p = findUI(n).convertToWorldSpaceAR(cc.v2());
            return { x: p.x / cc.winSize.width * innerWidth, y: (1 - p.y / cc.winSize.height) * innerHeight };
        }, name);
        assert.ok(pos.x > 0 && pos.x < width && pos.y > 0 && pos.y < height, name + ' 超出屏幕');
        return pos;
    };
    const tap = async name => {
        const { x, y } = await position(name);
        await page.touchscreen.tap(x, y);
    };
    const open = async (entry, panel) => {
        await tap(entry);
        await visible(panel);
        await page.waitForTimeout(390);
    };
    const close = async panel => {
        await tap('taskClose');
        await visible(panel, false);
    };
    const snapshot = async (url, act) => {
        const [response] = await Promise.all([page.waitForResponse(url), act()]);
        const body = await response.json();
        assert.equal(body.code, 0, body.message);
        return body.data;
    };
    const home = async () => {
        const data = await snapshot(endpoint, () => page.goto(origin + '/?localApi=1&home=1'));
        await visible('beginnerEntry');
        await page.evaluate(() => {
            const gm = findUI('gmFloatingBubble');
            if (gm) gm.active = false;
        });
        await page.waitForTimeout(900);
        assert.equal(await text('moodBeanCount'), String(data.profile.moodBeanBalance));
        return data;
    };
    const claim = async (button, id, day, balance, name, reward = 1) => {
        const before = claims.length;
        await enabled(button, true);
        const { x, y } = await position(button);
        const data = await snapshot(endpoint + '/claim', async () => {
            await page.touchscreen.tap(x, y);
            await page.touchscreen.tap(x, y);
        });
        assert.equal(data.awardedBeans, reward);
        assert.equal(data.profile.moodBeanBalance, balance + reward);
        await enabled(button, false);
        await page.waitForFunction(n => findUI('toast')?.opacity === 255 && labels('toast').includes(n + ' 个开心豆'), reward);
        await shot(name + '-reward');
        await visible('toast', false);
        await shot(name + '-claimed');
        await tap(button);
        await page.waitForTimeout(220);
        assert.deepEqual(claims.slice(before), [{ id, day }], '快速连点、已领再点仅可发起一次领奖');
        return data;
    };

    try {
        await run({ page, width, height, home, visible, enabled, claim, claims, shot, text, open, close, tap, position, snapshot });
        assert.deepEqual(errors, []);
    } catch (error) {
        await shot('failure').catch(() => {});
        console.error(width, height, errors);
        throw error;
    } finally {
        await page.close();
    }
}

async function checkDots(page, checkin, daily) {
    assert.deepEqual(await page.evaluate(() => ['checkinEntry', 'dailyEntry'].map(name => {
        const dot = findUI('rewardDot', findUI(name));
        return !!dot && dot.opacity > 0;
    })), [checkin, daily], '签到、每日任务角标应分别对应待签到、待领奖状态');
}

async function checkMotion(page, parent, name, property) {
    const target = [parent, name, property];
    const initial = await page.evaluate(([root, child, key]) => {
        const node = findUI(root);
        return node && findUI(child, node)?.[key];
    }, target);
    assert.ok(Number.isFinite(initial), parent + ' 下找不到 ' + name);
    await page.waitForFunction(([root, child, key, start]) => {
        const node = findUI(root);
        return node && Math.abs(findUI(child, node)?.[key] - start) > 1;
    }, [...target, initial], { timeout: 5000 });
}

async function checkLayout(page, task) {
    const layout = await page.evaluate(() => {
        const box = name => {
            const node = findUI(name), { x, y } = node.convertToWorldSpaceAR(cc.v2());
            return { x, y, w: node.width, h: node.height };
        };
        const note = findUI('taskNote', findUI('beginnerEntry'));
        const notebook = note && findUI('beginnerNotebook', note);
        const title = findUI('beginnerTitle', note), track = findUI('beginnerTrack', note);
        const edge = n => n.convertToWorldSpaceAR(cc.v2(-n.anchorX * n.width, 0)).x;
        return { left: box('taskRail'), right: box('homeFeatureRail'), strip: box('beginnerEntry'),
            width: cc.winSize.width, track: box('beginnerTrack'), fill: box('beginnerFill'),
            notebook: !!notebook, checked: !!notebook && !!findUI('notebookCheck', notebook),
            leftAligned: title.getComponent(cc.Label).horizontalAlign === cc.Label.HorizontalAlign.LEFT
                && Math.abs(edge(title) - edge(track)) < 1,
            progress: nodeText(track.getChildByName('beginnerProgress')).replace(/\s/g, ''),
            reward: rewardBadgeText(findUI('beginnerReward', note)),
            text: labels('beginnerEntry').replace(/\s/g, '') };
    });
    const { left, right, strip, width, track, fill } = layout;
    assert.ok(left.w === right.w && left.h === right.h && Math.abs(left.y - right.y) < 1
        && Math.abs(left.x + right.x - width) < 1, '首页两侧底板需等大且左右对称');
    const rightEdge = width / 2 + Math.min(width, 750) / 2;
    assert.ok(strip.w > strip.h * 2 && Math.abs(strip.x + strip.w / 2 - rightEdge) < 1, '新手任务横条需贴首页画面的右侧');
    assert.ok(track.w > track.h && track.h > 0 && Math.abs(fill.w / track.w - task.progress / task.target) < .05,
        '进度条应按实际进度填充');
    assert.ok(layout.leftAligned, '新手任务标题左对齐且与进度条左端齐平');
    assert.equal(layout.progress, task.progress + '/' + task.target, '新手任务进度条内数字应与服务端一致');
    assert.ok([1, 2, 3].includes(task.reward));
    assert.equal(layout.reward, '×' + task.reward, '新手奖励角标应显示实际豆数');
    assert.ok(layout.notebook, '新手任务横条应显示笔记本图标');
    assert.equal(layout.checked, !task.claimed && task.progress >= task.target, '仅完成待领时才显示笔记本勾选标记');
    assert.doesNotMatch(layout.text, /新手任务|点击领取/);
}

async function checkPress(page, button, position, shot, target = 'taskButtonFace') {
    const cdp = await page.context().newCDPSession(page);
    const { x, y } = await position(button);
    const state = () => page.evaluate(([name, face]) => {
        const n = findUI(name);
        const part = findUI(face, n);
        return { y: part.y, scale: part.scale, hit: [n.x, n.y, n.width, n.height, n.scale] };
    }, [button, target]);
    const rest = await state();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await page.waitForFunction(([name, face, y]) => findUI(face, findUI(name)).y <= y - 6, [button, target, rest.y]);
    const down = await state();
    assert.deepEqual(down.hit, rest.hit);
    assert.ok(rest.y - down.y >= 6 && down.scale < rest.scale, button + ' 应有按压反馈');
    await shot(button + '-held');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await page.waitForFunction(([name, face, y]) => findUI(face, findUI(name)).y === y, [button, target, rest.y]);
    await cdp.detach();
    assert.deepEqual(await state(), rest, button + ' 取消后应回弹');
}

async function checkDaily(page, tasks) {
    const layout = await page.evaluate(tasks => {
        const panel = findUI('dailyPanel');
        const read = node => nodeText(node).replace(/\s/g, '');
        const awardTrack = findUI('dailyRewardTrack', panel);
        const rows = tasks.map(task => {
            const row = findUI(task.id, panel);
            const track = findUI('taskTrack', row);
            const kind = task.id === 'daily-clear-more' ? 'clearMore' : task.kind;
            const button = findUI('dailyAction_' + kind, row);
            return { text: read(row), progress: read(track.getChildByName('taskProgress')),
                fraction: track.getChildByName('taskFill').width / track.width,
                gift: !!findUI('giftIcon', button),
                reward: rewardBadgeText(findUI('taskReward', row)), action: read(button),
                enabled: button.getComponent(cc.Button).interactable };
        });
        return { total: read(awardTrack.getChildByName('dailyRewardProgress')),
            fraction: awardTrack.getChildByName('dailyRewardFill').width / awardTrack.width, rows };
    }, tasks);
    assert.deepEqual(Object.fromEntries(tasks.slice(2).map(t => [t.kind, t.target])), { clear: 500, bomb: 100, element: 5, night: 5 });
    assert.equal(tasks.length, 6);
    assert.notEqual(tasks[0].kind, tasks[1].kind);
    for (const t of tasks.slice(0, 2)) assert.equal(t.target, { score: 3000, collect: 300, rounds: 3 }[t.kind]);
    const claimed = tasks.filter(t => t.claimed).length;
    assert.equal(layout.total, '奖励已领' + claimed + '/6', '每日任务奖励进度按已领取数展示');
    assert.ok(Math.abs(layout.fraction - claimed / 6) < .001, '已完成但未领取时，奖励进度条不能提前增长');
    tasks.forEach((task, i) => {
        const row = layout.rows[i];
        assert.equal(task.id, 'daily-' + task.kind);
        assert.ok(row.text && !row.text.includes('今天'), '每日任务不重复显示“今天” ' + task.id);
        assert.equal(row.progress, task.progress + '/' + task.target);
        assert.ok(Math.abs(row.fraction - task.progress / task.target) < .001);
        assert.equal(row.gift, !task.claimed && task.progress >= task.target);
        assert.equal(task.reward, i < 2 ? 1 : 2);
        assert.equal(row.reward, '×' + task.reward);
        assert.equal(row.action, task.claimed ? '已领取' : task.progress >= task.target ? '领取' : '前往');
        assert.equal(row.enabled, !task.claimed);
    });
}

// 截图命令的往返耗时可能超过半段动画。逐帧测量真实位置，只保留最接近目标的三帧，结束后再编码。
async function watchSwap(page, capture) {
    await page.evaluate(capture => {
        const entry = findUI('beginnerEntry'), origin = entry.x, canvas = cc.game.canvas || document.querySelector('canvas');
        const frames = [], pictures = {};
        let peak = 0;
        const sample = () => {
            const p = (entry.x - origin) / entry.width;
            frames.push({ p, enabled: entry.getComponent(cc.Button).interactable, panel: !!findUI('beginnerPanel') });
            peak = Math.max(peak, p);
            if (!capture || p < .1) return;
            const key = p >= .85 ? 'hidden' : peak >= .85 ? 'return' : 'retract';
            const error = key === 'hidden' ? -p : Math.abs(p - .5);
            if (pictures[key]?.error <= error) return;
            const copy = pictures[key]?.copy || document.createElement('canvas');
            copy.width = canvas.width;
            copy.height = canvas.height;
            copy.getContext('2d').drawImage(canvas, 0, 0);
            pictures[key] = { copy, error, index: frames.length - 1 };
        };
        cc.director.on(cc.Director.EVENT_AFTER_DRAW, sample);
        window.finishSwap = () => {
            cc.director.off(cc.Director.EVENT_AFTER_DRAW, sample);
            return { frames, peak, shots: ['retract', 'hidden', 'return'].map(k => {
                const item = pictures[k];
                return item && { index: item.index, png: item.copy.toDataURL().split(',')[1] };
            }) };
        };
    }, capture);
}

async function verifySwap(page, capture) {
    const { frames, peak, shots } = await page.evaluate(() => finishSwap());
    assert.ok(frames.length && !frames.some(f => f.panel), '达标新手任务应直接领取，全程不弹详情');
    if (!capture) return;
    assert.ok(peak >= .98 && shots.every(Boolean), '新手横条需完全收回并重新伸出，实测位移 ' + frames.map(f => f.p.toFixed(2)));
    assert.ok(shots[0].index < shots[1].index && shots[1].index < shots[2].index);
    assert.ok(frames.every(f => f.p < .1 || !f.enabled), '移动时不能点击新手任务');
    assert.ok(frames.slice(-3).every(f => Math.abs(f.p) < .005 && f.enabled), '横条停靠后位置应稳定且恢复点击');
    shots.forEach(({ png }, i) => fs.writeFileSync(path.join(out, 'swap-' + (i + 1) + '-390.png'), Buffer.from(png, 'base64')));
    console.log('新手任务半收、收完、半出占横条宽度', shots.map(s => frames[s.index].p.toFixed(2)));
}

async function check({ page, width, height, home, visible, enabled, claim, claims, shot, text, open, close, tap, position }) {
    const initial = await home();
    const balance = initial.profile.moodBeanBalance;
    assert.deepEqual(initial.checkin.rewards, [1, 2, 3, 4, 5, 6, 10]);
    assert.equal(initial.checkin.day, 1);
    assert.equal(initial.checkin.signed, false);
    assert.equal(initial.beginner.kind, 'clear');
    assert.equal(initial.beginner.progress, 0);
    assert.ok(initial.daily.every(t => !t.claimed));
    const calendar = await position('checkinEntry'), daily = await position('dailyEntry');
    assert.ok(calendar.x < width / 2 && daily.x < width / 2 && calendar.y < daily.y);
    assert.ok((await position('beginnerEntry')).x > width / 2);
    await checkLayout(page, initial.beginner);
    assert.equal(await page.evaluate(() => !!findUI('beginnerGlow')), false, '未达标的横条不应发光');
    await checkDots(page, true, false);
    await shot('home');
    await open('beginnerEntry', 'beginnerPanel');
    assert.match(await text('beginnerPanel'), /前往/);
    const prize = await page.evaluate(() => {
        const panel = findUI('beginnerPanel'), reward = findUI('beginnerPrize', panel);
        const tile = findUI('taskReward', reward);
        return { x: panel.convertToNodeSpaceAR(tile.convertToWorldSpaceAR(cc.v2())).x,
            text: nodeText(reward).replace(/\s/g, ''), badge: rewardBadgeText(tile) };
    });
    assert.ok(Math.abs(prize.x) < .1, '新手详情奖励框须居中');
    assert.equal(prize.badge, '×' + initial.beginner.reward);
    assert.equal(prize.text, prize.badge, '奖励区只保留数量角标');
    await shot('beginner');
    await checkPress(page, 'beginnerAction', position, shot);
    await close('beginnerPanel');
    await open('dailyEntry', 'dailyPanel');
    await checkDaily(page, initial.daily);
    await shot('daily');
    await checkPress(page, 'dailyAction_clear', position, shot);
    await close('dailyPanel');
    await open('checkinEntry', 'checkinPanel');
    assert.match(await text('checkinPanel'), /10/);
    assert.doesNotMatch(await text('checkinPanel'), /签满|共得|再开一轮/);
    assert.match(await text('checkinPanel'), /漏签保留进度/);
    await shot('checkin');
    await checkPress(page, 'checkinRewards', position, shot, 'checkinDay1');
    await checkPress(page, 'checkinAction', position, shot);
    assert.equal(claims.length, 0);
    const signed = await claim('checkinAction', 'checkin', initial.day, balance, 'checkin');
    assert.ok(signed.checkin.signed && signed.checkin.total === 1);
    assert.deepEqual(signed.daily, initial.daily, '签到不推进每日任务');
    await checkDots(page, false, false);
    await close('checkinPanel');
    assert.equal(await text('moodBeanCount'), String(balance + 1));

    const restored = await home();
    assert.equal(restored.profile.playerId, initial.profile.playerId);
    assert.equal(restored.profile.moodBeanBalance, balance + 1);
    assert.ok(restored.checkin.signed);
    assert.deepEqual(restored.daily, initial.daily);
    await checkDots(page, false, false);
    await open('checkinEntry', 'checkinPanel');
    await enabled('checkinAction', false);
    await enabled('checkinRewards', false);
    await tap('checkinDay7');
    await tap('checkinAction');
    await close('checkinPanel');
    await open('dailyEntry', 'dailyPanel');
    await checkDaily(page, restored.daily);
    await tap('dailyAction_element');
    await visible('footprintsOverlay');
    await visible('dailyPanel', false);
    await visible('footprintsBack');
    await page.waitForTimeout(650);
    await shot('footprints');
    await tap('footprintsBack');
    await visible('footprintsOverlay', false);
    assert.equal(claims.length, 1);
    console.log(width, height, '签到到账 1 豆，不影响每日任务，重启后不可重复领取，每日任务成功进入足迹');

    if (width === 320) {
        await open('dailyEntry', 'dailyPanel');
        await tap('dailyAction_night');
        await visible('nightDisc');
        await visible('dailyPanel', false);
        await page.waitForTimeout(1300);
        await shot('night');
        await open('nightPause', 'nightPaused');
        assert.match(await text('nightExit'), /返回首页/);
        await tap('nightExit');
        await visible('activities', false);
        await visible('dailyEntry');
        await open('activityEntry', 'nightButtonsAction');
        await tap('nightButtonsAction');
        await visible('nightDisc');
        await page.waitForTimeout(1300);
        await open('nightPause', 'nightPaused');
        assert.match(await text('nightExit'), /返回活动/);
        await tap('nightExit');
        await visible('nightButtonsAction');
        await tap('closeActivities');
        await visible('activities', false);
    } else {
        await open('beginnerEntry', 'beginnerPanel');
        await tap('beginnerAction');
        await visible('game');
        await visible('beginnerPanel', false);
        await page.waitForTimeout(650);
        await shot('game');
    }
    assert.equal(claims.length, 1);
    console.log(width, height, width === 320 ? '每日任务进入心情收纳铺通过' : '新手任务进入消除主玩法通过');
}

async function api(page, route, data) {
    const result = await page.evaluate(async ({ route, data }) => {
        const response = await fetch('/v1/cocos-zyx/' + route, {
            method: data ? 'POST' : 'GET',
            headers: { 'Content-Type': 'application/json', authorization: 'Bearer ' + cc.sys.localStorage.getItem('zyx_cloud_token') },
            body: JSON.stringify(data),
        });
        return response.json();
    }, { route, data });
    assert.equal(result.code, 0, result.message);
    return result.data;
}

// 在本次浏览器创建的临时账号上按真实棋盘种子执行前两步教学，提交操作记录给服务端重放。
async function playTutorial(page, advance) {
    const { default: BoardEngine, BOARD_RULES_VERSION } = require('../server/src/boardEngine');
    const roundId = 'round_task_tutorial_01';
    const startedAt = Date.now();
    const game = await api(page, 'games/start', { roundId, rulesVersion: BOARD_RULES_VERSION, collectionRule: 'progress_v2',
        resumeProtocol: 1, securityProtocol: 1 });
    assert.equal(game.isTutorial, true);
    const board = new BoardEngine();
    board.resetBoard(game.seed, game.isTutorial, game.rulesVersion, game.heartRescueEligible, game.difficultyProfile);
    for (let i = 0; i < 2; i++) {
        const move = board.getTutorialMove(i);
        assert.ok(board.movePiece(move.id, move.offset));
        for (let step = 0; ; step++) {
            assert.ok(step < 20, '教学盘未稳定');
            const moved = board.applyGravity();
            if (!board.eliminateFullRows().clearedRows && !moved.length) break;
        }
        board.finishPlayerAction();
    }
    advance(10000);
    await api(page, 'games/settlements', { roundId, startedAt, endedAt: Date.now(), sessionToken: game.sessionToken,
        actions: board.roundActions, score: board.score, collectedMoodBeanCount: board.roundCollectedMoodBeans });
}

// 从点锁前一直观察到回首页后的任务同步完成。用引擎帧时间计时，避免读回截图阻塞影响结果。
async function watchCompletion(page) {
    await page.evaluate(() => {
        const trace = window.completion = { count: 0, time: 0, start: null, end: null, hold: 0 };
        let previous;
        const sample = () => {
            const dt = cc.director.getDeltaTime();
            trace.time += dt;
            const node = findUI('beginnerCompleteToast');
            if (node && node !== previous) {
                trace.count++;
                trace.start = trace.time;
            }
            if (node?.opacity === 255) trace.hold += dt;
            if (previous && !node) trace.end = trace.time;
            previous = node;
        };
        cc.director.on(cc.Director.EVENT_AFTER_DRAW, sample);
        window.stopCompletion = () => {
            cc.director.off(cc.Director.EVENT_AFTER_DRAW, sample);
            return trace;
        };
    });
}

async function checkCompletion(page, task, shot) {
    await page.waitForFunction(() => completion.start !== null, null, { timeout: 1800 });
    await page.waitForFunction(() => completion.hold >= .55);
    const info = await page.evaluate(() => {
        const p = findUI('beginnerCompleteToast').convertToWorldSpaceAR(cc.v2());
        return { inCity: !!findUI('footprintsExploreHud') && !findUI('beginnerEntry'),
            dx: p.x - cc.winSize.width / 2, dy: p.y - cc.winSize.height / 2,
            reward: rewardBadgeText(findUI('completionReward')),
            message: labels('beginnerCompleteToast').replace(/\s/g, '') };
    });
    assert.ok(info.inCity, '点亮后在足迹探索页直接提示完成');
    assert.ok(Math.abs(info.dx) < 3 && Math.abs(info.dy) < 3, '完成提示需居中 ' + JSON.stringify(info));
    assert.equal(info.reward, '×' + task.reward);
    assert.ok(info.message.includes('新手任务完成') && info.message.includes(task.title.replace(/\s/g, '')), info.message);
    await shot('footprints-task-complete');
    await page.waitForFunction(() => completion.end !== null, null, { timeout: 5000 });
    const { start, end, hold } = await page.evaluate(() => completion);
    assert.ok(hold >= 1.9 && end - start >= 2.2 && end - start <= 3, '完成提示时长异常 ' + (end - start));
    console.log('足迹页完成提示中心偏移', info.dx, info.dy, '完全显示', hold.toFixed(2), '秒，总时长', (end - start).toFixed(2), '秒');
}

async function checkProgress({ page, home, visible, enabled, claim, claims, shot, text, open, close, tap, position, snapshot }) {
    const realNow = Date.now;
    const day = 86400000;
    const today = new Date(realNow() + 8 * 3600000).toISOString().slice(0, 10);
    // 只切换本测试进程内 API 读取的时间，固定在北京时间中午，客户端时钟保持原状。
    let clock = Date.parse(today + 'T04:00:00Z') - 6 * day;
    const advance = ms => { clock += ms; };
    Date.now = () => clock;
    try {
        let player, balance = 0;
        for (let n = 1; n <= 7; n++) {
            const board = await home();
            player ||= board.profile.playerId;
            assert.equal(board.profile.playerId, player);
            assert.equal(board.profile.moodBeanBalance, balance);
            assert.equal(board.checkin.day, n);
            assert.equal(board.checkin.signed, false);
            assert.equal(board.checkin.total, n - 1);
            assert.ok(board.daily.every(t => !t.claimed && t.progress === 0));
            await open('checkinEntry', 'checkinPanel');
            await enabled('checkinAction', true);
            await enabled('checkinRewards', true);
            const reward = n === 7 ? 10 : n;
            assert.match(await text('checkinAction'), new RegExp('签到领 ' + reward + ' 个开心豆'));
            if (n === 7) {
                await checkMotion(page, 'checkinGiftBasket', 'checkinJumpBean0', 'y');
                await checkMotion(page, 'checkinGiftBasket', 'checkinJumpBean1', 'y');
                await shot('checkin-day7');
            }
            // 首日点礼篮，之后依次点已签过的卡片，每次只领当天奖励。
            const target = n === 1 ? 'checkinGiftBasket' : 'checkinDay' + (n - 1);
            const signed = n === 7
                ? await claim('checkinAction', 'checkin', board.day, balance, 'checkin-day7', 10)
                : await snapshot(endpoint + '/claim', () => tap(target));
            balance += reward;
            assert.equal(signed.awardedBeans, reward);
            assert.equal(signed.profile.moodBeanBalance, balance);
            assert.equal(signed.checkin.total, n);
            assert.ok(signed.checkin.signed);
            await enabled('checkinAction', false);
            await enabled('checkinRewards', false);
            console.log(board.day, '实点签到第', n, '天，获得', reward, '豆，余额', balance);
            if (n < 7) advance(day);
        }
        await close('checkinPanel');
        assert.equal(balance, 31);
        assert.equal(claims.length, 7);
        await playTutorial(page, advance);
        const first = await home();
        assert.equal(first.profile.playerId, player);
        assert.equal(first.daily.find(t => t.kind === 'clear').progress, 2);
        assert.equal(first.beginner.id, 'beginner-clear-1');
        balance = first.profile.moodBeanBalance;
        fs.writeFileSync(path.join(out, 'swap-0-390.png'), await shot('home-ready'));

        const claimBeginner = async (task, name) => {
            assert.equal(task.progress, task.target);
            await checkLayout(page, task);
            await checkMotion(page, 'beginnerEntry', 'beginnerGlow', 'opacity');
            await enabled('beginnerEntry', true);
            await shot(name + '-ready');
            const capture = task === first.beginner;
            const before = claims.length;
            const { x, y } = await position('beginnerEntry');
            await watchSwap(page, capture);
            const data = await snapshot(endpoint + '/claim', async () => {
                await page.touchscreen.tap(x, y);
                // 第二次切换时，后续签到也已达标。连点不得穿透领取下一项。
                if (!capture) await page.touchscreen.tap(x, y);
            });
            assert.equal(data.awardedBeans, task.reward);
            balance += task.reward;
            assert.equal(data.profile.moodBeanBalance, balance);
            assert.equal(await page.evaluate(() => !!findUI('beginnerPanel')), false);
            await page.waitForFunction(() => findUI('toast')?.opacity === 255);
            await enabled('beginnerEntry', true);
            await shot(name + '-reward');
            await visible('toast', false);
            await verifySwap(page, capture);
            assert.deepEqual(claims.slice(before), [{ id: task.id, day: data.day }]);
            if (capture) await shot('swap-4');
            await checkLayout(page, data.beginner);
            assert.ok((await text('taskNote')).includes(data.beginner.title));
            assert.equal(await text('moodBeanCount'), String(balance));
            console.log(task.id, '实点领取', task.reward, '豆，余额', balance, '下一项', data.beginner.id);
            return data;
        };
        const second = await claimBeginner(first.beginner, 'beginner');
        assert.equal(second.beginner.id, 'beginner-element-1');
        assert.equal(second.beginner.progress, 0);
        await open('beginnerEntry', 'beginnerPanel');
        assert.match(await text('beginnerAction'), /前往/);
        await shot('beginner-element');
        await tap('beginnerAction');
        await visible('footprintsCityAction');
        await page.waitForTimeout(700);
        await tap('footprintsCityAction');
        await visible('footprintLock-restaurant-sign');
        await page.waitForTimeout(900);
        await watchCompletion(page);
        const light = async id => {
            const unlocked = await snapshot(origin + '/v1/cocos-zyx/footprints/cities/chongqing/unlocks',
                () => tap('footprintLock-' + id));
            assert.equal(unlocked.starsAdded, 1);
            assert.ok(unlocked.unlocked.includes(id));
            assert.equal(unlocked.profile.moodBeanBalance, --balance);
            return unlocked;
        };
        const sign = await light('restaurant-sign');
        assert.equal(sign.beginnerCompleted?.id, second.beginner.id);
        await checkCompletion(page, second.beginner, shot);
        await visible('footprintElement-restaurant-sign');
        await shot('footprints-unlocked');
        // 第二次点亮继续累计每日进度，尚未领取的同一新手任务不能再次弹出。
        const updated = await snapshot(endpoint, async () => {
            const car = await light('teal-car');
            assert.equal(car.beginnerCompleted, undefined);
            await visible('footprintElement-teal-car');
            await page.waitForTimeout(700);
            assert.equal(await page.evaluate(() => completion.count), 1);
            await shot('footprints-two-unlocked');
            await tap('footprintsLeaveCity');
            await visible('footprintsBack');
            await page.waitForTimeout(700);
            await tap('footprintsBack');
        });
        assert.equal(updated.beginner.id, second.beginner.id);
        assert.equal(updated.beginner.progress, 1);
        assert.equal(updated.daily.find(t => t.kind === 'element').progress, 2);
        await page.waitForFunction(() => labels('beginnerEntry').replace(/\s/g, '').includes('1/1'));
        await page.waitForTimeout(800);
        assert.equal((await page.evaluate(() => stopCompletion())).count, 1, '返回首页不应重复弹出完成提示');
        const third = await claimBeginner(updated.beginner, 'beginner-element');
        assert.equal(third.beginner.id, 'beginner-checkin-1');
        assert.equal(third.beginner.progress, 1);
        await checkMotion(page, 'beginnerEntry', 'beginnerGlow', 'opacity');
        await shot('beginner-checkin-ready');
        assert.equal(claims.length, 9);
        await checkDots(page, false, false);
        await open('dailyEntry', 'dailyPanel');
        await checkDaily(page, third.daily);
        assert.ok(third.daily.every(t => !t.claimed));
        assert.deepEqual(Object.fromEntries(third.daily.slice(2).map(t => [t.kind, t.progress])), { clear: 2, bomb: 0, element: 2, night: 0 });
        await shot('daily-partial');
        console.log('教学盘结算 2/500 行，实点风景 2/5 处，新手只提示一次，未预置进度，余额', balance);
        await close('dailyPanel');
        advance(day);
        const next = await home();
        assert.equal(next.profile.playerId, player);
        assert.equal(next.profile.moodBeanBalance, balance);
        assert.equal(next.checkin.day, 1);
        assert.equal(next.checkin.total, 7);
        assert.equal(next.checkin.signed, false);
        assert.ok(next.daily.every(t => !t.claimed && t.progress === 0));
        assert.deepEqual(next.beginner, third.beginner);
        await checkDots(page, true, false);
        await open('checkinEntry', 'checkinPanel');
        await enabled('checkinAction', true);
        assert.match(await text('checkinAction'), /签到领 1 个开心豆/);
        await shot('checkin-next-cycle');
        assert.equal(claims.length, 9);
        console.log(next.day, '重新进入第 1 天，每日进度归零，新手签到任务仍可领取，余额', balance);
    } finally {
        Date.now = realNow;
    }
}

// 独立临时库中预置历史进度与普通局种子，最后一局沿用 server/test/tasks.test.js 的真实棋盘操作。
async function finishSeededRound(page, dbPath, initial, advance) {
    const { default: BoardEngine, BOARD_RULES_VERSION } = require('../server/src/boardEngine');
    const { finishTurn } = require('./fixtures/rescue-security-helper.cjs');
    const { prepareCities } = require('../server/src/footprints-cities');
    const initSqlJs = require(require.resolve('sql.js', { paths: [path.join(__dirname, '../server')] }));
    const roundId = 'round_task_bomb_01', player = initial.profile.playerId;
    const game = await api(page, 'games/start', { roundId, rulesVersion: BOARD_RULES_VERSION, collectionRule: 'progress_v2',
        resumeProtocol: 1, securityProtocol: 1 });
    const b = new BoardEngine();
    b.resetBoard(42, false, game.rulesVersion, game.heartRescueEligible, game.difficultyProfile);
    for (let step = 0; step < 5; step++) {
        const move = b.findEliminationHint();
        assert.ok(b.movePiece(move.id, move.offset));
        finishTurn(b);
    }
    assert.ok(b.detonateBomb(b.pieces.find(piece => piece.bomb).id));
    finishTurn(b);
    assert.equal(b.roundDetonatedBombs, 3);
    assert.ok(b.roundClearedRows > 0);
    const rows = 500 - b.roundClearedRows;
    const SQL = await initSqlJs();
    const db = new SQL.Database(fs.readFileSync(dbPath));
    try {
        db.run('UPDATE game_rounds SET seed=42, is_tutorial=0 WHERE player_id=? AND round_id=?', [player, roundId]);
        assert.equal(db.getRowsModified(), 1);
        db.run('INSERT INTO task_clears VALUES (?,?,?)', [player, initial.day, rows]);
        db.run('INSERT INTO task_bombs VALUES (?,?,97)', [player, initial.day]);
        for (const [index, score] of [3000, 500, 500].entries()) {
            const id = 'seed-score-' + index;
            db.run("INSERT INTO game_rounds(player_id,round_id,started_at,status,security_version) VALUES(?,?,?,'settled',1)",
                [player, id, Date.now() - 100000]);
            db.run('INSERT INTO round_settlements(player_id,round_id,score,mood_token_count,created_at) VALUES(?,?,?,100,?)',
                [player, id, score, Date.now()]);
        }
        const offers = prepareCities().published.get('chongqing').unlocks;
        for (const { id } of offers.filter(x => x.id !== 'restaurant-sign').slice(-4)) {
            db.run("INSERT INTO footprint_unlocks VALUES (?,'chongqing',?,1,?)", [player, id, Date.now()]);
        }
        for (let level = 1; level <= 5; level++) {
            db.run('INSERT INTO night_wins VALUES (?,?,?,5,0,?)', [player, level, 'seed-win-' + level, Date.now()]);
        }
        fs.writeFileSync(dbPath, db.export());
    } finally { db.close(); }
    await require('../server/src/index').start(dbPath);
    console.log('独立临时库预置', rows, '行、97 枚炸弹、4 处风景、5 关收纳铺，普通局种子 42');
    const before = await api(page, 'tasks');
    assert.deepEqual(Object.fromEntries(before.daily.map(t => [t.kind, t.progress])), { clear: rows, bomb: 97, element: 4, night: 5 });
    advance(30000);
    const result = await api(page, 'games/settlements', { roundId, startedAt: game.startedAt, endedAt: Date.now(),
        sessionToken: game.sessionToken, actions: b.roundActions, score: b.score, collectedMoodBeanCount: b.roundCollectedMoodBeans });
    assert.ok(result.accepted);
    console.log('临时库真实棋盘回放补足', b.roundClearedRows, '行、3 枚炸弹');
}

async function checkSeeded({ page, home, claim, claims, open, visible, tap, shot, snapshot, text }, dbPath) {
    const realNow = Date.now;
    const today = new Date(realNow() + 8 * 3600000).toISOString().slice(0, 10);
    let clock = Date.parse(today + 'T04:00:00Z');
    Date.now = () => clock;
    try {
        const initial = await home();
        await finishSeededRound(page, dbPath, initial, ms => { clock += ms; });
        let data = await home();
        assert.equal(data.profile.playerId, initial.profile.playerId);
        assert.deepEqual(Object.fromEntries(data.daily.slice(2).map(t => [t.kind, t.progress])), { clear: 500, bomb: 100, element: 4, night: 5 });
        assert.ok(data.daily.slice(0, 2).every(t => t.progress === t.target));
        assert.ok(data.daily.every(t => !t.claimed));
        let balance = data.profile.moodBeanBalance;
        await checkDots(page, true, true);
        await open('dailyEntry', 'dailyPanel');
        await checkDaily(page, data.daily);
        await shot('daily-seeded-ready');
        for (const { kind } of data.daily) {
            if (kind === 'element') {
                await open('dailyAction_element', 'footprintsCityAction');
                await page.waitForTimeout(400);
                await open('footprintsCityAction', 'footprintLock-restaurant-sign');
                await page.waitForTimeout(550);
                const unlocked = await snapshot(origin + '/v1/cocos-zyx/footprints/cities/chongqing/unlocks',
                    () => tap('footprintLock-restaurant-sign'));
                assert.equal(unlocked.starsAdded, 1);
                assert.equal(unlocked.profile.moodBeanBalance, --balance);
                await visible('footprintElement-restaurant-sign');
                await page.waitForTimeout(800);
                await open('footprintsLeaveCity', 'footprintsBack');
                await page.waitForTimeout(400);
                data = await snapshot(endpoint, () => tap('footprintsBack'));
                await visible('footprintsOverlay', false);
                await open('dailyEntry', 'dailyPanel');
                await checkDaily(page, data.daily);
                await shot('daily-seeded-fifth-light');
            }
            const item = data.daily.find(t => t.kind === kind);
            assert.equal(item.progress, item.target);
            data = await claim('dailyAction_' + kind, item.id, data.day, balance, 'daily-seeded-' + kind, item.reward);
            balance += item.reward;
            assert.equal(await text('moodBeanCount'), String(balance));
            assert.ok(data.daily.find(t => t.id === item.id).claimed);
            assert.equal(data.daily.filter(t => t.claimed).length, claims.length);
            await checkDaily(page, data.daily);
            await checkDots(page, true, kind !== 'night');
        }
        const restored = await home();
        assert.equal(restored.profile.playerId, initial.profile.playerId);
        assert.equal(restored.profile.moodBeanBalance, balance);
        assert.ok(restored.daily.every(t => t.claimed));
        await open('dailyEntry', 'dailyPanel');
        await checkDaily(page, restored.daily);
        for (const item of restored.daily) await tap('dailyAction_' + item.kind);
        await page.waitForTimeout(300);
        assert.equal(claims.length, 6);
        clock += 86400000;
        const next = await home();
        assert.notEqual(next.day, initial.day);
        assert.notDeepEqual(next.daily.map(t => t.id), initial.daily.map(t => t.id));
        assert.equal(next.profile.playerId, initial.profile.playerId);
        assert.equal(next.profile.moodBeanBalance, balance);
        assert.ok(next.daily.every(t => !t.claimed && t.progress === 0));
        await checkDots(page, true, false);
        await open('dailyEntry', 'dailyPanel');
        await checkDaily(page, next.daily);
        await shot('daily-seeded-next-day');
        console.log('临时库实点第 5 处风景，六项共领 10 豆，进度 0/6 → 6/6，重启防重，次日归零并轮换，余额', balance);
    } finally {
        Date.now = realNow;
    }
}

(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-task-touch-'));
    let server, browser;
    try {
        Object.assign(process.env, { NODE_ENV: 'development', DB_PATH: path.join(dir, 'test.sqlite'),
            FOOTPRINTS_CONTENT_DIR: dir, FOOTPRINTS_CDN: '0', ENABLE_GM_ROUTES: '0' });
        const app = await require('../server/src/index').start(process.env.DB_PATH);
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
        const apiOrigin = 'http://127.0.0.1:' + server.address().port;
        console.log('临时开发 API', apiOrigin, '页面', origin);
        browser = await chromium.launch({
            executablePath: process.env.CHROME_PATH,
            args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        });
        await withPhone(browser, apiOrigin, 390, 844, checkProgress);
        await withPhone(browser, apiOrigin, 320, 568, check);
        await withPhone(browser, apiOrigin, 390, 844, check);
        await withPhone(browser, apiOrigin, 842, 904, async ({ home, page, shot }) => {
            const data = await home();
            await checkLayout(page, data.beginner);
            await shot('home');
            console.log('宽窗口 842 × 904 横条与首页右侧对齐');
        });
        // 前两项轮换，后两项固定为消行、引爆，均应进入主玩法。
        for (const index of [0, 1, 2, 3]) {
            await withPhone(browser, apiOrigin, 390, 844, async ({ home, open, visible, shot, claims }) => {
                const data = await home();
                const target = data.daily[index].kind;
                await open('dailyEntry', 'dailyPanel');
                await open('dailyAction_' + target, 'game');
                await visible('dailyPanel', false);
                assert.equal(claims.length, 0);
                await shot('daily-' + target + '-game');
                console.log('每日任务前往消除主玩法通过', target);
            });
        }
        const seededPath = path.join(dir, 'seeded.sqlite');
        await require('../server/src/index').start(seededPath);
        await withPhone(browser, apiOrigin, 390, 844, phone => checkSeeded(phone, seededPath));
    } finally {
        if (browser) await browser.close();
        if (server) await new Promise(resolve => server.close(resolve));
        fs.rmSync(dir, { recursive: true, force: true });
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
