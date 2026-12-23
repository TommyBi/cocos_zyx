const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const origin='http://127.0.0.1:7671';
(async()=>{
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const report=[];
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1});
 await ctx.addInitScript(()=>{
   window.locate=function walk(name,n=window.cc?.director?.getScene()){
    if(!n|| (!(n instanceof cc.Scene)&&!n.activeInHierarchy))return;
    if(n.name===name)return n;
    for(const child of n.children){const item=walk(name,child);if(item)return item;}
   }
 });
 const page=await ctx.newPage();
 page.on('pageerror',e=>console.error(e.message));
 page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())});
 for(const step of ['0','15','29','30']){
  await page.goto(origin+'/harbin.html?step='+step);
  try{
   await page.waitForFunction(()=>window.locate('footprintsExploreHud')?.opacity===255,null,{timeout:20000});
   await page.waitForTimeout(1150);
   const state=await page.evaluate(()=>{const panel=locate('footprintsOverlay')._components.find(c=>Array.isArray(c.cities));return {city:panel.city.id,count:panel.canvas.data.unlocked.length,stars:panel.canvas.data.profile.footprintStars,locks:[...panel.markers.keys()],webgl:cc.game.renderType===cc.game.RENDER_TYPE_WEBGL};});
   assert.equal(state.city,'harbin');assert.equal(state.count,+step);assert.ok(state.webgl);
   if(step==='30')await page.waitForFunction(()=>window.locate('footprintsExploreShare')?.opacity===255);
   report.push(state);
   await page.screenshot({path:path.join(__dirname,'preview-'+step+'.png')});
   console.log(JSON.stringify(state));
  }catch(e){
   await page.screenshot({path:path.join(__dirname,'direct-error.png')});
   console.error(await page.evaluate(()=>({url:location.href,body:document.body.innerText.slice(0,110)})));throw e;
  }
 }
 require('node:fs').writeFileSync(path.join(__dirname,'direct.json'),JSON.stringify(report,null,2)+'\n');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
