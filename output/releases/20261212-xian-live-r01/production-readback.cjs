const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const { prepareCities } = require('/app/src/footprints-cities');
(async () => {
  const root = '/app/data/footprints-content/';
  const bytes = fs.readFileSync(root + 'active');
  const revision = hash(bytes), previous = 'd3b1993f98af2d593f6d3287bb9f4f8b01aa5c68d553d6088dfa731049259936';
  assert.equal(revision,'9d6c4b688586c75095daf2b2f0df8739db5a2f9fcf2ef4b84ed6acf90c8dac67');
  const content = JSON.parse(bytes);
  assert.deepEqual({...content, cities: content.cities.filter(c => c.id !== 'xian')}, JSON.parse(fs.readFileSync(root + previous + '.json')));
  const {published} = prepareCities(undefined, {content});
  const city = published.get('xian'), manifest = city.art.files;
  assert.equal(published.size,9);assert.equal(Object.keys(manifest).length,50);assert.equal(city.region,"西北");const api = 'https://api.tcjstory.cn/v1/cocos-zyx';
  const health = (await (await fetch(api + '/health')).json()).data;
  const res = await fetch(api + '/footprints');
  assert.equal(health.apiVersion,43);assert.equal(health.schemaVersion,17);assert.equal(res.status,401);
  assert.equal(res.headers.get('x-footprints-revision'),revision);
  for(const [key,value] of Object.entries({"caption": "大唐三百年，没认错，额就是长安！", "completionQuote": "再过千百年，咱都藏到脚底下这片土里咧。\n还愁个啥嘛？眼下最要紧的，就是好好咥碗面！"}))assert.equal(city[key],value); assert.equal(city.entryCost,50); assert.equal(city.unlocks.length,26);
  const cost = city.unlocks.reduce((n,g)=>n+g.beanCost,0); assert.equal(cost,130);
  const video = city.unlocks.filter(g=>g.unlockMethod==='video').map(g=>g.id);assert.equal(video.length,8);
  for (const [file,meta] of Object.entries(manifest)) {
    const asset=await fetch('https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/xian/'+file,{headers:{Referer:'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html'},signal:AbortSignal.timeout(20000)});
    assert.ok(asset.ok);const bytes=Buffer.from(await asset.arrayBuffer());assert.equal(bytes.length,meta.bytes);assert.equal(hash(bytes),meta.sha256);
  }
  console.log(JSON.stringify({environment:'production',checkedAt:new Date().toISOString(),revision,previous,priorCitiesIdentical:true,api:health.apiVersion,schema:health.schemaVersion,cities:[...published.keys()],caption:city.caption,completionQuote:city.completionQuote,entryCost:city.entryCost,decorationCost:cost,unlocks:city.unlocks.length,video,cdnVerified:Object.keys(manifest).length,publicRevision:res.headers.get('x-footprints-revision'),publicFootprintsWithoutWechatLogin:res.status},null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
