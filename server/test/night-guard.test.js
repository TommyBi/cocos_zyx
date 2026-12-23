'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createNightGuard } = require('../src/nightGuard');

test('在读取请求体前按连接来源限流，转发头不改变身份，等待后自动恢复', () => {
  let clock = 2000, allowed = 0;
  const guard = createNightGuard({ now: () => clock, fail: (res, msg, status) => { res.status = status; } });
  const run = (source, forwarded) => {
    const req = { socket: { remoteAddress: source }, headers: { 'x-forwarded-for': forwarded }, path: '/v1/cocos-zyx/night/step' };
    const res = { locals: {}, setHeader: (name, value) => { res[name] = value; } };
    guard.beforeBody(req, res, () => allowed++);
    return res;
  };
  for (let i = 0; i < 240; i++) run('source', String(i));
  const denied = run('source', 'new');
  assert.equal(allowed, 240);
  assert.equal(denied.status, 429);
  assert.ok(+denied['Retry-After'] > 0);
  run('other', 'new');
  clock += 2000;
  run('source', 'new');
  assert.equal(allowed, 242);
});

test('收纳铺只承认服务端操作与通关，不因网络重试重复扣次或计分', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-guard-'));
  const file = path.join(dir, 'guard.sqlite');
  const SQL = await require('sql.js')();
  const db = new SQL.Database();
  require('../src/schema').migrateSchema(db);
  db.run("INSERT INTO players(player_id,device_id,token,created_at,updated_at) VALUES ('reviewed','reviewed','reviewed',1,1)");
  db.run("INSERT INTO risk_reviews(player_id,status,updated_at) VALUES ('reviewed','confirmed',1)");
  fs.writeFileSync(file, Buffer.from(db.export()));
  db.close();
  const server = (await require('../src/index').start(file)).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const real = Date.now;
  let clock = real();
  Date.now = () => clock;
  t.after(async () => {
    Date.now = real;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function request(token, route, body, expected = 200) {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/v1/cocos-zyx/' + route, {
      method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await res.json();
    assert.equal(res.status, expected, route + ' ' + payload.message);
    if (expected === 429) assert.ok(+res.headers.get('Retry-After') > 0);
    return payload.data || payload.errorCode;
  }
  const login = deviceId => request('', 'players/bootstrap', { deviceId });
  const pick = (roundId, v) => ({ roundId, version: v, action: { type: 'pick', plate: Math.floor(v / 3), pin: v % 3 } });

  await t.test('拒绝超长请求、非法动作、跨账号和旧局凭证', async () => {
    const a = await login('night-invalid-a'), b = await login('night-invalid-b');
    assert.equal(await request(a.token, 'night/start', { note: 'x'.repeat(4200) }, 413), 'BODY_TOO_LARGE');
    const { roundId } = await request(a.token, 'night/start', {});
    await request(b.token, 'night/start', {});
    clock += 1200;
    assert.equal(await request(b.token, 'night/step', pick(roundId, 0), 409), 'NIGHT_STALE');
    const bad = pick(roundId, 0);
    bad.action.beans = 100;
    assert.equal(await request(a.token, 'night/step', bad, 409), 'NIGHT_BAD_ACTION');
    for (const action of [undefined, null, [], 'pick', {}]) {
      assert.equal(await request(a.token, 'night/step', { roundId, version: 0, action }, 409), 'NIGHT_BAD_ACTION');
    }
    const proof = await request(a.token, 'night/video', { roundId, version: 0, reward: 'hole' });
    await request(a.token, 'night/start', {});
    clock += 6000;
    assert.equal(await request(a.token, 'games/reward-intents/complete',
      { intentId: proof.intentId, sessionToken: roundId }, 409), 'NIGHT_STALE');
  });

  await t.test('完播可重试，过期只换发未核销的活动凭证，新旧凭证和步骤不能串用', async () => {
    const { token } = await login('night-expiry');
    const { roundId } = await request(token, 'night/start', {});
    const body = { roundId, version: 0, reward: 'hole' };
    const prepare = () => request(token, 'night/video', body);
    const complete = (proof, status) => request(token, 'games/reward-intents/complete',
      { intentId: proof.intentId, sessionToken: roundId }, status);
    const step = (proof, status) => request(token, 'night/step',
      { roundId, version: 0, action: { type: 'reward', reward: 'hole', intentId: proof.intentId } }, status);
    const old = await prepare();
    clock = old.minClaimAt + 1;
    assert.ok((await complete(old)).completed);
    assert.ok((await complete(old)).duplicate);
    clock = old.expiresAt;
    assert.deepEqual(await prepare(), { ...old, completed: true });
    clock++;
    assert.equal(await step(old, 409), 'REWARD_PROOF_INVALID');
    const next = await prepare();
    assert.notEqual(next.intentId, old.intentId);
    assert.equal(next.completed, false);
    assert.deepEqual(await prepare(), next);
    assert.equal(await complete(old, 400), 'REWARD_PROOF_INVALID');
    assert.equal(await step(next, 409), 'REWARD_PROOF_INVALID');
    clock = next.expiresAt;
    assert.ok((await complete(next)).completed);
    const reply = await step(next);
    assert.equal(reply.version, 1);
    clock++;
    assert.deepEqual(await step(next), reply);
    assert.equal(await request(token, 'night/video', body, 409), 'NIGHT_STALE');
    assert.equal(await request(token, 'night/step', { roundId, version: 1,
      action: { type: 'reward', reward: 'hole', intentId: next.intentId } }, 409), 'REWARD_PROOF_INVALID');
  });

  await t.test('长时间停留不能积攒无限连点额度，短时恢复后可以原步继续', async () => {
    const { token, profile } = await login('night-speed');
    const { roundId } = await request(token, 'night/start', {});
    clock += 60000;
    for (let i = 0; i < 5; i++) await request(token, 'night/step', pick(roundId, i));
    const last = await request(token, 'night/step', pick(roundId, 4));
    assert.equal(last.version, 5);
    assert.equal(await request(token, 'night/step', pick(roundId, 5), 409), 'NIGHT_TOO_FAST');
    assert.equal((await request(token, 'night/leaderboard')).self.level, 0);
    for (let i = 5; i < 9; i++) {
      clock += 600;
      const reply = await request(token, 'night/step', pick(roundId, i));
      if (i === 8) {
        assert.equal(reply.profile.moodBeanBalance, profile.moodBeanBalance + reply.beans);
        assert.deepEqual(await request(token, 'night/step', pick(roundId, i)), reply);
      }
    }
    assert.equal((await request(token, 'night/leaderboard')).self.level, 1);
    assert.equal((await request(token, 'night/start', {})).level, 2);
  });

  await t.test('高频异常暂缓，普通玩家、榜单查询和已有余额不受影响，确认违规后限制参赛', async () => {
    const { token, profile } = await login('night-hold');
    const { roundId } = await request(token, 'night/start', {});
    clock += 2000;
    for (let i = 0; i < 9; i++) {
      const bad = pick(roundId, 0);
      bad.action.pin = 42;
      assert.equal(await request(token, 'night/step', bad, 409), 'PROGRESS_INVALID');
    }
    assert.equal(await request(token, 'night/start', {}, 429), 'NIGHT_LIMITED');
    assert.equal((await request(token, 'night/leaderboard')).self.level, 0);
    const other = await login('night-separate');
    assert.equal((await request(other.token, 'night/start', {})).level, 1);
    assert.equal(await request('reviewed', 'night/start', {}, 403), 'NIGHT_RESTRICTED');
    clock += 61000;
    const resumed = await request(token, 'night/start', {});
    assert.equal(resumed.profile.moodBeanBalance, profile.moodBeanBalance);
    const saved = new SQL.Database(fs.readFileSync(file));
    assert.equal(saved.exec("SELECT count(*) FROM risk_events WHERE code='NIGHT_COOLDOWN'")[0].values[0][0], 1);
    saved.close();
  });

  await t.test('榜单、开局和视频按账号分别限流，不允许无限重复申请', async () => {
    const { token } = await login('night-burst');
    for (let i = 0; i < 6; i++) await request(token, 'night/leaderboard');
    await request(token, 'night/leaderboard', undefined, 429);
    let roundId;
    for (let i = 0; i < 8; i++) ({ roundId } = await request(token, 'night/start', {}));
    await request(token, 'night/start', {}, 429);
    const body = { roundId, version: 0, reward: 'hole' };
    const proof = await request(token, 'night/video', body);
    for (let i = 1; i < 8; i++) assert.deepEqual(await request(token, 'night/video', body), proof);
    await request(token, 'night/video', body, 429);
    clock += 6000;
    assert.equal((await request(token, 'night/start', {})).level, 1);
  });
});
