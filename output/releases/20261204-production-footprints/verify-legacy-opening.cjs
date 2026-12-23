const fs=require('node:fs');
const assert=require('node:assert/strict');
const init=require('/app/node_modules/sql.js');
const {replayBoardEngine}=require('/app/src/replayBoardEngine');
async function check(){
 const SQL=await init();const db=new SQL.Database(fs.readFileSync('/audit/rehearsal.sqlite'));
 const stmt=db.prepare(`SELECT r.seed,r.is_tutorial,r.security_version,r.rules_version,r.difficulty_profile_json,
 c.actions_json,c.score,c.collected_blocks,
 (SELECT COUNT(*) FROM game_rounds prior WHERE prior.player_id=r.player_id AND prior.rowid<=r.rowid) AS ordinal
 FROM game_rounds r JOIN round_checkpoints c USING(player_id, round_id)
 WHERE r.status='active' AND r.rules_version=34 AND c.operation_count>=12 AND c.score>0
 ORDER BY c.updated_at DESC LIMIT 12`);
 let checked=0,returning=0;const openingCounts={};
 while(stmt.step()){
  const row=stmt.getAsObject(), profile=JSON.parse(row.difficulty_profile_json);
  assert.ok([10,15].includes(profile.openingActions));openingCounts[profile.openingActions]=(openingCounts[profile.openingActions]||0)+1;
  const replay=replayBoardEngine(row.seed,!!row.is_tutorial,JSON.parse(row.actions_json),row.rules_version,row.ordinal%5===0,true,false,row.security_version===1,profile);
  assert.equal(replay.valid,true);assert.equal(replay.score,row.score);assert.equal(replay.collectedMoodBeans,row.collected_blocks);
  checked++;if(row.ordinal>=6)returning++;
 }
 stmt.free();db.close();
 assert.ok(checked>0);console.log(JSON.stringify({checked,returning,openingCounts,source:'read-only-production-backup'}));
}
check().catch(e=>{console.error(e.message);process.exitCode=1});
