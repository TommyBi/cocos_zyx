const assert = require('node:assert/strict'),{chromium}=require('/Users/liuyang/.npm/_npx/9833c18b2d85bc59/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--mute-audio']});
 try{
 for(const [width,height] of [[1220,865],[390,844],[320,568]]){
 const page=await browser.newPage({viewport:{width,height}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(width===320?'file:///Users/liuyang/Documents/private/cocos_zyx/docs/art-sources/utopia-beijing-20261209/v12/index.html':'http://127.0.0.1:7667/');
 await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
 for(const n of [0,1,2]){
 await page.locator('nav button').nth(n).click();
 await page.locator('#after').click();
 await page.screenshot({path:__dirname+'/compare-'+width+'-'+n+'.png',fullPage:true});
 const size=await page.evaluate(()=>[document.body.scrollWidth,document.body.scrollHeight]);
 assert.ok(size[0]<=width);
 await page.locator('#before').click();assert.equal(await page.locator('input').inputValue(),'100');
 await page.locator('input').press('Home');assert.equal(await page.locator('input').inputValue(),'0');
 await page.locator('input').press('ArrowRight');assert.equal(await page.locator('input').inputValue(),'1');
 }
 await page.locator('footer a').last().click();
 await page.waitForFunction(()=>document.querySelector('#count').textContent==='30 / 30');
 for(const [step,name] of [[3,'国贸新老楼群'],[14,'电视塔与水立方'],[29,'奥林匹克塔与鸟巢']]){
 await page.locator('#step').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))},step);
 assert.equal(await page.locator('#title').textContent(),name);
 if(width===1220)await page.locator('#detail').screenshot({path:__dirname+'/detail-'+step+'.png'});
 }
 assert.deepEqual(errors,[]);console.log(width+' OK');await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
