const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const ctx = await browser.newContext({viewport:{width:1280,height:860}});
    await ctx.addInitScript(() => {
      window.find = function find(name,root=window.cc?.director?.getScene()) {
        if(!root || (!(root instanceof cc.Scene)&&!root.activeInHierarchy))return;
        if(root.name === name)return root;
        for(const c of root.children){const found=find(name,c);if(found)return found;}
      };
      window.panel=()=>window.find('footprintsOverlay')?._components.find(c=>Array.isArray(c.cities));
    });
    const page = await ctx.newPage();
    const origin='http://127.0.0.1:7673/hongkong.html';
    async function enter(url) {
      await page.goto(url);
      await page.waitForEvent('framenavigated',{predicate:f=>f.parentFrame() && f.url().includes('home=1')});
      const frame=page.frames().find(f=>f.parentFrame());
      await frame.waitForFunction(()=>window.panel()?.city?.id==='hongkong' && !window.panel().loading);
      return frame;
    }
    async function click(frame,name){
      await frame.waitForFunction(n=>!!window.find(n),name);
      const pos=await frame.evaluate(n=>{
        const node=window.find(n), p=node.convertToWorldSpaceAR(cc.v2(0,0));
        const canvas=document.getElementById('GameCanvas'), rect=canvas.getBoundingClientRect(), view=cc.view.getViewportRect();
        return {x:rect.left+(view.x+p.x*cc.view.getScaleX())*rect.width/canvas.width,
                y:rect.bottom-(view.y+p.y*cc.view.getScaleY())*rect.height/canvas.height};
      },name);
      const box=await page.locator('iframe').boundingBox();
      await page.mouse.click(box.x+pos.x,box.y+pos.y);
    }
    let frame=await enter(origin);
    assert.equal(await frame.evaluate(()=>panel().city.owned),false);
    await page.screenshot({path:__dirname+'/desktop-station.png'});
    await click(frame,'footprintsCityAction');
    await frame.waitForFunction(()=>panel()?.city?.owned&&!panel().busy);
    frame=await enter(origin+'?completion=1');
    await frame.waitForFunction(()=>find('footprintsExploreHud')?.opacity===255&&!panel().busy);
    assert.equal(await frame.evaluate(()=>panel().city.count),21);
    await click(frame,'footprintLock-star-ferry-photographer');
    await frame.waitForFunction(()=>find('footprintsCompletionQuote')?.children.filter(n=>n.opacity>=250).map(n=>n.getComponent(cc.Label)?.string||'').join('')==='做人呢，最紧要开心。\n你饿唔饿？我煮个面俾你食吖');
    await page.screenshot({path:__dirname+'/desktop-ending.png'});
    await frame.waitForFunction(()=>find('footprintsExploreShare')?.opacity===255);
    await click(frame,'footprintsExploreShare');
    const card=frame.getByRole('img',{name:'香港分享图'});await card.waitFor({state:'visible'});
    assert.equal(await frame.locator('dialog p').innerText(),'饮杯奶茶食个包，乜都过得去');
    frame=await enter(origin);
    assert.deepEqual(await frame.evaluate(()=>[panel().city.owned,panel().city.count]),[true,0]);
    console.log('Desktop wrapper verified by mouse: ticket, isolated final lock, quote, share card, return to regular save.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
