const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {digest,encode,activate,activeRevision,readRelease}=require('../../../server/src/footprints-release');
const {validateContent,readContentSource,prepareCities}=require('../../../server/src/footprints-cities');
const p=f=>path.join(__dirname,f);
const prior=fs.readFileSync(p('../20261209-guangzhou-content/cities.json'));
const record=require('../20261209-guangzhou-content/production-readback.json');
const release=JSON.parse(prior),src=readContentSource();
assert.equal(digest(prior),record.revision);
assert.deepEqual(release.cities.map(c=>c.id),record.cities);
assert.deepEqual(src.cities.filter(c=>!c.trialOnly),release.cities);
assert.equal(release.towns['华北'].split(' ')[0],'北京');
const bj=src.cities.find(c=>c.id==='beijing');
assert.equal(bj.trialOnly,true);
delete bj.trialOnly;
release.cities.push(bj);
validateContent(release);
const game=prepareCities(undefined,{content:release}).published.get('beijing');
assert.equal(game.entryCost,50);
const prices=game.unlocks.map(g=>g.beanCost);
assert.deepEqual(prices.toSorted((a,b)=>a-b),[...Array(10).fill(0),...Array(10).fill(4),...Array(10).fill(5)]);
const art=fs.readFileSync(p('../../../server/src/footprints-art/v4/beijing/manifest.json'));
assert.deepEqual(bj.art,JSON.parse(art));
const bytes=encode(release),revision=digest(bytes),store=p('content');
const evidence={stage:'review-candidate',revision,previous:record.revision,priorCitiesIdentical:true,cityIds:release.cities.map(c=>c.id),
 city:bj.id,caption:bj.caption,completionQuote:bj.completionQuote,entryCost:game.entryCost,decorationCount:prices.length,
 decorationCost:prices.reduce((a,b)=>a+b,0),video:bj.pricing.videoElements,artSha256:digest(art),artFiles:Object.keys(bj.art.files).length,
 artBytes:Object.values(bj.art.files).reduce((s,f)=>s+f.bytes,0),masterSha256:digest(fs.readFileSync(p('../../../docs/art-sources/utopia-beijing-20261209/v10/hutong-to-guomao.png')))};
process.env.FOOTPRINTS_CDN='0';
(async()=>{
 if(fs.existsSync(p('cities.json')))assert.equal(digest(fs.readFileSync(p('cities.json'))),revision);
 if(!activeRevision(store))await activate(store,prior,record.revision);
 await activate(store,bytes,revision);
 assert.deepEqual(readRelease(store,activeRevision(store)),release);
 fs.writeFileSync(p('cities.json'),bytes);
 fs.writeFileSync(p('source-verified.json'),JSON.stringify(evidence,null,2)+'\n');
 console.log(evidence);
})().catch(e=>{console.error(e);process.exitCode=1});
