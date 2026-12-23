const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const origin='http://127.0.0.1:7671';
const city=require('./cities.json').cities.find(city => city.id === 'harbin');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const compact = process.argv[2] === 'small';
 const viewport = compact ? {width:320,height:568} : {width:390,height:844};
 const context=await browser.newContext({viewport,deviceScaleFactor:2});
 const evidence = name => path.join(__dirname, name+'-'+viewport.width);
 const page=await context.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{ if(r.status()>=400) errors.push([r.status(),r.url()]); });
 page.on('pageerror',e=>console.error('pageerror',e.message));
 page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())});
 await context.addInitScript(()=>{
  window.findNode=function find(name,root=window.cc?.director?.getScene()){
   if(!root || (!(root instanceof cc.Scene)&&!root.activeInHierarchy))return null;
   if(root.name===name)return root;
   for(const c of root.children){const hit=find(name,c);if(hit)return hit;}return null;
  };
  window.panel=()=>window.findNode('footprintsOverlay')?._components.find(c=>Array.isArray(c.cities));
 });
 async function tap(name){
  await page.waitForFunction(n=>{const v=window.findNode(n);return v && v.getComponent(cc.Button)?.interactable!==false;},name);
  await page.evaluate(n=>window.findNode(n).emit(cc.Node.EventType.TOUCH_END,{getLocation:()=>cc.v2(),stopPropagation(){}}),name);
 }
 async function status(){
  return page.evaluate(async requireRevision=>{const r=await fetch('/v1/cocos-zyx/footprints/cities/harbin',{headers:{authorization:'Bearer '+localStorage.getItem('zyx_cloud_token'),'X-Footprints-Video':'1'}});if (r.headers.get('x-footprints-revision')!==requireRevision) throw new Error('Incorrect city snapshot'); return (await r.json()).data},require('./source-verified.json').revision);
 }
 try{
  await page.goto(origin+'/harbin.html?step=29&view=station');
  await page.waitForFunction(s=>window.panel()?.city?.id==='harbin' && window.findNode('footprintsCityCaption')?.getComponent(cc.Label)?.string===s,city.caption);
  await page.waitForFunction(()=>window.panel().canvas.full&&!window.panel().loading);
  assert.equal((await status()).unlocked.length,29);
  await page.screenshot({path:evidence('copy-intro')+'.png'});
  await tap('footprintsCityAction');
  await page.waitForFunction(()=>window.findNode('footprintsExploreHud')?.opacity===255 && !window.panel().busy);
  await tap('footprintLock-sophia-ice-pops');
  await page.waitForFunction(text=>window.findNode('footprintsCompletionQuote')?.children
    .filter(n=>n.opacity>=250).map(n=>n.getComponent(cc.Label)?.string||'').join('')===text,city.completionQuote);
  await page.screenshot({path:evidence('copy-end')+'.png'});
  await page.waitForFunction(()=>window.findNode('footprintsExploreShare')?.opacity===255);
  await page.screenshot({path:evidence('copy-footer')+'.png'});
  await tap('footprintsExploreShare');
  const card=page.locator('dialog img[alt="哈尔滨分享图"]');
  await card.waitFor({state:'visible'});
  const jpeg=await card.evaluate(async image=>{
    await image.decode();
    if (image.naturalWidth!==500 || image.naturalHeight!==400) throw new Error('Unexpected card size');
    return image.src;
  });
  assert.equal(await page.locator('dialog p').textContent(),city.caption);
  fs.writeFileSync(evidence('copy-share')+'.jpg', Buffer.from(jpeg.split(',')[1],'base64'));
  assert.equal((await status()).unlocked.length,30);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({viewport,caption:city.caption,completionQuote:city.completionQuote,share:true,stars:30}));
 }catch(error){await page.screenshot({path:evidence('copy-error')+'.png'});throw error;}
 finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
