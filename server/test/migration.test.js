// 显式开启历史协议兼容性夹具；正式服务默认只允许当前规则新开局。
process.env.ALLOW_LEGACY_ROUND_STARTS = '1';
/** 旧数据库升级：保留核心资产，清理退役功能，新增体力。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const initSqlJs = require('sql.js');
const { start } = require('../src/index.js');
const { migrateSchema } = require('../src/schema.js');

let server;
let baseUrl;
let dbFilePath;
let realDateNow;
const clock = Date.parse('2026-10-28T10:00:00.000Z');

test.before(async () => {
  realDateNow = Date.now;
  Date.now = () => clock;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-legacy-db-'));
  dbFilePath = path.join(tempDir, 'legacy.sqlite');
  const SQL = await initSqlJs();
  const old = new SQL.Database();
  old.run(`
    CREATE TABLE players (
      player_id TEXT PRIMARY KEY, device_id TEXT NOT NULL UNIQUE, token TEXT NOT NULL UNIQUE,
      nickname TEXT NOT NULL, avatar_url TEXT NOT NULL, level INTEGER NOT NULL,
      experience INTEGER NOT NULL, mood_bean_balance INTEGER NOT NULL,
      total_mood_beans INTEGER NOT NULL, highest_single_game_score INTEGER NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE round_settlements (
      round_id TEXT PRIMARY KEY, player_id TEXT NOT NULL, score INTEGER NOT NULL,
      mood_token_count INTEGER NOT NULL DEFAULT 0, awarded_mood_beans INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE weekly_stats (
      week_id TEXT NOT NULL, player_id TEXT NOT NULL,
      weekly_high_score INTEGER NOT NULL DEFAULT 0, weekly_high_score_at INTEGER NOT NULL DEFAULT 0,
      weekly_mood_beans INTEGER NOT NULL DEFAULT 0, weekly_mood_beans_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (week_id, player_id)
    );
    CREATE TABLE official_art_progress (player_id TEXT, art_id TEXT, filled_cells INTEGER);
    CREATE TABLE official_art_actions (player_id TEXT, action_id TEXT);
  `);
  old.run('INSERT INTO players VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ['legacy_player', 'legacy_device', 'legacy_token', '旧玩家', '', 5, 3, 20, 80, 900, clock - 1000, clock - 1000]);
  old.run('INSERT INTO players VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ['legacy_crafty', 'legacy_crafty_device', 'legacy_crafty_token', '狡猾的狐狸', '', 2, 8, 12, 30, 500, clock - 1000, clock - 1000]);
  old.run('INSERT INTO players VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ['legacy_lazy', 'legacy_lazy_device', 'legacy_lazy_token', '慵懒的猫咪', '', 3, 9, 15, 40, 600, clock - 1000, clock - 1000]);
  old.run('INSERT INTO players VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ['legacy_positive', 'legacy_positive_device', 'legacy_positive_token', '美丽的狐狸', '', 4, 10, 18, 50, 700, clock - 1000, clock - 1000]);
  old.run('INSERT INTO round_settlements (player_id, round_id, score, mood_token_count, awarded_mood_beans, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ['legacy_player', 'legacy_round', 900, 60, 60, clock - 1000]);
  old.run("INSERT INTO weekly_stats VALUES ('2026-W44', 'legacy_player', 900, 100, 60, 100)");
  old.run('INSERT INTO official_art_progress VALUES (?, ?, ?)', ['legacy_player', 'old_art', 10]);
  fs.writeFileSync(dbFilePath, Buffer.from(old.export()));
  old.close();
  const app = await start(dbFilePath);
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  Date.now = realDateNow;
  await new Promise((resolve) => server.close(resolve));
});

test('旧档案余额不变，体力初始化 10，旧画作表被清理', async () => {
  const response = await fetch(`${baseUrl}/v1/cocos-zyx/players/bootstrap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId: 'legacy_device', nickname: '', avatarUrl: '' }),
  });
  assert.equal(response.status, 200);
  const data = (await response.json()).data;
  assert.equal(data.profile.moodBeanBalance, 20);
  assert.equal(data.profile.level, 5);
  assert.equal(data.profile.stamina.current, 10);
  const begin = await fetch(`${baseUrl}/v1/cocos-zyx/games/start`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.token}` }, body: JSON.stringify({ roundId: 'migrated_round' }) });
  assert.equal(begin.status, 200);
  Date.now = () => clock + 10000;
  const settled = await fetch(`${baseUrl}/v1/cocos-zyx/games/settlements`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.token}` }, body: JSON.stringify({ roundId: 'migrated_round', startedAt: clock, endedAt: clock + 10000, score: 0, collectedMoodBeanCount: 0 }) });
  assert.equal(settled.status, 200);
  const realm = await fetch(`${baseUrl}/v1/cocos-zyx/realm/state`, {
    headers: { Authorization: `Bearer ${data.token}` },
  });
  assert.equal(realm.status, 404);
  const SQL = await initSqlJs();
  const disk = new SQL.Database(fs.readFileSync(dbFilePath));
  assert.equal(disk.exec("SELECT name FROM sqlite_master WHERE name IN ('official_art_progress', 'official_art_actions', 'reward_mail', 'app_state')").length, 0);
  assert.equal(disk.exec('SELECT score FROM round_settlements')[0].values[0][0], 900);
  // 周榜表整体废弃，永久榜直接读取 players 的单局最高分，历史最高分保留。
  assert.equal(disk.exec("SELECT name FROM sqlite_master WHERE name = 'weekly_stats'").length, 0);
  assert.equal(disk.exec('SELECT highest_single_game_score FROM players')[0].values[0][0], 900);
  disk.close();
});

test('历史默认昵称升级为小动物，保留自定义昵称且迁移可重复执行', async () => {
  const SQL = await initSqlJs();
  const disk = new SQL.Database(fs.readFileSync(dbFilePath));
  const sql = "SELECT player_id, nickname FROM players WHERE player_id IN ('legacy_crafty', 'legacy_lazy', 'legacy_positive') ORDER BY player_id";
  const expected = [
    ['legacy_crafty', '机灵的小狐狸'],
    ['legacy_lazy', '温柔的小猫咪'],
    ['legacy_positive', '美丽的小狐狸'],
  ];
  assert.deepEqual(disk.exec(sql)[0].values, expected);
  migrateSchema(disk);
  migrateSchema(disk);
  assert.deepEqual(disk.exec(sql)[0].values, expected);
  assert.equal(disk.exec("SELECT COUNT(*) FROM players WHERE substr(nickname, 1, 3) IN ('狡猾的', '慵懒的')")[0].values[0][0], 0);
  assert.equal(disk.exec("SELECT nickname FROM players WHERE player_id = 'legacy_player'")[0].values[0][0], '旧玩家');
  assert.equal(disk.exec('PRAGMA user_version')[0].values[0][0], 20);
  assert.equal(disk.exec('SELECT count(*) FROM task_bombs')[0].values[0][0], 0);
  assert.equal(disk.exec('SELECT count(*) FROM task_claims')[0].values[0][0], 0);
  assert.equal(disk.exec('SELECT count(*) FROM task_clears')[0].values[0][0], 0);
  assert.equal(disk.exec('SELECT count(*) FROM night_wins')[0].values[0][0], 0);
  disk.close();
});

test('历史库中的新账号显式获得 10 点体力，不依赖旧列默认值', async () => {
  const response = await fetch(`${baseUrl}/v1/cocos-zyx/players/bootstrap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId: 'legacy_new_device' }),
  });
  assert.equal(response.status, 200);
  const data = (await response.json()).data;
  assert.equal(data.profile.stamina.current, 10);
  assert.equal(data.profile.stamina.max, 10);
});


test('复活卡字段原地补零，重复迁移保留已有卡片和旧玩家资产', async () => {
  const SQL = await initSqlJs(); const db = new SQL.Database(fs.readFileSync(dbFilePath));
  assert.ok(db.exec('SELECT revive_card_count FROM players')[0].values.every(row => row[0] === 0));
  const before = db.exec('SELECT player_id, mood_bean_balance, experience, highest_single_game_score, hammer_count, wand_count FROM players ORDER BY player_id');
  db.run('UPDATE players SET revive_card_count = 7');
  migrateSchema(db); migrateSchema(db);
  assert.ok(db.exec('SELECT revive_card_count FROM players')[0].values.every(row => row[0] === 7));
  assert.deepEqual(db.exec('SELECT player_id, mood_bean_balance, experience, highest_single_game_score, hammer_count, wand_count FROM players ORDER BY player_id'), before);
  db.close();
});

test('V12旧锤棒每个退3豆，清库存与凭据原子，重启不重复返还且身份/卡片/榜单保留', async () => {
  const SQL = await initSqlJs(); const db = new SQL.Database(fs.readFileSync(dbFilePath));
  db.run('PRAGMA user_version = 10'); db.run('DELETE FROM tool_inventory_refunds');
  db.run("UPDATE players SET hammer_count = 2, wand_count = 3, revive_card_count = 7 WHERE player_id = 'legacy_player'");
  const before = db.exec("SELECT token, mood_bean_balance, total_mood_beans, level, experience, highest_single_game_score FROM players WHERE player_id = 'legacy_player'")[0].values[0];
  migrateSchema(db);
  const after = db.exec("SELECT token, mood_bean_balance, total_mood_beans, level, experience, highest_single_game_score FROM players WHERE player_id = 'legacy_player'")[0].values[0];
  assert.deepEqual(after, before.map((v, i) => i === 1 ? v + 15 : v));
  assert.deepEqual(db.exec("SELECT hammer_count, wand_count, revive_card_count FROM players WHERE player_id = 'legacy_player'")[0].values[0], [0, 0, 7]);
  assert.deepEqual(db.exec("SELECT hammer_count, wand_count, awarded_beans FROM tool_inventory_refunds WHERE player_id = 'legacy_player'")[0].values[0], [2, 3, 15]);
  migrateSchema(db); assert.deepEqual(db.exec("SELECT token, mood_bean_balance, total_mood_beans, level, experience, highest_single_game_score FROM players WHERE player_id = 'legacy_player'")[0].values[0], after);
  db.close();
});

test('存量玩家保留重庆；退役、视频、跨城同名逐件补星并按实付退差，重启不重复', async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    migrateSchema(db);
    db.run(`DROP TRIGGER footprint_free_chongqing; DROP TABLE footprint_chongqing_refunds;
      DROP TRIGGER footprint_unlock_star; DROP TABLE footprint_stars; DROP TABLE footprint_ticket_refunds;
      DROP TABLE footprint_policy_migrations; DROP TABLE footprint_legacy_benefits; PRAGMA user_version=15;`);
    function player(id) {
      db.run('INSERT INTO players(player_id,device_id,token,nickname,created_at,updated_at,mood_bean_balance,total_mood_beans) VALUES(?,?,?,?,0,0,5,888)', [id,id,id,id]);
    }
    player('returning'); player('never-visited'); player('paid-old');
    db.run("INSERT INTO footprint_city_passes VALUES ('paid-old','chongqing',75,10)");
    db.run(`INSERT INTO footprint_unlocks VALUES ('returning','chongqing','retired',3,12),
        ('returning','chengdu','retired',0,45);
      INSERT INTO footprint_city_passes VALUES ('returning','chengdu',100,10),('returning','kunming',40,11);`);
    const rows = sql => db.exec(sql)[0]?.values || [];
    const before = rows("SELECT asset_revision FROM players WHERE player_id='returning'")[0][0];
    migrateSchema(db);
    player('new');
    migrateSchema(db);
    assert.deepEqual(rows('SELECT city_id,earned_at FROM footprint_stars ORDER BY earned_at'), [['chongqing',12],['chengdu',45]]);
    assert.deepEqual(rows("SELECT player_id FROM footprint_city_passes WHERE city_id='chongqing' ORDER BY player_id"), [['never-visited'], ['new'], ['paid-old'], ['returning']]);
    assert.deepEqual(rows('SELECT city_id,beans FROM footprint_ticket_refunds ORDER BY city_id'), [['chengdu',50],['chongqing',25]]);
    assert.deepEqual(rows("SELECT beans FROM footprint_chongqing_refunds WHERE player_id='paid-old'"), [[50]]);
    assert.deepEqual(rows("SELECT mood_bean_balance,total_mood_beans FROM players WHERE player_id='paid-old'"), [[80,888]]);
    assert.deepEqual(rows('SELECT stars,beans,seen_at FROM footprint_legacy_benefits ORDER BY player_id'), [[0,75,null],[2,50,null]]);
    assert.deepEqual(rows("SELECT mood_bean_balance,total_mood_beans,asset_revision FROM players WHERE player_id='returning'"), [[55,888,before + 1]]);
    assert.deepEqual(rows("SELECT paid_beans FROM footprint_city_passes WHERE city_id='chengdu'"), [[100]]);
  } finally { db.close(); }
});

test('schema 16 试玩档按重庆实付净额退还，已读通知只展示新退差，重启与新建档均幂等', async t => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  t.after(() => db.close());
  migrateSchema(db);
  db.run(`DROP TRIGGER footprint_free_chongqing;
    DROP TABLE footprint_chongqing_refunds;
    DELETE FROM footprint_policy_migrations WHERE version=2;
    PRAGMA user_version=16;`);
  for (const id of ['paid','partial','gift','unused']) {
    db.run('INSERT INTO players(player_id,device_id,token,nickname,created_at,updated_at,mood_bean_balance,total_mood_beans) VALUES(?,?,?,?,0,0,7,380)', [id,id,id,id]);
  }
  db.run(`INSERT INTO footprint_city_passes VALUES ('paid','chongqing',50,12),('partial','chongqing',80,14),
      ('gift','chongqing',0,5),('paid','chengdu',100,16);
    INSERT INTO footprint_ticket_refunds VALUES ('partial','chongqing',30,19),('paid','chengdu',50,19);
    INSERT INTO footprint_unlocks VALUES ('paid','chongqing','first',3,27),('partial','chengdu','earlier',0,20);
    INSERT INTO footprint_legacy_benefits VALUES ('partial',1,30,21),('paid',1,50,NULL);
    INSERT INTO footprint_journeys VALUES ('partial','chengdu');`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-free-chongqing-'));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const beforeFile = path.join(dir, 'before.sqlite'), afterFile = path.join(dir, 'after.sqlite');
  fs.writeFileSync(beforeFile, Buffer.from(db.export()));
  migrateSchema(db);
  const rows = sql => db.exec(sql)[0]?.values || [];
  const balance = 'SELECT player_id,mood_bean_balance,total_mood_beans,asset_revision FROM players ORDER BY player_id';
  const expected = [['gift',7,380,0],['paid',57,380,1],['partial',57,380,1],['unused',7,380,0]];
  assert.deepEqual(rows(balance), expected);
  assert.deepEqual(rows('SELECT player_id,beans FROM footprint_chongqing_refunds ORDER BY player_id'), [['paid',50],['partial',50]]);
  assert.deepEqual(rows("SELECT player_id,paid_beans FROM footprint_city_passes WHERE city_id='chongqing' ORDER BY player_id"),
    [['gift',0],['paid',50],['partial',80],['unused',0]]);
  assert.deepEqual(rows('SELECT player_id,stars,beans,seen_at FROM footprint_legacy_benefits ORDER BY player_id'), [['paid',1,100,null],['partial',0,50,null]]);
  assert.deepEqual(rows('SELECT player_id,city_id,element_id,earned_at FROM footprint_stars ORDER BY player_id'),
    [['paid','chongqing','first',27],['partial','chengdu','earlier',20]]);
  assert.deepEqual(rows('SELECT * FROM footprint_journeys'), [['partial','chengdu']]);
  db.run('UPDATE footprint_legacy_benefits SET seen_at=45');
  migrateSchema(db);
  assert.deepEqual(rows(balance), expected);
  assert.deepEqual(rows('SELECT DISTINCT seen_at FROM footprint_legacy_benefits'), [[45]]);
  fs.writeFileSync(afterFile, Buffer.from(db.export()));
  const audit = require('node:child_process').execFileSync(process.execPath,
    [require.resolve('../src/databaseAudit'), beforeFile, afterFile], {encoding:'utf8'});
  assert.equal(JSON.parse(audit).freeEntryCredits, 100);
  assert.equal(JSON.parse(audit).missingPasses, 0);
});
