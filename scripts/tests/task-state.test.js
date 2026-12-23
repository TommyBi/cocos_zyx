const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

let source;
test.before(() => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-task-state-'));
    try {
        execFileSync('npx', ['--yes', '-p', 'typescript@4.9.5', 'tsc', 'assets/bundles/home/TaskState.ts',
            'creator.d.ts', '--outDir', out, '--module', 'commonjs', '--target', 'es2018', '--skipLibCheck']);
        source = fs.readFileSync(path.join(out, 'bundles/home/TaskState.js'), 'utf8');
    } finally {
        fs.rmSync(out, { recursive: true, force: true });
    }
});

const flush = () => new Promise(setImmediate);
function deferred() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
}

function snapshot(balance = 10, overrides = {}) {
    return {
        day: '2026-12-16', serverTime: '2026-12-16T15:59:55.000Z', resetAt: '2026-12-16T16:00:00.000Z',
        profile: { playerId: 'test', moodBeanBalance: balance }, awardedBeans: 0,
        checkin: { day: 1, signed: false, total: 0 },
        beginner: { id: 'first', target: 1, progress: 1, claimed: false, reward: 3 },
        daily: [{ id: 'daily', target: 500, progress: 499, claimed: false, reward: 2 }],
        ...overrides,
    };
}

function harness() {
    // 设备日期故意远离服务端。只推进当前用例时间，不修改全局 Date 或等待真实零点。
    let now = Date.parse('2033-01-01T10:20:00Z');
    const exports = {};
    vm.runInNewContext(source, { exports, Date: class extends Date { static now() { return now; } } });
    const reads = [], replies = [], claims = [], balances = [], notices = [];
    let gets = 0, renders = 0;
    function next(queue) {
        const item = queue.shift();
        if (item instanceof Error) throw item;
        return item;
    }
    const state = new exports.TaskState({
        async getTasks() { gets++; return next(reads); },
        async claimTask(id, day) { claims.push({ id, day }); return next(replies); },
    }, async () => {}, () => renders++, p => balances.push(p.moodBeanBalance), msg => notices.push(msg));
    return {
        state, reads, replies, claims, balances, notices, get gets() { return gets; }, get renders() { return renders; },
        async advance(ms, tick = true) { now += ms; if (tick) state.tick(); await flush(); },
    };
}

test('先发后到的查询不能覆盖更新的任务和余额', async () => {
    const h = harness(), slow = deferred();
    h.reads.push(slow.promise, snapshot(20, { beginner: null }));
    const old = h.state.refresh();
    await flush();
    await h.state.refresh();
    slow.resolve(snapshot());
    await old;
    assert.equal(h.state.data.beginner, null);
    assert.deepEqual(h.balances, [20]);
    assert.equal(h.renders, 1);
    assert.equal(h.state.loading, false);
});

test('领奖使在途旧查询失效，连点与已领奖再次点击都不会重复提交', async () => {
    const h = harness(), old = deferred(), reply = deferred();
    h.reads.push(snapshot(), old.promise);
    h.replies.push(reply.promise);
    await h.state.refresh();
    const query = h.state.refresh();
    await flush();
    const claiming = h.state.claim('first');
    assert.equal(h.state.claiming, true);
    await h.state.claim('first');
    assert.deepEqual(h.balances, [10]);
    reply.resolve(snapshot(13, { beginner: null, awardedBeans: 3 }));
    await claiming;
    old.resolve(snapshot());
    await query;
    await h.state.claim('first');
    assert.deepEqual(h.claims, [{ id: 'first', day: '2026-12-16' }]);
    assert.deepEqual(h.balances, [10, 13]);
    assert.deepEqual(h.notices, ['获得 3 个开心豆']);
    assert.equal(h.state.data.beginner, null);
    assert.equal(h.state.claiming || h.state.loading, false);
});

test('未完成或未知任务不可领取，已签与已领不可重领，服务端无新增时不报获奖', async () => {
    const h = harness();
    await h.state.claim('checkin');
    h.reads.push(snapshot(), snapshot(11, { checkin: { signed: true }, daily: [{ id: 'daily', progress: 500, target: 500, reward: 2 }] }));
    await h.state.refresh();
    await h.state.claim('daily');
    await h.state.claim('unknown');
    await h.state.refresh();
    await h.state.claim('checkin');
    h.replies.push(snapshot(13, { daily: [{ id: 'daily', target: 500, progress: 500, reward: 2, claimed: true }] }));
    await h.state.claim('daily');
    await h.state.claim('daily');
    assert.deepEqual(h.claims, [{ id: 'daily', day: '2026-12-16' }]);
    assert.deepEqual(h.notices, ['奖励已领取']);
    assert.deepEqual(h.balances, [10, 11, 13]);
});

test('签到回包超时后仅查询一次核对，合并期间的刷新，不补发也不再次签到', async () => {
    const h = harness();
    const confirmed = snapshot(11, { checkin: { day: 1, signed: true, total: 1 } });
    h.reads.push(snapshot(), confirmed);
    h.replies.push(new Error('timeout'));
    await h.state.refresh();
    await Promise.all([h.state.claim('checkin'), h.state.refresh(), h.state.refresh()]);
    await h.state.claim('checkin');
    assert.deepEqual(h.claims, [{ id: 'checkin', day: '2026-12-16' }]);
    assert.deepEqual(h.balances, [10, 11]);
    assert.equal(h.gets, 2);
    assert.equal(h.state.data, confirmed);
    assert.equal(h.notices.length, 1);
    assert.match(h.notices[0], /核对/);
});

test('按服务器剩余秒数跨日，临近零点断网不延后刷新，过期快照失效后自动重试', async () => {
    const h = harness();
    const tomorrow = snapshot(11, { day: '2026-12-17', serverTime: '2026-12-16T16:00:30Z', resetAt: '2026-12-17T16:00:00Z' });
    h.reads.push(snapshot(), new Error('offline'), new Error('offline'), tomorrow);
    await h.state.refresh();
    await h.advance(4999);
    assert.equal(h.gets, 1);
    await h.state.refresh();
    assert.equal(h.state.error, true);
    await h.advance(1);
    assert.equal(h.gets, 3);
    assert.equal(h.state.data, null);
    await h.state.claim('checkin');
    await h.advance(29999);
    assert.equal(h.gets, 3);
    await h.advance(1);
    assert.equal(h.state.data, tomorrow);
    assert.equal(h.state.error || h.state.loading, false);
    assert.deepEqual(h.claims, []);
    assert.deepEqual(h.balances, [10, 11]);
});

test('服务器优先判定日期已变，读取新一天失败时不可用昨日面板再领', async () => {
    const h = harness();
    h.reads.push(snapshot(), new Error('offline'));
    h.replies.push(Object.assign(new Error('new day'), { businessCode: 'TASK_DAY_CHANGED' }));
    await h.state.refresh();
    await h.state.claim('checkin');
    assert.equal(h.state.data, null);
    await h.state.claim('checkin');
    assert.equal(h.gets, 2);
    assert.deepEqual(h.claims, [{ id: 'checkin', day: '2026-12-16' }]);
    assert.deepEqual(h.balances, [10]);
    assert.match(h.notices[0], /新的一天/);
});

test('隔日回前台先点旧签到按钮时仅刷新，新一天需要重新点按才会发奖', async () => {
    const h = harness();
    const tomorrow = snapshot(10, { day: '2026-12-17', serverTime: '2026-12-17T09:00:00Z', resetAt: '2026-12-17T16:00:00Z' });
    h.reads.push(snapshot(), tomorrow);
    h.replies.push({ ...tomorrow, checkin: { signed: true }, profile: { moodBeanBalance: 11 }, awardedBeans: 1 });
    await h.state.refresh();
    await h.advance(17 * 3600000 + 5000, false);
    await h.state.claim('checkin');
    assert.equal(h.state.data, tomorrow);
    assert.deepEqual(h.claims, []);
    await h.state.claim('checkin');
    assert.deepEqual(h.claims, [{ id: 'checkin', day: '2026-12-17' }]);
    assert.deepEqual(h.balances, [10, 10, 11]);
});

test('首次加载离线，手动刷新立即恢复并取消原重试计划', async () => {
    const h = harness();
    const online = snapshot(10, { serverTime: '2026-12-16T08:00:00Z' });
    h.reads.push(new Error('offline'), online);
    await h.state.refresh();
    assert.equal(h.state.error, true);
    assert.equal(h.state.data, null);
    assert.deepEqual(h.balances, []);
    await h.advance(1000);
    await h.state.refresh();
    await h.advance(30000);
    assert.equal(h.gets, 2);
    assert.equal(h.state.error || h.state.loading, false);
    assert.equal(h.state.data, online);
});

test('离开首页时未完成的查询或领奖返回后不回写余额、弹提示或重绘', async () => {
    for (const action of ['refresh', 'claim']) {
        const h = harness(), late = deferred();
        h.reads.push(snapshot());
        await h.state.refresh();
        (action === 'claim' ? h.replies : h.reads).push(late.promise);
        const pending = action === 'claim' ? h.state.claim('first') : h.state.refresh();
        await flush();
        const count = h.renders;
        h.state.dispose();
        late.resolve(snapshot(13, { awardedBeans: 3, beginner: null }));
        await pending;
        await h.state.refresh();
        await h.state.claim('first');
        assert.equal(h.renders, count);
        assert.deepEqual(h.balances, [10]);
        assert.deepEqual(h.notices, []);
        assert.equal(h.gets + h.claims.length, 2);
    }
});
