'use strict';
process.env.NODE_ENV = 'development';
process.env.ENABLE_GM_ROUTES = '1';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const initSqlJs = require('sql.js');
const { default: BoardEngine, BOARD_RULES_VERSION } = require('../src/boardEngine');
const { prepareCities, readContentSource } = require('../src/footprints-cities');
const { digest, encode } = require('../src/footprints-release');
const { migrateSchema } = require('../src/schema');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-tasks-'));
const dbPath = path.join(dir, 'test.sqlite');
process.env.FOOTPRINTS_CONTENT_DIR = dir;
const { start } = require('../src/index');
const realNow = Date.now;
const dayMs = 86400000;
const baseTime = Date.parse('2026-12-15T04:00:00Z');
let clock, server, base, token;
const day = () => new Date(clock + 8 * 3600000).toISOString().slice(0, 10);

test.before(async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  migrateSchema(db);
  // 有旧通关、票和永久星的历史账号，距全解锁仅差重庆的一件。
  db.run(`INSERT INTO players(player_id, device_id, token, mood_bean_balance, created_at, updated_at)
    VALUES ('return', 'return-device', 'return-token', 100, 1, 1)`);
  for (const city of prepareCities().published.values()) {
    if (city.id !== 'chongqing') db.run("INSERT INTO footprint_city_passes VALUES ('return', ?, 50, 1)", [city.id]);
    for (const offer of city.unlocks) {
      if (city.id !== 'chongqing' || offer.id !== 'restaurant-sign') {
        db.run("INSERT INTO footprint_unlocks VALUES ('return', ?, ?, 1, 1)", [city.id, offer.id]);
      }
    }
  }
  for (let n = 1; n <= 5; n++) db.run("INSERT INTO night_wins VALUES ('return', ?, ?, 5, 0, 1)", [n, 'won' + n]);
  db.run('DROP TABLE task_claims; DROP TABLE task_clears; DROP TABLE task_bombs; PRAGMA user_version=18');
  db.run(`INSERT INTO players(player_id, device_id, token, mood_bean_balance, created_at, updated_at)
    VALUES ('city', 'city-device', 'city-token', 150, 1, 1)`);
  fs.writeFileSync(dbPath, db.export());
  db.close();
  Date.now = () => clock;
  clock = baseTime;
  server = (await start(dbPath)).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port + '/v1/cocos-zyx';
});

test.after(async () => {
  Date.now = realNow;
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(dir, { recursive: true, force: true });
});

async function api(route, body, status = 200, expanded = false) {
  const r = await fetch(base + '/' + route, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }),
      ...(expanded && { 'X-Daily-Tasks': '2' }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await r.json();
  assert.equal(r.status, status, route + ' ' + JSON.stringify(result).slice(0, 180));
  return result.data || result.errorCode;
}
function silent(reply) {
  assert.equal(Object.hasOwn(reply, 'beginnerCompleted'), false);
  return reply;
}
const get = async () => silent(await api('tasks'));
const expandedBoard = () => api('tasks', undefined, 200, true);
const expandedClaim = (id, status = 200, date = day()) => api('tasks/claim', { id, day: date }, status, true);
async function completed(reply, id) {
  const current = (await get()).beginner;
  assert.equal(current.id, id);
  assert.equal(current.claimed, false);
  assert.equal(current.progress, current.target);
  assert.deepEqual(reply.beginnerCompleted, current);
}
const claim = (id, status = 200, date = day()) => api('tasks/claim', { id, day: date }, status);
const daily = (tasks, kind) => tasks.daily.find(item => item.kind === kind);
async function login(deviceId) {
  clock = baseTime;
  token = (await api('players/bootstrap', { deviceId, securityProtocol: 1 })).token;
}

// 只向本测试的临时数据库写入历史记录。重新加载当前连接，HTTP 监听和外部服务不变。
async function seedProgress(write) {
  const player = (await get()).profile.playerId;
  const SQL = await initSqlJs();
  const db = new SQL.Database(fs.readFileSync(dbPath));
  try {
    write(db, player);
    fs.writeFileSync(dbPath, db.export());
  } finally { db.close(); }
  await start(dbPath);
}

function loadCities(content) {
  const bytes = encode(content);
  const name = digest(bytes) + '.json';
  fs.writeFileSync(path.join(dir, name), bytes);
  fs.symlinkSync(name, path.join(dir, 'pending'));
  fs.renameSync(path.join(dir, 'pending'), path.join(dir, 'active'));
}

test('登录隔离、禁止自报进度或金额、未完成和跳过新手顺序均不发豆', async () => {
  token = null;
  assert.equal(await api('tasks', undefined, 401), 'UNAUTHORIZED');
  await login('tasks_invalid_user');
  const { beginner, daily, profile } = await get();
  assert.equal(beginner.id, 'beginner-clear-1');
  assert.equal(beginner.progress, 0);
  assert.equal(daily.length, 4);
  assert.deepEqual(daily.map(item => item.description), ['累计消除500行', '累计引爆100枚炸弹', '点亮5个场景元素', '通关心情收纳铺5关']);
  assert.ok(daily.every(item => !item.claimed && item.reward === 2 && item.progress === 0));
  for (const id of [beginner.id, 'daily-checkin', 'unknown']) assert.equal(await claim(id, 409), 'TASK_NOT_READY');
  for (const id of ['checkin', 'daily-checkin']) {
    assert.equal(await api('tasks/claim', { id, day: day(), progress: 5, reward: 100 }, 400), 'REQUEST_INVALID');
  }
  assert.equal((await get()).profile.moodBeanBalance, profile.moodBeanBalance);
  const signed = await claim('checkin');
  assert.equal(signed.awardedBeans, 1);
  assert.equal(await claim('beginner-checkin-1', 409), 'TASK_NOT_READY');
  await login('tasks_other_user');
  assert.equal((await get()).checkin.total, 0);
});

test('北京时间零点换日，断签保留、循环第七天10颗、第八天回到1，签到只发一次且不再计入每日任务', async () => {
  await login('tasks_checkin_user');
  clock = Date.parse('2026-12-15T15:59:59.999Z');
  const old = await get();
  assert.equal(old.day, '2026-12-15');
  assert.equal(old.resetAt, '2026-12-15T16:00:00.000Z');
  const rewards = [1, 2, 3, 4, 5, 6, 10, 1];
  assert.deepEqual(old.checkin.rewards, rewards.slice(0, 7));
  let balance = 0;
  for (let i = 0; i < rewards.length; i++) {
    const board = await get();
    assert.equal(board.day, day());
    assert.equal(board.checkin.signed, false);
    assert.equal(board.checkin.day, i % 7 + 1);
    assert.equal(daily(board, 'checkin'), undefined);
    const pair = await Promise.all([claim('checkin'), claim('checkin')]);
    assert.equal(pair[0].awardedBeans + pair[1].awardedBeans, rewards[i]);
    assert.equal(pair[1].checkin.total, i + 1);
    assert.equal(pair[1].checkin.day, board.checkin.day);
    assert.equal(pair[1].checkin.signed, true);
    assert.ok(pair[1].daily.every(item => !item.claimed && item.progress === 0));
    balance += rewards[i];
    assert.equal(await claim('daily-checkin', 409), 'TASK_NOT_READY');
    const duplicate = await claim('checkin');
    assert.equal(duplicate.awardedBeans, 0);
    assert.equal(duplicate.profile.moodBeanBalance, balance);
    assert.equal(duplicate.profile.totalMoodBeans, balance);
    assert.equal(duplicate.profile.assetRevision, old.profile.assetRevision + i + 1);
    clock += i === 0 ? 1 : i === 2 ? dayMs * 3 : dayMs;
    assert.equal(await claim('checkin', 409, board.day), 'TASK_DAY_CHANGED');
  }
});

async function tutorial(roundId, moves) {
  const begun = await api('games/start', { roundId, rulesVersion: BOARD_RULES_VERSION,
    collectionRule: 'progress_v2', resumeProtocol: 1, securityProtocol: 1 });
  const b = new BoardEngine();
  b.resetBoard(begun.seed, true, begun.rulesVersion, begun.heartRescueEligible, begun.difficultyProfile);
  const settle = () => {
    for (let i = 0; i < 20; i++) {
      const moved = b.applyGravity();
      if (!b.eliminateFullRows().clearedRows && !moved.length) return;
    }
    throw Error('教学盘未稳定');
  };
  for (let i = 0; i < moves; i++) {
    const m = b.getTutorialMove(i);
    assert.ok(b.movePiece(m.id, m.offset));
    settle();
    b.finishPlayerAction();
    if (i === 2) {
      for (let row = 0; row < 3; row++) { assert.ok(b.appendNextRow()); settle(); }
      b.finishPlayerAction();
    }
  }
  clock += 10000;
  return { roundId, sessionToken: begun.sessionToken, actions: b.roundActions, startedAt: clock - 10000, endedAt: clock,
    score: b.score, collectedMoodBeanCount: b.roundCollectedMoodBeans, clearedRows: b.roundClearedRows };
}

test('主玩法只按安全重放的结算行数累计，存档、伪报、重复上传不增加进度，次日只清每日', async () => {
  await login('tasks_tutorial_user');
  const first = { ...await tutorial('tasks_tutorial_1', 2), clearedRows: 9999 };
  await api('games/checkpoint', { ...first, elapsedMs: 10000 });
  assert.equal((await get()).beginner.progress, 0);
  assert.equal(await api('games/settlements', { ...first, score: first.score + 1 }, 400), 'REPLAY_MISMATCH');
  assert.equal((await get()).beginner.progress, 0);
  await api('games/settlements', first);
  assert.equal((await api('games/settlements', first)).duplicate, true);
  const current = await get();
  assert.equal(current.beginner.progress, 1);
  assert.equal(daily(current, 'clear').progress, 2);
  const next = await claim(current.beginner.id);
  assert.equal(next.beginner.id, 'beginner-element-1');
  assert.equal(next.beginner.cityId, 'chongqing');
  assert.equal((await claim(current.beginner.id)).awardedBeans, 0);
  // 第三步补行可能连消。服务端必须累计棋盘实际消行数，并忽略上报的伪造值。
  const second = await tutorial('tasks_tutorial_2', 3);
  assert.ok(second.clearedRows >= 3);
  await api('games/settlements', { ...second, clearedRows: 9999 });
  assert.equal(daily(await get(), 'clear').progress, 2 + second.clearedRows);
  assert.equal(await claim('daily-clear', 409), 'TASK_NOT_READY');
  clock += dayMs;
  assert.equal(daily(await get(), 'clear').progress, 0);
  assert.equal((await get()).beginner.id, 'beginner-element-1');
  assert.equal((await claim('beginner-clear-1')).awardedBeans, 0);
  await api('debug/reset', {});
  assert.equal((await get()).beginner.progress, 0);
});

async function winNight(practice) {
  const { roundId } = practice ? await api('debug/night/start', { level: 1 }) : await api('night/start', {});
  clock += 1000;
  for (let version = 0; version < 9; version++) {
    clock += 300;
    const body = { roundId, version, action: { type: 'pick', plate: Math.floor(version / 3), pin: version % 3 } };
    const reply = await api('night/step', body);
    if (version < 8) silent(reply);
    else {
      silent(await api('night/step', body));
      return reply;
    }
  }
}

test('新手完成提示只随首次跨过当前目标的真实动作返回，进度查询、重复回执与切到已达标项不触发', async () => {
  await login('tasks_first_completion');
  await api('debug/profile', { moodBeanBalance: 10 });
  const first = await tutorial('task_notice_1', 2);
  await completed(await api('games/settlements', first), 'beginner-clear-1');
  silent(await api('games/settlements', first));
  silent(await api('games/settlements', await tutorial('task_notice_2', 3)));
  silent(await claim('beginner-clear-1'));

  const unlock = elementId => api('footprints/cities/chongqing/unlocks', { elementId, expectedBeanCost: 1 });
  await completed(await unlock('restaurant-sign'), 'beginner-element-1');
  silent(await unlock('restaurant-sign'));
  silent(await unlock('teal-car'));
  assert.equal(await claim('daily-element', 409), 'TASK_NOT_READY');
  silent(await claim('beginner-element-1'));

  const pair = await Promise.all([claim('checkin'), claim('checkin')]);
  const signed = pair.find(reply => reply.awardedBeans);
  silent(pair.find(reply => !reply.awardedBeans));
  await completed(signed, 'beginner-checkin-1');
  assert.deepEqual(signed.beginnerCompleted, signed.beginner);
  silent(await claim('checkin'));
  assert.equal(await claim('daily-checkin', 409), 'TASK_NOT_READY');
  clock += dayMs;
  silent(await claim('checkin'));
  silent(await claim('beginner-checkin-1'));

  silent(await winNight(true));
  await completed(await winNight(false), 'beginner-night-1');
  const next = silent(await claim('beginner-night-1'));
  assert.equal(next.beginner.id, 'beginner-clear-2');
  assert.equal(next.beginner.progress, 2);
  silent(await claim('beginner-clear-2'));
});

test('收纳铺测试局不参与，正式通关计入当天；提前签到与点亮在轮到该新手任务时仍然可领', async () => {
  await login('tasks_night_user');
  await winNight(true);
  assert.equal(daily(await get(), 'night').progress, 0);
  await winNight(false);
  assert.equal(daily(await get(), 'night').progress, 1);
  assert.equal(await claim('daily-night', 409), 'TASK_NOT_READY');
  await claim('checkin');
  await api('footprints/cities/chongqing/unlocks', { elementId: 'restaurant-sign', expectedBeanCost: 1 });
  assert.equal(daily(await get(), 'element').progress, 1);
  assert.equal(await claim('daily-element', 409), 'TASK_NOT_READY');
  await api('games/settlements', await tutorial('night_tutorial_1', 2));
  clock += dayMs;
  let board = await get();
  assert.ok(board.daily.every(item => item.progress === 0 && !item.claimed));
  for (const part of ['clear-1', 'element-1', 'checkin-1', 'night-1', 'clear-2']) {
    assert.equal(board.beginner.id, 'beginner-' + part);
    assert.equal(board.beginner.progress, board.beginner.target);
    board = await claim(board.beginner.id);
    assert.equal(board.awardedBeans, 1);
  }
  assert.equal(board.beginner.progress, 1);
  assert.equal(board.beginner.target, 2);
});

test('新增任务每日轮换两项，按安全结算的最高分、收集量和达分局数统计，兼容旧四项', async () => {
  await login('daily_rotation');
  const pairs = [['rounds', 'score'], ['collect', 'rounds'], ['score', 'collect']];
  const seed = async entries => seedProgress((db, player) => {
    for (const [id, score, count, version = 1, status = 'settled'] of entries) {
      db.run('INSERT INTO game_rounds(player_id,round_id,started_at,status,security_version) VALUES(?,?,?,?,?)',
        [player, id, clock - 10000, status, version]);
      db.run('INSERT INTO round_settlements(player_id,round_id,score,mood_token_count,created_at) VALUES(?,?,?,?,?)',
        [player, id, score, count, clock]);
    }
  });
  for (const [index, pair] of pairs.entries()) {
    const board = await expandedBoard();
    assert.equal(board.daily.length, 6);
    assert.equal(board.daily.reduce((sum, t) => sum + t.reward, 0), 10);
    assert.deepEqual(board.daily.slice(0, 2).map(t => t.kind), pair);
    assert.deepEqual(board.daily.slice(2), (await get()).daily);
    assert.ok(board.daily.every(t => !t.progress && !t.claimed));
    await seed([['legacy-' + index, 9999, 999, 0], ['abandoned-' + index, 9999, 999, 1, 'abandoned'],
      ['one-' + index, 2999, 99], ['two-' + index, 500, 100], ['small-' + index, 499, 100]]);
    const partial = await expandedBoard();
    for (const item of partial.daily.slice(0, 2)) {
      assert.equal(item.progress, item.target - 1);
      assert.equal(await expandedClaim(item.id, 409), 'TASK_NOT_READY');
    }
    await seed([['three-' + index, 3000, 1]]);
    const missing = ['score', 'rounds', 'collect'].find(kind => !pair.includes(kind));
    assert.equal(await expandedClaim('daily-' + missing, 409), 'TASK_NOT_READY');
    for (const kind of pair) {
      const id = 'daily-' + kind;
      assert.equal(await claim(id, 409), 'TASK_NOT_READY');
      const replies = await Promise.all([expandedClaim(id), expandedClaim(id)]);
      assert.deepEqual(replies.map(r => r.awardedBeans).sort(), [0, 1]);
      assert.ok(replies.every(r => r.daily.length === 6 && daily(r, kind).claimed));
    }
    assert.equal((await get()).profile.moodBeanBalance, board.profile.moodBeanBalance + 2);
    clock = Date.parse(board.resetAt);
    assert.equal(await expandedClaim('daily-' + pair[0], 409, board.day), 'TASK_DAY_CHANGED');
  }
});

test('新版任务只累计一次真实重放，保存、伪报和重复结算都不增加收集量与得分', async () => {
  await login('daily_collect_replay');
  clock += 2 * dayMs;
  const data = await tutorial('tasks_collect_real', 3);
  assert.ok(data.collectedMoodBeanCount > 0 && data.score > 0);
  await api('games/checkpoint', { ...data, elapsedMs: 10000 });
  assert.equal(await api('games/settlements', { ...data, score: data.score + 1 }, 400), 'REPLAY_MISMATCH');
  assert.ok((await expandedBoard()).daily.every(t => t.progress === 0));
  await api('games/settlements', data);
  assert.ok((await api('games/settlements', data)).duplicate);
  const board = await expandedBoard();
  assert.equal(daily(board, 'score').progress, data.score);
  assert.equal(daily(board, 'collect').progress, data.collectedMoodBeanCount);
});

test('每日长目标差一步均不能领取，全部达标后四项并发重试合计只得8颗', async () => {
  await login('daily_full_reward');
  await api('debug/profile', { moodBeanBalance: 10 });
  await seedProgress((db, player) => {
    db.run('INSERT INTO task_clears VALUES (?,?,499)', [player, day()]);
    db.run('INSERT INTO task_bombs VALUES (?,?,99)', [player, day()]);
    for (let n = 1; n <= 4; n++) {
      db.run('INSERT INTO night_wins VALUES (?,?,?,5,0,?)', [player, n, 'daily-win-' + n, clock]);
      db.run('INSERT INTO footprint_stars VALUES (?,?,?,?)', [player, 'historic', 'star-' + n, clock]);
    }
    db.run("INSERT INTO night_wins VALUES (?,6,'p-test',5,0,?)", [player, clock]);
  });
  const before = await get();
  assert.deepEqual(before.daily.map(item => item.progress), [499, 99, 4, 4]);
  for (const item of before.daily) assert.equal(await claim(item.id, 409), 'TASK_NOT_READY');

  await seedProgress((db, player) => {
    db.run("INSERT INTO night_wins VALUES (?,5,'daily-win-5',5,0,?)", [player, clock]);
    db.run('UPDATE task_bombs SET detonated_bombs=100 WHERE player_id=? AND day_key=?', [player, day()]);
  });
  await api('games/settlements', await tutorial('daily_five_hundred', 1));
  await api('footprints/cities/chongqing/unlocks', { elementId: 'restaurant-sign', expectedBeanCost: 1 });
  const ready = await get();
  assert.deepEqual(ready.daily.map(item => item.progress), [500, 100, 5, 5]);
  for (const item of ready.daily) {
    const replies = await Promise.all([claim(item.id), claim(item.id)]);
    assert.deepEqual(replies.map(reply => reply.awardedBeans).sort(), [0, 2]);
  }
  const full = await get();
  assert.ok(full.daily.every(item => item.claimed && item.reward === 2 && item.progress === item.target));
  assert.equal(full.profile.moodBeanBalance, ready.profile.moodBeanBalance + 8);
  assert.equal(full.profile.totalMoodBeans, ready.profile.totalMoodBeans + 8);
  assert.equal(full.profile.assetRevision, ready.profile.assetRevision + 4);
  clock += dayMs;
  assert.ok((await get()).daily.every(item => !item.claimed && item.progress === 0 && item.reward === 2));
});

test('旧日任务已领1颗按原目标满进度展示，余下任务按新规则领取，跨天仅显示新规则', async () => {
  await login('daily_old_claims');
  await api('debug/profile', { moodBeanBalance: 3 });
  const claims = ['daily-clear', 'daily-checkin', 'daily-night'];
  await seedProgress((db, player) => {
    for (const id of claims) db.run('INSERT INTO task_claims VALUES (?,?,?,1,?)', [player, day(), id, clock]);
    db.run('INSERT INTO task_clears VALUES (?,?,5)', [player, day()]);
    db.run("INSERT INTO footprint_unlocks VALUES (?,'chongqing','teal-car',1,?)", [player, clock]);
    db.run("INSERT INTO night_wins VALUES (?,1,'old-win',5,0,?)", [player, clock]);
  });
  const old = await get();
  assert.deepEqual(old.daily.map(item => item.target), [5, 1, 5, 1]);
  assert.ok(old.daily.filter(item => claims.includes(item.id)).every(item => item.claimed && item.progress === item.target && item.reward === 1));
  for (const id of claims) assert.equal((await claim(id)).awardedBeans, 0);
  assert.equal((await get()).profile.moodBeanBalance, 3);
  assert.equal((await claim('checkin')).awardedBeans, 1);
  await seedProgress((db, player) => {
    db.run('INSERT INTO task_bombs VALUES (?,?,100)', [player, day()]);
    for (let n = 1; n <= 4; n++) {
      db.run('INSERT INTO footprint_stars VALUES (?,?,?,?)', [player, 'historic', 'star-' + n, clock]);
    }
  });
  assert.equal(await claim('daily-bomb', 409), 'TASK_NOT_READY');
  assert.equal((await claim('daily-element')).awardedBeans, 2);
  assert.equal((await get()).profile.moodBeanBalance, 6);
  clock += dayMs;
  const tomorrow = await get();
  assert.deepEqual(tomorrow.daily.map(item => item.target), [500, 100, 5, 5]);
  assert.ok(tomorrow.daily.every(item => !item.claimed && item.reward === 2 && item.progress === 0));
});

test('全图仅剩两件时第一件不提前达标，点完当天可领，次日750行替代，热更不重复发奖励', async () => {
  await login('daily_last_two');
  await api('debug/profile', { moodBeanBalance: 10 });
  await seedProgress((db, player) => {
    for (const city of prepareCities().published.values()) {
      if (city.id !== 'chongqing') db.run('INSERT INTO footprint_city_passes VALUES (?,?,50,1)', [player, city.id]);
      for (const { id } of city.unlocks) {
        if (city.id === 'chongqing' && ['teal-car', 'restaurant-sign'].includes(id)) continue;
        db.run('INSERT INTO footprint_unlocks VALUES (?,?,?,1,1)', [player, city.id, id]);
      }
    }
  });
  const unlock = elementId => api('footprints/cities/chongqing/unlocks', { elementId, expectedBeanCost: 1 });
  assert.equal(daily(await get(), 'element').target, 2);
  await unlock('teal-car');
  assert.equal(daily(await get(), 'element').target, 2);
  assert.equal(await claim('daily-element', 409), 'TASK_NOT_READY');
  await unlock('restaurant-sign');
  assert.equal(daily(await get(), 'element').target, 2);
  assert.equal((await claim('daily-element')).awardedBeans, 2);
  assert.equal(await claim('daily-clear-more', 409), 'TASK_NOT_READY');
  clock += dayMs;
  await seedProgress((db, player) => db.run('INSERT INTO task_clears VALUES (?,?,749)', [player, day()]));
  const more = await get();
  assert.deepEqual(more.daily.map(item => item.target), [500, 100, 750, 5]);
  assert.equal(more.daily[2].progress, 749);
  assert.equal(await claim('daily-clear-more', 409), 'TASK_NOT_READY');
  await api('games/settlements', await tutorial('daily_seven_fifty', 1));
  assert.equal((await claim('daily-clear-more')).awardedBeans, 2);
  const extra = readContentSource();
  extra.cities.push({ ...extra.cities.find(c => c.id === 'kunming'), name: '新站', id: 'fixture-new' });
  extra.towns[extra.cities.at(-1).region] += ' 新站';
  try {
    loadCities(extra);
    assert.equal((await get()).daily[2].id, 'daily-clear-more');
    assert.equal((await claim('daily-clear-more')).awardedBeans, 0);
    await api('debug/profile', { moodBeanBalance: 100 });
    await api('footprints/cities/fixture-new/pass', { expectedBeanCost: 50 });
    const offers = (await api('footprints/cities/fixture-new')).available;
    for (const elementId of offers.slice(0, 2)) await api('footprints/cities/fixture-new/unlocks', { elementId });
    assert.equal(await claim('daily-element', 409), 'TASK_NOT_READY');
    clock += dayMs;
    assert.equal(daily(await get(), 'element').target, 5);
  } finally {
    loadCities(readContentSource());
  }
});

test('18版旧档补认足迹和正式通关，最后一件当日可领、次日替换，走完27项后隐藏新手卡', async () => {
  clock = baseTime;
  token = 'return-token';
  const legacy = await get();
  assert.equal(legacy.profile.moodBeanBalance, 100);
  assert.equal(legacy.beginner.progress, 0);
  assert.ok(legacy.daily.every(item => item.progress === 0));
  assert.equal(daily(legacy, 'element').target, 1);
  await api('footprints/cities/chongqing/unlocks', { elementId: 'restaurant-sign', expectedBeanCost: 1 });
  assert.equal(daily(await get(), 'element').progress, 1);
  assert.equal((await claim('daily-element')).awardedBeans, 2);
  for (let i = 0; i < 5; i++) {
    clock += dayMs;
    const board = await claim('checkin');
    assert.ok(board.daily.some(item => item.id === 'daily-clear-more' && item.target === 750 && item.reward === 2));
    assert.equal(daily(board, 'element'), undefined);
  }
  await api('games/settlements', await tutorial('old_tutorial_1', 2));
  await api('games/settlements', await tutorial('old_tutorial_2', 3));
  const earned = new Set();
  const specific = [];
  let board = await get();
  for (let i = 0; i < 27; i++) {
    const { id, kind, cityId, target, progress, reward } = board.beginner;
    assert.ok(!earned.has(id));
    earned.add(id);
    if (kind === 'specificCity') specific.push(cityId);
    assert.equal(progress, target);
    assert.ok(reward >= 1 && reward <= 3);
    const balance = board.profile.moodBeanBalance;
    board = await claim(id);
    assert.equal(board.awardedBeans, reward);
    assert.equal(board.profile.moodBeanBalance, balance + reward);
  }
  assert.deepEqual(specific, ['chengdu', 'kunming']);
  assert.equal(board.beginner, null);
  assert.equal((await claim('beginner-city-5')).awardedBeans, 0);
});

test('领取时落盘失败不能返回成功，原请求重试只到账一次，重载数据库仍然已签', async t => {
  await login('tasks_persist_user');
  const original = fs.openSync;
  const stub = t.mock.method(fs, 'openSync', (target, ...args) => {
    if (String(target) === dbPath + '.tmp') throw Error('injected task persist fault');
    return original(target, ...args);
  });
  assert.equal(await claim('checkin', 500), 'TASK_UNAVAILABLE');
  assert.equal(await api('tasks', undefined, 500), 'TASK_UNAVAILABLE');
  stub.mock.restore();
  const board = await claim('checkin');
  assert.equal(board.profile.moodBeanBalance, 1);
  assert.equal(board.awardedBeans, 0);
  await start(dbPath);
  assert.equal((await claim('checkin')).awardedBeans, 0);
  assert.equal((await get()).checkin.total, 1);
});

test('免费重庆不计入解锁，指定城市任务跟随热更新，实际购票后才能领取', async () => {
  clock = baseTime;
  token = 'city-token';
  // 此玩家已领完前20项，服务端重载后从首个城市任务继续。
  await seedProgress((db, player) => {
    for (const kind of ['clear', 'element', 'checkin', 'night']) {
      for (let n = 1; n <= 5; n++) {
        db.run("INSERT INTO task_claims VALUES (?, '', ?, 1, 1)", [player, 'beginner-' + kind + '-' + n]);
      }
    }
  });
  const first = (await get()).beginner;
  assert.equal(first.kind, 'city');
  assert.equal(first.progress, 0);
  assert.equal(await claim(first.id, 409), 'TASK_NOT_READY');
  const buy = id => api('footprints/cities/' + id + '/pass', { expectedBeanCost: 50 });
  await completed(await buy('guangzhou'), first.id);
  silent(await buy('guangzhou'));
  const next = silent(await claim(first.id)).beginner;
  assert.equal(next.cityId, 'chengdu');
  assert.equal(next.progress, 0);
  const reduced = readContentSource();
  reduced.cities.find(c => c.id === 'chengdu').trialOnly = true;
  loadCities(reduced);
  assert.equal((await get()).beginner.id, 'beginner-city-2');
  assert.equal(await claim(next.id, 409), 'TASK_NOT_READY');
  loadCities(readContentSource());
  assert.equal((await get()).beginner.id, next.id);
  silent(await buy('kunming'));
  await completed(await buy('chengdu'), next.id);
  silent(await buy('chengdu'));
  const second = silent(await claim(next.id)).beginner;
  assert.equal(second.id, 'beginner-city-2');
  assert.equal(second.progress, 2);
});

test('真实炸弹随安全重放结算累计，存档、伪报和重复提交不多计，满100枚只领奖一次', async () => {
  const { finishTurn } = require('../../scripts/fixtures/rescue-security-helper.cjs');
  await login('tasks_bomb_replay');
  const bombTask = async () => daily(await get(), 'bomb');
  assert.equal((await bombTask()).target, 100);
  assert.equal((await bombTask()).progress, 0);
  for (const roundId of ['tasks_bomb_1', 'tasks_bomb_2']) {
    const started = await api('games/start', { roundId, rulesVersion: 34, collectionRule: 'progress_v2',
      resumeProtocol: 1, securityProtocol: 1 });
    // 临时库固定普通局种子和首局前的历史进度，后两局均按真实动作重放。
    await seedProgress((db, player) => {
      db.run('UPDATE game_rounds SET seed=42, is_tutorial=0 WHERE player_id=? AND round_id=?', [player, roundId]);
      if (roundId === 'tasks_bomb_1') db.run('INSERT INTO task_bombs VALUES (?, ?, 96)', [player, day()]);
    });
    const b = new BoardEngine();
    b.resetBoard(42, false, started.rulesVersion, started.heartRescueEligible, started.difficultyProfile);
    for (let step = 0; step < 5; step++) {
      const move = b.findEliminationHint();
      assert.ok(b.movePiece(move.id, move.offset));
      finishTurn(b);
    }
    assert.ok(b.detonateBomb(b.pieces.find(piece => piece.bomb).id));
    finishTurn(b);
    assert.equal(b.roundDetonatedBombs, 3, '一次手动引爆，另有两枚自动引爆');
    clock += 30000;
    const body = { roundId, sessionToken: started.sessionToken, actions: b.roundActions,
      startedAt: started.startedAt, endedAt: clock, score: b.score, collectedMoodBeanCount: b.roundCollectedMoodBeans,
      detonatedBombs: 9999 };
    if (roundId === 'tasks_bomb_1') {
      await api('games/checkpoint', { ...body, elapsedMs: 30000 });
      assert.equal(await api('games/settlements', { ...body, score: body.score + 1 }, 400), 'REPLAY_MISMATCH');
      assert.equal((await bombTask()).progress, 96);
    }
    await api('games/settlements', body);
    assert.equal((await api('games/settlements', body)).duplicate, true);
    if (roundId === 'tasks_bomb_1') {
      assert.equal((await bombTask()).progress, 99);
      assert.equal(await claim('daily-bomb', 409), 'TASK_NOT_READY');
    }
  }
  assert.equal((await bombTask()).progress, 100);
  assert.equal((await claim('daily-bomb')).awardedBeans, 2);
  assert.equal((await claim('daily-bomb')).awardedBeans, 0);
  clock += dayMs;
  assert.equal((await bombTask()).progress, 0);
});
