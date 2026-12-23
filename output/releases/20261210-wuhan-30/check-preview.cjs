const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const {pathToFileURL}=require('node:url'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.dirname(process.env.FOOTPRINTS_MASTER);
const url=f=>pathToFileURL(path.join(dir,f)).href;
const catalog=require(path.join(dir,'elements.json'));
const errors=[], results=[], stages=[];
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--allow-file-access-from-files']});
 try {
 for(const [width,height] of [[320,568],[390,844],[1200,860]]){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',acceptDownloads:true});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url('index.html'));
 await page.waitForSelector('#items li');
 const items=await page.evaluate(()=>{
    const ids=[...document.querySelectorAll('#items span')].map(i=>i.textContent);
    return ids.map((name,i)=>{document.querySelectorAll('#items button')[i].click();return document.querySelector('#title').textContent});
 });
 assert.deepEqual(items,catalog.elements.map(e=>e.name));
 assert.equal(await page.locator('#pins .pin').count(),48);
 await page.locator('#zoom').click();assert.equal(await page.locator('#zoom').getAttribute('aria-pressed'),'true');
 await page.locator('#zoom').click();
 await page.locator('#search').fill('小龙虾');assert(await page.locator('#items button').count()<48);
 await page.locator('#reset').click();
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);assert.deepEqual(JSON.parse(fs.readFileSync(await download.path())),catalog);
 await page.goto(url('index.html')+'?element=crayfish-pot');
 await page.waitForFunction(()=>document.querySelector('#art').naturalWidth===941);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 if(width<600)await page.screenshot({path:path.join(dir,'review/annotations-'+width+'.png')});
 results.push({viewport:[width,height],checkedItems:items.length,zoom:true,filter:true,download:true,noPageOverflow:true});
 await page.goto(url('production/progression/index.html')+'?paused');
 await page.waitForSelector('#step:enabled',{timeout:7000});
 const s=await page.evaluate(()=>{
    const count=document.querySelector('#count'),slider=document.querySelector('#step');
    const frame=document.createElement('canvas');frame.width=320;frame.height=568;
    const c=frame.getContext('2d',{willReadFrequently:true}),result=[];
    let prev;
    for(let i=0;i<=30;i++){
        slider.value=i;slider.dispatchEvent(new Event('input'));
        c.drawImage(document.querySelector('#scene'),0,0,320,568);
        const a=c.getImageData(0,0,320,568).data;
        let changes=0;
        if(prev)for(let j=0;j<a.length;j+=4)if(Math.max(...[0,1,2].map(k=>Math.abs(a[j+k]-prev[j+k])))>=12)changes++;
        prev=a;
        result.push({i,changes,price:document.querySelector('#price').textContent,label:document.querySelector('#label').textContent,count:count.textContent});
    }
    return result;
 });
 assert.equal(s[30].count,'30 / 30');assert(s[30].price.includes('130/130')&&s[30].price.includes('9/9'));
 assert(s.slice(1).every(r=>r.changes>30));assert.equal(s.filter(r=>r.price.startsWith('看视频')).length,9);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 if(width===320)stages.push(...s);
 await page.screenshot({path:path.join(__dirname,'preview-'+width+'.png'),fullPage:true});
 for(const n of ['mother-daughter-puddle','hillside-tea-table','tea-family','wildflowers']){
    await page.selectOption('#focus',n);assert.equal(await page.locator('#step').isDisabled(),true);
 }
 await page.selectOption('#focus','');
 await page.click('#next');assert.equal(await page.inputValue('#step'),'1');
 for(const i of width===1200?[0,3,6,10,15,18,23,26,29,30]:[]){
     await page.evaluate(i=>{const s=document.querySelector('#step');s.value=i;s.dispatchEvent(new Event('input'))},i);
     await page.locator('#scene').screenshot({path:path.join(__dirname,'stage-'+String(i).padStart(2,'0')+'.png')});
 }
 if(width===1200){
    await page.goto(url('index.html')+'?sheet=1');
    await page.waitForFunction(()=>document.querySelector('.sheetpic img')?.naturalWidth===941);
    await page.screenshot({path:path.join(dir,'annotated-map.png'),fullPage:true});
 }
 await page.close();
 }
 assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(dir,'review/browser-check.json'),JSON.stringify({mode:'local file, headless Chrome',results,errors},null,2)+'\n');
 fs.writeFileSync(path.join(dir,'production/progression/preview-check.json'),JSON.stringify({masterSha256:catalog.imageSha256,previewGroups:30,viewports:results.map(r=>r.viewport),stages320:stages,errors},null,2)+'\n');
 console.log('Preview OK',results,stages.slice(1).sort((a,b)=>a.changes-b.changes).slice(0,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
