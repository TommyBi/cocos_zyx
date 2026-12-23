// Run from the project checkout with Playwright and Chrome available.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const dir = path.resolve(__dirname,'..');
const home = pathToFileURL(path.join(dir,'index.html')).href;
const data = require('../elements.json');
const plan = require('../production/group-plan.json');
const draft = require('../production/pricing-draft.json');
(async()=>{
 const browser = await chromium.launch({headless:true,...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {})});
 try {
 const captures=await Promise.all([[320,568],[390,844],[1280,900],[1590,1850]].map(async([width,height])=>{
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
    const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('requestfailed',req=>errors.push(req.url()));
    await page.goto(home+(width===1590?'?sheet=1':''));
    await page.evaluate(()=>Promise.all([document.fonts.ready,...Array.from(document.images,im=>im.decode())]));
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const checks=await page.evaluate(()=>{
       const rects=Array.from(document.querySelectorAll('.pin'),n=>n.getBoundingClientRect());
       const collisions=[];
       rects.forEach((a,i)=>rects.slice(0,i).forEach((b,j)=>{
          if(Math.hypot((a.left+a.right-b.left-b.right)/2,(a.top+a.bottom-b.top-b.bottom)/2)<(a.width+b.width)/2)collisions.push([j+1,i+1]);
       }));
       return {pins:rects.length,collisions,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),image:[document.images[0].naturalWidth,document.images[0].naturalHeight]};
    });
    assert.equal(checks.pins,data.elements.length);
    assert.deepEqual(checks.image,[942,1670]);
    assert.deepEqual(checks.collisions,[]);
    assert.equal(checks.overflow,0);
    if(width===1590){
       await page.locator('.sheetwrap').screenshot({path:path.join(dir,'annotated-map.png')});
       assert.deepEqual(errors,[]);
       await page.close();
       return {width,height,...checks,sheet:true};
    }
    assert.equal(await page.locator('#title').textContent(),'冰棍递到手边');
    await page.screenshot({path:path.join(__dirname,'annotations-'+width+'.png'),fullPage:width<760});
    const result=await page.evaluate(()=>{
       const id=x=>document.getElementById(x);
       const indexes=JSON.parse(id('catalog').textContent).elements;
       const seen=[];
       for(const e of indexes) {
         id('pins').children[e.number-1].click();
         if(id('title').textContent!==e.name || id('copy').textContent!==e.feedback.copy || !id('parts').textContent.includes(e.owner==='base'?'固定底景':groupPlan[e.owner].label))throw Error(e.id);
         if(id('sources').children.length!==e.sourceKeys.length || id('box').hidden)throw Error(e.id+' details');
         seen.push(e.id);
       }
       const filters={};
       for (const o of id('zone').options) {
         id('zone').value=o.value;id('zone').dispatchEvent(new Event('change'));
         filters[o.value]=id('pins').children.length;
       }
       id('reset').click();
       return {seen,filters,embedded:data,plans:groupPlan};
    });
    assert.deepEqual(result.embedded,data);
    assert.deepEqual(result.seen,data.elements.map(e=>e.id));
    for (const g of [plan.base,...plan.groups]){
       assert.equal(result.filters['g:'+g.id],g.pointIds.length);
       if(g.id!=='base'){
          const {price,...fields}=result.plans[g.id];
          assert.deepEqual(fields,g);
          assert.equal(price,draft.pricing.videoElements.includes(g.id)?'视频':(draft.pricing.elementPrices[g.id]+(draft.pricing.beanIncreases[g.id]||0))+' 豆');
       }
    }
    for(const z of data.zones)assert.equal(result.filters[z.id],data.elements.filter(e=>e.zone===z.id).length);
    await page.locator('#search').fill('蓝帽子');
    await page.locator('#items button').last().click();
    assert.equal(await page.locator('#title').textContent(),'轮到蓝帽子了');
    await page.locator('#reset').click();
    await page.locator('#prev').click();
    assert.equal(await page.locator('#title').textContent(),'冰棍递到手边');
    await page.locator('#zoom').click();
    await page.locator('.pin[aria-label^="48 "]').click();
    assert.equal(await page.locator('#title').textContent(),'马迭尔冰激凌');
    await page.locator('#show').uncheck();
    assert.ok(await page.locator('#pins').isHidden() && await page.locator('#box').isHidden());
    await page.locator('#search').fill('nothere123');
    assert.ok(await page.locator('#empty').isVisible());
    assert.deepEqual(errors,[]);
    await page.goto(new URL('production/groups.html',home).href);
    await page.waitForLoadState('load');
    assert.equal(await page.locator('article:visible').count(),30);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(await page.locator('.links a').evaluateAll(links=>links.map(a=>new URL(a.href).searchParams.get('element')).sort()),data.elements.map(e=>e.id).sort());
    await page.screenshot({path:path.join(__dirname,'groups-'+width+'.png')});
    for(const [method,count] of [['beans',21],['video',9],['all',30]]){
       await page.locator('[data-mode='+method+']').click();
       assert.equal(await page.locator('article:visible').count(),count);
    }
    await page.locator('#reader-puppy .links a').last().click();
    assert.equal(await page.locator('#title').textContent(),'脚边传来一声汪');
    assert.deepEqual(errors,[]);
    await page.close();
    return {width,height,...checks,groupLinks:data.elements.length,details:result.seen.length,groups:plan.groups.length,zones:data.zones.length,errors};
 }));
 console.log(JSON.stringify({cityId:data.cityId,browser:'Chrome',mode:'file',captures},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
