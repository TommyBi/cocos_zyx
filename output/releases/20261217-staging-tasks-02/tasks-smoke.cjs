'use strict';
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
let token;
async function request(route, body, status=200) {
 const res=await fetch('https://staging-api.tcjstory.cn/v1/cocos-zyx/'+route, {method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(route.startsWith('tasks')?{'X-Daily-Tasks':'2'}:{}),'X-Client-Version':'2026.12.17.02',...(token?{Authorization:'Bearer '+token}:{})},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(15000),redirect:'error'});
 assert.equal(res.status,status,route+' '+res.status);
 const envelope=await res.json();
 return status===200?envelope.data:envelope.errorCode;
}
async function main(){
 const h=await request('health');
 assert.equal(h.apiVersion,44);
 assert.equal(h.schemaVersion,20);
 assert.ok(h.capabilities.includes('tasks-v1'));
 await request('tasks',undefined,401);
 await request('tasks/claim',{},401);
 const a=await request('players/bootstrap',{deviceId:'staging_tasks_'+randomUUID().replace(/-/g,''),securityProtocol:1,clientVersion:'2026.12.17.02'});
 token=a.token;assert.ok(token);
 const initial=await request('tasks');
 const {day,checkin,beginner,daily,profile}=initial;
 assert.deepEqual(checkin.rewards,[1,2,3,4,5,6,10]);
 assert.equal(checkin.signed,false);assert.equal(checkin.day,1);
 assert.equal(beginner.id,'beginner-clear-1');
 assert.equal(daily.length,6);
 const goals={rounds:3,score:3000,collect:300};
 assert.equal(new Set(daily.slice(0,2).map(t=>t.kind)).size,2);
 for(const t of daily.slice(0,2)){assert.ok(t.kind in goals);assert.equal(t.target,goals[t.kind]);assert.equal(t.reward,1);assert.equal(t.progress,0);}
 assert.equal(daily.reduce((s,d)=>s+d.reward,0),10);
 assert.deepEqual(daily.slice(2).map(d=>[d.kind,d.target,d.reward,d.progress]),[['clear',500,2,0],['bomb',100,2,0],['element',5,2,0],['night',5,2,0]]);
 const claim=(id,code=200,forDay=day)=>request('tasks/claim',{day:forDay,id},code);
 assert.equal(await claim('checkin',409,'2000-01-01'),'TASK_DAY_CHANGED');
 for(const t of [beginner,...daily])assert.equal(await claim(t.id,409),'TASK_NOT_READY');
 const pair=await Promise.all([claim('checkin'),claim('checkin')]);
 assert.deepEqual(pair.map(t=>t.awardedBeans).sort(),[0,1]);
 assert.ok(pair.every(r=>r.daily.length===6));
 const roundtrip=await request('tasks');
 assert.equal(roundtrip.profile.moodBeanBalance,profile.moodBeanBalance+1);
 assert.equal(roundtrip.checkin.total,1);assert.ok(roundtrip.checkin.signed);
 assert.equal((await claim('checkin')).awardedBeans,0);
 console.log(JSON.stringify({passed:true,day,apiVersion:h.apiVersion,authenticated:true,beginner:beginner.id,checkin:checkin.rewards,duplicateSafe:true,notReadyDenied:true,expiredDenied:true,daily:daily.map(({id,target,reward})=>({id,target,reward}))}));
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
