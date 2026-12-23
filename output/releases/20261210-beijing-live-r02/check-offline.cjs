const {chromium}=require('/Users/liuyang/.npm/_npx/9833c18b2d85bc59/node_modules/playwright'),fs=require('fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('url');
(async()=>{const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--mute-audio']});try{
const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}),errors=[];
p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',r=>errors.push(r.url()));p.setDefaultTimeout(6000);
const urls=['/Users/liuyang/Documents/private/cocos_zyx/docs/art-sources/utopia-beijing-20261209/v12/guide.html',__dirname+'/unpacked/beijing/index.html'];
for(const url of urls){
 await p.goto(pathToFileURL(url).href);await p.waitForFunction(()=>document.getElementById('art').naturalWidth===1882);
 assert.equal(await p.locator('#count').textContent(),'51 / 51 处');
 for(const phrase of ['鸟巢','水立方','国贸新老楼群']){await p.locator('#search').fill(phrase);assert.match(await p.locator('#title').textContent(),new RegExp(phrase));}
 await p.getByText('预览解锁过程').click();await p.waitForSelector('#locks button');assert.equal(await p.locator('#locks button').count(),3);await p.locator('#full').click();await p.waitForFunction(()=>document.getElementById('count').textContent==='30 / 30');assert.equal(await p.locator('#how').textContent(),require('./revision.json').completionQuote);
 console.log('guide, new landmarks and ending verified',url.split('/').slice(-2).join('/'));
}
assert.deepEqual(errors,[]);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
