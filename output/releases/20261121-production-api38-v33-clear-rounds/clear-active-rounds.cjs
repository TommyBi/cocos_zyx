#!/usr/bin/env node
/** 20261121-production-api38-v33-clear-rounds：仅清理可恢复残局，离线一次性执行。 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const GENERATION = 'clear_active_rounds_20261121_api38_v33';
const EXPECTED_PRODUCTION_DB = '/app/data/game.sqlite';
const initSqlJs = require('/app/node_modules/sql.js');

function rows(db, sql, params = []) {
  const result = db.exec(sql, params);
  return result.length ? result[0].values : [];
}

function count(db, sql, params = []) {
  return Number(rows(db, sql, params)[0][0]);
}

function tableHash(db, table, orderBy) {
  const result = db.exec(`SELECT * FROM ${table} ORDER BY ${orderBy}`);
  return crypto.createHash('sha256').update(JSON.stringify(result)).digest('hex');
}

function snapshot(db) {
  const roundsByStatus = {};
  for (const [status, value] of rows(db, 'SELECT status, COUNT(*) FROM game_rounds GROUP BY status ORDER BY status')) {
    roundsByStatus[status] = Number(value);
  }
  return {
    schemaVersion: Number(rows(db, 'PRAGMA user_version')[0][0]),
    integrity: rows(db, 'PRAGMA integrity_check')[0][0],
    players: count(db, 'SELECT COUNT(*) FROM players'),
    playersSha256: tableHash(db, 'players', 'player_id'),
    highestSingleGameScore: count(db, 'SELECT COALESCE(MAX(highest_single_game_score), 0) FROM players'),
    moodBeanBalanceTotal: count(db, 'SELECT COALESCE(SUM(mood_bean_balance), 0) FROM players'),
    totalMoodBeans: count(db, 'SELECT COALESCE(SUM(total_mood_beans), 0) FROM players'),
    experienceTotal: count(db, 'SELECT COALESCE(SUM(experience), 0) FROM players'),
    roundsByStatus,
    activeRounds: count(db, "SELECT COUNT(*) FROM game_rounds WHERE status = 'active'"),
    checkpoints: count(db, 'SELECT COUNT(*) FROM round_checkpoints'),
    activeToolTransactions: count(db, `SELECT COUNT(*) FROM tool_transactions t
      WHERE EXISTS (SELECT 1 FROM game_rounds r
        WHERE r.player_id = t.player_id AND r.round_id = t.round_id AND r.status = 'active')`),
    activeRewardIntents: count(db, `SELECT COUNT(*) FROM reward_intents i
      WHERE EXISTS (SELECT 1 FROM game_rounds r
        WHERE r.player_id = i.player_id AND r.round_id = i.round_id AND r.status = 'active')`),
    settlements: count(db, 'SELECT COUNT(*) FROM round_settlements'),
    settlementsSha256: tableHash(db, 'round_settlements', 'id'),
    nonActiveRoundsSha256: crypto.createHash('sha256').update(JSON.stringify(
      db.exec("SELECT * FROM game_rounds WHERE status <> 'active' ORDER BY player_id, round_id"),
    )).digest('hex'),
    staminaShareClaims: count(db, 'SELECT COUNT(*) FROM stamina_share_claims'),
    staminaShareClaimsSha256: tableHash(db, 'stamina_share_claims', 'player_id, day_key'),
    riskEventsSha256: tableHash(db, 'risk_events', 'id'),
    clearGenerationApplied: count(db, 'SELECT COUNT(*) FROM release_resets WHERE generation = ?', [GENERATION]) === 1,
  };
}

function assertPreserved(before, after) {
  for (const key of [
    'players', 'playersSha256', 'highestSingleGameScore', 'moodBeanBalanceTotal', 'totalMoodBeans',
    'experienceTotal', 'settlements', 'settlementsSha256', 'nonActiveRoundsSha256',
    'staminaShareClaims', 'staminaShareClaimsSha256', 'riskEventsSha256',
  ]) {
    if (before[key] !== after[key]) throw new Error(`保留数据发生变化：${key}`);
  }
  if (after.activeRounds !== 0 || after.checkpoints !== 0) throw new Error('残局或续玩 checkpoint 未清空');
  if (after.activeToolTransactions !== 0 || after.activeRewardIntents !== 0) throw new Error('残局关联会话未清空');
  if (!after.clearGenerationApplied) throw new Error('一次性清理代际未写入');
  if (after.integrity !== 'ok' || after.schemaVersion !== 13) throw new Error('数据库完整性或 schema 异常');
}

function clearActiveRounds(db) {
  if (snapshot(db).clearGenerationApplied) throw new Error('清理代际已执行，拒绝重复清理新对局');
  const before = snapshot(db);
  if (before.schemaVersion !== 13 || before.integrity !== 'ok') throw new Error('执行前数据库状态异常');
  db.run('BEGIN IMMEDIATE');
  try {
    db.run(`DELETE FROM reward_intents WHERE EXISTS (SELECT 1 FROM game_rounds r
      WHERE r.player_id = reward_intents.player_id AND r.round_id = reward_intents.round_id AND r.status = 'active')`);
    db.run(`DELETE FROM tool_transactions WHERE EXISTS (SELECT 1 FROM game_rounds r
      WHERE r.player_id = tool_transactions.player_id AND r.round_id = tool_transactions.round_id AND r.status = 'active')`);
    // checkpoint 只承担续玩会话，不作为已结算历史；全部删除以杜绝任何旧会话恢复。
    db.run('DELETE FROM round_checkpoints');
    db.run("DELETE FROM game_rounds WHERE status = 'active'");
    db.run('INSERT INTO release_resets (generation, applied_at, player_count) VALUES (?, ?, ?)',
      [GENERATION, Date.now(), before.players]);
    const after = snapshot(db);
    assertPreserved(before, after);
    db.run('COMMIT');
    return {
      ok: true,
      generation: GENERATION,
      deletedActiveRounds: before.activeRounds,
      deletedCheckpoints: before.checkpoints,
      deletedActiveToolTransactions: before.activeToolTransactions,
      deletedActiveRewardIntents: before.activeRewardIntents,
      preservedPlayers: after.players,
      preservedSettlements: after.settlements,
      preservedRoundsByStatus: Object.fromEntries(Object.entries(after.roundsByStatus)
        .filter(([status]) => status !== 'active')),
      highestSingleGameScore: after.highestSingleGameScore,
      playersSha256: after.playersSha256,
      settlementsSha256: after.settlementsSha256,
      integrity: after.integrity,
    };
  } catch (error) {
    db.run('ROLLBACK');
    throw error;
  }
}

function writeAtomic(databasePath, db, allowExisting) {
  if (!allowExisting && fs.existsSync(databasePath)) throw new Error(`演练输出已存在：${databasePath}`);
  const temporary = `${databasePath}.tmp`;
  const fd = fs.openSync(temporary, 'w', 0o600);
  try {
    fs.writeFileSync(fd, Buffer.from(db.export()));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temporary, databasePath);
}

async function main() {
  const [mode, file, extra] = process.argv.slice(2);
  if (!['audit', 'rehearse', 'apply'].includes(mode) || !file) {
    throw new Error('用法：audit <db> | rehearse <backup> <output> | apply </app/data/game.sqlite> --offline');
  }
  const databasePath = path.resolve(file);
  if (!fs.existsSync(databasePath)) throw new Error('数据库不存在，拒绝创建空库');
  if (mode === 'apply' && (databasePath !== EXPECTED_PRODUCTION_DB || extra !== '--offline'
    || process.env.CLEAR_ACTIVE_ROUNDS_OFFLINE !== '1')) {
    throw new Error('正式清理仅允许停服备份后，对 /app/data/game.sqlite 显式离线执行');
  }
  const SQL = await initSqlJs();
  const db = new SQL.Database(fs.readFileSync(databasePath));
  try {
    if (mode === 'audit') {
      console.log(JSON.stringify(snapshot(db), null, 2));
      return;
    }
    const report = clearActiveRounds(db);
    writeAtomic(mode === 'rehearse' ? path.resolve(extra || '') : databasePath, db, mode === 'apply');
    console.log(JSON.stringify({ mode, ...report }, null, 2));
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error(error && error.message ? error.message : error);
  process.exitCode = 1;
});
