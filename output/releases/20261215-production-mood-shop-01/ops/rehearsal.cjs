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
  db.run(fixture, [id, id, token, id, 570, 570, STAMINA_MAX, now, now, now]);
  db.run(fixture, [compatibilityId, compatibilityId, compatibilityToken, compatibilityId, 0, 0, STAMINA_MAX, now, now, now]);
  const nightId = 'prod_copy_night_' + randomUUID();
  const nightToken = randomUUID();
  db.run(fixture, [nightId, nightId, nightToken, nightId, 0, 0, STAMINA_MAX, now, now, now]);
  db.run('UPDATE players SET security_version = 1 WHERE player_id = ?', [nightId]);
  fs.writeFileSync(scratch, db.export());
  db.close();

  const app = await start(scratch);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/v1/cocos-zyx`;
  async function request(route, body, video = false) {
    const response = await fetch(base + route, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...(video ? {'X-Footprints-Video':'1'} : {}) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
    const value = await response.json();
    assert.equal(response.status, 200, route + ' ' + (value.errorCode || value.message || ''));
    return value.data;
  }

  try {
    const run = promisify(execFile);
    const nightResult = await run(process.execPath, ['/scripts/night-smoke.cjs'], {
      env: { ...process.env, REHEARSAL_API: base, REHEARSAL_TOKEN: nightToken }, timeout: 60000,
    });
    const night = JSON.parse(nightResult.stdout);
    assert.ok(night.passed);
    const cities = [];
    for (const [id, admission, decorationBudget, count, startBalance] of [
      ['chengdu', 50, 130, 43, 570],
      ['chongqing', 0, 110, 48, 390],
      ['kunming', 50, 130, 32, 280],
    ]) {
      const route = '/footprints/cities/' + id;
      let city = await request(route);
      assert.equal(city.scene.unlocks.length, count);
      assert.equal(city.scene.artRoot, 'https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/' + id);
      assert.deepEqual(city.unlocked, []);
      if (admission) {
        assert.equal(city.entryCost, admission);
        const pass = { expectedBeanCost: admission };
        const receipts = await Promise.all([request(route + '/pass', pass), request(route + '/pass', pass)]);
        assert.deepEqual(receipts.map(receipt => receipt.duplicate).sort(), [false, true]);
        assert.ok(receipts.every(receipt => receipt.profile.moodBeanBalance === startBalance - admission));
        [city] = receipts;
      } else {
        assert.equal(city.owned, true);
      }

      const first = { elementId: city.available[0], expectedBeanCost: city.prices[city.available[0]] };
      const receipts = await Promise.all([request(route + '/unlocks', first), request(route + '/unlocks', first)]);
      assert.deepEqual(receipts.map(receipt => receipt.duplicate).sort(), [false, true]);
      assert.ok(receipts.every(receipt => receipt.profile.moodBeanBalance === startBalance - admission - first.expectedBeanCost));
      [city] = receipts;
      let spent = first.expectedBeanCost;
      while (city.available.length) {
        assert.ok(city.available.length <= 3);
        const elementId = city.available[0];
        const expectedBeanCost = city.prices[elementId];
        city = await request(route + '/unlocks', { elementId, expectedBeanCost });
        assert.equal(city.duplicate, false);
        spent += expectedBeanCost;
      }
      assert.equal(spent, decorationBudget);
      assert.equal(city.profile.moodBeanBalance, startBalance - admission - decorationBudget);
      assert.equal(city.unlocked.length, count);
      assert.deepEqual((await request(route)).unlocked, city.unlocked);
      const upgraded = await request(route, undefined, true);
      assert.deepEqual(upgraded.unlocked, city.unlocked);
      assert.equal(upgraded.profile.moodBeanBalance, city.profile.moodBeanBalance);
      assert.equal((await request(route + '/visits', {})).activeCityId, id);
      assert.equal((await request('/footprints/home')).glimpse.cityId, id);
      cities.push({ id, admission, decorations: count, decorationCost: spent, total: admission + spent });
    }

    assert.equal((await request('/leaderboards?type=stars')).self.value, 123);
    const { stdout } = await promisify(execFile)(process.execPath, ['/scripts/rehearsal-compatibility.cjs',
      '/app/src/boardEngine.js', '/app/review-config/difficulty-v33.json', '/app/review-config/difficulty-v32.json'],
    { env: { ...process.env, REHEARSAL_API: base, REHEARSAL_PLAYER: compatibilityId, REHEARSAL_TOKEN: compatibilityToken }, timeout: 180000 });
    const result = JSON.parse(stdout);
    delete result.isolatedZeroScoreProbe;
    console.log(JSON.stringify({ ...result, night, cities, duplicateChargedOnce: true }));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error.stderr || error.stack); process.exitCode = 1; });
