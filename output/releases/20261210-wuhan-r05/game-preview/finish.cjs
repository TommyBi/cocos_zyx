const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const assert=require('node:assert/strict'), path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try {
 const start=process.argv[2]||'25';
 const page=await browser.newPage({viewport:{width:440,height:818}});
 page.on('pageerror',e=>console.error(e.message));page.on('console',e=>{if(e.type()==='error') console.error(e.text().slice(0,160))});
 let rev;page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url());if(r.url().endsWith('/cities/wuhan'))rev=r.headers()['x-footprints-revision']});
 await page.goto('http://127.0.0.1:7685/wuhan.html?start='+start);
 await page.locator('main').waitFor({state:'detached',timeout:55000}).catch(async e=>{console.error(await page.locator('main').textContent());throw e});
 await page.waitForTimeout(500);
 const get=()=>page.evaluate(async()=>{let c=await request('/footprints/cities/wuhan',undefined,localStorage.zyx_cloud_token);return {count:c.unlocked.length,available:c.available,balance:c.profile.moodBeanBalance}});
 const shot=async name=>page.screenshot({path:path.join(__dirname,name+'.png')});
 const data=await get();console.log(rev, data);assert.equal(data.count,Number(start));await shot('game-'+start);
 if (start==='25'){
 const f=page.frames()[1];
 await f.evaluate(()=>{window.findNode=function find(name,root=cc.director.getScene()){
   if(!root||(!(root instanceof cc.Scene)&&!root.activeInHierarchy))return null;
   if(root.name===name)return root;for(const c of root.children){const hit=find(name,c);if(hit)return hit;}return null;
 }});
 for(const id of ['river-barge','yangtze-bridge','umbrella-table','hillside-tea-table','father-son-kite']){
  const name='footprintLock-'+id;
  await f.waitForFunction(n=>!!window.findNode(n),name);
  await f.evaluate(n=>window.findNode(n).emit(cc.Node.EventType.TOUCH_END,{getLocation:()=>cc.v2(),stopPropagation(){}}),name);
  if(id==='umbrella-table'){
    await f.waitForFunction(()=>!!window.findNode('button_模拟观看完成'),undefined,{timeout:4500});
    await f.evaluate(()=>window.findNode('button_模拟观看完成').emit(cc.Node.EventType.TOUCH_END,{getLocation:()=>cc.v2(),stopPropagation(){}}));
  }
  await f.waitForFunction(id=>window.findNode('footprintsOverlay')._components.find(c=>Array.isArray(c.cities)).canvas.data.unlocked.includes(id),id,{timeout:6000});
  await page.waitForTimeout(820);console.log(id,await get());await shot(id);
 }
 }
 await page.frames()[1].waitForFunction(()=>window.findNode('footprintsCompletionQuote'),undefined,{timeout:8000});
 const completed=await get();assert.equal(completed.count,30);assert.equal(completed.balance,0);
 await page.frames()[1].waitForFunction(()=>{const q=window.findNode('footprintsCompletionQuote');return q?.children.filter(n=>n.getComponent(cc.Label)?.string?.trim()&&n.opacity>150).length>=16},undefined,{timeout:24000});await page.waitForTimeout(400);await shot('completion');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
