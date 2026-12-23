const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const origin='http://127.0.0.1:7632';
const city=require('./cities.json').cities.find(c=>c.id==='wuhan');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for (const pathName of (process.argv[2]?[process.argv[2]]:['table-first','family-first'])) {
 const context=await browser.newContext({viewport:pathName==='table-first'?{width:320,height:568}:{width:390,height:844},deviceScaleFactor:2});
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
  return page.evaluate(async()=>{const r=await fetch('/v1/cocos-zyx/footprints/cities/wuhan',{headers:{authorization:'Bearer '+localStorage.getItem('zyx_cloud_token'),'X-Footprints-Video':'1'}});return (await r.json()).data});
 }
 try{
  await page.goto(origin+'/footprints-v4.html?city=wuhan');await tap('footprintsEntry');
  await page.waitForFunction(()=>window.panel()?.city&&!window.panel().loading);await tap('footprintsRouteTab-华中');
  await page.waitForFunction(()=>window.panel()?.city?.id==='wuhan'&&!window.panel().loading);
  await page.waitForFunction(caption=>window.findNode('footprintsCityCaption')?.getComponent(cc.Label)?.string===caption,city.caption);
  await page.waitForTimeout(160);
  await page.screenshot({path:path.join(__dirname,'opening-'+pathName+'.png')});
  assert.equal((await status()).profile.moodBeanBalance,180);assert.equal((await status()).owned,false);
  await tap('footprintsCityAction');await page.waitForFunction(()=>window.panel()?.city?.owned&&!window.panel().busy);
  await tap('footprintsCityAction');await page.waitForFunction(()=>window.findNode('footprintsExploreHud')?.opacity===255);
  const order = [...city.order];
  if(pathName==='table-first') {order.splice(order.indexOf('mother-daughter-puddle'),1);order.splice(order.indexOf('hillside-tea-table')+1,0,'mother-daughter-puddle');}
  for(const id of order){
   console.error('点亮',id);await tap('footprintLock-'+id);
   if(city.pricing.videoElements.includes(id))await tap('button_模拟观看完成');
   await page.waitForFunction(id=>window.panel()?.canvas?.data.unlocked.includes(id),id);
   if(id===(pathName==='table-first'?'hillside-tea-table':'mother-daughter-puddle')){
    const partial=await status();assert.equal(partial.unlocked.includes(pathName==='table-first'?'mother-daughter-puddle':'hillside-tea-table'),false);
    await page.waitForTimeout(700);await page.screenshot({path:path.join(__dirname,pathName+'.png')});
   }
  }
  await page.waitForFunction(()=>window.findNode('footprintsCompletionQuote'));
  const end=await status(); assert.equal(await page.evaluate(()=>window.panel().city.completionQuote),city.completionQuote);assert.equal(new Set(end.unlocked).size,30);assert.equal(end.profile.moodBeanBalance,0);assert.equal(end.profile.footprintStars,30);assert.equal(end.unlocked.length,30);
  await page.waitForFunction(city=>{const q=window.findNode('footprintsCompletionQuote');return q?.children.filter(n=>n.getComponent(cc.Label)?.string?.trim()&&n.opacity>150).length>=city.completionQuote.replace(/\s/g,"").length},city);
  await page.screenshot({path:path.join(__dirname,pathName+'-quote.png')});
  await tap('footprintsExploreShare');
  const img=page.locator('#footprintsSharePreview img');
  await img.waitFor({state:'visible'});
  assert.equal(await page.locator('#footprintsSharePreview p').textContent(),city.caption);
  assert.deepEqual(await img.evaluate(el=>[el.naturalWidth,el.naturalHeight]),[500,400]);
  const card=Buffer.from((await img.getAttribute('src')).split(',')[1],'base64');
  fs.writeFileSync(path.join(__dirname,pathName+'-share.jpg'),card);
  await page.locator('#footprintsSharePreview button').click();
  await page.goto(origin+'/footprints-v4.html?city=wuhan');await tap('footprintsEntry');
  await page.waitForFunction(()=>window.panel()?.city?.id==='wuhan'&&window.panel().city.count===30);
  await tap('footprintsOverviewShare');
  await img.waitFor({state:'visible'});
  assert.equal(await page.locator('#footprintsSharePreview p').textContent(),city.caption);
  await page.locator('#footprintsSharePreview button').click();
  await tap('footprintsBack');
  await page.waitForFunction(()=>!window.panel());
  await tap('footprintsEntry');
  await page.waitForFunction(()=>window.panel()?.city?.id==='wuhan'&&window.panel().city.count===30);
  await page.goto(origin+'/footprints-v4.html?city=wuhan&fresh=1');await tap('footprintsEntry');await page.waitForFunction(()=>window.panel()?.city&&!window.panel().loading);
  const fresh=await status();assert.equal(fresh.profile.moodBeanBalance,180);assert.equal(fresh.owned,false);assert.equal(fresh.unlocked.length,0);
  const result={city:'wuhan',pathName,viewport:page.viewportSize(),caption:city.caption,completionQuote:city.completionQuote,paid:180,stars:30,simulatedVideos:9,completionVisible:true,continued:true,freshSave:true,cityShare:true,overviewShare:true};
  fs.writeFileSync(path.join(__dirname,pathName+'.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
 }finally{await context.close()}
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
