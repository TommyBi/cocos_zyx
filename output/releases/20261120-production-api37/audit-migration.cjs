const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const initSqlJs = require('/app/node_modules/sql.js');

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ident = name => '"' + String(name).replace(/"/g, '""') + '"';
const query = (db, sql) => db.exec(sql)[0]?.values || [];

function projected(db, table, columns) {
  return query(db, `SELECT ${columns.map(ident).join(', ')} FROM ${ident(table)}`).map(row => JSON.stringify(row)).sort();
}

async function main() {
  const SQL = await initSqlJs();
  const before = new SQL.Database(fs.readFileSync(process.argv[2]));
  const after = new SQL.Database(fs.readFileSync(process.argv[3]));
  for (const db of [before, after]) assert.deepEqual(query(db, 'PRAGMA integrity_check'), [['ok']]);
  assert.deepEqual(query(before, 'PRAGMA user_version'), [[12]]);
  assert.deepEqual(query(after, 'PRAGMA user_version'), [[13]]);
  const names = db => query(db, "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").map(row => row[0]);
  assert.deepEqual(names(after), names(before));
  const otherSql = db => query(db, "SELECT type, name, sql FROM sqlite_master WHERE NOT (type = 'table' AND name = 'game_rounds') ORDER BY type, name");
  assert.deepEqual(otherSql(after), otherSql(before));
  const summary = {};
  for (const name of names(before)) {
    const beforeColumns = query(before, `PRAGMA table_info(${ident(name)})`).map(row => row[1]);
    const afterColumns = query(after, `PRAGMA table_info(${ident(name)})`).map(row => row[1]);
    const added = afterColumns.filter(column => !beforeColumns.includes(column));
    const removed = beforeColumns.filter(column => !afterColumns.includes(column));
    if (name === 'game_rounds') {
      const expected = beforeColumns.includes('difficulty_profile_json') ? [] : ['difficulty_profile_json'];
      assert.deepEqual({ added, removed }, { added: expected, removed: [] });
    } else assert.deepEqual({ added, removed }, { added: [], removed: [] }, name);
    const rows = projected(after, name, beforeColumns);
    assert.equal(hash(rows), hash(projected(before, name, beforeColumns)), name);
    summary[name] = { rows: rows.length, sha256: hash(rows) };
  }
  const profiles = query(after, 'SELECT COUNT(*), SUM(difficulty_profile_json IS NULL) FROM game_rounds')[0];
  const beforeRoundColumns = query(before, 'PRAGMA table_info(game_rounds)').map(row => row[1]);
  if (!beforeRoundColumns.includes('difficulty_profile_json')) assert.equal(profiles[0], profiles[1]);
  const players = query(after, 'SELECT COUNT(*), MAX(highest_single_game_score) FROM players')[0];
  assert.equal(players[0], 164);
  assert.equal(players[1], 28660);
  console.log(JSON.stringify({
    preserved: true, fromSchema: 12, toSchema: 13, players: players[0], topScore: players[1],
    rounds: profiles[0], newColumnAllNull: profiles[0] === profiles[1], tables: summary,
  }));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
