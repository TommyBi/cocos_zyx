const {randomUUID,createHash}=require('node:crypto');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const root='https://staging-api.tcjstory.cn/v1/cocos-zyx';
const fixture=process.env.HK_QA_API;
const base=fixture||root;
if(fixture)assert.match(fixture,/^http:\/\/127\.0\.0\.1:\d+\/v1\/cocos-zyx$/);
const bytes=fs.readFileSync(path.join(__dirname,'cities.json')),rev=createHash('sha256').update(bytes).digest('hex');
const city=JSON.parse(bytes).cities.find(c=>c.id==='hongkong');
const route='/footprints/cities/hongkong';
let token;
async function req(endpoint,body,status=200){
  const r=await fetch(base+endpoint,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Footprints-Video':'1','X-Client-Version':'2026.12.04.01',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(25000)});
  const v=await r.json();assert.equal(r.status,status,endpoint+' '+v.errorCode);
  if(endpoint.startsWith('/footprints'))assert.equal(r.headers.get('x-footprints-revision'),rev);
  return r.ok?v.data:v;
}
(async()=>{
  const deviceId='staging_hongkong_qa_'+randomUUID();
  const {token:session}=await req('/players/bootstrap',{deviceId});token=session;
  const directory=await req('/footprints');
  const cities=directory.cities.filter(c=>c.available);
  assert.deepEqual(cities.map(c=>c.id),['chongqing','chengdu','kunming','guiyang','shanghai','guangzhou','beijing','wuhan','xian','hongkong']);
  const listed=cities.find(c=>c.id==='hongkong');
  assert.equal(listed.caption,city.caption);assert.equal(listed.completionQuote,city.completionQuote);
  assert.equal(listed.total,22);assert.equal(directory.routes.find(r=>r.region==='港澳台').ready,true);assert.equal(listed.entryCost,50);
  const detail=await req(route);
  assert.deepEqual(detail.scene.unlocks.map(g=>g.id),city.order);
  assert.deepEqual(detail.scene.unlocks.filter(g=>g.unlockMethod==='video').map(g=>g.id),city.pricing.videoElements);
  assert.equal(detail.scene.artRoot,'https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/hongkong');
  const result={checkedAt:new Date().toISOString(),revision:rev,environment:fixture?'staging-image-isolated-wallet':'staging',caption:listed.caption,completionQuote:listed.completionQuote,entry:listed.entryCost,groups:listed.total,video:city.pricing.videoElements};
  if(!fixture){
    assert.equal((await req(route+'/pass',{expectedBeanCost:50},409)).errorCode,'BEANS_INSUFFICIENT');
    assert.equal((await req(route)).owned,false);
    const manifest=city.art.files;
    for(const [name,meta] of Object.entries(manifest)){
      const r=await fetch(detail.scene.artRoot+'/'+name,{headers:{Referer:'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html'},signal:AbortSignal.timeout(20000)});
      assert.ok(r.ok,name);const raw=Buffer.from(await r.arrayBuffer());assert.equal(raw.length,meta.bytes);assert.equal(createHash('sha256').update(raw).digest('hex'),meta.sha256);
    }
    result.cdnVerified=Object.keys(manifest).length;
  }else{
    await req('/debug/profile',{moodBeanBalance:180,totalMoodBeans:180});
    let state=await req(route+'/pass',{expectedBeanCost:50});assert.equal(state.profile.moodBeanBalance,130);
    assert.deepEqual(state.available,city.order.slice(0,3));assert.equal((await req(route+'/visits',{})).activeCityId,'hongkong');
    let paid=50;assert.equal(city.pricing.videoElements.length,7);
    for(const id of city.order){
      const cost=state.prices[id];assert.equal(state.available[0],id);let intentId;
      if(city.pricing.videoElements.includes(id)){
        assert.equal(cost,0);
        const intent=await req(route+'/video-intents',{elementId:id});
        await new Promise(r=>setTimeout(r,Math.max(0,intent.minClaimAt-Date.now()+120)));
        assert.ok((await req('/games/reward-intents/complete',{intentId:intent.intentId})).completed);
        intentId=intent.intentId;
      }
      const purchase={elementId:id,expectedBeanCost:cost,intentId};
      state=await req(route+'/unlocks',purchase);paid+=cost;
      assert.equal(state.profile.moodBeanBalance,180-paid);assert.equal(state.profile.footprintStars,state.unlocked.length);
      if(id===city.order[0]||id===city.order.at(-1)) assert.ok((await req(route+'/unlocks',purchase)).duplicate);
    }
    assert.equal(paid,140);assert.equal(state.profile.footprintStars,22);
    const reenter=await req(route);assert.deepEqual([...reenter.unlocked].sort(),[...city.order].sort());
    assert.equal((await req('/footprints/home')).glimpse.cityId,'hongkong');
    Object.assign(result,{paid,stars:22,duplicateReceipts:true,reentry:true});
  }
  console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
