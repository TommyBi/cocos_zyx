const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('/Users/liuyang/.npm/_npx/9833c18b2d85bc59/node_modules/playwright');
const dir='/Users/liuyang/Documents/private/cocos_zyx/output/releases/20261210-beijing-live-r02/offline',urls=['http://127.0.0.1:7667/production/progression/index.html','file:///Users/liuyang/Documents/private/cocos_zyx/docs/art-sources/utopia-beijing-20261209/v12/production/progression/index.html'];
(async()=>{
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--mute-audio']});
try{
const data=[];for(const [width,height] of [[1232,830],[390,844],[320,568]]){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(width===320?urls[1]:urls[0]);await page.waitForSelector('#locks button');const $=s=>page.locator(s);
 await page.screenshot({path:dir+'/start-'+width+'.png'});assert.equal(await $('#locks button').count(),3);
 await $('#locks button').nth(1).click();assert.equal(await $('#videos').textContent(),'1');assert.equal(await $('#beans').textContent(),'0');await $('#prev').click();
 await $('#step').evaluate(el=>{el.value=4;el.dispatchEvent(new Event('input'))});await page.screenshot({path:dir+'/photo-'+width+'.png'});
 await $('#focus').selectOption('hutong-rickshaw');assert.equal(await $('#count').textContent(),'01 / 30');await $('#focus').selectOption('');assert.equal(await $('#count').textContent(),'04 / 30');
 await $('#empty').click();const charge=[];for(let j=0;j<30;j++){
  const pins=$('#locks button');const count=await pins.count();assert.ok(count>0);
  await pins.nth(j%3===0?count-1:0).click();
  assert.equal(await $('#count').textContent(),String(j+1).padStart(2,'0')+' / 30');
  charge.push(await $('#beans').textContent());
 }
 await page.screenshot({path:dir+'/completed-'+width+'.png'});assert.equal(await $('#videos').textContent(),'10');assert.equal(await $('#beans').textContent(),'90');
 await $('#speed').selectOption('740');await $('#play').click();await page.waitForFunction(()=>document.querySelector('#count').textContent==='02 / 30');await $('#play').click();
 await $('#full').click();assert.equal(await $('#count').textContent(),'30 / 30');
 assert.deepEqual(errors,[]);data.push({width,height,charge,errors,docSize:await page.evaluate(()=>[document.body.scrollWidth,document.body.scrollHeight])});await page.close();
}fs.writeFileSync(dir+'/preview-check.json',JSON.stringify(data,null,2));console.log(data);
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
