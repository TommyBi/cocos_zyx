const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {prepareCities}=require('../../../server/src/footprints-cities');
const city=prepareCities(undefined,{content:require('./cities.json')}).published.get('shanghai');
const dir=process.argv[2] || path.resolve('docs/art-sources/utopia-shanghai-20261209/v6/production/progression');
(async()=>{
  const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try{
    for(const [width,height] of [[320,568],[390,844],[1280,850]]){
      const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(pathToFileURL(path.join(dir,'index.html')).href+'?paused=1');
      await page.waitForSelector('#step:enabled',{timeout:5000});
      assert.equal(await page.locator('#scene-quote').textContent(),city.caption);
      assert.equal(await page.locator('#price').textContent(),'门票 50 豆');
      let sum=city.entryCost;
      for(const [i,offer] of city.unlocks.entries()){
        await page.locator('#next').click();
        sum+=offer.beanCost;
        assert.equal(await page.locator('#label').textContent(),offer.label);
        const price=offer.unlockMethod==='video'?'看视频点亮':'点亮 '+offer.beanCost+' 豆';
        assert.equal(await page.locator('#price').textContent(),price+' · 含门票累计 '+sum+' 豆');
        if(i===1 && width===1280)await page.screenshot({path:path.join(__dirname,'preview-cats.png')});
      }
      assert.equal(sum,140);
      assert.equal(await page.locator('#scene-quote').textContent(),city.completionQuote);
      const metrics=await page.evaluate(()=>({width:document.documentElement.scrollWidth,controlsBottom:document.querySelector('.settings').getBoundingClientRect().bottom,scene:document.querySelector('#scene').getBoundingClientRect().toJSON()}));
      assert.ok(metrics.width<=width);
      assert.ok(Math.abs(metrics.scene.width/metrics.scene.height - 2/3)<.001);
      await page.screenshot({path:path.join(__dirname,'preview-'+width+'.png'),fullPage:true});
      assert.deepEqual(errors,[]);
      console.log(width,metrics.controlsBottom);
      await page.locator('#prev').click();
      assert.ok(await page.locator('#scene-quote').isHidden());
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
