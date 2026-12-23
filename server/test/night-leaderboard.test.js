'use strict';
process.env.NODE_ENV = 'development';
process.env.ENABLE_GM_ROUTES = '1';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const initSqlJs = require('sql.js');
const { migrateSchema } = require('../src/schema');
const { start } = require('../src/index');

test('收纳铺排行榜只公开正式通关成绩和展示信息', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-board-'));
  const file = path.join(dir, 'test.sqlite');
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  migrateSchema(db);
  const win = (i, level, at, roundId = 'round-' + i + '-' + level) =>
    db.run('INSERT INTO night_wins(player_id,level,round_id,beans,ads,won_at) VALUES(?,?,?,6,2,?)',
      ['account-' + i, level, roundId, at]);
  // 预存老账号。主玩法等级、资料更新时间与收纳铺名次无关。
  for (let i = 0; i <= 54; i++) {
    db.run(`INSERT INTO players
      (player_id, device_id, token, wechat_openid, nickname, avatar_url, level, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`, ['account-' + i, 'device-' + i, 'token-' + i,
      'openid-' + i, '店员' + i, 'https://example.org/' + i + '.png', i + 1, 1000 - i]);
    if (i >= 4 && i <= 52) win(i, 90 - i, i);
  }
  for (const [i, stars] of [[0, 1], [2, 3], [49, 4], [52, 2], [53, 5]]) {
    for (let j = 0; j < stars; j++) {
      db.run('INSERT INTO footprint_unlocks VALUES(?,?,?,0,?)',
        ['account-' + i, 'city-' + j % 2, 'item-' + j, j + 1]);
    }
  }
  win(0, 200, 900);
  win(1, 1, 1);
  win(1, 100, 150);
  win(3, 100, 100);
  win(2, 100, 100);
  win(52, 800, 2, 'p-legacy-practice');
  win(54, 999, 1);
  for (const [i, status] of [[1, 'pending'], [2, 'cleared'], [54, 'confirmed']]) {
    db.run('INSERT INTO risk_reviews(player_id,status,updated_at) VALUES(?,?,1)', ['account-' + i, status]);
  }
  fs.writeFileSync(file, Buffer.from(db.export()));
  db.close();

  const server = (await start(file)).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/v1/cocos-zyx/';
  async function request(index, route = 'night/leaderboard', body, status = 200) {
    const response = await fetch(base + route, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: 'Bearer token-' + index, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json();
    assert.equal(response.status, status, payload.message);
    return payload.data || payload.errorCode;
  }
  await t.test('读取历史最高关，同关先达成优先，同毫秒使用稳定排序', async () => {
    const { list, self } = await request(2);
    assert.equal(list.length, 50);
    assert.deepEqual(list.slice(0, 4).map(x => [x.rank, x.nickname, x.level]),
      [[1, '店员0', 200], [2, '店员2', 100], [3, '店员3', 100], [4, '店员1', 100]]);
    assert.deepEqual(self, { rank: 2, level: 100, nickname: '店员2', avatarUrl: 'https://example.org/2.png',
      footprintStars: 3, isSelf: true });
    assert.deepEqual(list.filter(row => row.isSelf), [self]);
    assert.equal(list[49].nickname, '店员49');
    assert.equal(list.some(row => row.nickname === '店员54'), false);
  });
  await t.test('前三名和普通列表的头像星数与通用榜一致，未点亮足迹时为零', async () => {
    const { list } = await request(2);
    const { entries } = await request(2, 'leaderboards?type=stars');
    const stars = new Map(entries.map(row => [row.avatarUrl, row.footprintStars]));
    assert.equal(list[0].footprintStars, 1);
    assert.equal(list[49].footprintStars, 4);
    for (const row of list) assert.equal(row.footprintStars, stars.get(row.avatarUrl) ?? 0);
  });
  await t.test('只允许本人查看榜外真实名次，响应不泄漏内部标识', async () => {
    assert.equal(await request('unknown', 'night/leaderboard', null, 401), 'UNAUTHORIZED');
    const result = await request(52, 'night/leaderboard?playerId=account-0&limit=500');
    assert.deepEqual(Object.keys(result).sort(), ['list', 'self']);
    assert.equal(result.self.rank, 53);
    assert.equal(result.self.level, 38);
    assert.equal(result.self.footprintStars, 2);
    assert.equal(result.list.length, 50);
    assert.ok(result.list.every(row => !row.isSelf));
    for (const row of [...result.list, result.self]) {
      assert.deepEqual(Object.keys(row).sort(), ['avatarUrl', 'footprintStars', 'isSelf', 'level', 'nickname', 'rank']);
    }
    assert.doesNotMatch(JSON.stringify(result), /account-|token-|device-|openid-|round-/);
  });
  await t.test('未通关或只进入测试局不入榜，当前名次为零', async () => {
    await request(53, 'debug/night/start', { level: 901 });
    const { list, self } = await request(53);
    assert.deepEqual(self, { rank: 0, level: 0, nickname: '店员53', avatarUrl: 'https://example.org/53.png',
      footprintStars: 5, isSelf: true });
    assert.equal(list.length, 50);
    assert.ok(list.every(row => !row.isSelf));
  });
  await t.test('清理历史胜场后名次即时重算，原第 51 名补入榜单', async () => {
    await request(0, 'debug/reset', {});
    const { list, self } = await request(0);
    assert.equal(self.rank, 0);
    assert.equal(self.level, 0);
    assert.equal(self.footprintStars, 0);
    assert.equal(list[0].nickname, '店员2');
    assert.equal(list[49].nickname, '店员50');
    assert.equal((await request(52)).self.rank, 52);
  });
});
