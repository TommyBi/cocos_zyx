const assert = require('node:assert/strict'),fs=require('node:fs');
const {revision}=require('./revision.json');
const get=url=>fetch(url,{signal:AbortSignal.timeout(20000),redirect:'error'});
(async()=>{
 const [dawn, ...checks]=await Promise.all([get('https://api.tcjstory.cn/health'), ...['api','staging-api'].map(async host=>{
    const base='https://'+host+'.tcjstory.cn/v1/cocos-zyx/';
    const [health,anon]=await Promise.all([get(base+'health'),get(base+'footprints')]);
    const {apiVersion:api,schemaVersion:schema}=(await health.json()).data;
    assert.equal(health.status,200);assert.equal(api,43);assert.equal(schema,17);assert.equal(anon.status,401);
    assert.equal(anon.headers.get('x-footprints-revision'),revision);
    return {host,health:health.status,api,schema,anonymous:anon.status,revision,checkedAt:new Date().toISOString()};
 })]);
 assert.equal(dawn.status,200);
 fs.writeFileSync(__dirname+'/dawn-health.json',JSON.stringify({status:dawn.status,checkedAt:new Date().toISOString()})+'\n');
 console.log(JSON.stringify(checks,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1});
