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
 const motion=[];
 async function captureTween(name, target) {
   if(!process.argv.includes('--motion'))return;
   const sample=await page.evaluate(async target=>{
     const deadline=performance.now()+22000; while(performance.now()<deadline){
       await new Promise(resolve=>requestAnimationFrame(resolve));
       const opacity=window.findNode(target)?.opacity;
       if(opacity>=65 && opacity<255){
         const scale=window.panel().canvas.art.scale;
         cc.director.pause();
         return {target,opacity,scale};
       }
       if(opacity===255)break;
     }
     return null;
   },target);
   if(!sample)console.error('motion state',await page.evaluate(target=>({opacity:findNode(target)?.opacity,unlocks:panel()?.canvas?.data?.unlocked,queue:panel()?.purchases?.length}),target));assert.ok(sample,'No intermediate frame for '+name);
   try { await page.screenshot({path:evidence(name)+'.png'}); motion.push(sample); }
   finally { await page.evaluate(()=>cc.director.resume()); }
 }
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
  await page.goto(origin+'/footprints-v4.html?city=harbin');await tap('footprintsEntry');
  await page.waitForFunction(()=>window.panel()?.city&&!window.panel().loading);await tap('footprintsRouteTab-东北');
  await page.waitForFunction(()=>window.panel()?.city?.id==='harbin'&&!window.panel().loading);
  await page.waitForFunction(s=>window.findNode('footprintsCityCaption')?.getComponent(cc.Label)?.string === s,city.caption);
  await page.screenshot({path:evidence('station')+'.png'});
  assert.equal((await status()).profile.moodBeanBalance,180);assert.equal((await status()).owned,false);
  await tap('footprintsCityAction');await page.waitForFunction(()=>window.panel()?.city?.owned&&!window.panel().busy);
  await tap('footprintsCityAction');
  await captureTween('zoom','footprintsExploreHud');
  await page.waitForFunction(()=>window.findNode('footprintsExploreHud')?.opacity===255);
  const firstWindow=await status();
  assert.deepEqual(firstWindow.available,city.order.slice(0,3));
  await page.screenshot({path:evidence('opening')+'.png'});
  const order = [...city.order]; if(!compact) { [order[0],order[2]]=[order[2],order[0]]; [order[27],order[29]]=[order[29],order[27]]; }
  let balance=130;
  let stars=0,videos=0;
  for(const id of order){
   const state=await status();
   assert.equal(state.profile.moodBeanBalance,balance);
   assert.ok(state.available.includes(id));
   assert.ok(state.available.length<=3);
   balance -= state.prices[id];
   console.error('点亮',id);await page.waitForFunction(()=>!window.panel().busy&&window.panel().purchases.length===0&&window.panel().openings.size===0);await tap('footprintLock-'+id);
   if(city.pricing.videoElements.includes(id)){
      await page.waitForFunction(()=>!!window.findNode('button_模拟观看完成'));
      await page.waitForTimeout(460);
      await tap('button_模拟观看完成');videos++;
      await page.waitForFunction(()=>!window.findNode('button_模拟观看完成'));
   }
   if(['green-postbox','ice-swan','madier-ice-cream'].includes(id))await captureTween('fade-'+id,'footprintElement-'+id);
   await page.waitForFunction(id=>window.panel()?.canvas?.data.unlocked.includes(id),id);
   stars++;
   const progress=await status();
   assert.equal(progress.profile.footprintStars,stars);
   assert.equal(progress.profile.moodBeanBalance,balance);
   if([3,14,26,27,29].includes(stars)){
     await page.waitForFunction(id=>window.panel().openings.size===0 && window.findNode('footprintElement-'+id)?.opacity===255,id);
     await page.waitForTimeout(150);
     await page.screenshot({path:evidence('step-'+stars)+'.png'});
   }
   if(stars===1){
     await page.waitForTimeout(600);
     await page.screenshot({path:evidence('first')+'.png'});
     await page.reload(); await tap('footprintsEntry');
     await page.waitForFunction(()=>window.panel()?.city?.id==='harbin' && window.panel().city.count===1 && !window.panel().loading);
     await tap('footprintsCityAction');
     await page.waitForFunction(()=>window.findNode('footprintsExploreHud')?.opacity===255);
     assert.deepEqual((await status()).unlocked,[id]);
   }
  }
  await page.waitForFunction(()=>window.findNode('footprintsCompletionQuote'));
  assert.equal(videos,9); const end=await status(); assert.equal(new Set(end.unlocked).size,30);assert.equal(end.profile.moodBeanBalance,0);assert.equal(end.profile.footprintStars,30);assert.equal(end.unlocked.length,30);
  await page.waitForFunction(text=>window.findNode('footprintsCompletionQuote')?.children
    .filter(n=>n.opacity>=250).map(n=>n.getComponent(cc.Label)?.string||'').join('')===text,city.completionQuote);
  await page.screenshot({path:evidence('complete')+'.png'});
  await page.waitForFunction(()=>window.findNode('footprintsExploreShare')?.opacity===255);
  await tap('footprintsExploreShare');
  const card=page.locator('dialog img[alt="哈尔滨分享图"]');
  await card.waitFor({state:'visible'});
  const jpeg=await card.evaluate(async image=>{
    await image.decode();
    if (image.naturalWidth!==500 || image.naturalHeight!==400) throw new Error('Unexpected card size');
    return image.src;
  });
  assert.equal(await page.locator('dialog p').textContent(),city.caption);
  fs.writeFileSync(evidence('share')+'.jpg', Buffer.from(jpeg.split(',')[1],'base64'));
  await page.getByRole('button',{name:'关闭'}).click();
  await page.goto(origin+'/footprints-v4.html?city=harbin');await tap('footprintsEntry');
  await page.waitForFunction(()=>window.panel()?.city?.id==='harbin'&&window.panel().city.count===30);
  await page.goto(origin+'/footprints-v4.html?city=harbin&fresh=1');await tap('footprintsEntry');await page.waitForFunction(()=>window.panel()?.city&&!window.panel().loading);
  const fresh=await status();assert.equal(fresh.profile.moodBeanBalance,180);assert.equal(fresh.owned,false);assert.equal(fresh.unlocked.length,0);
  assert.deepEqual(errors,[]);
  if(motion.length)fs.writeFileSync(evidence('motion')+'.json',JSON.stringify(motion,null,2));
  console.log(JSON.stringify({viewport,order,firstWindow:firstWindow.available,shareCard:true,city:'harbin',paid:180,stars:30,simulatedVideos:9,completionVisible:true,continued:true,freshSave:true},null,2));
 }catch(error){
   await page.screenshot({path:evidence('failure')+'.png'});
   throw error;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
