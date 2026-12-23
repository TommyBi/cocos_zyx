'use strict';
const fs = require('node:fs'), path=require('node:path'), os=require('node:os'), http=require('node:http');
const {randomUUID}=require('node:crypto'), {spawn}=require('node:child_process'), assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const root=process.cwd(), before=process.argv[2]==='before', out=path.join(__dirname,process.argv[2]);
fs.mkdirSync(out,{recursive:true});
Object.assign(process.env,{NODE_ENV:'development',ENABLE_GM_ROUTES:'1',FOOTPRINTS_CDN:'0',REWARD_MIN_VIDEO_MS:'0'});
const {published}=require(root+'/server/src/footprints-cities').prepareCities();
const prefix='/v1/cocos-zyx';
const views={
  small:{width:320,height:568}, phone:{width:390,height:844}, cover:{width:280,height:653},
  square:{width:720,height:720}, wide:{width:800,height:600},
  book:{width:840,height:720,segments:[[0,0,397,720],[419,0,421,720]]},
  tabletop:{width:720,height:840,segments:[[0,0,720,410],[0,430,720,410]]},
};
const cases={
 chongqing:{mode:'tabletop',ids:['restaurant-sign','gondola','upper-branches']},
 chengdu:{mode:'small',ids:['jinli-plaque','ifs-panda','east-plaza-far']},
 kunming:{mode:'square',ids:['winter-gulls','station-clock','spring-city-66']}
};
const ms=n=>new Promise(r=>setTimeout(r,n));
async function run(){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'footprints-hit-'));let apiServer,site,browser;
 const port=before?7554:7555,origin='http://127.0.0.1:'+port;
 const reports=[];
 try{
  const app=await require(root+'/server/src/index').start(path.join(tmp,'qa.sqlite'));
  apiServer=http.createServer(app); await new Promise(r=>apiServer.listen(0,'127.0.0.1',r));
  const api='http://127.0.0.1:'+apiServer.address().port+prefix;
  site=spawn(process.execPath,['scripts/preview/server.cjs'],{env:{...process.env,PREVIEW_PORT:String(port),PREVIEW_API_PORT:String(apiServer.address().port),PREVIEW_BUILD_DIR:before?path.join(__dirname,'before-web'):path.join(root,'build/web-mobile')},stdio:'ignore'});
  for(let i=0;i<60;i++){try{if((await fetch(origin+'/index.html')).ok)break;}catch{}await ms(100);}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  async function play(id,targeted){
   const spec=cases[id], city=published.get(id), deviceId='reach-'+randomUUID();
   let token;
   async function apiCall(suffix,payload){
    const res=await fetch(api+suffix,{method:payload?'POST':'GET',headers:{'content-type':'application/json','X-Footprints-Video':'1',...(token&&{Authorization:'Bearer '+token})},body:payload&&JSON.stringify(payload)});const body=await res.json();assert.equal(body.code,0,suffix+' '+body.message);return body.data;
   }
   token=(await apiCall('/players/bootstrap',{deviceId})).token;
   const route='/footprints/cities/'+id;
   const budget=city.entryCost+city.unlocks.reduce((s,o)=>s+o.beanCost,0);
   await apiCall('/debug/profile',{moodBeanBalance:budget,totalMoodBeans:budget});
   if(city.entryCost)await apiCall(route+'/pass',{expectedBeanCost:city.entryCost});
   await apiCall(route+'/visits',{});
   if(targeted){
    let p=await apiCall(route);
    while(!spec.ids.every(k=>p.available.includes(k))){
     const k=p.available.find(k=>!spec.ids.includes(k));assert.ok(k);
     let intentId;
     if(!p.prices[k]){intentId=(await apiCall(route+'/video-intents',{elementId:k})).intentId;await apiCall('/games/reward-intents/complete',{intentId});}
     p=await apiCall(route+'/unlocks',{elementId:k,expectedBeanCost:p.prices[k],intentId});
    }
   }
   let mode=targeted?spec.mode:'phone',v=views[mode];
   const context=await browser.newContext({viewport:{width:v.width,height:v.height},deviceScaleFactor:1,hasTouch:true,serviceWorkers:'block'});
   const page=await context.newPage(); let servedHome=false;
   const report={id,targeted,viewport:mode,purchases:[],failures:[],views:[]};reports.push(report);
   const save=()=>fs.writeFileSync(path.join(out,id+(targeted?'-fixture':'-full')+'.json'),JSON.stringify(report,null,2));
   try{
    page.setDefaultTimeout(8000);
    await page.addInitScript(({deviceId,token,segments,legacy})=>{
     localStorage.setItem('zyx_data_generation','mood_bean_v5_20261112');localStorage.setItem('zyx_cloud_device_id',deviceId);localStorage.setItem('zyx_cloud_token',token);
     window.qaSegments=segments;window.getWindowSegments=()=>window.qaSegments.map(([x,y,width,height])=>({x,y,width,height}));
     if(window.viewport)Object.defineProperty(window.viewport,'segments',{configurable:true,get:()=>legacy?[]:window.getWindowSegments()});
     window.findGameNode=function find(name,node=window.cc?.director?.getScene()){
      if(!node||(!(node instanceof cc.Scene)&&!node.activeInHierarchy))return null;
      if(node.name===name)return node;
      for(const child of node.children){const n=find(name,child);if(n)return n;}return null;
     };
     window.panel=()=>findGameNode('footprintsOverlay')?._components.find(c=>c.canvas?.full);
     window.uiSpot=name=>{
      const n=findGameNode(name);if(!n)return null;
      const world=n.convertToWorldSpaceAR(cc.v2(0,0)),cam=cc.Camera.findCamera(n),p=cam?cam.getWorldToScreenPoint(world):world,r=document.querySelector('canvas').getBoundingClientRect();
      return {x:r.left+p.x*r.width/cc.winSize.width,y:r.top+(1-p.y/cc.winSize.height)*r.height,
       w:n.width*r.width/cc.winSize.width,h:n.height*r.height/cc.winSize.height};
     };
    },{deviceId,token,segments:v.segments||[],legacy:!before&&targeted&&id==='chongqing'});
    await page.route('**/*',rt=>{const u=new URL(rt.request().url());if(u.origin!==origin)return rt.abort();
      if(u.pathname.endsWith('/assets/home/index.js')){servedHome=true;return rt.fulfill({path:path.join(__dirname,'wechatgame-v2026.12.03.03/subpackages/home/game.js'),contentType:'application/javascript'});}
      return rt.continue()});
    async function tap(name){
     await page.waitForFunction(name=>!!window.findGameNode(name),name,{timeout:7000});
     const p=await page.evaluate(name=>uiSpot(name),name);
     assert.ok(p&&p.x>=0&&p.x<v.width&&p.y>=0&&p.y<v.height,'outside '+name+' '+JSON.stringify(p));
     await page.touchscreen.tap(p.x,p.y);
    }
    await page.goto(origin+'/?home=1&localApi=1');await tap('footprintsEntry');
    await page.waitForFunction(id=>panel()?.city.id===id&&!panel()?.loading,id);
    await tap('footprintsCityAction');await page.waitForFunction(()=>panel()?.exploring);
    if(!before&&!targeted)await resize('tabletop');
    await page.waitForFunction(()=>findGameNode('footprintsExploreHud')?.opacity===255);await ms(450);
    await page.evaluate(()=>{
     window.lastLock='';const root=findGameNode('footprintsOverlay');
     root.on(cc.Node.EventType.TOUCH_START,e=>{let n=e.target;while(n){if(n.name.startsWith('footprintLock-')){window.lastLock=n.name.slice(14);break;}n=n.parent;}},root,true);
    });
    function state(){return page.evaluate(()=>{const p=panel(), ids=Array.from(p.markers.keys());return {count:p.city.count,balance:p.account.moodBeanBalance,available:p.canvas.data.available,locks:ids.map(id=>({id,...uiSpot('footprintLock-'+id),cost:p.canvas.data.prices[id]})),area:p.area,scale:p.canvas.art.scale,fit:p.fit,win:[cc.winSize.width,cc.winSize.height]};});}
    async function resize(key){
     mode=key;v=views[key];await page.evaluate(seg=>window.qaSegments=seg,v.segments||[]);
     await page.setViewportSize({width:v.width,height:v.height});await page.evaluate(()=>window.dispatchEvent(new Event('resize')));await ms(760);
     const s=await state();report.views.push({mode,area:s.area,world:s.win,count:s.count,scale:s.scale,expected:s.fit*1.012});
     assert.ok(Math.abs(s.scale-s.fit*1.012)<.005,'stale art scale on '+key);
    }
    if(targeted){const s=await state();report.initial=s;await page.screenshot({path:path.join(out,id+'-fixture.png')});}
    if(!before&&targeted&&id==='chongqing'){
     const checkpoint=await state();assert.ok(!checkpoint.locks.some(l=>l.id==='upper-branches'));
     await resize('square');const expanded=await state();assert.ok(expanded.locks.some(l=>l.id==='upper-branches'));assert.ok(expanded.locks.some(l=>l.id==='gondola'));
     await resize('tabletop');const folded=await state();assert.equal(folded.count,checkpoint.count);assert.equal(folded.balance,checkpoint.balance);assert.ok(!folded.locks.some(l=>l.id==='upper-branches'));
     report.foldRoundTrip={sameProgress:true,expanded:expanded.locks.map(l=>l.id),folded:folded.locks.map(l=>l.id)};
    }
    const initial=await state(),start=initial.count;
    const pair=[id==='kunming'?spec.ids[0]:spec.ids[1],spec.ids[2]];
    for(let index=0;index<(targeted?(before?1:2):city.unlocks.length);index++){
     const next=Object.keys(views)[Math.floor(index*Object.keys(views).length/city.unlocks.length)];
     if(!targeted&&mode!==next)await resize(next);
     const expectedId=targeted?pair[index]:(await state()).available[0];
     await page.waitForFunction(id=>!!panel()?.markers.has(id),expectedId);
     const s=await state();assert.equal(s.count,start+index);
     if(!before){
      const rr=v.segments?.slice().sort((a,b)=>b[2]*b[3]-a[2]*a[3])[0] || [0,0,v.width,v.height], eps=.1;
      for(const [i,l] of s.locks.entries()){
       assert.ok(l.x-l.w/2>=rr[0]-eps&&l.x+l.w/2<=rr[0]+rr[2]+eps&&l.y-l.h/2>=rr[1]-eps&&l.y+l.h/2<=rr[1]+rr[3]+eps,'outside pane '+l.id);
       for(const b of s.locks.slice(i+1))assert.ok(Math.abs(l.x-b.x)+eps>=(l.w+b.w)/2||Math.abs(l.y-b.y)+eps>=(l.h+b.h)/2,'overlap '+l.id+' '+b.id);
      }
     }
     const target=s.locks.find(l=>l.id===expectedId);
     if(!before&&targeted&&index===0){
      assert.equal(s.locks.some(l=>l.id===pair[1]),false);
      if(!target.cost){
       await tap('footprintLock-'+expectedId);await ms(300);await tap('button_模拟中途关闭');
       await page.waitForFunction(()=>!findGameNode('button_模拟中途关闭')&&!panel().purchases.length);
       const cancelled=await state();assert.equal(cancelled.count,s.count);assert.equal(cancelled.balance,s.balance);
       assert.deepEqual(cancelled.locks.map(l=>l.id),s.locks.map(l=>l.id));report.cancelledAndRetried=true;
      }
     }
     const {id:elementId,cost}=target;
     await page.evaluate(()=>window.lastLock='');await tap('footprintLock-'+elementId);await ms(75);
     const hit=await page.evaluate(()=>window.lastLock);
     if(hit!==elementId){report.failures.push({mode,elementId,hit,state:s});break;}
     if(!cost){await ms(230);await tap('button_模拟观看完成');await page.waitForFunction(()=>!findGameNode('button_模拟观看完成'));}
     await page.waitForFunction(id=>panel()?.canvas.data.unlocked.includes(id),elementId,{timeout:9000});
     const n=await state();assert.equal(n.balance,s.balance-cost);
     report.purchases.push({mode,elementId,cost});save();
     if(targeted&&!before&&index===0){await page.waitForFunction(id=>panel()?.markers.has(id),pair[1]);await page.screenshot({path:path.join(out,id+'-next.png')});}
    }
    assert.ok(servedHome,'protected home bundle requested');report.protectedHomeLoaded=true; const done=await apiCall(route);report.final={count:done.unlocked.length,balance:done.profile.moodBeanBalance};
    if(!targeted){assert.equal(done.unlocked.length,city.unlocks.length);assert.equal(done.profile.moodBeanBalance,0);}
   }catch(e){report.failures.push({mode,error:e.message});await page.screenshot({path:path.join(out,id+'-error.png'),timeout:2500}).catch(()=>{});}
   finally{save();await context.close();console.log(id,targeted?'fixture':'full',report.purchases.length,JSON.stringify(report.failures.map(f=>f.error||[f.elementId,f.hit])));}
  }
  for(const id of Object.keys(cases))await play(id,true);
  if(!before&&!process.env.FIXTURES_ONLY)for(const id of Object.keys(cases))await play(id,false);
  if(!before)assert.ok(reports.every(r=>r.failures.length===0),'reachability regression');
 }finally{await browser?.close();site?.kill();if(apiServer)await new Promise(r=>apiServer.close(r));fs.rmSync(tmp,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1});
