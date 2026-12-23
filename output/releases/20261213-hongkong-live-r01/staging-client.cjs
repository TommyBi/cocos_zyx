const { chromium }=require(process.env.PLAYWRIGHT_PATH);
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const funded=Boolean(process.env.HK_QA_API);
const endpoint=process.env.HK_QA_API || 'https://staging-api.tcjstory.cn/v1/cocos-zyx';
if(funded)assert.match(endpoint,/^http:\/\/127\.0\.0\.1:\d+\/v1\/cocos-zyx$/);
const bundle=fs.readFileSync(path.resolve(__dirname,'../20261204-staging-footprints-review-01/wechatgame-v2026.12.04.01/subpackages/home/game.js'));
const sha=createHash('sha256').update(bundle).digest('hex');assert.equal(sha,'5f5f7bc2b8f88e2895a459f6d707af510b259a3cd44133a7727c41b63be79643');
const deviceId='hongkong_cocos_qa_'+randomUUID();
let token;
async function api(sub,body){
  const r=await fetch(endpoint+sub,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),'X-Footprints-Video':'1'},body:body?JSON.stringify(body):undefined});
  assert.ok(r.ok,sub+' '+r.status);return (await r.json()).data;
}
(async()=>{
  const login=await api('/players/bootstrap',{deviceId});token=login.token;
  if(funded)await api('/debug/profile',{moodBeanBalance:180,totalMoodBeans:180});
  const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
  const page=await context.newPage();
  let loaded=0;
  const origin='http://127.0.0.1:7673';
  const label=funded?'funded':'public';
  await context.addInitScript(()=>{
    window.nodeNamed=function get(name,root=window.cc?.director?.getScene()){
      if(!root || (!(root instanceof cc.Scene)&&!root.activeInHierarchy))return null;
      if(root.name===name)return root;
      for(const c of root.children){const hit=get(name,c);if(hit)return hit;}
      return null;
    };
    window.panel=()=>window.nodeNamed('footprintsOverlay')?._components.find(c=>Array.isArray(c.cities));
  });
  page.on('pageerror',e=>console.error('client:',e.message));
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin===origin && /\/assets\/home\/index(?:\.[\da-f]+)?\.js$/.test(url.pathname)){loaded++;return route.fulfill({body:bundle,contentType:'application/javascript'});}
    if(url.origin===origin && url.pathname.startsWith('/v1/cocos-zyx/')){
      const sub=url.pathname.slice('/v1/cocos-zyx'.length);
      const init={method:request.method(),headers:{...request.headers(),authorization:'Bearer '+token}};
      delete init.headers.host;delete init.headers['content-length'];
      if(request.postData())init.body=request.postData();
      if(sub==='/players/bootstrap')init.body=JSON.stringify({...request.postDataJSON(),deviceId});
      const r=await fetch(endpoint+sub+url.search,init);if(r.status!==200) console.error(sub,r.status);
      return route.fulfill({status:r.status,body:Buffer.from(await r.arrayBuffer()),contentType:'application/json'});
    }
    if(url.hostname==='cdn.tcjstory.cn' && url.pathname.startsWith('/cocos-zyx/')){
      const r=await fetch(url,{headers:{Referer:'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html'}});
      return route.fulfill({status:r.status,body:Buffer.from(await r.arrayBuffer()),contentType:r.headers.get('content-type')||'image/png',headers:{'access-control-allow-origin':'*'}});
    }
    return route.continue();
  });
  const wait=async fn=>{try{await page.waitForFunction(fn,null,{timeout:35000})}catch(e){throw Error(String(fn)+' '+await page.evaluate(()=>JSON.stringify({city:window.panel()?.city?.id,loading:window.panel()?.loading,busy:window.panel()?.busy,owned:window.panel()?.city?.owned,selected:window.panel()?.canvas?.data?.unlocked,status:window.nodeNamed('footprintsLoadStatus')?.children?.[0]?.getComponent(cc.Label)?.string})))}};
  async function tap(name){
    console.error('tap',name);await page.waitForFunction(n=>Boolean(window.nodeNamed(n)),name);
    await page.evaluate(n=>{const node=window.nodeNamed(n);node.emit(cc.Node.EventType.TOUCH_END,{getLocation:()=>cc.v2(),stopPropagation(){}});},name);
  }
  try{
    await page.goto(origin+'/?localApi=1&home=1');await tap('footprintsEntry');
    await wait(()=>window.panel()?.city && !window.panel().loading);await tap('footprintsRouteTab-港澳台');
    await wait(()=>window.panel()?.city?.id==='hongkong'&&!window.panel().loading);
    assert.equal(await page.evaluate(()=>window.panel().city.caption),'饮杯奶茶食个包，乜都过得去');
    await wait(()=>window.nodeNamed('footprintsCityCaption')?.getComponent(cc.Label)?.string==='饮杯奶茶食个包，乜都过得去');
    await page.waitForTimeout(1100);
    await page.screenshot({path:path.join(__dirname,'staging-'+label+'-caption.png')});
    if(funded){
      await tap('footprintsCityAction');await wait(()=>window.panel()?.city?.owned && !window.panel().busy);
      await tap('footprintsCityAction');await wait(()=>window.nodeNamed('footprintsExploreHud')?.opacity===255);
      await tap('footprintLock-star-ferry-crossing-ferry');
      await wait(()=>window.panel().canvas.data.unlocked.includes('star-ferry-crossing-ferry'));
      const saved=await api('/footprints/cities/hongkong');
      assert.equal(saved.profile.moodBeanBalance,126);assert.equal(saved.profile.footprintStars,1);
      await page.screenshot({path:path.join(__dirname,'staging-funded-first-unlock.png')});
      await page.reload();await tap('footprintsEntry');
      await wait(()=>window.panel()?.city?.id==='hongkong'&&!window.panel().loading&&window.panel().city.count===1);
      await tap('footprintsCityAction');await wait(()=>window.nodeNamed('footprintsExploreHud')?.opacity===255);
      const city=require('./cities.json').cities.find(c=>c.id==='hongkong');
      for (const id of city.order.slice(1)) {
        await wait(()=>!window.panel().busy && window.panel().purchases.length===0 && window.panel().openings.size===0);
        await tap('footprintLock-'+id);
        if (city.pricing.videoElements.includes(id)) {
          await wait(()=>!!window.nodeNamed('button_模拟观看完成'));
          await page.waitForTimeout(550);await tap('button_模拟观看完成');
        }
        await page.waitForFunction(id=>window.panel().canvas?.data.unlocked.includes(id),id);
      }
      await page.waitForFunction(text=>window.nodeNamed('footprintsCompletionQuote')?.children
        .filter(n=>n.opacity>=250).map(n=>n.getComponent(cc.Label)?.string||'').join('')===text,city.completionQuote);
      await wait(()=>window.nodeNamed('footprintsExploreShare')?.opacity===255);
      await tap('footprintsExploreShare');
      const card=page.locator('dialog img[alt="香港分享图"]');await card.waitFor({state:'visible'});
      assert.equal(await card.evaluate(async img=>{await img.decode();return img.naturalWidth+'x'+img.naturalHeight}),'500x400');
      assert.equal(await page.locator('dialog p').textContent(),city.caption);
      await page.screenshot({path:path.join(__dirname,'staging-funded-share.png')});
    }
    assert.ok(loaded);
    console.log(JSON.stringify({endpoint:funded?'staging-image-isolated-wallet':'staging',client:'2026.12.04.01 frozen WeChat home in Cocos Web',bundleSha256:sha,frozenLoads:loaded,paidPassAndFirstUnlock:funded,reentry:funded,completionAndShare:funded},null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
