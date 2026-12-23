'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const output = __dirname;
const repo = path.resolve(output, '../../../..');
const root = path.join(repo, 'build/preview-staging-chengdu-20261201-nogm/web-mobile');
const version = '2026.12.01.01';
const stage = 'https://staging-api.tcjstory.cn';
const cdn = 'https://cdn.tcjstory.cn';
const wxReferer = 'https://servicewechat.com/wxdc39c78bfd045896/0/page-frame.html';
const prefix = '/v1/cocos-zyx';
const manifest = city => require(path.join(repo, 'server/src/footprints-art/v4', city, 'manifest.json'));
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.png':'image/png',
    '.jpg':'image/jpeg', '.mp3':'audio/mpeg', '.ttf':'font/ttf', '.woff':'font/woff', '.ico':'image/x-icon' };
const client = { version, debug: false, mainSha256: hash(fs.readFileSync(path.join(root, 'assets/main/index.js'))),
    homeSha256: hash(fs.readFileSync(path.join(root, 'assets/home/index.js'))) };

function localSite() {
    return http.createServer((req,res) => {
        const url = new URL(req.url, 'http://localhost');
        const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
        if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
        fs.readFile(file, (err, data) => {
            if (err) { res.writeHead(404).end(); return; }
            res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream','Cache-Control':'no-store' }).end(data);
        });
    });
}

async function run() {
    const server = localSite();
    await new Promise((resolve,reject) => server.once('error',reject).listen(0,'127.0.0.1',resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const report = { client, staging: stage, cdnHost: cdn, viewport: { width:390,height:844 }, devicePixelRatio:2,
        transport:{api:'web client directly to Staging HTTPS',cdn:'real HTTPS object GET with the project-approved WeChat Referer; local browser response adds CORS for WebGL',wxReferer},
        steps: [], api: [], assets: [], cdnNetwork: [], console: [], unexpected: [], failure: null };
    const pending = [];
    let browser, page;
    const qaDevice = 'qa_chengdu_release_web_' + crypto.randomUUID();
    try {
        browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
        const context = await browser.newContext({ viewport:report.viewport, deviceScaleFactor:report.devicePixelRatio, serviceWorkers:'block' });
        page = await context.newPage();
        page.setDefaultTimeout(30000);
        page.on('pageerror', err => report.console.push(err.message));
        page.on('requestfailed', req => {
            const u=new URL(req.url());
            if ([stage,cdn].includes(u.origin)) report.unexpected.push(req.method()+' '+u.pathname+' '+req.failure()?.errorText);
        });
        const reads = new Map();
        await page.route('**/*', async route => {
            const req = route.request(), u = new URL(req.url());
            if (u.origin === origin) return route.continue();
            if (u.origin === cdn) {
                if (req.method() !== 'GET') return route.abort();
                const response = await route.fetch({headers:{...req.headers(), referer:wxReferer}, maxRedirects:0, timeout:30000});
                const headers=response.headers();
                if (u.pathname.includes('/footprints/v4/')) {
                    const bytes=await response.body();
                    report.cdnNetwork.push({url:response.url(),status:response.status(),bytes:bytes.length,sha256:hash(bytes),
                        contentType:headers['content-type'],cacheControl:headers['cache-control'],eTag:headers.etag,
                        rawAccessControlAllowOrigin:headers['access-control-allow-origin']||null});
                }
                return route.fulfill({response,headers:{...headers,'access-control-allow-origin':origin}});
            }
            if (u.origin !== stage) { report.unexpected.push(req.method()+' '+u.origin+u.pathname); return route.abort(); }
            if (req.method() === 'POST' && u.pathname === prefix+'/players/bootstrap') {
                return route.continue({ postData: JSON.stringify({ ...req.postDataJSON(), deviceId:qaDevice }) });
            }
            if (req.method() === 'GET' || req.method() === 'OPTIONS') return route.continue();
            // A brand-new account enters its own tutorial. Pause and save it through the player's controls.
            if (req.method() === 'POST' && [prefix+'/games/start',prefix+'/games/checkpoint'].includes(u.pathname)) return route.continue();
            report.unexpected.push(req.method()+' '+u.pathname);return route.abort();
        });
        page.on('response', res => {
            const u = new URL(res.url()), method = res.request().method();
            if (u.origin === stage && method !== 'OPTIONS') {
                const info = { method, url:u.origin+u.pathname, status:res.status() }; report.api.push(info);
                pending.push((async()=>{
                    const body=await res.json(); info.code=body.code; if(body.errorCode)info.errorCode=body.errorCode;
                    if (u.pathname === prefix+'/players/bootstrap' && body.data?.profile) {
                        info.qaPlayerSha256=hash(body.data.profile.playerId);
                        info.balance=body.data.profile.moodBeanBalance;
                    }
                    if (u.pathname.startsWith(prefix+'/footprints')) reads.set(u.pathname,body.data);
                })().catch(e=>{report.unexpected.push('Staging response '+u.pathname+' '+e.message);}));
            }
            const parts = u.pathname.match(/^\/cocos-zyx\/footprints\/v4\/(chongqing|chengdu)\/([^/]+)$/);
            if(u.origin === cdn && parts && method === 'GET') {
                const [,city,name]=parts;
                pending.push((async()=>{
                    const bytes=await res.body(), meta=manifest(city).files[name];
                    const item={city,url:u.origin+u.pathname,status:res.status(),contentType:res.headers()['content-type'],bytes:bytes.length,sha256:hash(bytes)};
                    item.matchesManifest=!!meta && meta.sha256===item.sha256 && meta.bytes===item.bytes;
                    report.assets.push(item);
                })().catch(e=>{report.unexpected.push('CDN response '+u.pathname+' '+e.message);}));
            }
        });
        await context.addInitScript(()=>{
            window.qaFind=function locate(name,n=window.cc?.director?.getScene()) {
                if(!n || (!(n instanceof cc.Scene) && !n.activeInHierarchy))return null;
                if(n.name===name)return n; for(const child of n.children) {const r=locate(name,child);if(r)return r;} return null;
            };
            window.qaPanel=()=>window.qaFind('footprintsOverlay')?._components.find(c=>c.canvas);
        });
        async function click(name) {
            await page.waitForFunction(name=>!!window.qaFind(name),name);
            const [x,y]=await page.evaluate(name=>{
                const n=window.qaFind(name);const p=n.convertToWorldSpaceAR(cc.v2(0,0));
                const rect=document.querySelector('canvas').getBoundingClientRect();
                return [rect.left+p.x*rect.width/cc.winSize.width,rect.top+(1-p.y/cc.winSize.height)*rect.height];
            },name);
            assert.ok(x>=0 && x<report.viewport.width && y>=0 && y<report.viewport.height,name);
            await page.mouse.click(x,y);
        }
        async function shoot(name) {
            await page.screenshot({path:path.join(output,name+'.png')});report.steps.push(name);
        }
        await page.goto(origin+'/?home=1', {waitUntil:'domcontentloaded'});
        await page.waitForFunction(()=>!!window.qaFind('pauseButton') || !!window.qaFind('clientVersion'));
        if (await page.evaluate(()=>!!window.qaFind('pauseButton'))) {
            await page.waitForTimeout(400);
            await click('pauseButton');
            await click('button_保存返回');
            report.startup='dedicated new QA account → introductory round → pause → save and return home';
        }
        await page.waitForFunction(()=>!!window.qaFind('footprintsDriftingScene') && !!window.qaFind('clientVersion'));
        const runtime=await page.evaluate(()=>({ version:qaFind('clientVersion').getComponent(cc.Label).string,
            webgl:cc.game.renderType===cc.game.RENDER_TYPE_WEBGL,debug:!!window.CC_DEBUG,
            gmControl:!!(qaFind('gmFloatingBubble')||qaFind('gmPanel')) }));
        assert.equal(runtime.version,'v'+version);assert.equal(runtime.webgl,true);assert.equal(runtime.debug,false);assert.equal(runtime.gmControl,false);
        report.runtime=runtime;
        await shoot('01-首页');await click('footprintsEntry');
        await page.waitForFunction(()=>{const p=window.qaPanel();return p?.city?.id==='chongqing' && !p.loading && !!window.qaFind('footprintsStop-chengdu');});
        await shoot('02-西南路线');await click('footprintsStop-chengdu');
        await page.waitForFunction(()=>{const p=window.qaPanel();return p?.city?.id==='chengdu' && !p.loading && p.canvas?.root?.opacity===255 && !!window.qaFind('footprintsCityGlass');});
        await page.waitForTimeout(550);
        report.chengdu=await page.evaluate(()=>{const p=window.qaPanel(),d=p.canvas.data;return {city:p.city.id,title:d.scene.title,
            owned:p.city.owned,entryCost:d.entryCost,shownPrice:window.qaFind('footprintsCityPrice')?.getComponent(cc.Label)?.string,
            total:d.scene.unlocks.length,artRoot:d.scene.artRoot,blur:d.scene.blur};});
        assert.equal(report.chengdu.city,'chengdu');assert.equal(report.chengdu.owned,false);assert.equal(report.chengdu.entryCost,100);
        assert.match(report.chengdu.shownPrice,/100/);assert.equal(report.chengdu.total,43);
        assert.equal(report.chengdu.artRoot,cdn+'/cocos-zyx/footprints/v4/chengdu');
        await shoot('03-成都购票概览');
        await Promise.all(pending);
        const directory=reads.get(prefix+'/footprints');
        assert.equal(directory.activeCityId,'chongqing');
        assert.deepEqual(directory.cities.filter(c=>c.available).map(c=>c.id),['chongqing','chengdu']);
        assert.ok(report.api.some(a=>a.method==='POST' && a.url===stage+prefix+'/players/bootstrap' && a.status===200 && a.qaPlayerSha256));
        assert.ok(report.assets.some(a=>a.city==='chengdu' && new URL(a.url).pathname.endsWith('/'+report.chengdu.blur)));
        assert.ok(report.assets.every(a=>a.matchesManifest && a.status===200));
        assert.ok(report.assets.every(a=>report.cdnNetwork.some(n=>n.url===a.url && n.status===200 && n.sha256===a.sha256 && n.bytes===a.bytes)));
        assert.deepEqual(report.console,[]);assert.deepEqual(report.unexpected,[]);
        report.result='passed';
        console.log('Staging client '+runtime.version+' opened '+report.chengdu.title+' at '+report.viewport.width+'px; CDN hashes verified '+report.assets.length);
    } catch(error) {
        report.failure=error.message;
        if(page) await page.screenshot({path:path.join(output,'diagnostic.png')}).catch(()=>{});
        throw error;
    } finally {
        await Promise.allSettled(pending);
        fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(report,null,2)+'\n');
        if(browser)await browser.close();
        await new Promise(resolve=>server.close(resolve));
    }
}
run().catch(err=>{console.error(err.message);process.exitCode=1;});
