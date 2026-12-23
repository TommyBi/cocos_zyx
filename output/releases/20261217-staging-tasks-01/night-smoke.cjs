'use strict';
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
let token;
async function request(route, body, status=200) {
 const res=await fetch('https://staging-api.tcjstory.cn/v1/cocos-zyx/'+route, {method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Client-Version':'2026.12.15.01',...(token?{Authorization:'Bearer '+token}:{})},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(15000),redirect:'error'});
 assert.equal(res.status,status,route+' '+res.status);
 const envelope=await res.json();
 return status===200?envelope.data:envelope.errorCode;
}
async function main(){
 const h=await request('health');
 assert.equal(h.schemaVersion,20);
 assert.ok(h.capabilities.includes('night-layers-v1'));
 await request('night/start',{},401);
 await request('night/leaderboard',undefined,401);
 const a=await request('players/bootstrap',{deviceId:'staging_night_'+randomUUID().replace(/-/g,''),securityProtocol:1});
 token=a.token;
 assert.ok(token);
 const debug=await fetch('https://staging-api.tcjstory.cn/v1/cocos-zyx/debug/night/start',{method:'POST',headers:{Authorization:'Bearer '+token}});
 assert.equal(debug.status,404);
 const ranking=await request('night/leaderboard');
 assert.ok(Array.isArray(ranking.list));
 const {roundId,level,version,total}=await request('night/start',{});
 assert.equal(level,1);assert.equal(total,9);assert.equal(version,0);
 const id={roundId,version};
 const v=await request('night/video',{...id,reward:'hole'});
 assert.deepEqual(await request('night/video',{...id,reward:'hole'}),v);
 const c={intentId:v.intentId,sessionToken:roundId};
 await wait(1100);
 assert.equal(await request('night/step',id,409),'NIGHT_BAD_ACTION');
 const reward={...id,action:{type:'reward',reward:'hole',intentId:v.intentId}};
 assert.equal(await request('night/step',reward,409),'REWARD_PROOF_INVALID');
 await wait(4300);
 assert.equal((await request('games/reward-intents/complete',c)).completed,true);
 assert.equal((await request('games/reward-intents/complete',c)).duplicate,true);
 const result=await request('night/step',reward);
 assert.equal(result.version,1);assert.deepEqual(await request('night/step',reward),result);
 const pick={roundId,version:1,action:{type:'pick',plate:0,pin:0}};
 const r=await request('night/step',pick);assert.equal(r.version,2);assert.deepEqual(await request('night/step',pick),r);
 assert.equal(await request('night/video',{...id,reward:'hole'},409),'NIGHT_STALE');
 console.log(JSON.stringify({passed:true,authentication:true,gmDisabled:true,level,total,nightRank:true,malformedActionDenied:true,unverifiedRewardDenied:true,confirmationRetry:true,rewardAppliedOnce:true,pickAppliedOnce:true,rankingEntryCreated:false,video:'server protocol only'}));
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
