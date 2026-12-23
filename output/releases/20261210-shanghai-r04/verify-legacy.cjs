const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { activate, activeRevision } = require('../../../server/src/footprints-release');
const { previous, revision } = require('./source-verified.json');
const store = path.join(__dirname,'content');
const api='http://127.0.0.1:7649/v1/cocos-zyx';
process.env.FOOTPRINTS_CDN = '0';
let token;
async function request(route, body, video=true, expected=200) {
    const headers = {'content-type':'application/json'};
    if (token) headers.authorization = 'Bearer '+token;
    if (video) headers['X-Footprints-Video']='1';
    const response = await fetch(api+route, {method:body?'POST':'GET', body:JSON.stringify(body),headers});
    assert.equal(response.status,expected,route);
    if (route.startsWith('/footprints')) {
        assert.equal(response.headers.get('x-footprints-revision'),activeRevision(store));
    }
    return (await response.json()).data;
}
async function select(hash) {
    await activate(store,fs.readFileSync(path.join(store,hash+'.json')),hash,true);
}

(async()=>{
 const route='/footprints/cities/shanghai',old=path.resolve(__dirname,'../20261210-shanghai-r03');
 const former=require(old+'/source-verified.json').revision;
 const file=fs.readFileSync(old+'/cities.json');
 const legacy=require(old+'/cities.json').cities.find(c=>c.id==='shanghai');
 const latest=require('./cities.json').cities.find(c=>c.id==='shanghai');
 try {
   await select(previous);
   await activate(store,file,former);
   token=(await request('/players/bootstrap',{deviceId:'test_old_sh_'+randomUUID()})).token;
   await request('/debug/profile',{moodBeanBalance:400,totalMoodBeans:400});
   await request(route+'/pass',{expectedBeanCost:50});
   for (const elementId of legacy.order) {
     const c=await request(route,undefined,false);
     assert.ok(c.available.includes(elementId));
     await request(route+'/unlocks',{elementId,expectedBeanCost:c.prices[elementId]},false);
   }
   const prev=await request(route);
   assert.equal(prev.profile.footprintStars,14);assert.equal(prev.profile.moodBeanBalance,260);
   await activate(store,fs.readFileSync(path.join(__dirname,'cities.json')),revision);
   const upgraded=await request(route);
   assert.equal(upgraded.profile.moodBeanBalance,260);
   assert.equal(upgraded.profile.footprintStars,14);
   assert.deepEqual(new Set(upgraded.unlocked),new Set(legacy.order));
   const remaining=latest.order.filter(id=>!legacy.order.includes(id));
   assert.equal(remaining.length,16);assert.deepEqual(upgraded.available,remaining.slice(0,3));
   const first=remaining[0];
   const price=(await request(route,undefined,false)).prices[first];
   await request(route+'/unlocks',{elementId:first,expectedBeanCost:price},false);
   const progressed=await request(route);assert.equal(progressed.profile.footprintStars,15);assert.equal(progressed.profile.moodBeanBalance,260-price);
   console.log(JSON.stringify({previousTrial:former,revision,owned:true,oldStars:14,starsAfterUpgrade:14,balancePreserved:true,remaining:16,firstNewItem:first,canContinue:true},null,2));
 } finally { if(activeRevision(store)!==revision) await select(revision); }
})().catch(e=>{console.error(e);process.exitCode=1});
