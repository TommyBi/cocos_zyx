'use strict';
/**
 * Node 20+   node accept-tasks.cjs [只读 SQLite 隔离副本] [可选旧版 boardEngine.js]
 * 不接受 API 地址或真实凭证。只访问新建的 127.0.0.1 临时服务，所有写入都在独立临时库。
 * 容器可设 TMPDIR=/scratch，挂载本脚本和只读库副本，在 --network none 下运行。
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const root = [path.resolve(__dirname, '../../server'), '/app', process.cwd()]
  .find(dir => fs.existsSync(path.join(dir, 'src/index.js')) && fs.existsSync(path.join(dir, 'src/replayBoardEngine.js')));
assert.ok(root, '请从项目或 /app 服务端镜像内运行');
const serverRequire = require('node:module').createRequire(path.join(root, 'package.json'));
const initSqlJs = serverRequire('sql.js');
const { migrateSchema } = serverRequire('./src/schema');
const input = process.argv[2] && path.resolve(process.argv[2]);
const legacyEngine = process.argv[3] && path.resolve(process.argv[3]);
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const player = 'tasks_probe_' + crypto.randomUUID();
const token = crypto.randomUUID();
const round = player + '_old_round';
const oldSession = crypto.randomUUID();
const dayMs = 86400000;
const startAt = Date.now() - 60000;

// 本机 build/mood-shop-review/web-mobile/assets/main/index.js 中上一版 BoardEngine 的真实播放轨迹。
// 主包 SHA-256 6566757a4e8a5d9e80e337d65f0eb797b09dceaa23f2d963cbd244b4e6005450
// seed 42，规则 34，前四次提示后存档，第五次提示后手动点炸弹 31。含消行与连锁共引爆三枚。
const oldVersion = '2026.12.15.01';
const difficulty = {"openingActions":15,"advancedAction":20,"hardAction":28,"peakPressure":1,"openingDoubleEvery":4,"doubleEvery":2,"peakWideBlockChance":0.6,"wideBlockUnlockScore":5000,"adRelief":{"rows":6,"rampRows":3,"assistanceBoostPoints":20},"scoreAssistance":{"startScore":5000,"stepScore":1000,"stepPoints":5,"minPoints":5},"assistSwitches":{"heightBonus":true,"missBonus":true,"missRow":true,"dangerRows":true},"peakThreeBlockChance":0.35};
const actions = [{"type":"rules","version":34},{"type":"move","id":5,"offset":1},{"type":"settle"},{"type":"settle"},{"type":"rise","rows":1},{"type":"settle"},{"type":"finish"},{"type":"move","id":4,"offset":-1},{"type":"settle"},{"type":"settle"},{"type":"rise","rows":1},{"type":"settle"},{"type":"finish"},{"type":"move","id":7,"offset":-1},{"type":"settle"},{"type":"settle"},{"type":"rise","rows":1},{"type":"settle"},{"type":"finish"},{"type":"move","id":3,"offset":-1},{"type":"settle"},{"type":"settle"},{"type":"rise","rows":1},{"type":"settle"},{"type":"append"},{"type":"settle"},{"type":"finish"},{"type":"move","id":6,"offset":-1},{"type":"settle"},{"type":"settle"},{"type":"rise","rows":1},{"type":"settle"},{"type":"append"},{"type":"settle"},{"type":"finish"},{"type":"bomb","id":31},{"type":"settle"},{"type":"rise","rows":1},{"type":"settle"},{"type":"settle"},{"type":"finish"}];
const checkpoint = actions.slice(0, 27);
function verifyOldEngine() {
  if (!legacyEngine) return;
  const legacy = require(legacyEngine);
  assert.equal(legacy.BOARD_RULES_VERSION, 34);
  const b = new legacy.default();
  b.resetBoard(42, false, 34, false, difficulty);
  for (let i = 0; i < 6; i++) {
    if (i === 5) assert.ok(b.detonateBomb(31));
    else {
      const move = b.findEliminationHint();
      assert.ok(b.movePiece(move.id, move.offset));
    }
    b.resolveBoard();
    assert.ok(b.appendTurnRows());
    b.resolveBoard();
    while (b.getOccupiedRowCount() < b.getRefillRowTarget() && b.actionAppends < legacy.MAX_ACTION_APPENDS) {
      assert.ok(b.appendNextRow());
      b.resolveBoard();
    }
    b.finishPlayerAction();
  }
  assert.deepEqual(b.roundActions, actions);
  assert.equal(b.score, 570);
  assert.equal(b.roundCollectedMoodBeans, 16);
}

// 比对整行、行序及原有表，包括旧库存、活动进度、续玩凭证和交易回执。只输出统计，不打印行内容。
function scalar(db, sql) { return db.exec(sql)[0].values[0][0]; }
function snapshot(db, names, excludeProbe = false) {
  assert.equal(scalar(db, 'PRAGMA integrity_check'), 'ok');
  return Object.fromEntries(names.map(name => {
    assert.match(name, /^[a-z_][a-z0-9_]*$/i);
    const scoped = excludeProbe && db.exec('PRAGMA table_info(' + name + ')')[0].values.some(row => row[1] === 'player_id');
    const stmt = db.prepare('SELECT * FROM ' + name + (scoped ? ' WHERE player_id IS NOT ?' : '') + ' ORDER BY rowid');
    if (scoped) stmt.bind([player]);
    const hash = crypto.createHash('sha256');
    let rows = 0;
    while (stmt.step()) {
      hash.update(JSON.stringify(stmt.get())).update('\n');
      rows++;
    }
    stmt.free();
    return [name, { rows, hash: hash.digest('hex') }];
  }));
}
function fixture(db) {
  const past = startAt - 2 * dayMs;
  db.run(`INSERT INTO players(player_id,device_id,token,wechat_openid,nickname,mood_bean_balance,total_mood_beans,
    highest_single_game_score,level,experience,revive_card_count,stamina_current,stamina_updated_at,created_at,updated_at,
    asset_revision,security_version) VALUES (?,?,?,?,'验收样本',160,186,650,8,10,1,9,?,?,?,7,1)`,
    [player, player, token, player, startAt, past, startAt]);
  db.run("INSERT INTO footprint_unlocks VALUES (?, 'chongqing', 'restaurant-sign', 1, ?)", [player, past]);
  db.run("INSERT INTO night_wins VALUES (?, 1, ?, 5, 0, ?)", [player, player + '_night', past]);
  db.run("INSERT INTO tool_transactions VALUES (?, 'old_order_25', 'exchange', 'reviveCard', '', -1, -1, ?)", [player, past]);
  db.run(`INSERT INTO game_rounds(player_id,round_id,started_at,status,seed,is_tutorial,collection_rule,
    rules_version,tool_rules_version,security_version,difficulty_profile_json) VALUES (?,?,?,'active',42,0,'progress_v2',34,1,1,?)`,
    [player, round, startAt, JSON.stringify(difficulty)]);
  db.run(`INSERT INTO round_checkpoints(player_id,round_id,actions_json,operation_count,score,collected_blocks,
    elapsed_ms,updated_at,session_token) VALUES (?,?,?,4,180,9,20000,?,?)`,
    [player, round, JSON.stringify(checkpoint), startAt + 20000, oldSession]);
}
async function run(dir) {
  const scratch = path.join(dir, 'isolated.sqlite');
  // 让 dotenv 只能查找全新空目录，覆盖任何外部 DB_PATH，不依赖微信凭据或 GM 权限。
  process.chdir(dir);
  process.env.DB_PATH = scratch;
  process.env.NODE_ENV = 'production';
  process.env.ALLOW_GUEST_ACCOUNTS = '0';
  process.env.ENABLE_GM_ROUTES = '0';
  const { start } = serverRequire('./src/index');
  const SQL = await initSqlJs();
  const source = input && fs.readFileSync(input);
  // sql.js 可能复用输入缓冲区，须先记录只读原件的摘要。
  const inputHash = input && sha(source);
  const db = source ? new SQL.Database(source) : new SQL.Database();
  if (!source) {
    migrateSchema(db);
    db.run('DROP TABLE task_claims; DROP TABLE task_clears; DROP TABLE task_bombs; PRAGMA user_version=18');
  }
  const schemaBefore = scalar(db, 'PRAGMA user_version');
  assert.ok([18, 19, 20].includes(schemaBefore), '支持版本 18、19 或 20 的隔离副本');
  const names = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")[0].values.flat();
  const original = snapshot(db, names);
  const active = scalar(db, "SELECT COUNT(*) FROM game_rounds WHERE status='active'");
  fixture(db);
  const expected = snapshot(db, names);
  fs.writeFileSync(scratch, db.export(), { mode: 0o600 });
  db.close();

  const app = await start(scratch);
  const disk = () => new SQL.Database(fs.readFileSync(scratch));
  const migrated = disk();
  assert.equal(scalar(migrated, 'PRAGMA user_version'), 20);
  assert.deepEqual(snapshot(migrated, names), expected, '迁移改变了原表记录');
  for (const name of ['task_claims', 'task_clears', 'task_bombs']) {
    assert.equal(scalar(migrated, 'SELECT COUNT(*) FROM ' + name), original[name]?.rows || 0);
  }
  migrated.close();
  const listener = app.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  try {
    const origin = 'http://127.0.0.1:' + listener.address().port + '/v1/cocos-zyx/';
    const request = async (route, body, status = 200) => {
      const response = await fetch(origin + route, {
        method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token,
          'X-Client-Version': oldVersion, 'X-Footprints-Video': '1' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const value = await response.json();
      assert.equal(response.status, status, route + ' ' + (value.errorCode || value.message || ''));
      return status === 200 ? value.data : value.errorCode;
    };
    const health = await request('health');
    assert.equal(health.apiVersion, 44);
    assert.equal(health.schemaVersion, 20);
    for (const cap of ['round-checkpoints-v1', 'top-space-rise-v34', 'tasks-v1']) assert.ok(health.capabilities.includes(cap));
    await request('debug/profile', {}, 404);
    const tasks = () => request('tasks');
    const initial = await tasks();
    const { day, profile } = initial;
    assert.equal(profile.footprintStars, 1);
    assert.equal(profile.moodBeanBalance, 160);
    assert.equal(profile.inventory.reviveCard, 1);
    assert.equal(profile.highestSingleGameScore, 650);
    assert.equal(initial.beginner.id, 'beginner-clear-1');
    assert.equal(initial.beginner.progress, 0);
    assert.deepEqual(initial.daily.map(t => [t.kind,t.target,t.progress,t.reward]), [
      ['clear',500,0,2], ['bomb',100,0,2], ['element',5,0,2], ['night',5,0,2],
    ]);
    const claim = (id, status = 200, date = day) => request('tasks/claim', { id, day: date }, status);
    assert.equal(await claim('daily-bomb', 409), 'TASK_NOT_READY');
    assert.equal(await claim('checkin', 409, '2000-01-01'), 'TASK_DAY_CHANGED');
    const old = (await request('games/active')).round;
    assert.equal(old.roundId, round);
    assert.equal(old.score, 180);
    assert.equal(old.actionCount, checkpoint.length);
    assert.deepEqual(old.difficultyProfile, difficulty);
    const resume = { roundId: round, expectedGeneration: 0, requestId: 'resume_' + player, maxRulesVersion: 34 };
    const again = await request('games/resume', resume);
    assert.deepEqual(again.actions, checkpoint);
    assert.equal(again.generation, 1);
    assert.ok(again.sessionToken !== oldSession);
    assert.ok((await request('games/resume', resume)).sessionToken === again.sessionToken);
    const save = { roundId: round, sessionToken: again.sessionToken, actions, elapsedMs: 40000 };
    assert.equal(await request('games/checkpoint', { ...save, sessionToken: oldSession }, 409), 'ROUND_SESSION_CONFLICT');
    const checked = await request('games/checkpoint', save);
    assert.equal(checked.score, 570);
    assert.equal(checked.collectedMoodBeanCount, 16);
    assert.equal((await tasks()).beginner.progress, 0);
    const settle = { roundId: round, sessionToken: again.sessionToken, actions,
      startedAt: startAt, endedAt: startAt + 50000, score: 570, collectedMoodBeanCount: 16 };
    const result = await request('games/settlements', settle);
    assert.equal(result.accepted, true);
    assert.equal(result.settlement.score, 570);
    assert.equal(result.settlement.profile.highestSingleGameScore, 650);
    assert.equal(result.settlement.profile.experience, 26);
    assert.equal(result.beginnerCompleted.id, initial.beginner.id);
    const duplicate = await request('games/settlements', settle);
    assert.equal(duplicate.duplicate, true);
    assert.deepEqual(duplicate.settlement, result.settlement);
    assert.equal(duplicate.beginnerCompleted, undefined);
    assert.equal((await request('games/active')).round, null);
    assert.deepEqual((await tasks()).daily.map(t => t.progress), [6,3,0,0]);

    let balance = profile.moodBeanBalance;
    let total = profile.totalMoodBeans;
    const award = async (id, amount) => {
      const pair = await Promise.all([claim(id), claim(id)]);
      assert.deepEqual(pair.map(v => v.awardedBeans).sort(), [0, amount], id);
      balance += amount;
      total += amount;
      assert.ok(pair.every(v => v.profile.moodBeanBalance === balance && v.profile.totalMoodBeans === total));
    };
    assert.deepEqual(initial.checkin.rewards, [1,2,3,4,5,6,10]);
    await award('checkin', 1);
    for (const kind of ['clear', 'element', 'checkin', 'night']) {
      const id = 'beginner-' + kind + '-1';
      const current = (await tasks()).beginner;
      assert.equal(current.id, id);
      assert.equal(current.progress, 1);
      await award(id, 1);
    }
    const route = 'footprints/cities/chongqing';
    let city = await request(route);
    assert.deepEqual(city.unlocked, ['restaurant-sign']);
    for (let i = 1; i <= 5; i++) {
      const elementId = city.available.find(id => city.prices[id] > 0);
      assert.ok(elementId, '无可购买的重庆风景');
      const expectedBeanCost = city.prices[elementId];
      city = await request(route + '/unlocks', { elementId, expectedBeanCost });
      balance -= expectedBeanCost;
      assert.equal(city.profile.moodBeanBalance, balance);
      assert.equal((await tasks()).daily.find(t => t.kind === 'element').progress, i);
      if (i === 4) assert.equal(await claim('daily-element', 409), 'TASK_NOT_READY');
    }
    await award('daily-element', 2);
    const card = actionId => request('shop/exchanges', { item: 'reviveCard', actionId });
    const previous = await card('old_order_25');
    assert.equal(previous.duplicate, true);
    assert.equal(previous.profile.moodBeanBalance, balance);
    assert.equal(previous.profile.inventory.reviveCard, 1);
    const pair = await Promise.all([card('new_order_5'), card('new_order_5')]);
    assert.equal(pair.filter(r => r.duplicate).length, 1);
    balance -= 5;
    assert.ok(pair.every(r => r.price === 5 && r.profile.moodBeanBalance === balance && r.profile.inventory.reviveCard === 2));
    const begin = { roundId: player + '_new', collectionRule: 'progress_v2', rulesVersion: 34,
      resumeProtocol: 1, securityProtocol: 1 };
    const fresh = await request('games/start', begin);
    assert.ok(fresh.seed > 0 && fresh.sessionToken);
    const retried = await request('games/start', begin);
    assert.equal(retried.duplicate, true);
    assert.equal(retried.seed, fresh.seed);
    assert.equal(retried.stamina.current, fresh.stamina.current);
    await start(scratch);
    for (const id of ['checkin',initial.beginner.id,'daily-element']) assert.equal((await claim(id)).awardedBeans, 0);
    assert.equal((await card('new_order_5')).duplicate, true);
    assert.equal((await request('games/settlements', settle)).duplicate, true);
    const final = await tasks();
    assert.equal(final.checkin.total, 1);
    assert.equal(final.beginner.id, 'beginner-clear-2');
    assert.equal(final.profile.inventory.reviveCard, 2);
    assert.equal(final.profile.moodBeanBalance, balance);
    assert.equal(final.profile.totalMoodBeans, total);
    assert.equal(final.profile.gameCount, 1);
    assert.equal(final.profile.footprintStars, 6);
    assert.deepEqual(final.daily.map(t => t.progress), [6,3,5,0]);
    assert.deepEqual(final.daily.filter(t => t.claimed).map(t => t.kind), ['element']);
    const after = disk();
    assert.deepEqual(snapshot(after, names, true), original, '验收影响了原有账号');
    after.close();
    if (input) assert.equal(sha(fs.readFileSync(input)), inputHash, '原始输入发生变化');
    return { passed:true, localOnly:true, source:input ? 'read-only copy' : 'synthetic schema 18',
      schemaBefore, schemaAfter:20, apiVersion:44, originalTables:names.length, originalRowsPreserved:true,
      inputPlayers:original.players.rows, inputActiveRounds:active, inputCheckpoints:original.round_checkpoints.rows,
      oldClient:oldVersion, optionalEngineChecked:!!legacyEngine, checkpointScore:180, resumedScore:570,
      rows:6, bombs:3, settlementDuplicateSafe:true, staleSessionRejected:true, reloaded:true,
      firstCheckin:1, beginnerClaims:4, dailyElementAward:2, rewardRetriesSafe:true,
      priorReviveOrderPreserved:true, reviveCardPrice:5, inventoryAfter:2, freshRoundIdempotent:true };
  } finally {
    await new Promise(resolve => listener.close(resolve));
  }
}

(async () => {
  const cwd = process.cwd();
  verifyOldEngine();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-tasks-accept-'));
  console.info = (...args) => console.error(...args);
  try { console.log(JSON.stringify(await run(dir))); }
  finally { process.chdir(cwd); fs.rmSync(dir, { recursive:true, force:true }); }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });

