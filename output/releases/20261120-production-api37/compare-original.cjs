const fs = require('node:fs');
const assert = require('node:assert/strict');
const initSqlJs = require('/app/node_modules/sql.js');

function fingerprint(bytes) {
  const query = (db, sql) => db.exec(sql)[0]?.values || [];
  return initSqlJs().then(SQL => {
    const db = new SQL.Database(bytes);
    assert.deepEqual(query(db, 'PRAGMA integrity_check'), [['ok']]);
    const tables = {};
    for (const [name] of query(db, "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")) {
      const columns = query(db, `PRAGMA table_info("${name.replace(/"/g, '""')}")`).map(row => row[1]);
      tables[name] = { columns, rows: query(db, `SELECT * FROM "${name.replace(/"/g, '""')}"`) };
    }
    return { userVersion: query(db, 'PRAGMA user_version')[0][0], tables };
  });
}

function index(table, keys) {
  const indexes = keys.map(key => table.columns.indexOf(key));
  return new Map(table.rows.map(row => [indexes.map(i => row[i]).join('\u0000'), row]));
}

Promise.all([
  fingerprint(fs.readFileSync('/before.sqlite')),
  fingerprint(fs.readFileSync('/after.sqlite')),
]).then(([before, after]) => {
  assert.equal(before.userVersion, 12);
  assert.equal(after.userVersion, 13);
  const probe = 'release_probe_f04fbc6e1b7b7a77';
  const beforePlayers = index(before.tables.players, ['player_id']);
  const afterPlayers = index(after.tables.players, ['player_id']);
  assert.deepEqual([...afterPlayers.keys()].sort(), [...beforePlayers.keys()].sort());
  const allowed = new Set(['stamina_current', 'stamina_updated_at', 'updated_at', 'asset_revision']);
  const playerColumns = after.tables.players.columns;
  for (const [id, row] of afterPlayers) {
    const previous = beforePlayers.get(id);
    const previousByName = Object.fromEntries(before.tables.players.columns.map((column, i) => [column, previous[i]]));
    if (id !== probe) {
      for (const [column, value] of Object.entries(previousByName)) {
        assert.equal(row[playerColumns.indexOf(column)], value, id + ' ' + column);
      }
    } else {
      for (const column of before.tables.players.columns) {
        if (!allowed.has(column)) assert.equal(row[playerColumns.indexOf(column)], previousByName[column], column);
      }
      assert.equal(row[playerColumns.indexOf('highest_single_game_score')], 0);
      assert.equal(row[playerColumns.indexOf('mood_bean_balance')], 0);
    }
  }
  assert.equal(Math.max(...after.tables.players.rows.map(row => row[playerColumns.indexOf('highest_single_game_score')])), 28660);
  const mutable = new Set(['players', 'game_rounds', 'round_checkpoints', 'round_settlements', 'stamina_share_claims', 'risk_events', 'sqlite_sequence']);
  for (const name of Object.keys(before.tables)) {
    if (mutable.has(name) || !after.tables[name]) continue;
    const columns = before.tables[name].columns;
    const project = table => table.rows.map(row => JSON.stringify(columns.map(column => row[table.columns.indexOf(column)]))).sort();
    assert.deepEqual(project(after.tables[name]), project(before.tables[name]), name);
  }
  const keysFor = {
    game_rounds: ['player_id', 'round_id'],
    round_checkpoints: ['player_id', 'round_id'],
    round_settlements: ['id'],
    stamina_share_claims: ['player_id', 'claim_id'],
    risk_events: ['id'],
    reward_intents: ['intent_id'],
    tool_transactions: ['player_id', 'action_id'],
  };
  const summary = {};
  for (const [name, keys] of Object.entries(keysFor)) {
    const beforeMap = index(before.tables[name], keys);
    const afterMap = index(after.tables[name], keys);
    for (const key of beforeMap.keys()) assert.ok(afterMap.has(key), name);
    const playerAt = after.tables[name].columns.indexOf('player_id');
    let added = 0;
    for (const [key, row] of afterMap) {
      const previous = beforeMap.get(key);
      if (!previous) {
        assert.equal(row[playerAt], probe, name);
        added += 1;
        continue;
      }
      const previousColumns = before.tables[name].columns;
      const changed = previousColumns.filter((column, i) => row[after.tables[name].columns.indexOf(column)] !== previous[i]);
      if (!changed.length) continue;
      assert.equal(row[playerAt], probe, name);
      if (name === 'game_rounds') assert.deepEqual(changed, ['status']);
    }
    summary[name] = { before: beforeMap.size, after: afterMap.size, added };
  }
  const scoreAt = after.tables.round_settlements.columns.indexOf('score');
  const beanAt = after.tables.round_settlements.columns.indexOf('awarded_mood_beans');
  const settlementIds = new Set([...index(before.tables.round_settlements, ['id']).keys()]);
  for (const row of after.tables.round_settlements.rows) {
    if (settlementIds.has(String(row[after.tables.round_settlements.columns.indexOf('id')]))) continue;
    assert.equal(row[scoreAt], 0);
    assert.equal(row[beanAt], 0);
  }
  console.log(JSON.stringify({ preserved: true, players: afterPlayers.size, topScore: 28660, summary }));
}).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
