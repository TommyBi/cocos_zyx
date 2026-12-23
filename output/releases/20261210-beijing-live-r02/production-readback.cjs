const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const { prepareCities } = require('/app/src/footprints-cities');
(async () => {
  const root = '/app/data/footprints-content/';
  const bytes = fs.readFileSync(root + 'active');
  const revision = hash(bytes), previous = '97efa502b24a4d197b253afbaa26ad62ddd7ba4ad0f3fe27bd05771ac9922b73';
  assert.equal(revision,'d3b1993f98af2d593f6d3287bb9f4f8b01aa5c68d553d6088dfa731049259936');
  const content = JSON.parse(bytes);
  assert.deepEqual({...content, cities: content.cities.filter(c => c.id !== 'beijing')}, JSON.parse(fs.readFileSync(root + previous + '.json')));
  const {published} = prepareCities(undefined, {content});
  const city = published.get('beijing'), manifest = city.art.files;
  assert.equal(published.size,8);assert.equal(Object.keys(manifest).length,50);assert.equal(city.region,"华北");const api = 'https://api.tcjstory.cn/v1/cocos-zyx';
  const health = (await (await fetch(api + '/health')).json()).data;
  const res = await fetch(api + '/footprints');
  assert.equal(health.apiVersion,43);assert.equal(health.schemaVersion,17);assert.equal(res.status,401);
  assert.equal(res.headers.get('x-footprints-revision'),revision);
  for(const [key,value] of Object.entries({"caption":"北京！北京！","completionQuote":"在北京，工资一半给房东，一半给地铁\n剩下一点给‘再坚持一年’，朋友，生活要适当对自己好一点~"}))assert.equal(city[key],value); assert.equal(city.entryCost,50); assert.equal(city.unlocks.length,30);
  const cost = city.unlocks.reduce((n,g)=>n+g.beanCost,0); assert.equal(cost,90);
  const video = city.unlocks.filter(g=>g.unlockMethod==='video').map(g=>g.id);assert.equal(video.length,10);
  for (const [file,meta] of Object.entries(manifest)) {
    const asset=await fetch('https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/beijing/'+file,{headers:{Referer:'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html'},signal:AbortSignal.timeout(20000)});
    assert.ok(asset.ok);const bytes=Buffer.from(await asset.arrayBuffer());assert.equal(bytes.length,meta.bytes);assert.equal(hash(bytes),meta.sha256);
  }
  console.log(JSON.stringify({environment:'production',checkedAt:new Date().toISOString(),revision,previous,priorCitiesIdentical:true,api:health.apiVersion,schema:health.schemaVersion,cities:[...published.keys()],caption:city.caption,completionQuote:city.completionQuote,entryCost:city.entryCost,decorationCost:cost,unlocks:city.unlocks.length,video,cdnVerified:Object.keys(manifest).length,publicRevision:res.headers.get('x-footprints-revision'),publicFootprintsWithoutWechatLogin:res.status},null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
