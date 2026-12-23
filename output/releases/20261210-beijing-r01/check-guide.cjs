const {chromium}=require(process.env.PLAYWRIGHT_PATH),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const v=path.resolve(__dirname,'../../../docs/art-sources/utopia-beijing-20261209/v10'),url=pathToFileURL(path.resolve(process.argv[2]||v,'index.html')).href;
(async()=>{
 const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--mute-audio']});
 try {
 const guide=require(v+'/elements.json'),groups=require(v+'/production/groups.json'),results=[];
 for(const [width,height] of [[1220,867],[390,844],[320,568]]){
  const page=await b.newPage({viewport:{width,height}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>errors.push(r.url()));
  await page.goto(url);await page.waitForFunction(()=>document.querySelector('#art').naturalWidth===1882,null,{timeout:5000});
  const l=s=>page.locator(s);assert.equal(await l('#pins .pin').count(),guide.elements.length);
  assert.equal(await l('#title').textContent(),'河岸三人的秋装');
  if(!process.argv[2])await page.screenshot({path:__dirname+'/guide-'+width+'.png'});
  const overlaps=await page.evaluate(()=>{const pins=Array.from(document.querySelectorAll('#pins .pin'));return pins.filter(p=>{const r=p.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)!==p}).map(p=>p.textContent)});
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await l('#zoom').click();await l('#zoom').click();
  await l('#search').fill('祈年殿');assert.match(await l('#title').textContent(),/祈年殿/);await l('#reset').click();
  await l('#zone').selectOption('bank');assert.equal(await l('#items button').count(),guide.elements.filter(p=>p.zone==='bank').length);await l('#reset').click();
  if(width===1220)for(const p of guide.elements){
   const item=l('#items button').nth(p.number-1);await item.evaluate(n=>n.click());assert.equal(await l('#title').textContent(),p.name);
   const cost=groups.find(g=>g.id===p.owner)?.beans;assert((await l('#parts').textContent()).includes(p.owner==='base'?'固定底景':cost?cost+' 豆':'看视频'),p.id);
  }
  await l('header a').first().click();await page.waitForSelector('#locks .pin',{timeout:6000});await l('#full').click();
  assert.equal(await l('#count').textContent(),'30 / 30');assert.equal(await l('#beans').textContent(),'90');assert.equal(await l('#videos').textContent(),'10');
  assert.deepEqual(errors,[]);results.push({width,height,points:guide.elements.length,overlaps,errors});
  await page.close();
 }
 if(!process.argv[2]){
  const p=await b.newPage({viewport:{width:1664,height:1980}});await p.goto(url+'?sheet=1');await p.waitForFunction(()=>document.querySelector('.sheetpic img')?.naturalWidth===1882);
  await p.locator('.sheetwrap').screenshot({path:v+'/annotated-map.png'});
 }
 console.log(JSON.stringify(results,null,2))
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
