const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const file=require('url').pathToFileURL(require('path').resolve('../listen/index.html')).href;
(async()=>{
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--mute-audio']});
try{
for(let w of [1160,390,320,840]){
 let p=await browser.newPage({viewport:{width:w,height:w===390?844:w===320?568:950},hasTouch:w<500,isMobile:w<500});
 let errors=[];p.on('pageerror',e=>{console.log(e);errors.push(e.message)});p.on('console',e=>{if(e.type()==='error'){errors.push(e.text());console.log('Error',e.text())}});
 await p.goto(process.env.PREVIEW_URL||file);
 await p.waitForTimeout(220);
 await p.screenshot({path:'../checks/desk'+w+'.jpg',quality:90,fullPage:true});
 console.log(w,await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.body.scrollHeight,$$('.cue').length]));
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.equal(await p.locator('.cue').count(),8);
 if(w===320||w===840){await p.close();continue}
 for(let i=1;i<=3;i++){
  await p.locator('.song .solo').nth(i-1).click();
  await p.waitForFunction(i=>bgm&&active==='soloM'+(i+7),i,{timeout:6000});
  assert.ok(await p.evaluate(()=>!bgm.loop&&bgm.buffer.duration<12));
  await p.locator('.song .track').nth(i-1).click();
  await p.waitForFunction(i=>bgm&&active==='M'+(i+7),i,{timeout:7000});
  console.log(await p.evaluate(()=>[ctx.state,active,bgm.buffer.length,info[active].frames,bgm.loop,bgm.buffer.sampleRate,Math.max(...bgm.buffer.getChannelData(0).slice(0,200))]));
  assert.equal(await p.evaluate(()=>bgm.buffer.length),await p.evaluate(()=>info[active].frames));
 }
 await p.locator('.wave input').last().press('End');await p.waitForTimeout(500);
 console.log('loop',await p.evaluate(()=>position()));assert.ok(await p.evaluate(()=>position()<2));
 await p.locator('.track').last().click();assert.ok(await p.evaluate(()=>!bgm));
 await p.locator('.track').last().click();await p.waitForTimeout(110);
 for(let i=0;i<8;i++){await p.locator('.cue').nth(i).click();await p.waitForTimeout(40)}
 await p.click('#repeat');await p.waitForFunction(()=>fx.buffer.duration>1.55&&fx.buffer.duration<1.57);
 assert.ok(await p.evaluate(async()=>{
    const one=await sound('P');const all=fx.buffer;
    return [0,.362,.651,.885,1.197,1.47].every(t=>[0,1].every(ch=>one.getChannelData(ch).every((v,i)=>v===all.getChannelData(ch)[i+Math.round(t*ctx.sampleRate)])))
 }));
 await p.click('#once');assert.ok(await p.evaluate(async()=>fx.buffer===await sound('P')));
 for(let n of [5,7,6]){
   await p.selectOption('#slots',String(n));await p.waitForTimeout(125);
   assert.ok(await p.evaluate(async n=>fx.buffer===await sound('S1-'+n),n));
 }
 assert.deepEqual(await p.evaluate(()=>choice),{M:10,B:3,H:3,S:1,D:3});
 await p.waitForTimeout(250);
 console.log(await p.evaluate(()=>[choice,decoded.size,fx.buffer.duration]));
 assert.equal(await p.evaluate(()=>choice.D),3);
 await p.click('#demo');await p.waitForFunction(()=>video.currentTime>.25);
 await p.screenshot({path:'../checks/play'+w+'.jpg',quality:88});
 console.log('movie',await p.evaluate(()=>[video.currentTime,video.duration,playingMovie.length,ctx.state]));
 assert.equal(await p.evaluate(()=>playingMovie.length),19);
 assert.equal(await p.evaluate(async()=>{const tap=await sound('P');return playingMovie.filter(n=>n.buffer===tap).length}),6);
 await p.click('#withMusic');await p.waitForFunction(()=>playingMovie.length===18);
 await p.click('#close');await p.waitForFunction(()=>!playingMovie.length);
 await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.saved=text}}));
 await p.click('#copy');assert.match(await p.evaluate(()=>window.saved),/M10《风吹白窗帘》/);await p.waitForTimeout(210);console.log('copy',await p.evaluate(()=>[$('.notice').textContent,window.saved]));
 await p.reload();await p.waitForTimeout(160);assert.equal(await p.evaluate(()=>choice.M),10);
 await p.locator('.song .solo').first().click();
 await p.waitForFunction(()=>active==='soloM8');
 await p.evaluate(()=>{bgm.playbackRate.value=12});
 await p.waitForFunction(()=>!bgm,{},{timeout:4000});
 await p.click('#loop');
 await p.locator('.wave input').first().press('End');
 await p.waitForFunction(()=>choice.M===8&&!bgm&&active===null&&decoded.has('M8'),null,{timeout:6000});
 console.log('solo stopped, unchecked loop ended');
 assert.deepEqual(errors,[]);await p.close();
}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
