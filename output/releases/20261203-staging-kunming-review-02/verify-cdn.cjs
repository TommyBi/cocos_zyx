const fs=require('fs'), crypto=require('crypto'), assert=require('node:assert/strict');
const previous='output/releases/20261203-staging-footprints-video-review-01',e='output/releases/20261203-staging-kunming-review-02';
(async()=>{
 for(const group of ['music','footprints-music','chongqing','chengdu','kunming']){
  const name='cdn-'+group+'.json',files=group==='kunming' ? Object.entries(require(process.cwd()+'/server/src/footprints-art/v4/kunming/manifest.json').files).map(([name,info])=>({...info,file:'footprints/v4/kunming/'+name})) : JSON.parse(fs.readFileSync(previous+'/'+name)).files;
  for(let i=0;i<files.length;i+=5) await Promise.all(files.slice(i,i+5).map(async f=>{
   const r=await fetch('https://cdn.tcjstory.cn/cocos-zyx/'+f.file,{headers:{Referer:'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html'},signal:AbortSignal.timeout(25000)});
   assert.equal(r.status,200,f.file);const body=Buffer.from(await r.arrayBuffer());assert.equal(body.length,f.bytes); assert.equal(crypto.createHash('sha256').update(body).digest('hex'),f.sha256,f.file);
  }));
  fs.writeFileSync(e+'/'+name,JSON.stringify({verified:files.length,checkedUtc:new Date().toISOString(),files},null,2)+'\n');console.log(group,files.length);
 }
})().catch(e=>{console.error(e.message);process.exitCode=1});
