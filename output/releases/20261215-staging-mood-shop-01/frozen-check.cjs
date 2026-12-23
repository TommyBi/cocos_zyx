const {chromium}=require(process.env.PLAYWRIGHT_PATH);
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'), assert=require('node:assert/strict');
const home=fs.readFileSync(path.join(__dirname,'wechatgame-v2026.12.15.01/subpackages/home/game.js'));
const sha=crypto.createHash('sha256').update(home).digest('hex');
assert.equal(sha,require('./fortification.json')[0].sha256);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const [width,height] of [[390,844],[320,568]]){
   let loaded=0;
   const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true});
   const errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,190))});
   await page.route('**/assets/home/index.js*',r=>{loaded++;return r.fulfill({body:home,contentType:'application/javascript'})});
   await page.goto('http://127.0.0.1:7523/?localApi=1&home=1');
   await page.evaluate(()=>{
     window.elem=function find(n,root=window.cc?.director?.getScene()){
       if(!root||!(root instanceof cc.Scene)&&!root.activeInHierarchy)return;
       if(root.name===n)return root;
       for(const c of root.children){const t=find(n,c);if(t)return t;}
     }
   });
   const wait=n=>page.waitForFunction(key=>!!elem(key),n,{timeout:15000});
   const tap=async n=>{
     await wait(n);await page.waitForTimeout(850);
     const xy=await page.evaluate(k=>{const p=elem(k).convertToWorldSpaceAR(cc.v2());return [innerWidth*p.x/cc.winSize.width,innerHeight*(1-p.y/cc.winSize.height)]},n);
     await page.touchscreen.tap(...xy); console.log(width,'touch',n)
   };
   const shot=stage=>page.screenshot({path:path.join(__dirname,'frozen-'+stage+'-'+width+'.jpg'),quality:90});
   await tap('activityEntry');await wait('nightButtonsAction');await page.waitForTimeout(640);await shot('drawer');
   await tap('nightButtonsAction');await wait('pinField');await page.waitForTimeout(1850);await shot('board');
   await page.waitForFunction(()=>cc.audioEngine.isMusicPlaying());
   assert.equal(loaded,1);assert.deepEqual(errors,[]);
   console.log(JSON.stringify({width,height,sha,loaded,drawer:true,board:true,music:true}));
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
