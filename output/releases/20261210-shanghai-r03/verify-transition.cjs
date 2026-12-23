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
    const sh='/footprints/cities/shanghai';
    const cq='/footprints/cities/chongqing';
    assert.equal(activeRevision(store),revision);
    try {
        await select(previous);
        token=(await request('/players/bootstrap',{deviceId:'device_test_sh_'+randomUUID()})).token;
        await request('/debug/profile',{moodBeanBalance:200,totalMoodBeans:200});
        await request(sh,undefined,true,404);
        await request(cq+'/unlocks',{elementId:'restaurant-sign',expectedBeanCost:1});
        await select(revision);
        assert.deepEqual((await request(cq)).unlocked,['restaurant-sign']);
        const purchase={expectedBeanCost:50};
        const [first,retried]=await Promise.all([request(sh+'/pass',purchase),request(sh+'/pass',purchase)]);
        assert.ok(first.owned && retried.owned);
        const legacy=await request(sh,undefined,false);
        const cats='promenade-grooming-cats';
        assert.equal(legacy.prices[cats],3);
        const unlock={elementId:cats,expectedBeanCost:legacy.prices[cats]};
        await Promise.all([request(sh+'/unlocks',unlock,false),request(sh+'/unlocks',unlock,false)]);
        const paid=await request(sh);
        assert.deepEqual(paid.unlocked,[cats]);
        assert.equal(paid.profile.moodBeanBalance,146);
        assert.equal(paid.profile.footprintStars,2);
        await select(previous);
        await request(sh,undefined,true,404);
        assert.deepEqual((await request(cq)).unlocked,['restaurant-sign']);
        await select(revision);
        const restored=await request(sh);
        assert.ok(restored.owned);
        assert.deepEqual(restored.unlocked,[cats]);
        assert.equal(restored.profile.moodBeanBalance,146);
        assert.equal(restored.profile.footprintStars,2);
        console.log(JSON.stringify({environment:'local',previous,revision,priorCityProgress:true,concurrentPassAndUnlockDebitedOnce:true,legacyPaidVideoPointRestored:true,rollbackAndReactivation:true,finalBalance:146,stars:2},null,2));
    } finally {
        if(activeRevision(store)!==revision) await select(revision);
    }
})().catch(error=>{ console.error(error);process.exitCode=1; });
