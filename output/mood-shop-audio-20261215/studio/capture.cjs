const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert=require('node:assert/strict');
const out='../checks/';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
 try{
 const width=Number(process.argv[2]||390),height=width===390?844:568;
 const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1.5});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e);console.log('PAGE ERROR',e)});
 page.on('console',msg=>{if(msg.type()==='error'||(msg.type()==='warning'&&!msg.text().includes('GL Driver'))) console.log(msg.type(),msg.text().slice(0,300))});
 await page.goto("http://127.0.0.1:7516/?home=1&localApi=1",{waitUntil:"domcontentloaded"});
 await page.evaluate(()=>{
  window.findNight=(name,node=window.cc?.director?.getScene())=>{
   if(!node||(!(node instanceof cc.Scene)&&!node.active))return;
   if(node.name===name)return node;
   for(const child of node.children){ const x=window.findNight(name,child);if(x)return x;}
  };
  window.ng=()=>window.findNight('nightGame')?.getComponent('NightGame');
  window.coords=(name,parent,dx,dy)=>{
   const node=window.findNight(name,parent?window.findNight(parent):undefined);
   if(!node)throw Error('cannot find '+name);
   const p=node.convertToWorldSpaceAR(cc.v2(dx,dy));
   return [p.x*innerWidth/cc.winSize.width,innerHeight-p.y*innerHeight/cc.winSize.height]
  };
 });
 const wait=async name=>page.waitForFunction(n=>!!window.findNight(n),name,{timeout:9000});
 const shot=async (name)=>{await page.screenshot({path:out+name+'-'+width+'.png'})};
 const tap=async (name,parent='',dx=0,dy=0)=>{const pts=await page.evaluate(a=>window.coords(...a),[name,parent,dx,dy]);await page.touchscreen.tap(...pts)};
 const state=async ()=>page.evaluate(()=>{const n=ng();if(!n)return null; const m=n.puzzle;return {full:m.full,level:m.level,busy:n.busy,moving:n.flights.length,won:m.won,selecting:m.selecting,count:m.count,boxes:m.boxes,holes:m.holes,remaining:m.pins.map((a,i)=>m.left(i).length)}});
 const settle=async ()=>{await page.waitForFunction(()=>!!ng()&&!ng().busy&&!ng().pending&&!ng().flights.length,null,{timeout:6000});await sleep(130)};
 await wait('activityEntry');await sleep(650);
 const fs=require('fs');fs.mkdirSync('film',{recursive:true});
 await page.evaluate(()=>{
    const orig=cc.director.calculateDeltaTime;
    cc.director.calculateDeltaTime=function(now){orig.call(this,now);this._deltaTime=1/30;};
    window.watchShot=(key)=>{
       const g=ng();g.playbackRate=1;window.film=[];window.cues=[];let started=false, tail=0;
       const record=()=>{
          if(!started && (ng().effect||ng().flights.length)){
            started=true;cues.push([key,film.length]);
          }
          if(!started && film.length>=7) film.shift();
          film.push(cc.game.canvas.toDataURL('image/jpeg',.94).split(',')[1]);
          if(started&&!g.effect&&!g.flights.length && ++tail>=10) {
             cc.director.off(cc.Director.EVENT_AFTER_DRAW,record);window.finished=true;g.fly=old;
          }
       };
       window.finished=false;
       const old=g.fly;
       g.fly=function(f,dt){let ended=old.call(this,f,dt);if(ended&&f.move.to.basket)cues.push(['basket',film.length]);return ended};
       cc.director.on(cc.Director.EVENT_AFTER_DRAW,record);
    };
 });
 let frame=0,cues=[];
 const start=async key=>{await page.evaluate(k=>watchShot(k),key);await sleep(300)};
 const end=async()=>{await page.waitForFunction(()=>window.finished,null,{timeout:12000});
    let [data,markers]=await page.evaluate(()=>[film,window.cues]);console.log('film',data.length,markers);
    cues.push(...markers.map(([k,n])=>[k,n+frame]));
    for(const img of data)fs.writeFileSync('film/'+String(frame++).padStart(4,'0')+'.jpg',Buffer.from(img,'base64'));
    fs.writeFileSync('cues.json',JSON.stringify({frame,cues}));
 };
 await tap('activityEntry');await wait('nightButtons');await sleep(550);await tap('nightButtons');await wait('pinField');await settle();
 await page.evaluate(()=>{const gm=findNight('gmFloatingBubble');if(gm)gm.active=false;});
 const use=async(prop)=>{await tap(prop,'nightTools');await wait('button_模拟观看完成');await sleep(470);await tap('button_模拟观看完成');};
 await start('hole');await use('hole');await end();
 console.log('pins',await page.evaluate(()=>ng().puzzle.pins),await state());
 let hold=0;
 for(let i=0;i<4;i++){
   const pos=await page.evaluate(()=>{const g=ng(),p=g.puzzle;
   for(let i=0;i<g.buttons.length;i++)for(const j of p.left(i))if(!p.boxes.includes(p.pins[i][j])&&g.physics.coveringPin(i,j)===-1)return coords('pin-'+j,'plate-'+i,0,0);
   });if(!pos)break;
   await start('pick');await page.touchscreen.tap(...pos);await end();hold++;
 }
 console.log('held',hold);if(hold){await start('sweep');await use('clear');await end()}
 await use('melt');await wait('nightMeltGuide');await sleep(480);await start('melt');await tap('nightMeltGuide');await end();
 for(let i=0;i<3;i++){
   const pos=await page.evaluate(()=>{const g=ng(),p=g.puzzle;
   for(let i=0;i<g.buttons.length;i++)for(const j of p.left(i))if(p.boxes.includes(p.pins[i][j])&&g.physics.coveringPin(i,j)===-1)return coords('pin-'+j,'plate-'+i,0,0);
   });if(!pos)break;await start('pick');await page.touchscreen.tap(...pos);await end();
 }
 assert.equal(errors.length,0);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
