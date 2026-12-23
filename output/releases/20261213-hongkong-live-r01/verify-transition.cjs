const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { activate, activeRevision } = require('../../../server/src/footprints-release');
const { previous, revision } = require('./revision.json');
const store = path.join(__dirname,'transition-content');
let api;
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
    const bj='/footprints/cities/hongkong';
    const cq='/footprints/cities/chongqing';
    process.env.NODE_ENV='development';process.env.ENABLE_GM_ROUTES='1';process.env.FOOTPRINTS_CONTENT_DIR=store;
    fs.mkdirSync(store,{recursive:true});
    fs.copyFileSync(path.join(__dirname,'previous-cities.json'),path.join(store,previous+'.json'));
    fs.copyFileSync(path.join(__dirname,'cities.json'),path.join(store,revision+'.json'));
    await activate(store,fs.readFileSync(path.join(__dirname,'cities.json')),revision,true);
    const app=await require('../../../server/src/index').start(path.join(process.env.T,'transition.sqlite'));
    const srv=await new Promise(resolve=>{const instance=app.listen(0,'127.0.0.1',()=>resolve(instance));});api='http://127.0.0.1:'+srv.address().port+'/v1/cocos-zyx';
    assert.equal(activeRevision(store),revision);
    try {
        await select(previous);
        token=(await request('/players/bootstrap',{deviceId:'device_test_xa_'+randomUUID()})).token;
        await request('/debug/profile',{moodBeanBalance:200,totalMoodBeans:200});
        await request(bj,undefined,true,404);
        await request(cq+'/unlocks',{elementId:'restaurant-sign',expectedBeanCost:1});
        await select(revision);
        assert.deepEqual((await request(cq)).unlocked,['restaurant-sign']);
        const purchase={expectedBeanCost:50};
        const [first,retried]=await Promise.all([request(bj+'/pass',purchase),request(bj+'/pass',purchase)]);
        assert.ok(first.owned && retried.owned);
        const legacy=await request(bj,undefined,false);
        const leaves='star-ferry-deck-lamp';
        assert.equal(legacy.prices[leaves],2);
        const unlock={elementId:leaves,expectedBeanCost:legacy.prices[leaves]};
        await Promise.all([request(bj+'/unlocks',unlock,false),request(bj+'/unlocks',unlock,false)]);
        const paid=await request(bj);
        assert.deepEqual(paid.unlocked,[leaves]);
        assert.equal(paid.profile.moodBeanBalance,147);
        assert.equal(paid.profile.footprintStars,2);
        await select(previous);
        await request(bj,undefined,true,404);
        assert.deepEqual((await request(cq)).unlocked,['restaurant-sign']);
        await select(revision);
        const restored=await request(bj);
        assert.ok(restored.owned);
        assert.deepEqual(restored.unlocked,[leaves]);
        assert.equal(restored.profile.moodBeanBalance,147);
        assert.equal(restored.profile.footprintStars,2);
        console.log(JSON.stringify({environment:'local',previous,revision,priorCityProgress:true,concurrentPassAndUnlockDebitedOnce:true,legacyPaidVideoPointRestored:true,rollbackAndReactivation:true,finalBalance:147,stars:2},null,2));
    } finally {
        try{if(activeRevision(store)!==revision) await select(revision);}finally{await new Promise(resolve=>srv.close(resolve));}
    }
})().catch(error=>{ console.error(error);process.exitCode=1; });
