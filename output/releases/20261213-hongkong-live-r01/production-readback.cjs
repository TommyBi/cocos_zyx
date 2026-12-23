const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const { prepareCities } = require('/app/src/footprints-cities');
(async () => {
  const root = '/app/data/footprints-content/';
  const bytes = fs.readFileSync(root + 'active');
  const revision = hash(bytes), previous = '9d6c4b688586c75095daf2b2f0df8739db5a2f9fcf2ef4b84ed6acf90c8dac67';
  assert.equal(revision,'c31d9e4ac9efa7a47849f58a383abadbdb223b7fcad4d4fdcdcd2e96bb8087c2');
  const content = JSON.parse(bytes);
  assert.deepEqual({...content, cities: content.cities.filter(c => c.id !== 'hongkong')}, JSON.parse(fs.readFileSync(root + previous + '.json')));
  const {published} = prepareCities(undefined, {content});
  const city = published.get('hongkong'), manifest = city.art.files;
  assert.equal(published.size,10);assert.equal(Object.keys(manifest).length,48);assert.equal(city.region,"港澳台");const api = 'https://api.tcjstory.cn/v1/cocos-zyx';
  const health = (await (await fetch(api + '/health')).json()).data;
  const res = await fetch(api + '/footprints');
  assert.equal(health.apiVersion,43);assert.equal(health.schemaVersion,17);assert.equal(res.status,401);
  assert.equal(res.headers.get('x-footprints-revision'),revision);
  for(const [key,value] of Object.entries({"caption": "饮杯奶茶食个包，乜都过得去", "completionQuote": "做人呢，最紧要开心。\n你饿唔饿？我煮个面俾你食吖"}))assert.equal(city[key],value); assert.equal(city.entryCost,50); assert.equal(city.unlocks.length,22);
  const cost = city.unlocks.reduce((n,g)=>n+g.beanCost,0); assert.equal(cost,90);
  const video = city.unlocks.filter(g=>g.unlockMethod==='video').map(g=>g.id);assert.equal(video.length,7);
  for (const [file,meta] of Object.entries(manifest)) {
    const asset=await fetch('https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/hongkong/'+file,{headers:{Referer:'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html'},signal:AbortSignal.timeout(20000)});
    assert.ok(asset.ok);const bytes=Buffer.from(await asset.arrayBuffer());assert.equal(bytes.length,meta.bytes);assert.equal(hash(bytes),meta.sha256);
  }
  console.log(JSON.stringify({environment:'production',checkedAt:new Date().toISOString(),revision,previous,priorCitiesIdentical:true,api:health.apiVersion,schema:health.schemaVersion,cities:[...published.keys()],caption:city.caption,completionQuote:city.completionQuote,entryCost:city.entryCost,decorationCost:cost,unlocks:city.unlocks.length,video,cdnVerified:Object.keys(manifest).length,publicRevision:res.headers.get('x-footprints-revision'),publicFootprintsWithoutWechatLogin:res.status},null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
