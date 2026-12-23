const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');process.chdir(__dirname);
const read=n=>JSON.parse(fs.readFileSync(n+'.json')),sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const revision=sha('cities.json'),previous=sha('previous-cities.json'),content=read('cities'),wh=content.cities.find(c=>c.id==='beijing');
assert.equal(revision,'d3b1993f98af2d593f6d3287bb9f4f8b01aa5c68d553d6088dfa731049259936');assert.equal(previous,'97efa502b24a4d197b253afbaa26ad62ddd7ba4ad0f3fe27bd05771ac9922b73');
assert.deepEqual({...content,cities:content.cities.filter(c=>c.id!=='beijing')},read('previous-cities'));
const publicEndpoint=read('staging-live'),fundedIsolatedWallet=read('staging-wallet'),publicClient=read('staging-public-client'),fundedClient=read('staging-funded-client');
for(const check of [publicEndpoint,fundedIsolatedWallet]){
 assert.equal(check.revision,revision);assert.equal(check.entry,50);assert.equal(check.groups,30);
 assert.equal(check.video.length,10);assert.deepEqual(check.video,wh.pricing.videoElements);assert.equal(check.caption,wh.caption);assert.equal(check.completionQuote,wh.completionQuote);
}
assert.equal(publicEndpoint.cdnVerified,50);assert.equal(fundedIsolatedWallet.paid,140);
assert.ok(fundedIsolatedWallet.reentry&&fundedIsolatedWallet.duplicateReceipts&&fundedIsolatedWallet.stars===30);
assert.ok(publicClient.frozenLoads>=1&&read('staging-caption').frozenLoads>=1&&fundedClient.frozenLoads>=2&&fundedClient.reentry&&fundedClient.paidPassAndFirstUnlock);
assert.equal(publicClient.bundleSha256,fundedClient.bundleSha256);
const image='sha256:b3038b9027190696dbf9e742439b39f359e2fa2d322e3b5e307fb41c2cbe13fb';
const checks=read('cocos/results');assert.deepEqual(checks.failures,[]);
for (const size of ['small','large']){const r=read('play-'+size);assert.ok(r.stars===30&&r.paid===140&&r.simulatedVideos===10&&r.completionVisible&&r.shareCard&&r.continued&&r.freshSave)} assert.equal(read('transition').rollbackAndReactivation,true);assert.ok(checks.results.length===9 && checks.homeResults.length===4 && checks.homeResults.every(r=>Object.keys(r.captures).length===4));const receipt={revision,previous,image,acceptedAt:new Date().toISOString(),publicEndpoint,fundedIsolatedWallet,publicClient,fundedClient,publicCaptionVisible:true,priorCitiesIdentical:true,sourceTree:read('source-verified').treeSha256,compositingSamples:checks.results.length,homeSamples:checks.homeResults.length,clientUpdate:false};
fs.writeFileSync('staging-accepted.json',JSON.stringify(receipt,null,2)+'\n');console.log({revision,groups:wh.order.length,cdn:publicEndpoint.cdnVerified,paid:fundedIsolatedWallet.paid,stars:fundedIsolatedWallet.stars,reentry:fundedClient.reentry});
