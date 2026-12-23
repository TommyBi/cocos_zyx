const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{spawn}=require('child_process');
const {activate,digest}=require('../../../server/src/footprints-release');
const {randomUUID}=require('crypto');
const home='http://127.0.0.1:7678',route='/footprints/cities/wuhan';
const root=fs.mkdtempSync(path.join(require('os').tmpdir(),'wh-trial-'));
const store=path.join(root,'content'),client=path.join(root,'web-mobile');
fs.mkdirSync(store);fs.symlinkSync(path.resolve('build/web-mobile'),client,'dir');
process.env.FOOTPRINTS_CDN='0';
async function switchTo(filename) {
 const bytes=fs.readFileSync(path.join(__dirname,filename));
 await activate(store,bytes,digest(bytes));
}
(async()=>{
 await switchTo('../20261210-wuhan-content/cities.json');
 const proc=spawn(process.execPath,['scripts/preview/footprints-v4.cjs'],{env:{...process.env,PREVIEW_PORT:'7678',PREVIEW_API_PORT:'8278',PREVIEW_BUILD_DIR:client,FOOTPRINTS_CONTENT_DIR:store},stdio:'inherit'});
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 try{
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 for(let i=0;i<50;i++){if(await fetch(home).then(r=>r.ok).catch(()=>false))break;await wait(120);}
 let token;
 async function request(url,data){
 const r=await fetch(home+'/v1/cocos-zyx'+url,{method:data?'POST':'GET',headers:{'Content-Type':'application/json','X-Footprints-Video':'1',...(token?{authorization:'Bearer '+token}:{})},body:data?JSON.stringify(data):undefined});
 const result=await r.json();assert.equal(result.code,0,JSON.stringify(result).slice(0,150));return result.data;
 }
 const deviceId='device_footprints_v4_'+randomUUID(),player=await request('/players/bootstrap',{deviceId});token=player.token;
 await request('/debug/profile',{moodBeanBalance:180,totalMoodBeans:180});
 let city=await request(route);assert.equal(city.scene.unlocks.length,12);
 city=await request(route+'/pass',{expectedBeanCost:50});
 async function buy(){
    const elementId=city.available[0],expectedBeanCost=city.prices[elementId];let intentId;
    if(expectedBeanCost===0){
        const intent=await request(route+'/video-intents',{elementId});await wait(Math.max(0,intent.minClaimAt-Date.now()+20));intentId=intent.intentId;
        await request('/games/reward-intents/complete',{intentId});
    }
    city=await request(route+'/unlocks',{elementId,expectedBeanCost,intentId});
 }
 for(let i=0;i<12;i++)await buy();
 assert.equal(city.profile.moodBeanBalance,0);const old=city.unlocked;
 await switchTo('cities.json');
 city=await request(route);assert.equal(city.scene.unlocks.length,30);assert.deepEqual(new Set(city.unlocked),new Set(old));
 const page=await browser.newPage();
 await page.goto(home+'/footprints-v4.html?city=wuhan&fresh=1');await page.waitForURL('**/?localApi=1&home=1');
 await page.evaluate(([device,id])=>{const key='zyx_footprints_v4_trial_wuhan';localStorage.setItem(key,id);localStorage.setItem(key+'_device',device);},[deviceId,player.profile.playerId]);
 for(let i=0;i<2;i++){
   await page.goto(home+'/footprints-v4.html?city=wuhan');await page.waitForURL('**/?localApi=1&home=1',{timeout:6000});
   token=await page.evaluate(()=>localStorage.getItem('zyx_cloud_token'));city=await request(route);assert.equal(city.unlocked.length,12);assert.equal(city.profile.moodBeanBalance,74);
 }
 for(let i=12;i<30;i++)await buy();
 assert.equal(city.unlocked.length,30);assert.equal(city.profile.footprintStars,30);assert.equal(city.profile.moodBeanBalance,0);
 const report={oldGroups:12,oldBalance:0,retained:old.length,localRefund:74,secondVisitBalance:74,completed:30,stars:30,finalBalance:0};
 console.log(report);fs.writeFileSync(path.join(__dirname,'migration.json'),JSON.stringify(report,null,2)+'\n');
 }finally{proc.kill();await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
