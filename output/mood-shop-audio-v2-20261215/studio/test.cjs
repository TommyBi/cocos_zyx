const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const file=require('url').pathToFileURL(require('path').resolve('../listen/index.html')).href;
(async()=>{
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--mute-audio']});
try{
for(let w of [1160,390,320,840]){
 let p=await browser.newPage({viewport:{width:w,height:w===390?844:w===320?568:950},hasTouch:w<500,isMobile:w<500});
 let errors=[];p.on('pageerror',e=>{console.log(e);errors.push(e.message)});p.on('console',e=>{if(e.type()==='error')console.log('Error',e.text())});
 await p.goto(file);
 await p.waitForTimeout(220);
 await p.screenshot({path:'../checks/desk'+w+'.jpg',quality:90,fullPage:true});
 console.log(w,await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.body.scrollHeight,$$('.cue').length]));
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.equal(await p.locator('.cue').count(),17);
 if(w===320||w===840){await p.close();continue}
 for(let i=1;i<=3;i++){
  await p.locator('.song .track').nth(i-1).click();
  await p.waitForFunction(i=>bgm&&active==='M'+(i+4),i,{timeout:7000});
  console.log(await p.evaluate(()=>[ctx.state,active,bgm.buffer.length,info[active].frames,bgm.loop,bgm.buffer.sampleRate,Math.max(...bgm.buffer.getChannelData(0).slice(0,200))]));
  assert.equal(await p.evaluate(()=>bgm.buffer.length),await p.evaluate(()=>info[active].frames));
 }
 await p.locator('.wave input').last().press('End');await p.waitForTimeout(500);
 console.log('loop',await p.evaluate(()=>position()));assert.ok(await p.evaluate(()=>position()<2));
 await p.locator('.track').last().click();assert.ok(await p.evaluate(()=>!bgm));
 await p.locator('.track').last().click();await p.waitForTimeout(110);
 for(let i=0;i<17;i++){await p.locator('.cue').nth(i).click();await p.waitForTimeout(42)}
 await p.locator('.grid .cue').first().click();
 await p.waitForFunction(()=>Math.abs(fx.buffer.duration-.86)<.0001);
 await p.click('#triple');for(let i=0;i<3;i++){
   await p.locator('.grid .cue').first().click();
   await p.waitForFunction(i=>counts.P1===i+1,i);await p.waitForTimeout(70);
   assert.equal(await p.evaluate(async i=>fx.buffer===await sound('P1'+alt(i)),i),true);
 }
 await p.locator('.grid .cue').nth(2).click();
 for(let n of [5,7])await p.selectOption('#slots',String(n));
 await p.waitForTimeout(250);
 console.log(await p.evaluate(()=>[choice,decoded.size,fx.buffer.duration]));
 assert.equal(await p.evaluate(()=>choice.D),3);
 await p.click('#demo');await p.waitForFunction(()=>video.currentTime>.25);
 await p.screenshot({path:'../checks/play'+w+'.jpg',quality:88});
 console.log('movie',await p.evaluate(()=>[video.currentTime,video.duration,playingMovie.length,ctx.state]));
 assert.equal(await p.evaluate(()=>playingMovie.length),19);
 await p.click('#withMusic');await p.waitForFunction(()=>playingMovie.length===18);
 await p.click('#close');await p.waitForFunction(()=>!playingMovie.length);
 await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.saved=text}}));
 await p.click('#copy');assert.match(await p.evaluate(()=>window.saved),/M7《门前的晚风》/);await p.waitForTimeout(210);console.log('copy',await p.evaluate(()=>[$('.notice').textContent,$('#manual').value]));
 await p.reload();await p.waitForTimeout(160);assert.equal(await p.evaluate(()=>choice.P),3);
 assert.deepEqual(errors,[]);await p.close();
}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
