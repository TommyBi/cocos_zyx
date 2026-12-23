const fs = require('node:fs');
const initSqlJs = require('/app/node_modules/sql.js');
const { migrateSchema } = require('/app/src/schema');

initSqlJs().then(async SQL => {
  const db = new SQL.Database(fs.readFileSync('/audit/before.sqlite'));
  migrateSchema(db);
  fs.writeFileSync('/audit/simulated.sqlite', Buffer.from(db.export()));
  console.log('simulated');
}).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
