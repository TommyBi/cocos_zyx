'use strict';
process.env.NODE_ENV = 'development';
process.env.ENABLE_GM_ROUTES = '1';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { start } = require('../src/index');

test('收纳铺测试局隔离关号、回执和钱包，仍然要求完整视频凭证', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-practice-'));
  const api = await start(path.join(dir, 'test.sqlite'));
  const server = api.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const real = Date.now;
  let clock = real(), token;
  Date.now = () => clock;
  t.after(async () => {
    Date.now = real;
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function post(route, body = {}, status = 200) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/v1/cocos-zyx/' + route, {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    });
    const result = await response.json();
    assert.equal(response.status, status, route + ' ' + result.message);
    return result.data || result.errorCode;
  }
  const login = await post('players/bootstrap', { deviceId: 'night_practice_test' });
  token = login.token;
  const regular = await post('night/start', { level: 100 });
  assert.equal(regular.level, 1);
  for (const level of [0, Number.MAX_SAFE_INTEGER + 1, '3', 3.5]) {
    assert.equal(await post('debug/night/start', { level }, 409), 'LEVEL_INVALID');
  }
  assert.equal((await post('debug/night/start', { level: 101 })).level, 101);
  const last = await post('debug/night/start', { level: 100 });
  assert.equal(last.level, 100);
  const sample = await post('debug/night/start', { level: 1 });
  assert.equal(await post('night/video', { roundId: last.roundId, version: 0, reward: 'hole' }, 409), 'NIGHT_STALE');
  const roundId = sample.roundId;
  const { intentId } = await post('night/video', { roundId, version: 0, reward: 'hole' });
  const reward = { roundId, version: 0, action: { type: 'reward', reward: 'hole', intentId } };
  clock += 1200;
  assert.equal(await post('night/step', reward, 409), 'REWARD_PROOF_INVALID');
  clock += 6000;
  await post('games/reward-intents/complete', { intentId, sessionToken: roundId });
  assert.equal((await post('night/step', reward)).version, 1);
  assert.equal(await post('night/step', { ...reward, roundId: regular.roundId }, 409), 'REWARD_PROOF_INVALID');
  for (let i = 0; i < 9; i++) {
    const body = { roundId, version: i + 1, action: { type: 'pick', plate: Math.floor(i / 3), pin: i % 3 } };
    const result = await post('night/step', body);
    if (i === 8) {
      assert.equal(result.credited, false);
      assert.equal(result.beans, 2);
      assert.equal(result.profile.moodBeanBalance, login.profile.moodBeanBalance);
      assert.deepEqual(await post('night/step', body), result);
    }
  }
  const previous = await post('night/step', { roundId: regular.roundId, version: 0, action: { type: 'pick', plate: 0, pin: 0 } });
  assert.equal(previous.version, 1);
  assert.equal((await post('night/start')).level, 1);
});
