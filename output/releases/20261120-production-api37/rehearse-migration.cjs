const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const initSqlJs = require('/app/node_modules/sql.js');
const { migrateSchema } = require('/app/src/schema');

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ident = name => '"' + String(name).replace(/"/g, '""') + '"';
const query = (db, sql) => db.exec(sql)[0]?.values || [];

function projected(db, table, columns) {
  const sql = `SELECT ${columns.map(ident).join(', ')} FROM ${ident(table)}`;
  return query(db, sql).map(row => JSON.stringify(row)).sort();
}

async function main() {
  const probe = JSON.parse(fs.readFileSync('/audit/probe-auth.json', 'utf8'));
  const SQL = await initSqlJs();
  const before = new SQL.Database(fs.readFileSync('/audit/before.sqlite'));
  const after = new SQL.Database(fs.readFileSync('/audit/before.sqlite'));
  migrateSchema(after);
  assert.deepEqual(query(before, 'PRAGMA integrity_check'), [['ok']]);
  assert.deepEqual(query(after, 'PRAGMA integrity_check'), [['ok']]);
  assert.deepEqual(query(before, 'PRAGMA user_version'), [[12]]);
  assert.deepEqual(query(after, 'PRAGMA user_version'), [[13]]);

  const names = db => query(db, "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").map(row => row[0]);
  assert.deepEqual(names(after), names(before));
  const otherSql = db => query(db, "SELECT type, name, sql FROM sqlite_master WHERE NOT (type = 'table' AND name = 'game_rounds') ORDER BY type, name");
  assert.deepEqual(otherSql(after), otherSql(before), 'unexpected schema object change');

  const changed = [];
  for (const name of names(before)) {
    const beforeColumns = query(before, `PRAGMA table_info(${ident(name)})`).map(row => row[1]);
    const afterColumns = query(after, `PRAGMA table_info(${ident(name)})`).map(row => row[1]);
    const added = afterColumns.filter(column => !beforeColumns.includes(column));
    const removed = beforeColumns.filter(column => !afterColumns.includes(column));
    if (name === 'game_rounds') {
      const expected = beforeColumns.includes('difficulty_profile_json') ? [] : ['difficulty_profile_json'];
      assert.deepEqual({ added, removed }, { added: expected, removed: [] });
    } else assert.deepEqual({ added, removed }, { added: [], removed: [] }, name);
    if (hash(projected(before, name, beforeColumns)) !== hash(projected(after, name, beforeColumns))) changed.push(name);
  }
  assert.deepEqual(changed, []);
  const rounds = query(after, 'SELECT COUNT(*), SUM(difficulty_profile_json IS NULL) FROM game_rounds')[0];
  const beforeRoundColumns = query(before, 'PRAGMA table_info(game_rounds)').map(row => row[1]);
  if (!beforeRoundColumns.includes('difficulty_profile_json')) assert.equal(rounds[0], rounds[1]);
  const players = query(after, 'SELECT COUNT(*), MAX(highest_single_game_score) FROM players')[0];
  assert.equal(players[0], 164);
  assert.equal(players[1], 28660);

  const stmt = before.prepare(`SELECT stamina_current AS stamina, stamina_updated_at AS updated,
    mood_bean_balance AS beans, highest_single_game_score AS score,
    CASE WHEN wechat_openid IS NOT NULL AND wechat_openid <> '' THEN 1 ELSE 0 END AS wechat,
    CASE WHEN token = ? THEN 1 ELSE 0 END AS tokenMatches
    FROM players WHERE player_id = ?`);
  stmt.bind([probe.token, probe.playerId]);
  assert.equal(stmt.step(), true);
  const row = stmt.getAsObject();
  stmt.free();
  const now = Date.now();
  const recovered = Math.max(0, Math.floor((now - Number(row.updated)) / 300000));
  const staminaEffective = Math.min(10, Number(row.stamina) >= 10 ? 10 : Number(row.stamina) + recovered);
  assert.equal(row.wechat, 1);
  assert.equal(row.tokenMatches, 1);
  assert.equal(row.beans, 0);
  assert.equal(row.score, 0);
  assert.ok(staminaEffective >= 9, 'probe stamina ' + staminaEffective);

  console.log(JSON.stringify({
    ok: true,
    preserved: true,
    fromSchema: 12,
    toSchema: 13,
    players: players[0],
    topScore: players[1],
    rounds: rounds[0],
    settlements: query(before, 'SELECT COUNT(*) FROM round_settlements')[0][0],
    newColumnAllNull: rounds[0] === rounds[1],
    existingValuesUnchanged: true,
    probe: { wechatBound: true, tokenMatches: true, staminaEffective, beans: 0, score: 0 },
  }));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
