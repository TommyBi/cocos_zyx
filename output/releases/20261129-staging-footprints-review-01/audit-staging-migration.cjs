const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const initSqlJs = require('/app/node_modules/sql.js');
const { migrateSchema } = require('/app/src/schema');

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ident = name => '"' + name.replace(/"/g, '""') + '"';
const query = (db, sql) => db.exec(sql)[0]?.values || [];

async function main(beforePath, afterPath) {
  const SQL = await initSqlJs();
  const before = new SQL.Database(fs.readFileSync(beforePath));
  const after = new SQL.Database(fs.readFileSync(afterPath || beforePath));
  if (!afterPath) migrateSchema(after);
  for (const db of [before, after]) assert.deepEqual(query(db, 'PRAGMA integrity_check'), [['ok']]);
  assert.deepEqual(query(before, 'PRAGMA user_version'), [[13]]);
  assert.deepEqual(query(after, 'PRAGMA user_version'), [[15]]);

  const schema = db => query(db, "SELECT type, name, sql FROM sqlite_master ORDER BY type, name");
  const added = new Set(['footprint_unlocks', 'footprint_city_passes', 'footprint_journeys']);
  const oldObjects = schema(before);
  assert.deepEqual(schema(after).filter(row => oldObjects.some(existing => existing[1] === row[1])), oldObjects);
  const newTables = schema(after).filter(([type, name]) => type === 'table' && added.has(name));
  assert.equal(newTables.length, added.size);
  for (const [, name] of newTables) assert.deepEqual(query(after, `SELECT count(*) FROM ${ident(name)}`), [[0]], name);
  const tableNames = query(before, "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").flat();
  const summary = {};
  for (const table of tableNames) {
    const originalColumns = query(before, `PRAGMA table_info(${ident(table)})`);
    const upgradedColumns = query(after, `PRAGMA table_info(${ident(table)})`);
    assert.deepEqual(upgradedColumns, originalColumns, table);
    const projection = originalColumns.map(column => ident(column[1])).join(', ');
    const statements = `SELECT ${projection} FROM ${ident(table)}`;
    const originalRows = query(before, statements).map(row => JSON.stringify(row)).sort();
    const upgradedRows = query(after, statements).map(row => JSON.stringify(row)).sort();
    const checksum = hash(upgradedRows);
    assert.equal(checksum, hash(originalRows), `${table} data changed`);
    summary[table] = { rows: upgradedRows.length, sha256: checksum };
  }
  console.log(JSON.stringify({ preserved: true, integrity: 'ok', fromSchema: 13, toSchema: 15, tables: summary }));
}

main(process.argv[2], process.argv[3]).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
