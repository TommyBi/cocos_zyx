const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const origin='http://127.0.0.1:7629';
const city=require('../../server/src/footprints-content/shanghai.json');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
 const page=await context.newPage();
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
  return page.evaluate(async()=>{const r=await fetch('/v1/cocos-zyx/footprints/cities/shanghai',{headers:{authorization:'Bearer '+localStorage.getItem('zyx_cloud_token'),'X-Footprints-Video':'1'}});return (await r.json()).data});
 }
 try{
  await page.goto(origin+'/footprints-v4.html?city=shanghai');await tap('footprintsEntry');
  await page.waitForFunction(()=>window.panel()?.city&&!window.panel().loading);await tap('footprintsRouteTab-华东');
  await page.waitForFunction(()=>window.panel()?.city?.id==='shanghai'&&!window.panel().loading);
  assert.equal((await status()).profile.moodBeanBalance,180);assert.equal((await status()).owned,false);
  await tap('footprintsCityAction');await page.waitForFunction(()=>window.panel()?.city?.owned&&!window.panel().busy);
  await tap('footprintsCityAction');await page.waitForFunction(()=>window.findNode('footprintsExploreHud')?.opacity===255);
  const order = [...city.order]; [order[0],order[2]]=[order[2],order[0]]; [order[11],order[13]]=[order[13],order[11]];
  for(const id of order){
   console.error('点亮',id);await tap('footprintLock-'+id);
   if(city.pricing.videoElements.includes(id))await tap('button_模拟观看完成');
   await page.waitForFunction(id=>window.panel()?.canvas?.data.unlocked.includes(id),id);
  }
  await page.waitForFunction(()=>window.findNode('footprintsCompletionQuote'));
  const end=await status(); assert.equal(new Set(end.unlocked).size,14);assert.equal(end.profile.moodBeanBalance,40);assert.equal(end.profile.footprintStars,14);assert.equal(end.unlocked.length,14);
  await page.waitForFunction(()=>{const q=window.findNode('footprintsCompletionQuote');return q?.children.filter(n=>n.getComponent(cc.Label)?.string?.trim()&&n.opacity>150).length>=20});
  await page.screenshot({path:path.join(__dirname,'preview-completed.png')});
  await page.goto(origin+'/footprints-v4.html?city=shanghai');await tap('footprintsEntry');
  await page.waitForFunction(()=>window.panel()?.city?.id==='shanghai'&&window.panel().city.count===14);
  await page.goto(origin+'/footprints-v4.html?city=shanghai&fresh=1');await tap('footprintsEntry');await page.waitForFunction(()=>window.panel()?.city&&!window.panel().loading);
  const fresh=await status();assert.equal(fresh.profile.moodBeanBalance,180);assert.equal(fresh.owned,false);assert.equal(fresh.unlocked.length,0);
  console.log(JSON.stringify({city:'shanghai',paid:140,stars:14,simulatedVideos:3,completionVisible:true,continued:true,freshSave:true},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
