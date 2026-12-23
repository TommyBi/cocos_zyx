process.env.NODE_ENV = 'development';
process.env.ENABLE_GM_ROUTES = '1';
process.env.PREVIEW_FOOTPRINTS_TRIAL = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { start } = require('../src/index');

test('城市 GM 重置仅清理当前玩家指定城市，按实际支付退款且重复操作不会多退', async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'zyx-city-reset-'));
  const app = await start(path.join(tmp, 'trial.sqlite'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await fs.rm(tmp, { recursive: true, force: true });
  });
  const api = 'http://127.0.0.1:' + server.address().port + '/v1/cocos-zyx';
  async function request(route, token, body, status = 200) {
    const response = await fetch(api + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await response.json();
    assert.equal(response.status, status, JSON.stringify(payload));
    return status === 200 ? payload.data : payload;
  }
  const bootstrap = name => request('/players/bootstrap', null, { deviceId: name });
  const [a, b] = await Promise.all([bootstrap('city-reset-fixture-a'), bootstrap('city-reset-fixture-b')]);
  const city = '/footprints/cities/';
  const reset = '/debug/footprints/cities/';
  const supply = { moodBeanBalance: 500, totalMoodBeans: 800, level: 3, hammerCount: 2 };
  async function purchase(token, cityId) {
    const state = await request(city + cityId, token);
    const offer = state.available[0];
    await request(city + cityId + '/unlocks', token, { elementId: offer, expectedBeanCost: state.prices[offer] });
    return offer;
  }
  for (const { token } of [a, b]) {
    await request('/debug/profile', token, supply);
    await request(city + 'chengdu/pass', token, { expectedBeanCost: 50 });
    await purchase(token, 'chengdu');
    await request(city + 'chengdu/visits', token, {});
  }
  const second = await purchase(a.token, 'chengdu');
  const duplicate = await request(city + 'chongqing/pass', a.token, { expectedBeanCost: 50 });
  assert.equal(duplicate.duplicate, true);
  const chongqing = await purchase(a.token, 'chongqing');
  await request(reset + 'chengdu/reset', null, {}, 401);
  await request(reset + 'unknown/reset', a.token, {}, 404);

  const before = await request(city + 'chengdu', a.token);
  assert.ok(before.unlocked.includes(second));
  const otherBefore = await request(city + 'chengdu', b.token);
  const replies = await Promise.all([
    request(reset + 'chengdu/reset', a.token, { playerId: b.profile.playerId }),
    request(reset + 'chengdu/reset', a.token, {}),
  ]);
  const expectedRefund = 500 - 1 - before.profile.moodBeanBalance;
  assert.equal(expectedRefund, 57);
  assert.deepEqual(replies.map(reply => reply.refundedBeans).sort((l, r) => l - r), [0, expectedRefund]);
  for (const reply of replies) {
    assert.equal(reply.activeCityId, 'chongqing');
    assert.equal(reply.profile.moodBeanBalance, 499);
    assert.equal(reply.profile.assetRevision, before.profile.assetRevision + 1);
    assert.equal(reply.profile.totalMoodBeans, 800);
    assert.equal(reply.profile.level, 3);
    assert.equal(reply.profile.inventory.hammer, 2);
  }
  const after = await request(city + 'chengdu', a.token);
  assert.equal(after.owned, false);
  assert.equal(after.entryCost, 50);
  assert.deepEqual(after.unlocked, []);
  assert.deepEqual((await request(city + 'chongqing', a.token)).unlocked, [chongqing]);
  const otherAfter = await request(city + 'chengdu', b.token);
  assert.deepEqual(otherAfter.unlocked, otherBefore.unlocked);
  assert.equal(otherAfter.owned, true);
  assert.equal(otherAfter.profile.moodBeanBalance, otherBefore.profile.moodBeanBalance);

  await request(city + 'chengdu/unlocks', a.token, { elementId: second }, 409);
  await request(city + 'chengdu/pass', a.token, { expectedBeanCost: 50 });
  await purchase(a.token, 'chengdu');
  const starter = await request(reset + 'chongqing/reset', a.token, {});
  assert.equal(starter.refundedBeans, 1);
  const replay = await request(city + 'chongqing', a.token);
  assert.equal(replay.owned, true);
  assert.deepEqual(replay.unlocked, []);
  assert.ok(replay.available.includes(chongqing));
  assert.equal((await request(city + 'chengdu', a.token)).unlocked.length, 1);
});
