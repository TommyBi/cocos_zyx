const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const express = require('express');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { artRoot, readContentSource } = require('../src/footprints-cities');
const { activate, activeRevision, digest, encode } = require('../src/footprints-release');
const initSqlJs = require('sql.js');
const { migrateSchema } = require('../src/schema');
const { registerFootprints } = require('../src/footprints');
const { createRewardSecurity } = require('../src/rewardSecurity');
const artwork = require('../src/footprints-art/v4/chongqing/manifest.json');

async function launch(t, cities, routeTowns, contentStore) {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  migrateSchema(db);
  db.run("INSERT INTO players (player_id, device_id, token, mood_bean_balance, created_at, updated_at) VALUES ('player', 'fixture', 'token', 30, 0, 0)");
  const query = (sql, values) => {
    const stmt = db.prepare(sql);
    try {
      stmt.bind(values);
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally { stmt.free(); }
  };
  const get = (sql, params) => query(sql, params)[0];
  const run = (sql, params) => db.run(sql, params);
  const app = express();
  app.use(express.json());
  let time = Date.now();
  const dependencies = {
    app, all: query, get, run, now: () => time,
    withTransaction: action => {
      db.run('BEGIN IMMEDIATE');
      try { const result = action(); db.run('COMMIT'); return result; }
      catch (error) { db.run('ROLLBACK'); throw error; }
    },
    ensurePersisted: () => {},
    authenticate: () => get("SELECT * FROM players WHERE player_id = 'player'", []),
    safeProfile: row => ({ moodBeanBalance: row.mood_bean_balance, assetRevision: row.asset_revision,
      footprintStars: get('SELECT COUNT(*) AS n FROM footprint_stars WHERE player_id=?', [row.player_id]).n }),
    ok: (res, data) => res.json(data),
    fail: (res, message, status, errorCode) => res.status(status).json({ message, errorCode }),
    cities, routeTowns, contentStore,
  };
  registerFootprints(dependencies);
  createRewardSecurity(dependencies);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
  });
  const api = `http://127.0.0.1:${server.address().port}/v1/cocos-zyx`;
  async function request(path, body, video = true) {
    const response = await fetch(api + (path.startsWith('/games/') ? path : '/footprints' + path), { method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...(video && { 'X-Footprints-Video': '1' }) }, body: JSON.stringify(body) });
    return response.json();
  }
  async function watchVideo(cityPath, elementId) {
    const intent = await request(cityPath + '/video-intents', { elementId });
    assert.ok(intent.intentId);
    time = Math.max(time, intent.minClaimAt);
    const receipt = await request('/games/reward-intents/complete', { intentId: intent.intentId });
    assert.equal(receipt.completed, true);
    return intent.intentId;
  }
  return { api, get, run, request, watchVideo };
}

test('新账号零豆直接前往重庆，老报价与双端重试不扣豆不计星，旧单城接口可继续点亮', async t => {
  const { request, get, run } = await launch(t);
  run('UPDATE players SET mood_bean_balance=0', []);
  const directory = await request('');
  assert.equal(directory.visitedCityId, null);
  const cq = directory.cities.find(city => city.id === 'chongqing');
  assert.equal(cq.owned, true);
  assert.equal(cq.entryCost, undefined);
  assert.equal(cq.count, 0);
  assert.equal((await request('/home')).glimpse.cityId, 'chongqing');
  assert.equal((await request('/cities/chongqing/visits', {})).activeCityId, 'chongqing');
  const old = await request('/chongqing', undefined, false);
  assert.equal(old.available.length, 3);
  const retried = await Promise.all([50,0].map(expectedBeanCost =>
    request('/cities/chongqing/pass', {expectedBeanCost})));
  for (const response of retried) {
    assert.equal(response.owned, true);
    assert.equal(response.duplicate, true);
    assert.deepEqual(response.profile, old.profile);
  }
  assert.equal(get("SELECT paid_beans FROM footprint_city_passes WHERE city_id='chongqing'", []).paid_beans, 0);
  const elementId = old.available[0], cost = old.prices[elementId];
  assert.equal((await request('/chongqing/unlocks', {elementId}, false)).errorCode, 'BEANS_INSUFFICIENT');
  run('UPDATE players SET mood_bean_balance=?', [cost]);
  const lit = await request('/chongqing/unlocks', {elementId, expectedBeanCost:cost}, false);
  assert.equal(lit.profile.footprintStars, 1);
  assert.equal(lit.profile.moodBeanBalance, 0);
  assert.deepEqual((await request('/cities/chongqing')).unlocked, [elementId]);
  assert.equal((await request('/cities/chengdu/pass', {expectedBeanCost:50})).errorCode, 'BEANS_INSUFFICIENT');
});

test('后续城市先买通行资格，原子扣豆、重试幂等且最近前往单独记录', async t => {
  const city = { art: artwork, order: artwork.elements.map(item => item.id), baseElementCost: 10, region: '西南' };
  const { get, request, run } = await launch(t, [
    { ...city, id: 'chongqing', name: '重庆', entryCost: 0 },
    { ...city, id: 'chengdu', name: '成都', entryCost: 25, elementPrices: { [artwork.elements[0].id]: 13 } },
    { ...city, id: 'kunming', name: '昆明', entryCost: 40 },
  ]);
  const directory = await request('');
  assert.equal(directory.activeCityId, 'chongqing');
  assert.equal(directory.cities.find(item => item.id === 'chongqing').owned, true);
  assert.equal(directory.cities.find(item => item.id === 'chengdu').owned, false);
  assert.equal((await request('/cities/kunming/pass', {})).errorCode, 'BEANS_INSUFFICIENT');
  assert.equal((await request('/cities/chengdu/visits', {})).errorCode, 'FOOTPRINT_CITY_LOCKED');
  assert.equal((await request('/cities/chengdu/unlocks', { elementId: artwork.elements[0].id })).errorCode, 'FOOTPRINT_CITY_LOCKED');
  const locked = await request('/cities/chengdu');
  assert.equal(locked.entryCost, 50);
  run("UPDATE players SET mood_bean_balance=55", []);
  assert.deepEqual(locked.available, []);
  assert.deepEqual(locked.prices, {});
  assert.equal((await request('/cities/chengdu/pass', { expectedBeanCost: 20 })).errorCode, 'FOOTPRINT_PRICE_CHANGED');
  const passes = await Promise.all([request('/cities/chengdu/pass', { expectedBeanCost: 50 }), request('/cities/chengdu/pass', { expectedBeanCost: 50 })]);
  assert.equal(passes.filter(item => item.duplicate).length, 1);
  assert.ok(passes.every(item => item.profile.moodBeanBalance === 5 && item.owned));
  assert.equal((await request('')).activeCityId, 'chongqing');
  await request('/cities/chengdu/visits', {});
  assert.equal((await request('')).activeCityId, 'chengdu');
  const entered = await request('/cities/chengdu');
  assert.equal(entered.prices[artwork.elements[0].id], 13);
  assert.equal(entered.scene.unlocks[0].beanCost, undefined);
  assert.equal(entered.entryCost, undefined);
  const { glimpse } = await request('/home');
  assert.equal(glimpse.cityId, 'chengdu');
  assert.deepEqual(glimpse.overlays, []);
  assert.equal(get('SELECT COUNT(*) AS count FROM footprint_city_passes', []).count, 2);
});

test('成都购票和 34 件豆价合计 180 豆，九件视频解锁；重进恢复两城进度和旧实付', async t => {
  const variables = ['NODE_ENV', 'PREVIEW_FOOTPRINTS_TRIAL', 'FOOTPRINTS_CDN'];
  const prior = variables.map(name => process.env[name]);
  t.after(() => variables.forEach((name, i) => {
    if (prior[i] === undefined) delete process.env[name];
    else process.env[name] = prior[i];
  }));
  process.env.NODE_ENV = 'production';
  delete process.env.PREVIEW_FOOTPRINTS_TRIAL;
  process.env.FOOTPRINTS_CDN = '1';
  const { request, get, run, api, watchVideo } = await launch(t);
  run("INSERT INTO footprint_unlocks VALUES ('player', 'chongqing', 'restaurant-sign', 10, 0)", []);
  const directory = await request('');
  assert.equal(directory.activeCityId, 'chongqing');
  const expected = readContentSource().cities.filter(city => !city.trialOnly).map(city => city.id);
  assert.deepEqual(directory.cities.filter(city => city.available).map(city => city.id).sort(), expected.sort());
  const east = directory.cities.find(city => city.region === '华东');
  assert.equal(east.id, 'shanghai');
  assert.equal(east.available, true);
  assert.equal(east.entryCost, 50);
  assert.equal(east.total, 30);
  const planned = directory.cities.find(city => city.id.startsWith('planned:'));
  if (planned) {
    assert.equal(planned.available, false);
    assert.equal((await request('/cities/' + planned.id + '/pass', {})).errorCode, 'FOOTPRINT_CITY_UNKNOWN');
  }
  assert.equal((await request('/cities/unpublished-fixture/pass', {})).errorCode, 'FOOTPRINT_CITY_UNKNOWN');
  const oldCity = await request('/chongqing');
  assert.deepEqual(oldCity.unlocked, ['restaurant-sign']);
  assert.equal(directory.cities.find(item => item.id === 'chongqing').completionQuote,
    '事缓则圆，人缓则安，情绪不好时\n那就去重庆吧，来一顿火锅，一辣解千愁');
  assert.deepEqual(directory.cities.find(item => item.name === '成都'), {
    id: 'chengdu', name: '成都', region: '西南', caption: '先摆一哈龙门阵嘛',
    completionQuote: '人生忽如寄，莫负好茶汤，来成都吧，喝茶听戏\n巴适得很！', shareFocus: .451,
    entryCost: 50, available: true, owned: false, count: 0, total: 43,
  });
  const scene = await request('/cities/chengdu');
  assert.equal(scene.owned, false);
  assert.equal(scene.scene.artRoot, 'https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/chengdu');
  assert.equal(scene.scene.unlocks.length, 43);
  assert.deepEqual(scene.available, []);
  const localArtRoot = '/footprints/art/v4/chengdu';
  const image = await fetch(api + localArtRoot + '/' + scene.scene.blur);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
  assert.equal(image.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  const { files } = require('../src/footprints-art/v4/chengdu/manifest.json');
  const received = Buffer.from(await image.arrayBuffer());
  assert.equal(createHash('sha256').update(received).digest('hex'), files[scene.scene.blur].sha256);
  assert.equal((await request('/cities/chengdu/pass', { expectedBeanCost: 50 })).errorCode, 'BEANS_INSUFFICIENT');
  run("UPDATE players SET mood_bean_balance = 180 WHERE player_id = 'player'", []);
  assert.equal((await request('/cities/chengdu/pass', { expectedBeanCost: 100 })).errorCode, 'FOOTPRINT_PRICE_CHANGED');
  const pass = await request('/cities/chengdu/pass', { expectedBeanCost: 50 });
  assert.equal(pass.owned, true);
  assert.equal(pass.profile.moodBeanBalance, 130);
  assert.deepEqual(pass.available, ['jinli-plaque', 'left-tree', 'dufu-cottage']);
  assert.deepEqual(pass.prices, { 'jinli-plaque': 3, 'left-tree': 4, 'dufu-cottage': 4 });
  const unlock = (elementId, expectedBeanCost, intentId) => request('/cities/chengdu/unlocks', { elementId, expectedBeanCost, intentId });
  assert.equal((await unlock('foreground-tea', 6)).errorCode, 'FOOTPRINT_ELEMENT_NOT_AVAILABLE');
  assert.equal((await unlock('left-tree', 3)).errorCode, 'FOOTPRINT_PRICE_CHANGED');
  const first = await unlock('left-tree', 4);
  assert.deepEqual(first.unlocked, ['left-tree']);
  assert.deepEqual(first.available, ['jinli-plaque', 'dufu-cottage', 'opera-stage']);
  assert.equal(first.profile.moodBeanBalance, 126);
  const duplicate = await unlock('left-tree', 3);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.profile.moodBeanBalance, 126);
  const second = await unlock('jinli-plaque', 3);
  assert.equal(second.unlocked.length, 2);
  assert.deepEqual(second.available, ['dufu-cottage', 'opera-stage', 'ifs-panda']);
  assert.equal(second.profile.moodBeanBalance, 123);
  await request('/cities/chengdu/visits', {});
  const { glimpse } = await request('/home');
  assert.equal(glimpse.cityId, 'chengdu');
  assert.equal(glimpse.artRoot, scene.scene.artRoot);
  assert.equal(glimpse.overlays.length, 1);
  let progress = second;
  let decorationSpend = 7;
  let videos = 0;
  while (progress.available.length) {
    const { available, prices } = progress;
    assert.ok(available.length <= 3);
    assert.deepEqual(Object.keys(prices), available);
    const elementId = available[0];
    const before = progress.unlocked.length;
    decorationSpend += prices[elementId];
    const video = scene.scene.unlocks.find(item => item.id === elementId).unlockMethod === 'video';
    if (video) videos++;
    progress = await unlock(elementId, prices[elementId], video ? await watchVideo('/cities/chengdu', elementId) : undefined);
    assert.equal(progress.unlocked.length, before + 1);
    assert.equal(progress.profile.moodBeanBalance, 130 - decorationSpend);
  }
  assert.equal(decorationSpend, 130);
  assert.equal(videos, 9);
  assert.equal(progress.unlocked.length, 43);
  assert.deepEqual(progress.prices, {});
  assert.equal(get("SELECT paid_beans FROM footprint_city_passes WHERE city_id = 'chengdu'", []).paid_beans, 50);
  assert.equal(get("SELECT SUM(paid_beans) AS total FROM footprint_unlocks WHERE city_id = 'chengdu'", []).total, 130);
  const reopened = await request('/cities/chengdu');
  assert.deepEqual(reopened.unlocked, progress.unlocked);
  assert.equal(reopened.profile.moodBeanBalance, 0);

  assert.deepEqual((await request('/chongqing')).unlocked, oldCity.unlocked);
  assert.equal(get("SELECT paid_beans FROM footprint_unlocks WHERE city_id = 'chongqing' AND element_id = 'restaurant-sign'", []).paid_beans, 10);
  for (const element of artwork.elements.filter(item => !oldCity.unlocked.includes(item.id))) {
    run("INSERT INTO footprint_unlocks (player_id, city_id, element_id, paid_beans, created_at) VALUES ('player', 'chongqing', ?, 0, 0)", [element.id]);
  }
  const { routes } = await request('');
  assert.deepEqual(routes.slice(0, 2), [
    { region: '西南', unlocked: true, completed: false, ready: true },
    { region: '华东', unlocked: true, completed: false, ready: true },
  ]);
  process.env.FOOTPRINTS_CDN = '0';
  assert.equal((await request('/cities/chengdu')).scene.artRoot, localArtRoot);
});

test('跨线直接购票，多城并行，退役装饰保留永久星数', async t => {
  const [offer] = artwork.elements;
  const city = { art: { ...artwork, elements: [offer] }, order: [offer.id], baseElementCost: 3, entryCost: 2 };
  const { request, get, run } = await launch(t, [
    { ...city, id: 'chongqing', name: '重庆', region: '西南', entryCost: 0 },
    { ...city, id: 'chengdu', name: '成都', region: '西南' },
    { ...city, id: 'shanghai', name: '上海', region: '华东' },
    { ...city, id: 'guangzhou', name: '广州', region: '华南' },
  ], { 西南: '重庆 成都', 华东: '上海', 华南: '广州', 华中: '武汉' });
  const purchase = id => request(`/cities/${id}/unlocks`, { elementId: offer.id });
  const pass = id => request(`/cities/${id}/pass`, {});
  const balance = () => get('SELECT mood_bean_balance FROM players WHERE player_id = ?', ['player']).mood_bean_balance;
  run('UPDATE players SET mood_bean_balance=49', []);
  assert.equal((await pass('shanghai')).errorCode, 'BEANS_INSUFFICIENT');
  run('UPDATE players SET mood_bean_balance=50', []);
  assert.equal((await pass('shanghai')).profile.moodBeanBalance, 0);
  assert.equal((await request('')).visitedCityId, null);
  run('UPDATE players SET mood_bean_balance=150', []);
  assert.equal((await pass('chengdu')).owned, true);
  assert.equal((await pass('shanghai')).duplicate, true);
  assert.equal((await purchase('shanghai')).starsAdded, 1);
  assert.equal((await purchase('chongqing')).footprintStars, 2);
  assert.equal((await purchase('shanghai')).starsAdded, 0);
  run("INSERT INTO footprint_unlocks VALUES ('player','chengdu','retired-decoration',0,0)", []);
  const pending = await request('/cities/chengdu');
  assert.deepEqual(pending.unlocked, []);
  assert.equal(pending.profile.footprintStars, 3);
  const west = await purchase('chengdu');
  assert.equal(west.footprintStars, 4);
  assert.equal(west.routes[0].completed, true);
  assert.ok(west.routes.every(route => route.unlocked && !route.blockedBy));
  assert.equal(west.routes[3].ready, false);
  assert.equal((await purchase('guangzhou')).errorCode, 'FOOTPRINT_CITY_LOCKED');
  await request('/cities/shanghai/visits', {});
  assert.equal((await request('/home')).glimpse.cityId, 'shanghai');
  assert.equal(balance(), 91);
});

test('重庆按完整批准价格扣 110 豆，价格随三锁窗口推进，旧付款保留', async t => {
  const { request, run, get, watchVideo } = await launch(t);
  const path = '/cities/chongqing';
  run("UPDATE players SET mood_bean_balance = 119 WHERE player_id = 'player'", []);
  run("INSERT INTO footprint_unlocks VALUES ('player', 'chongqing', 'restaurant-sign', 10, 0)", []);
  let state = await request(path);
  assert.deepEqual(state.unlocked, ['restaurant-sign']);
  assert.deepEqual(state.prices, { 'teal-car': 1, 'bench-cat': 0, gondola: 4 });
  const legacy = await request('/chongqing');
  assert.deepEqual(legacy.prices, state.prices);
  assert.equal(legacy.scene.unlocks.filter(item => Object.hasOwn(item, 'beanCost')).length, 3);
  let paid = 0;
  while (state.available.length) {
    assert.deepEqual(Object.keys(state.prices), state.available);
    assert.ok(state.available.length <= 3);
    const elementId = state.available[0];
    const expectedBeanCost = state.prices[elementId];
    const intentId = expectedBeanCost === 0 ? await watchVideo(path, elementId) : undefined;
    state = await request(path + '/unlocks', { elementId, expectedBeanCost, intentId });
    paid += expectedBeanCost;
    assert.equal(state.profile.moodBeanBalance, 119 - paid);
  }
  assert.equal(paid, 109);
  assert.equal(state.unlocked.length, 48);
  assert.equal(get("SELECT COUNT(*) AS count FROM footprint_unlocks WHERE city_id = 'chongqing' AND paid_beans=0", []).count, 10);
  assert.deepEqual(state.prices, {});
  assert.equal(get("SELECT SUM(paid_beans) AS total FROM footprint_unlocks WHERE player_id = 'player'", []).total, 119);
});

test('零余额点视频锁需要本城本件的完整观看记录，失败保留锁，确认后可断线补领且只点亮一次', async t => {
  const { request, run, get, watchVideo } = await launch(t);
  const path = '/cities/chongqing';
  const elementId = 'bench-cat';
  const claim = intentId => request(path + '/unlocks', { elementId, expectedBeanCost: 0, intentId });
  run("UPDATE players SET mood_bean_balance=0 WHERE player_id='player'", []);
  assert.equal((await request('/cities/chengdu/video-intents', { elementId: 'opera-tea-back' })).errorCode, 'FOOTPRINT_CITY_LOCKED');
  assert.equal((await request(path + '/video-intents', { elementId: 'bus-stop-sign' })).errorCode, 'FOOTPRINT_ELEMENT_NOT_AVAILABLE');
  assert.equal((await request(path + '/video-intents', { elementId: 'teal-car' })).errorCode, 'FOOTPRINT_VIDEO_INVALID');
  const intent = await request(path + '/video-intents', { elementId });
  assert.equal((await claim()).errorCode, 'FOOTPRINT_VIDEO_REQUIRED');
  assert.equal((await claim(intent.intentId)).errorCode, 'FOOTPRINT_VIDEO_REQUIRED');
  assert.equal((await request('/games/reward-intents/complete', { intentId: intent.intentId })).errorCode, 'REWARD_TOO_EARLY');
  assert.deepEqual((await request(path)).unlocked, []);
  const receipt = await watchVideo(path, elementId);
  assert.equal(receipt, intent.intentId);
  assert.equal((await request(path)).videoReceipts[elementId], receipt);
  const baseline = (await request(path)).profile;
  const replies = await Promise.all([claim(receipt), claim(receipt)]);
  assert.deepEqual(replies.map(r => r.starsAdded).sort(), [0,1]);
  assert.equal(replies.filter(r => r.duplicate).length, 1);
  for (const reply of replies) {
    assert.deepEqual(reply.unlocked, [elementId]);
    assert.equal(reply.profile.moodBeanBalance, 0);
    assert.deepEqual(reply.videoReceipts, {});
    assert.equal(reply.profile.footprintStars, baseline.footprintStars + 1);
    assert.equal(reply.profile.assetRevision, baseline.assetRevision + 1);
  }
  assert.equal(get("SELECT paid_beans FROM footprint_unlocks WHERE element_id=?", [elementId]).paid_beans, 0);
  run("UPDATE players SET mood_bean_balance=110 WHERE player_id='player'", []);
  let state = await request(path);
  while (!state.available.includes('bus-stop-sign')) {
    state = await request(path + '/unlocks', { elementId: state.available[0], expectedBeanCost: state.prices[state.available[0]] });
  }
  assert.equal((await request(path + '/unlocks', { elementId: 'bus-stop-sign', intentId: receipt })).errorCode, 'FOOTPRINT_VIDEO_REQUIRED');
});

test('昆明实购 50 豆通行，七个视频点和二十五件豆锁合计 130 豆，重进保留全景', async t => {
  const { request, run, get, watchVideo } = await launch(t);
  const path = '/cities/kunming';
  run("UPDATE players SET mood_bean_balance=180 WHERE player_id='player'", []);
  const scene = (await request(path)).scene;
  const videos = scene.unlocks.filter(item => item.unlockMethod === 'video').map(item => item.id);
  assert.deepEqual(videos, ['winter-gulls', 'noodle-lamp', 'camellia', 'station-clock',
    'uphill-walkers', 'cuihu-listener', 'noodle-stools']);
  let state = await request(path + '/pass', { expectedBeanCost: 50 });
  assert.equal(state.profile.moodBeanBalance, 130);
  assert.deepEqual(state.prices, { 'winter-gulls': 0, academy: 4, 'noodle-lamp': 0 });
  const paid = [];
  for (const { id, unlockMethod } of scene.unlocks) {
    assert.ok(state.available.includes(id));
    const cost = state.prices[id];
    const video = unlockMethod === 'video';
    assert.equal(cost === 0, video);
    const intentId = video ? await watchVideo(path, id) : undefined;
    state = await request(path + '/unlocks', { elementId: id, expectedBeanCost: cost, intentId });
    assert.equal(state.duplicate, false);
    if (!video) paid.push(cost);
  }
  assert.equal(paid.length, 25);
  assert.equal(paid.reduce((sum, cost) => sum + cost, 0), 130);
  assert.equal(state.profile.moodBeanBalance, 0);
  assert.equal((await request(path)).unlocked.length, 32);
  assert.equal(get("SELECT COUNT(*) AS n FROM footprint_unlocks WHERE city_id='kunming' AND paid_beans=0", []).n, 7);
});

test('已发布客户端沿用原报价点亮全城，升级后共用同一份所有权', async t => {
  const { request, run } = await launch(t);
  run("UPDATE players SET mood_bean_balance=470 WHERE player_id='player'", []);
  for (const id of ['chongqing', 'chengdu', 'kunming']) {
    const path = '/cities/' + id;
    let old = await request(path, undefined, false);
    if (!old.owned) old = await request(path + '/pass', { expectedBeanCost: 50 }, false);
    let spent = 0;
    while (old.available.length) {
      const elementId = old.available[0];
      const expectedBeanCost = old.prices[elementId];
      assert.ok(expectedBeanCost > 0);
      spent += expectedBeanCost;
      old = await request(path + '/unlocks', { elementId, expectedBeanCost }, false);
    }
    assert.equal(spent, id === 'chongqing' ? 110 : 130);
    const updated = await request(path);
    assert.deepEqual(updated.unlocked, old.unlocked);
    assert.equal(updated.profile.moodBeanBalance, old.profile.moodBeanBalance);
  }
  assert.equal((await request('/cities/chengdu')).profile.moodBeanBalance, 0);
});

test('旧版花豆买过的视频点直接恢复，重试仍保留原实付', async t => {
  const { request, run, get } = await launch(t);
  run("INSERT INTO footprint_unlocks VALUES ('player','chongqing','balcony-laundry',1,0)", []);
  const path = '/cities/chongqing';
  const state = await request(path);
  assert.deepEqual(state.unlocked, ['balcony-laundry']);
  assert.ok(!state.available.includes('balcony-laundry'));
  const retry = await request(path + '/unlocks', { elementId: 'balcony-laundry', expectedBeanCost: 1 });
  assert.equal(retry.duplicate, true);
  assert.equal(retry.profile.moodBeanBalance, state.profile.moodBeanBalance);
  assert.equal(get("SELECT paid_beans FROM footprint_unlocks WHERE element_id='balcony-laundry'", []).paid_beans, 1);
});

test('试玩城市即使拥有并点亮也不完成路线，零装饰的正式城市不让路线就绪', async t => {
  const [offer] = artwork.elements;
  const city = { art: { ...artwork, elements: [offer] }, order: [offer.id], baseElementCost: 3, entryCost: 0 };
  const { request, run } = await launch(t, [
    { ...city, id: 'chongqing', name: '重庆', region: '西南' },
    { ...city, id: 'chengdu', name: '成都', region: '西南', trialOnly: true },
    { ...city, id: 'shanghai', name: '上海', region: '华东', art: { ...artwork, elements: [] }, order: [] },
    { ...city, id: 'guangzhou', name: '广州', region: '华南' },
  ], { 西南: '重庆 成都', 华东: '上海', 华南: '广州' });
  run('UPDATE players SET mood_bean_balance=60', []);
  await request('/cities/chongqing/unlocks', { elementId: offer.id });
  await request('/cities/chengdu/pass', {});
  const trial = await request('/cities/chengdu/unlocks', { elementId: offer.id });
  assert.deepEqual(trial.unlocked, [offer.id]);
  assert.deepEqual(trial.routes, [
    { region: '西南', unlocked: true, completed: false, ready: true },
    { region: '华东', unlocked: true, completed: false, ready: false },
    { region: '华南', unlocked: true, completed: false, ready: true },
  ]);
});

test('同一服务独立启用第四城，旧客户端重试与回滚后重新上架都保留实付和点亮', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'footprints-release-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const store = path.join(root, 'content');
  const art = path.join(root, 'art');
  fs.mkdirSync(art);
  const seed = readContentSource();
  const next = structuredClone(seed);
  const extra = { ...structuredClone(next.cities.find(city => city.id === 'kunming')), id: 'fixture-city', name: '验收站' };
  next.cities.push(extra);
  next.towns[extra.region] += ' ' + extra.name;
  for (const city of next.cities) {
    fs.symlinkSync(path.join(artRoot, city === extra ? 'kunming' : city.id), path.join(art, city.id));
  }
  const env = { FOOTPRINTS_ART_DIR: art, FOOTPRINTS_CDN: '0' };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const { api, get, run, request } = await launch(t, undefined, undefined, store);
  const route = '/cities/' + extra.id;
  const seedBytes = encode(seed), newBytes = encode(next);
  const baseline = digest(seedBytes), revision = digest(newBytes);
  const header = async () => (await fetch(api + '/footprints')).headers.get('x-footprints-revision');
  assert.equal(await header(), baseline);
  assert.equal((await request(route)).errorCode, 'FOOTPRINT_CITY_UNKNOWN');
  run('UPDATE players SET mood_bean_balance=300', []);
  await request('/cities/chongqing/unlocks', { elementId: 'restaurant-sign', expectedBeanCost: 1 });
  await activate(store, newBytes, revision);
  assert.equal(await header(), revision);
  assert.equal((await request('')).cities.find(city => city.id === extra.id).total, extra.order.length);
  assert.equal((await fetch(api + '/footprints/art/v4/' + extra.id + '/' + extra.art.window.file)).status, 200);
  assert.equal((await request(route + '/pass', { expectedBeanCost: 50 })).owned, true);
  const item = extra.order[0];
  const oldPrice = (await request(route, undefined, false)).prices[item];
  const bought = await request(route + '/unlocks', { elementId: item, expectedBeanCost: oldPrice }, false);
  assert.deepEqual(bought.unlocked, [item]);
  await request(route + '/visits', {});
  await activate(store, newBytes, revision);
  assert.deepEqual((await request('/cities/chongqing')).unlocked, ['restaurant-sign']);

  const badArt = structuredClone(next);
  badArt.cities.at(-1).art.window.file = 'missing.png';
  const invalid = encode(badArt);
  await assert.rejects(activate(store, invalid, digest(invalid)), /摘要/);
  await assert.rejects(activate(store, seedBytes, revision), /摘要/);
  await assert.rejects(activate(store, seedBytes, baseline), /缺少已发布城市/);
  const badPrice = structuredClone(next);
  badPrice.cities.at(-1).pricing.elementPrices[item] = -1;
  const priceBytes = encode(badPrice);
  await assert.rejects(activate(store, priceBytes, digest(priceBytes)), /价格|原价/);
  const badAsset = structuredClone(next);
  const image = badAsset.cities.at(-1).art;
  image.files[image.blur].bytes += 1;
  const broken = encode(badAsset);
  await assert.rejects(activate(store, broken, digest(broken)), /资源校验失败/);
  assert.equal(activeRevision(store), revision);

  await activate(store, seedBytes, baseline, true);
  assert.equal(await header(), baseline);
  assert.equal((await request(route)).errorCode, 'FOOTPRINT_CITY_UNKNOWN');
  assert.equal((await request('')).activeCityId, 'chongqing');
  await activate(store, newBytes, revision);
  assert.equal((await request('')).activeCityId, extra.id);
  const restored = await request(route);
  assert.equal(restored.owned, true);
  assert.deepEqual(restored.unlocked, [item]);
  const retried = await request(route + '/unlocks', { elementId: item }, false);
  assert.equal(retried.duplicate, true);
  assert.equal(retried.profile.moodBeanBalance, bought.profile.moodBeanBalance);
  assert.equal(get('SELECT paid_beans FROM footprint_unlocks WHERE city_id=? AND element_id=?', [extra.id, item]).paid_beans, oldPrice);
  // A truncated archive must not replace the running catalog; rollback can recover the pointer.
  const corrupt = '0'.repeat(64);
  fs.writeFileSync(path.join(store, corrupt + '.json'), '{}');
  fs.symlinkSync(corrupt + '.json', path.join(store, 'corrupt-link'));
  fs.renameSync(path.join(store, 'corrupt-link'), path.join(store, 'active'));
  const logError = t.mock.method(console, 'error', () => {});
  assert.equal(await header(), revision);
  assert.deepEqual((await request(route)).unlocked, [item]);
  assert.equal(logError.mock.callCount(), 1);
  await activate(store, seedBytes, baseline, true);
  assert.equal(await header(), baseline);
  await activate(store, newBytes, revision);
  const restarted = await launch(t, undefined, undefined, store);
  assert.equal((await restarted.request(route)).scene.id, extra.id);
});
