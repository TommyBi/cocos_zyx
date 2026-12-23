'use strict';
// 本机 Web Debug，隔离开发账号。录制浏览器实际输出，不合成配音，也不修改音频增益。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const port = Number(process.env.PREVIEW_PORT || 7521);
const out = process.env.QA_OUTPUT;
async function check(browser) {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const errors=[];
    page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
    page.on('console',m=>{ if(m.type()==='error'||/音效|背景音乐/.test(m.text())) console.log(m.text().slice(0,220)); });
    page.on('response',r=>{if(r.status()>=400) console.log('http',r.status(), new URL(r.url()).pathname)});
    if (out) {
        fs.mkdirSync(out,{recursive:true});
        await page.addInitScript(()=>{
            const original=AudioNode.prototype.connect;
            AudioNode.prototype.connect=function(dest,...args){
                if(dest===this.context.destination){
                    window.audioDest ||= this.context.createMediaStreamDestination();
                    if(window.audioDest.context===this.context)original.call(this,window.audioDest);
                }
                return original.call(this,dest,...args);
            };
        });
    }
    await page.goto('http://127.0.0.1:'+port+'/?localApi=1&home=1');
    await page.evaluate(()=>{
        window.ui=function find(name,n=window.cc?.director.getScene()){
            if(!n||(!(n instanceof cc.Scene)&&!n.activeInHierarchy))return;
            if(n.name===name)return n;
            for(const c of n.children){const x=find(name,c);if(x)return x}
        };
        window.shop=()=>ui('nightGame')?.getComponent('NightGame');
    });
    const wait=name=>page.waitForFunction(n=>!!ui(n),name,{timeout:12000});
    const sleep=ms=>page.waitForTimeout(ms);
    const tap=async(name,parent)=>{
        const xy=await page.evaluate(([n,p])=>{
            const t=ui(n,p?ui(p):undefined).convertToWorldSpaceAR(cc.v2());
            return [t.x/cc.winSize.width*innerWidth,(1-t.y/cc.winSize.height)*innerHeight];
        },[name,parent]);
        await page.touchscreen.tap(...xy);
        console.log('tap',name,parent||'');
        await sleep(90);
    };
    const settle=()=>page.waitForFunction(()=>shop()?.puzzle&&!shop().pending&&!shop().busy&&!shop().watching&&!shop().flights.length,null,{timeout:6500});
    const snap=async name=>{if(out)await page.screenshot({path:out+'/'+name+'.jpg',quality:89})};
    await wait('activityEntry');await sleep(550);
    await page.evaluate(()=>{
        window.audio=__require('AudioManager').audioManager;
        window.settings=__require('GameSettings').gameSettings;
        window.sounds=[];
        const engine=cc.audioEngine;const play=engine.play;
        engine.play=function(clip,loop,volume,...rest){
            const id=play.call(this,clip,loop,volume,...rest);
            sounds.push([clip.name,loop,volume,Math.round(performance.now()),id,clip.duration]);
            return id;
        };
    });
    try{
        await tap('activityEntry');await wait('nightButtons');await sleep(470);
        await tap('nightButtonsAction');await wait('pinField');await settle();
        await page.waitForFunction(()=>audio.currentMusic==='moodShop'&&cc.audioEngine.isMusicPlaying(),null,{timeout:5000});
        const info=()=>page.evaluate(()=>[audio.musicAudioId,cc.audioEngine.getCurrentTime(audio.musicAudioId),cc.audioEngine.isMusicPlaying()]);
        await sleep(1300);
        console.log('before video event',await info());
        await page.evaluate(()=>cc.game.emit('zyx:reward-video',true));await sleep(220);
        console.log('suspended',await info());
        await page.evaluate(()=>cc.game.emit('zyx:reward-video',false));await sleep(420);
        console.log('after recovery',await info());
        let lost=false, ads=0;
        page.on('request',req=>{if(req.url().endsWith('/night/video')) ads++});
        await page.route('**/games/reward-intents/complete',async route=>{
            if(lost)return route.continue();
            const res=await route.fetch();lost=true;
            console.log('confirmed before link failed',res.status(),(await res.json()).data.completed);
            await route.abort('connectionreset');
        });
        await tap('hole','nightTools');await wait('button_模拟观看完成');await sleep(480);
        await tap('button_模拟观看完成');await settle();await sleep(450);
        const state=()=>page.evaluate(()=>({version:shop().version,slots:shop().puzzle.holes.length,retry:!!ui('button_重试'),ad:!!ui('button_模拟观看完成')}));
        console.log('after loss',await state());
        await tap('hole','nightTools');await sleep(490);
        console.log('retry via add slot',await state(),ads);
        if((await state()).ad){await tap('button_模拟观看完成');await settle()}
        console.log('final',await state(),ads);
        // Normal temporary disconnect on a pick. The same operation must be confirmed once.
        let steps=0;
        await page.route('**/night/step',async route=>{
            steps++;
            if(steps>1)return route.continue();
            const res=await route.fetch();console.log('pick saved',res.status());await route.abort('connectionreset');
        });
        await tap('pin-0','plate-0');await wait('button_重试');await sleep(400);
        await tap('button_重试');await settle();
        const r=await page.evaluate(()=>[shop().version,shop().puzzle.count,sounds.filter(k=>k[0]==='mood_pick').length]);
        console.log('after retry',r);assert.deepEqual(r,[2,1,1]);
    }finally{
        console.log('state',await page.evaluate(()=>[audio.currentMusic,audio.gamePaused,cc.audioEngine.isMusicPlaying(),window.audioDest?.context.state,shop()?.puzzle?.holes,shop()?.puzzle?.pins,sounds]));
        await snap('end');
    }
}
(async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
