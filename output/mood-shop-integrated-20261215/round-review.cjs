// Offline reproduction of receipt lifetime and malformed action handling. No network or existing player data.
const assert=require('node:assert/strict');
const {registerNight}=require('../../server/src/nightActivity');
(async()=>{
 const SQL=await require('../../server/node_modules/sql.js')();
 const db=new SQL.Database();
 require('../../server/src/schema').migrateSchema(db);
 let clock=100000;
 const routes={};
 const run=(sql,args=[])=>db.run(sql,args);
 const get=(sql,args=[])=>{const stmt=db.prepare(sql);try{stmt.bind(args);if(stmt.step())return stmt.getAsObject()}finally{stmt.free()}};
 run("INSERT INTO players(player_id,device_id,token,created_at,updated_at) VALUES ('local','local','local',1,1)");
 registerNight({app:{post:(k,h)=>routes[k.split('/').pop()]=h},get,run,now:()=>clock,
   authenticate:()=>({player_id:'local'}),safeProfile:()=>({playerId:'local'}),ensurePersisted:()=>{},
   withTransaction:fn=>{run('BEGIN');try{const v=fn();run('COMMIT');return v}catch(e){run('ROLLBACK');throw e}},
   ok:(r,data)=>r.data=data,fail:(r,msg,status,code)=>r.data={status,code},audit:()=>{}});
 const call=(k,body)=>{const res={locals:{}};routes[k]({body},res);return res.data};
 const {roundId,version}=call('start',{});clock+=1500;
 const params={roundId,version,reward:'hole'};
 const receipt=call('video',params);clock=receipt.minClaimAt+100;
 // Same database write as the already confirmed receipt in review-after.log.
 run('UPDATE reward_intents SET completed_at=? WHERE intent_id=?',[clock,receipt.intentId]);
 clock=receipt.expiresAt+1000;
 const second=call('video',params);
 const result=call('step',{roundId,version,action:{type:'reward',reward:'hole',intentId:second.intentId}});
 console.log('confirmed, not consumed, returned after expiry',{sameId:receipt.intentId===second.intentId,completed:second.completed,expired:second.expiresAt<clock,result});
 assert.equal(second.completed,true);assert.equal(result.code,'REWARD_PROOF_INVALID');
 const missing=call('step',{roundId,version});
 console.log('missing action',missing);
 assert.equal(missing.status,500);
 db.close();
})().catch(e=>{console.error(e);process.exitCode=1});
