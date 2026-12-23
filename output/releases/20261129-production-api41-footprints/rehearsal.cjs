const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { promisify } = require('node:util');
const initSqlJs = require('/app/node_modules/sql.js');
const { start } = require('/app/src/index');
const { STAMINA_MAX } = require('/app/src/economyConfig');
console.info = (...messages) => console.error(...messages);

async function main() {
  const before = process.argv[2];
  const scratch = process.env.DB_PATH;
  assert.equal(scratch, '/scratch/rehearsed.sqlite');
  const SQL = await initSqlJs();
  const db = new SQL.Database(fs.readFileSync(before));
  const id = 'prod_copy_fixture_' + randomUUID();
  const token = randomUUID();
  const compatibilityId = 'prod_copy_compat_' + randomUUID();
  const compatibilityToken = randomUUID();
  const now = Date.now();
  const fixture = 'INSERT INTO players (player_id, device_id, token, wechat_openid, mood_bean_balance, total_mood_beans, stamina_current, stamina_updated_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
  db.run(fixture, [id, id, token, id, 110, 110, STAMINA_MAX, now, now, now]);
  db.run(fixture, [compatibilityId, compatibilityId, compatibilityToken, compatibilityId, 0, 0, STAMINA_MAX, now, now, now]);
  fs.writeFileSync(scratch, db.export());
  db.close();

  const app = await start(scratch);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/v1/cocos-zyx`;
  async function request(route, body) {
    const response = await fetch(base + route, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
    const value = await response.json();
    assert.equal(response.status, 200, route + ' ' + (value.errorCode || value.message || ''));
    return value.data;
  }

  try {
    const route = '/footprints/cities/chongqing';
    let city = await request(route);
    const paid = [];
    const initial = { elementId: city.available[0], expectedBeanCost: city.prices[city.available[0]] };
    const receipts = await Promise.all([request(route + '/unlocks', initial), request(route + '/unlocks', initial)]);
    assert.deepEqual(receipts.map(receipt => receipt.duplicate).sort(), [false, true]);
    assert.ok(receipts.every(receipt => receipt.profile.moodBeanBalance === 110 - initial.expectedBeanCost));
    paid.push(initial.expectedBeanCost);
    city = receipts[0];
    while (city.available.length) {
      assert.ok(city.available.length <= 3);
      const elementId = city.available[0];
      const expectedBeanCost = city.prices[elementId];
      city = await request(route + '/unlocks', { elementId, expectedBeanCost });
      assert.equal(city.duplicate, false);
      paid.push(expectedBeanCost);
    }
    assert.equal(paid.reduce((total, cost) => total + cost, 0), 110);
    assert.equal(city.profile.moodBeanBalance, 0);
    assert.equal(city.unlocked.length, 48);
    assert.deepEqual((await request(route)).unlocked, city.unlocked);

    const { stdout } = await promisify(execFile)(process.execPath, ['/scripts/rehearsal-compatibility.cjs',
      '/app/src/boardEngine.js', '/app/review-config/difficulty-v33.json', '/app/review-config/difficulty-v32.json'],
    { env: { ...process.env, REHEARSAL_API: base, REHEARSAL_PLAYER: compatibilityId, REHEARSAL_TOKEN: compatibilityToken }, timeout: 180000 });
    const result = JSON.parse(stdout);
    delete result.isolatedZeroScoreProbe;
    console.log(JSON.stringify({ ...result, paidUnlocks: paid.length, paidBeans: 110, duplicateChargedOnce: true }));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error.stderr || error.stack); process.exitCode = 1; });
