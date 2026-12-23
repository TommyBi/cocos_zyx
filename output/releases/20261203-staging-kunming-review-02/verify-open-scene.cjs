/* Run inside an isolated local database with the published catalog. Save real intermediate WebGL frames. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const output = process.env.QA_OUTPUT;
const origin = new URL(process.env.FOOTPRINTS_ORIGIN);
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname));
const prefix = '/v1/cocos-zyx';

async function account(api) {
    const deviceId = 'kunming-motion-' + randomUUID();
    let token;
    async function post(endpoint,data) {
        const res = await fetch(api+endpoint,{method:'POST',headers:{'content-type':'application/json',
            ...(token && {authorization:'Bearer '+token})},body:JSON.stringify(data)});
        const reply = await res.json();
        assert.equal(reply.code,0,endpoint+' '+JSON.stringify(reply));
        return reply.data;
    }
    token = (await post('/players/bootstrap',{deviceId})).token;
    await post('/debug/profile',{moodBeanBalance:230,totalMoodBeans:230});
    await post('/footprints/cities/kunming/pass',{expectedBeanCost:100});
    await post('/footprints/cities/kunming/visits',{});
    return {deviceId,token};
}

async function capture(browser,api,viewport) {
    const auth = await account(api);
    const ctx = await browser.newContext({viewport,deviceScaleFactor:2,serviceWorkers:'block'});
    try {
        const page = await ctx.newPage();
        await page.route('**/*',async route=>{
            const url=new URL(route.request().url());
            if (url.origin!==origin.origin) return route.abort();
            if (!url.pathname.startsWith(prefix+'/')) return route.continue();
            const opt={url:api+url.pathname.slice(prefix.length)+url.search,maxRedirects:0};
            if (url.pathname.endsWith('/players/bootstrap')) {
                opt.headers={...route.request().headers(),authorization:'Bearer '+auth.token};
                opt.postData={...route.request().postDataJSON(),deviceId:auth.deviceId};
            }
            const response = await route.fetch(opt);
            if (url.pathname.endsWith('/footprints/cities/kunming') && route.request().method() === 'GET') {
                const reply = await response.json();
                // A scene opened immediately before deployment still holds its old bean offer.
                if (reply.data?.owned && reply.data.available.includes('winter-gulls')) {
                    reply.data.prices['winter-gulls'] = 2;
                    reply.data.scene.unlocks.find(o => o.id === 'winter-gulls').unlockMethod = 'beans';
                    return route.fulfill({response,json:reply});
                }
            }
            return route.fulfill({response});
        });
        await page.addInitScript(()=>{
            window.artNode=function find(name,n=window.cc?.director?.getScene()) {
                if (!n || (!(n instanceof cc.Scene) && !n.activeInHierarchy)) return null;
                if(n.name===name)return n;
                for(const c of n.children){const hit=find(name,c);if(hit)return hit}
                return null;
            };
        });
        async function click(name) {
            await page.waitForFunction(k=>!!window.artNode(k),name);
            const [x,y]=await page.evaluate(k=>{
                const point=window.artNode(k).convertToWorldSpaceAR(cc.v2(0,0));
                const r=document.querySelector('canvas').getBoundingClientRect();
                return [r.left+point.x*r.width/cc.winSize.width,r.top+(1-point.y/cc.winSize.height)*r.height];
            },name);
            await page.mouse.click(x,y);
        }
        async function watch(kind,id) {
            await page.evaluate(({kind,id})=>{
                const art=window.artNode('footprintsArt');
                const start=art.scale;
                window.motionFrame=null;
                const step=()=>{
                    const node=window.artNode('footprintElement-'+id);
                    const alpha=node?.opacity;
                    const zoom=art.scale/start;
                    if(kind==='zoom' ? zoom>1.001 && zoom<1.0117 : alpha>12 && alpha<245){
                        cc.director.off(cc.Director.EVENT_AFTER_DRAW,step);
                        window.motionFrame={kind,id,zoom,scale:art.scale,alpha:alpha??null};
                        cc.game.pause();
                    }
                };
                cc.director.on(cc.Director.EVENT_AFTER_DRAW,step);
            },{kind,id});
        }
        async function frame(kind) {
            await page.waitForFunction(()=>!!window.motionFrame,null,{timeout:15000,polling:40});
            const shot='motion-'+viewport.width+'-'+kind+'.png';
            await page.screenshot({path:path.join(output,shot)});
            const detail=await page.evaluate(()=>{cc.game.resume();return window.motionFrame});
            return {...detail,shot};
        }
        await page.goto(new URL('/?home=1&localApi=1',origin).href);
        await click('footprintsEntry');
        await page.waitForFunction(()=>window.artNode('footprintsOverlay')?._components.some(p=>p.city?.id==='kunming'&&!p.loading&&p.canvas?.full));
        await watch('zoom','academy');
        await click('footprintsCityAction');
        const zoom=await frame('zoom');
        await page.waitForFunction(()=>window.artNode('footprintsExploreHud')?.opacity===255);
        await page.waitForTimeout(450);
        await page.waitForFunction(() => window.artNode('footprintLock-winter-gulls')
            ?.getComponentInChildren(cc.Label)?.string === '2');
        await watch('reveal','academy');
        await click('footprintLock-academy');
        const fade=await frame('reveal');
        await page.waitForFunction(()=>window.artNode('footprintElement-academy')?.opacity===255);
        await page.waitForFunction(() => {
            const marker = window.artNode('footprintLock-winter-gulls');
            return marker && !marker.getComponentInChildren(cc.Label) && marker.opacity === 255;
        });
        const adIntent = page.waitForResponse(r => r.url().endsWith('/kunming/video-intents') && r.ok());
        await click('footprintLock-winter-gulls');
        assert.ok((await (await adIntent).json()).data.intentId);
        return {viewport,zoom,fade, staleBeanLockReplaced:true, realVideoIntentRequested:true};
    } finally { await ctx.close(); }
}

async function main() {
    process.env.NODE_ENV='development';
    process.env.ENABLE_GM_ROUTES='1';
    process.env.FOOTPRINTS_CDN='0';
    const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'kunming-motion-db-'));
    const app=await require(path.join(process.cwd(),'server/src/index')).start(path.join(scratch,'qa.sqlite'));
    const server=app.listen(0,'127.0.0.1');
    await new Promise((ok,fail)=>{server.once('listening',ok);server.once('error',fail)});
    let browser;
    try {
        browser=await chromium.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
        const entries=[];
        for(const viewport of [{width:390,height:844},{width:320,height:568}]){
            entries.push(await capture(browser,'http://127.0.0.1:'+server.address().port+prefix,viewport));
        }
        fs.writeFileSync(path.join(output,'open-scene-cr.json'),JSON.stringify(entries,null,2)+'\n');
        console.log('Verified stale bean lock becomes a playable video lock on both phone sizes.');
    } finally {
        await browser?.close();
        await new Promise(ok=>server.close(ok));
        fs.rmSync(scratch,{recursive:true,force:true});
    }
}
main().catch(err=>{console.error(err);process.exitCode=1});
