const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const store=path.join(__dirname,'content');
Object.assign(process.env,{FOOTPRINTS_CDN:'0',FOOTPRINTS_CONTENT_DIR:store,FOOTPRINTS_ART_DIR:path.join(__dirname,'isolated/server/src/footprints-art/v4'),PREVIEW_PORT:'7664',PREVIEW_API_PORT:'8264',PREVIEW_BUILD_DIR:path.join(__dirname,'qa-game/web-mobile'),NODE_ENV:'development'});
const {activate,digest,encode}=require('../../server/src/footprints-release');
async function preview(){
 const content = require('../../server/src/footprints-cities').readContentSource();
 const bj=content.cities.find(c=>c.id==='beijing');
 const art=require('./isolated/server/src/footprints-art/v4/beijing/manifest.json');
 assert.deepEqual(art.elements.map(e=>e.id),bj.order);
 assert.deepEqual(art.window.sourceCrop,bj.art.window.sourceCrop);
 delete bj.trialOnly; bj.art=art;
 const bytes=encode(content),revision=digest(bytes);
 fs.writeFileSync(path.join(__dirname,'cities.json'),bytes);
 fs.mkdirSync(store,{recursive:true});
 await activate(store,bytes,revision);
 fs.writeFileSync(path.join(__dirname,'source-verified.json'),JSON.stringify({revision}));
 require('../../scripts/preview/footprints-v4.cjs');
}
preview().catch(error=>{console.error(error);process.exitCode=1});
