const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const files=require('./previous-cdn.json').files;
(async()=>{
 const results=[];
 for (const [k,v] of Object.entries(files)){
  assert.ok(/^remote\/music\/[0-9a-z./_-]+$/.test(k)&&!k.includes('..'));
  const url='https://cdn.tcjstory.cn/cocos-zyx/'+k;
  const r=await fetch(url,{redirect:'error',headers:{Referer:'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html'},signal:AbortSignal.timeout(20000)});
  assert.equal(r.status,200,k);
  const buf=Buffer.from(await r.arrayBuffer());
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex'),v.sha256,k);
  assert.equal(buf.length,v.bytes);
  results.push({url,...v});
 }
 fs.writeFileSync(path.join(__dirname,'cdn-verified.json'),JSON.stringify(results,null,2));
 console.log('verified',results.length);
})().catch(e=>{console.error(e.message);process.exitCode=1});
