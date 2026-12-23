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
 await page.goto(origin+'/harbin.html?step=26');
 await page.waitForFunction(()=>window.locate('footprintsExploreHud')?.opacity===255);
 await page.evaluate(()=>{window.hb=locate('footprintsOverlay')._components.find(c=>Array.isArray(c.cities))});
 for(const id of ['sophia-windows','sophia-ice-pops','ice-festival-tower','madier-ice-cream']){
  await page.waitForFunction(id=>!hb.busy&&!hb.openings.size&&!hb.purchases.length&&window.locate('footprintLock-'+id),id);
  await page.evaluate(id=>locate('footprintLock-'+id).emit(cc.Node.EventType.TOUCH_END,{getLocation:()=>cc.v2(),stopPropagation(){}}),id);
  await page.waitForFunction(id=>hb.canvas.data.unlocked.includes(id)&&!hb.openings.size&&locate('footprintElement-'+id)?.opacity===255,id);
  const state=await page.evaluate(()=>({stars:hb.canvas.data.profile.footprintStars,locks:[...hb.markers.keys()]}));
  console.log(id,state); assert.equal(state.stars,27+report.length);report.push(state);
  if(state.stars===29){assert.deepEqual(state.locks,['madier-ice-cream']);await page.screenshot({path:path.join(__dirname,'girls-before-stall.png')});}
 }
 await page.waitForFunction(()=>window.locate('footprintsExploreShare')?.opacity===255);
 await page.screenshot({path:path.join(__dirname,'stall-last.png')});
 require('node:fs').writeFileSync(path.join(__dirname,'alternate.json'),JSON.stringify(report,null,2)+'\n');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
