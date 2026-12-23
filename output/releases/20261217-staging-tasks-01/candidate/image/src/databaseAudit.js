/** 离线核对迁移前后核心业务数据；昵称只允许预期的贬义前缀修正，不输出档案或令牌。 */
const fs = require('node:fs');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const initSqlJs = require('sql.js');
const { migrateSchema } = require('./schema');
const { normalizeDefaultNickname } = require('./defaultNickname');
function digest(db, sql, transform = row => row) {
  const rows = db.exec(sql)[0]?.values || [];
  return { count: rows.length, sha256: crypto.createHash('sha256').update(JSON.stringify(rows.map(transform))).digest('hex') };
}
function hasTable(db, name) {
  return db.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", [name]).length > 0;
}
function footprints(db) {
  const hashTable = (name, query) => digest(db, hasTable(db, name) ? query : 'SELECT 1 WHERE 0');
  return {
    unlocks: hashTable('footprint_unlocks', 'SELECT player_id,city_id,element_id,paid_beans,created_at FROM footprint_unlocks ORDER BY 1,2,3'),
    journeys: hashTable('footprint_journeys', 'SELECT player_id,city_id FROM footprint_journeys ORDER BY 1'),
    tickets: hashTable('footprint_city_passes', `SELECT player_id,city_id,paid_beans,created_at FROM footprint_city_passes
      WHERE city_id<>'chongqing' OR paid_beans<>0 ORDER BY 1,2`),
    // 老库按照原时间生成星星，已计星的库必须完整保留原账本（含下架元素）。
    stars: hasTable(db, 'footprint_stars')
      ? digest(db, 'SELECT player_id,city_id,element_id,earned_at FROM footprint_stars ORDER BY 1,2,3')
      : hashTable('footprint_unlocks', `SELECT player_id,city_id,element_id,u.created_at FROM footprint_unlocks u JOIN players USING(player_id) ORDER BY 1,2,3`),
  };
}
function expectedTicketCredits(db) {
  if (!hasTable(db, 'footprint_city_passes')) return new Map();
  const applied = hasTable(db, 'footprint_policy_migrations')
    ? new Set((db.exec('SELECT version FROM footprint_policy_migrations')[0]?.values || []).flat()) : new Set();
  const refunds = new Map();
  const prior = hasTable(db, 'footprint_ticket_refunds') ? 'SELECT player_id,city_id,beans FROM footprint_ticket_refunds'
    : 'SELECT NULL AS player_id,NULL AS city_id,0 AS beans';
  for (const [id, city, paid, refunded] of db.exec(`SELECT p.player_id,p.city_id,p.paid_beans,COALESCE(r.beans,0)
      FROM footprint_city_passes p JOIN players USING(player_id) LEFT JOIN (${prior}) r USING(player_id,city_id)
      WHERE paid_beans>0`)[0]?.values || []) {
    const priceCut = applied.has(1) ? 0 : Math.max(0, paid - 50);
    const freeEntry = city === 'chongqing' && !applied.has(2) ? Math.max(0, paid - refunded - priceCut) : 0;
    refunds.set(id, (refunds.get(id) || 0) + priceCut + freeEntry);
  }
  return refunds;
}
function core(db, predictMigration = false) {
  const columns = db.exec('PRAGMA table_info(players)')[0].values.map(row => row[1]);
  const version = db.exec('PRAGMA user_version')[0].values[0][0];
  const ticketRefunds = predictMigration ? expectedTicketCredits(db) : new Map();
  const refunds = predictMigration && version < 11 && columns.includes('hammer_count') && columns.includes('wand_count')
    ? new Map((db.exec('SELECT player_id, (hammer_count + wand_count) * 3 FROM players')[0]?.values || [])) : new Map();
  return {
    players: digest(db, `SELECT player_id, device_id, token,
      nickname,
      avatar_url, level, experience, mood_bean_balance, total_mood_beans, highest_single_game_score, created_at, updated_at
      FROM players ORDER BY player_id`, row => {
        row[3] = normalizeDefaultNickname(row[3], row[4], row[0]);
        row[7] += (refunds.get(row[0]) || 0) + (ticketRefunds.get(row[0]) || 0);
        return row;
      }),
    settlements: digest(db, 'SELECT player_id, round_id, score, mood_token_count, awarded_mood_beans, created_at FROM round_settlements ORDER BY player_id, round_id'),
    taskClears: digest(db, hasTable(db, 'task_clears')
      ? 'SELECT player_id,day_key,cleared_rows FROM task_clears ORDER BY 1,2' : 'SELECT 1 WHERE 0'),
    taskBombs: digest(db, hasTable(db, 'task_bombs')
      ? 'SELECT player_id,day_key,detonated_bombs FROM task_bombs ORDER BY 1,2' : 'SELECT 1 WHERE 0'),
    taskClaims: digest(db, hasTable(db, 'task_claims')
      ? 'SELECT player_id,day_key,task_id,beans,claimed_at FROM task_claims ORDER BY 1,2,3' : 'SELECT 1 WHERE 0'),
    leaderboard: digest(db, 'SELECT player_id, highest_single_game_score FROM players ORDER BY player_id'),
  };
}
(async () => {
  const SQL = await initSqlJs();
  const before = new SQL.Database(fs.readFileSync(process.argv[2]));
  const after = process.argv[3] ? new SQL.Database(fs.readFileSync(process.argv[3])) : before;
  const expected = core(before, true);
  const expectedFootprints = footprints(before);
  if (!process.argv[3]) migrateSchema(after); // 用真实库副本演练，不写回文件。
  assert.deepEqual(core(after), expected, '迁移改变了核心业务数据');
  assert.deepEqual(footprints(after), expectedFootprints, '迁移改变了城市进度、实付票据或星数明细');
  assert.equal(after.exec("SELECT name FROM sqlite_master WHERE name IN ('official_art_progress','official_art_actions','reward_mail','app_state')").length, 0);
  assert.equal(after.exec('PRAGMA integrity_check')[0].values[0][0], 'ok');
  assert.equal(after.exec(`SELECT COUNT(*) FROM footprint_unlocks u JOIN players USING (player_id)
    LEFT JOIN footprint_stars s USING (player_id,city_id,element_id) WHERE s.element_id IS NULL`)[0].values[0][0], 0);
  const stars = after.exec('SELECT COUNT(*) FROM footprint_stars')[0].values[0][0];
  const returnedBeans = after.exec('SELECT COALESCE(SUM(beans),0) FROM footprint_ticket_refunds')[0].values[0][0];
  const freeEntryCredits = after.exec('SELECT COALESCE(SUM(beans),0) FROM footprint_chongqing_refunds')[0].values[0][0];
  const missingPasses = after.exec(`SELECT COUNT(*) FROM players p WHERE NOT EXISTS
    (SELECT 1 FROM footprint_city_passes c WHERE c.player_id=p.player_id AND c.city_id='chongqing')`)[0].values[0][0];
  assert.equal(missingPasses, 0, '存在无法直接进入重庆的玩家');
  assert.equal(after.exec(`SELECT COUNT(*) FROM footprint_city_passes p JOIN players USING(player_id)
    LEFT JOIN footprint_ticket_refunds r USING(player_id,city_id)
    LEFT JOIN footprint_chongqing_refunds c USING(player_id)
    WHERE p.city_id='chongqing' AND p.paid_beans <> COALESCE(r.beans,0) + COALESCE(c.beans,0)`)[0].values[0][0], 0, '重庆逐票对账不符');
  const orphanUnlocks = after.exec('SELECT COUNT(*) FROM footprint_unlocks u LEFT JOIN players p USING(player_id) WHERE p.player_id IS NULL')[0].values[0][0];
  console.log(JSON.stringify({ preserved: expected, integrity: 'ok', retiredTables: 0, stars, returnedBeans: returnedBeans + freeEntryCredits, freeEntryCredits, missingPasses, orphanUnlocks }));
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
