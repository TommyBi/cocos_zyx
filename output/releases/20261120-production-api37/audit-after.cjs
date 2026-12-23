const fs = require('fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const initSqlJs = require('/app/node_modules/sql.js');
const probe = JSON.parse(fs.readFileSync('/probe-auth.json', 'utf8'));

function fingerprint(db) {
  const query = sql => db.exec(sql)[0]?.values || [];
  assert.deepEqual(query('PRAGMA integrity_check'), [['ok']]);
  const schema = query("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY type, name");
  const tables = {};
  for (const [, name] of schema.filter(([type]) => type === 'table')) {
    const columns = query('PRAGMA table_info("' + name.replace(/"/g, '""') + '")').map(row => row[1]);
    const rows = query('SELECT * FROM "' + name.replace(/"/g, '""') + '"');
    tables[name] = { columns, rows };
  }
  return { schema, tables, userVersion: query('PRAGMA user_version')[0][0] };
}

function rowMap(table, keys) {
  const indexes = keys.map(key => {
    const index = table.columns.indexOf(key);
    assert.ok(index >= 0, key);
    return index;
  });
  return new Map(table.rows.map(row => [indexes.map(index => row[index]).join('\u0000'), row]));
}

initSqlJs().then(SQL => {
  const before = fingerprint(new SQL.Database(fs.readFileSync('/audit/migrated.sqlite')));
  const after = fingerprint(new SQL.Database(fs.readFileSync('/audit/after.sqlite')));
  assert.equal(before.userVersion, 13);
  assert.equal(after.userVersion, 13);
  assert.deepEqual(after.schema, before.schema);
  assert.equal(after.tables.players.rows.length, 164);
  const mutable = new Set(['players', 'game_rounds', 'round_checkpoints', 'round_settlements', 'stamina_share_claims', 'risk_events', 'sqlite_sequence']);
  for (const name of Object.keys(before.tables)) {
    if (!mutable.has(name)) assert.deepEqual(after.tables[name].rows, before.tables[name].rows, name);
  }

  const beforePlayers = rowMap(before.tables.players, ['player_id']);
  const afterPlayers = rowMap(after.tables.players, ['player_id']);
  assert.deepEqual([...afterPlayers.keys()].sort(), [...beforePlayers.keys()].sort());
  const playerColumns = after.tables.players.columns;
  const allowed = new Set(['stamina_current', 'stamina_updated_at', 'updated_at', 'asset_revision']);
  for (const [id, row] of afterPlayers) {
    const previous = beforePlayers.get(id);
    if (id !== probe.playerId) assert.deepEqual(row, previous, id);
    else {
      playerColumns.forEach((column, index) => {
        if (!allowed.has(column)) assert.equal(row[index], previous[index], column);
      });
      const value = column => row[playerColumns.indexOf(column)];
      assert.equal(value('highest_single_game_score'), 0);
      assert.equal(value('mood_bean_balance'), 0);
      assert.equal(value('hammer_count'), 0);
      assert.equal(value('wand_count'), 0);
      assert.equal(value('revive_card_count'), 0);
    }
  }
  assert.equal(Math.max(...after.tables.players.rows.map(row => row[playerColumns.indexOf('highest_single_game_score')])), 28660);

  const keysFor = {
    game_rounds: ['player_id', 'round_id'],
    round_checkpoints: ['player_id', 'round_id'],
    round_settlements: ['id'],
    stamina_share_claims: ['player_id', 'claim_id'],
    risk_events: ['id'],
  };
  function added(name) {
    const beforeIds = new Set(rowMap(before.tables[name], keysFor[name]).keys());
    const indexes = keysFor[name].map(key => after.tables[name].columns.indexOf(key));
    return after.tables[name].rows.filter(row => !beforeIds.has(indexes.map(index => row[index]).join('\u0000')));
  }
  const playerIndex = table => table.columns.indexOf('player_id');
  for (const name of Object.keys(keysFor)) {
    for (const row of added(name)) assert.equal(row[playerIndex(after.tables[name])], probe.playerId, name);
  }
  const scoreIndex = after.tables.round_settlements.columns.indexOf('score');
  const beanIndex = after.tables.round_settlements.columns.indexOf('awarded_mood_beans');
  for (const row of added('round_settlements')) {
    assert.equal(row[scoreIndex], 0);
    assert.equal(row[beanIndex], 0);
  }
  for (const name of ['round_checkpoints', 'stamina_share_claims', 'round_settlements', 'game_rounds']) {
    const beforeMap = rowMap(before.tables[name], keysFor[name]);
    const afterMap = rowMap(after.tables[name], keysFor[name]);
    for (const key of beforeMap.keys()) assert.ok(afterMap.has(key), name);
    const indexes = keysFor[name].map(key => after.tables[name].columns.indexOf(key));
    for (const row of after.tables[name].rows) {
      const previous = beforeMap.get(indexes.map(index => row[index]).join('\u0000'));
      if (!previous || JSON.stringify(row) === JSON.stringify(previous)) continue;
      assert.equal(row[playerIndex(after.tables[name])], probe.playerId, name);
    }
  }
  const beforeRounds = rowMap(before.tables.game_rounds, ['player_id', 'round_id']);
  const statusIndex = after.tables.game_rounds.columns.indexOf('status');
  const roundKey = ['player_id', 'round_id'].map(key => after.tables.game_rounds.columns.indexOf(key));
  let abandoned = 0;
  for (const row of after.tables.game_rounds.rows) {
    const previous = beforeRounds.get(roundKey.map(index => row[index]).join('\u0000'));
    if (!previous) continue;
    if (JSON.stringify(row) === JSON.stringify(previous)) continue;
    assert.equal(row[roundKey[0]], probe.playerId);
    const changed = row.map((value, index) => value === previous[index] ? -1 : index).filter(index => index >= 0);
    assert.deepEqual(changed, [statusIndex]);
    assert.equal(previous[statusIndex], 'active');
    assert.equal(row[statusIndex], 'abandoned');
    abandoned += 1;
  }
  const summary = {
    preserved: true,
    schemaVersion: after.userVersion,
    players: after.tables.players.rows.length,
    rounds: after.tables.game_rounds.rows.length,
    settlements: after.tables.round_settlements.rows.length,
    newSettlements: added('round_settlements').length,
    newRounds: added('game_rounds').length,
    abandonedProbeRounds: abandoned,
    newShareClaims: added('stamina_share_claims').length,
    probeScoreAndBeansRemainZero: true,
    productionScore28660Preserved: true,
  };
  console.log(JSON.stringify(summary));
}).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
