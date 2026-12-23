/** 本地弹窗布局/误触/音频接线验收；演示棋盘不保存或提交成绩。 */
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Users/liuyang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const out=path.resolve(process.env.MODAL_OUTPUT || 'build/modal-audio');
fs.mkdirSync(out,{recursive:true});
const origin="http://127.0.0.1:"+Number(process.env.PREVIEW_PORT || 7466);
const reviveMessage='好遗憾！\n快来复活挑战更高记录吧';
function checkReviveMessage(modal){
 const body=modal.message.find(l=>l.text===reviveMessage);
 assert.ok(body,JSON.stringify(modal.message));
 assert.equal(body.wrap,false);
 assert.equal(body.text.split('\n').length,2);
 assert.equal(body.lineHeight,52);
 assert.equal(modal.pleading,0,'复活正文不再显示追榜表情');
 const revive=modal.buttons[0],buttonTop=revive.y+revive.height/2;
 const dx=body.x,dy=body.y-(modal.titleBottom+buttonTop)/2;
 assert.ok(body.centered && Math.abs(dx)<=.5 && Math.abs(dy)<=.5,'正文须在标题阴影下沿与复活按钮上沿之间居中 '+JSON.stringify({dx,dy}));
 assert.ok(body.bottom>buttonTop && body.top<modal.titleBottom,'正文不能碰到标题或复活按钮');
 return {text:body.text,lineHeight:body.lineHeight,dx,dy};
}
(async()=>{const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const results=[];
try{for(const[width,height]of[[390,844],[320,568],[768,1024]]){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true});const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/?localApi=1&autostart=1&toolVisuals=1');await page.waitForFunction(()=>window.__toolVisualPreview&&!window.__toolVisualPreview.locked,{},{timeout:30000});
 const clickScene=async text=>{const p=await page.evaluate(text=>{const root=__require('UIManager').uimanager.modal;const b=root.getComponentsInChildren(cc.Button).find(b=>b.node.getComponentsInChildren(cc.Label).some(l=>l.string===text));if(!b)throw Error('没有按钮 '+text);const p=b.node.convertToWorldSpaceAR(cc.v2());return{x:p.x/cc.winSize.width*innerWidth,y:(1-p.y/cc.winSize.height)*innerHeight};},text);await page.touchscreen.tap(p.x,p.y);};
 const inspect=async()=>page.evaluate(()=>{
  const panel=__require('UIManager').uimanager.modal.getChildByName('panel');
  const shadow=panel.getChildByName('modalTitleShadow');
  const buttons=panel.children.filter(n=>n.getComponent(cc.Button)&&n.getChildByName('label'));
  const [a,b]=buttons, vertical=a.x===b.x;
  const middle=vertical ? (a.y-a.height/2+b.y+b.height/2)/2 : a.y;
  const p=panel.convertToWorldSpaceAR(cc.v2(0,middle));
  return {
   buttons:buttons.map(n=>{
    const label=n.getChildByName('label'),video=n.getChildByName('videoGlyph');
    return {text:label.getComponent(cc.Label).string,fontSize:label.getComponent(cc.Label).fontSize,
     labelScale:label.scale,width:n.width,height:n.height,x:n.x,y:n.y,video:!!video,card:!!n.getChildByName('reviveCardGlyph'),
     videoOnRight:!!video && video.x>label.x,
     labelY:label.y,plain:n.children.length===1&&!n.getComponent(cc.Graphics)&&!n.getComponent(cc.Sprite)&&label.x===0};
   }),
   panelHeight:panel.height,panelWidth:panel.width,titleBottom:shadow.y-shadow.height/2,
   pleading:panel.children.filter(n=>/^revivePleading/.test(n.name)).length,
   gap:vertical?a.y-b.y-(a.height+b.height)/2:b.x-a.x-(a.width+b.width)/2,
   gapPoint:{x:p.x/cc.winSize.width*innerWidth,y:(1-p.y/cc.winSize.height)*innerHeight},
   labels:panel.getComponentsInChildren(cc.Label).map(l=>l.string),
   message:panel.children.filter(n=>n.getComponent(cc.Label)).map(n=>{
    const l=n.getComponent(cc.Label);
    return {text:l.string,wrap:l.enableWrapText,x:n.x,y:n.y,bottom:n.y-n.height/2,top:n.y+n.height/2,fontSize:l.fontSize,
     centered:l.horizontalAlign===cc.Label.HorizontalAlign.CENTER && l.verticalAlign===cc.Label.VerticalAlign.CENTER,
     lineHeight:l.font instanceof cc.BitmapFont?l.lineHeight*l.fontSize/l.font.fontSize:l.lineHeight};
   })
  };
 });
 await page.getByRole('button',{name:'复活卡',exact:true}).click();await page.waitForTimeout(350);let card=await inspect();assert.deepEqual(card.buttons.map(b=>b.text),['下次吧','复活']);assert.ok(card.buttons.every(b=>b.height===96));assert.equal(card.gap,32);assert.equal(card.buttons[1].card,true);assert.equal(card.buttons[0].fontSize,card.buttons[1].fontSize);assert.equal(card.buttons[0].labelScale,card.buttons[1].labelScale);assert.equal(card.buttons[1].labelScale,1);
 await page.mouse.click(card.gapPoint.x,card.gapPoint.y);assert.equal(await page.evaluate(()=>!!__require('UIManager').uimanager.modal),true,'按钮间空隙不得触发任一操作');await page.screenshot({path:path.join(out,'card-'+width+'.png')});await clickScene('下次吧');await page.waitForFunction(()=>!__toolVisualPreview.locked);
 await page.getByRole('button',{name:'气球弹窗',exact:true}).click();await page.waitForTimeout(350);let balloon=await inspect();assert.ok(balloon.buttons.every(b=>b.height===96));assert.equal(balloon.gap,32);assert.deepEqual(balloon.buttons.map(b=>b.text),['才不要','帮帮我']);assert.ok(balloon.buttons.every(b=>!b.plain));assert.equal(balloon.buttons[1].video,true);assert.ok(balloon.labels.includes('棋盘太挤？我来炸个场！\n随机投弹，炸开周围色块！'));assert.ok(!balloon.labels.includes('随机投弹，炸开周围色块'));const body=balloon.message.find(l=>l.text.startsWith('棋盘'));assert.ok(body.fontSize>=30);assert.equal(body.lineHeight,40);
 await page.mouse.click(balloon.gapPoint.x,balloon.gapPoint.y);assert.equal(await page.evaluate(()=>!!__require('UIManager').uimanager.modal),true);await page.screenshot({path:path.join(out,'balloon-'+width+'.png')});await clickScene('才不要');await page.waitForFunction(()=>!__toolVisualPreview.locked);

 // 演示工具栏在小屏上会挡住标题。
 await page.getByRole('button',{name:'广告复活',exact:true}).evaluate(b=>b.parentElement.style.display='none');
 await page.evaluate(()=>{
  const game=__toolVisualPreview;
  game.previewActions=[];
  for(const name of ['requestRevive','finishGame']){
   const original=game[name];
   game[name]=reason=>{game.previewActions.push([name,reason]);original.call(game,reason);};
  }
 });
 const cases=[
  {name:'rival',entries:[{playerId:'test-rival',nickname:'隔壁小熊',value:500,rank:1}],score:321},
  {name:'long',entries:[{playerId:'test-rival',nickname:'非常非常非常长的玩家昵称',value:99999999,rank:1}],score:99},
  {name:'leading',entries:[{playerId:'test-rival',nickname:'隔壁小熊',value:100,rank:1}],score:321},
  {name:'empty',entries:[],score:321}
 ];
 for(const item of cases){
  const green=await page.evaluate(async item=>{
   const g=__toolVisualPreview;
   await g.rankChaseSnapshot;
   g.rankChaseSnapshot=Promise.resolve(item.entries);
   __require('ZyxGameModule').zyxGameModule.score=item.score;
   if(g.rankChase){
    g.rankChase.entries=item.entries;
    g.rankChase.score=item.score;
    g.rankChase.render();
   }
   // 绘制完成后的 fillColor 是最后一层高光，直接核对绘制主按钮传入的底色。
   const {uimanager:ui,BUTTON_COLORS}=__require('UIManager'),draw=ui.drawButtonSurface;
   let green=false;
   ui.drawButtonSurface=function(node,w,h,color,...other){
    if(node.name==='button_复活') green=['r','g','b'].every(key=>color[key]===BUTTON_COLORS.green[key]);
    return draw.call(this,node,w,h,color,...other);
   };
   try { g.showReviveModal('文案验收'); } finally { ui.drawButtonSurface=draw; }
   return green;
  },item);
  assert.ok(green,'复活主按钮使用绿色');
  await page.waitForTimeout(300);
  const modal=await inspect(), [revive,later]=modal.buttons;
  assert.deepEqual(modal.buttons.map(b=>b.text),['复活','下次吧']);
  assert.ok(revive.width>420 && revive.width<modal.panelWidth && revive.height>96 && revive.fontSize>32);
  assert.ok(revive.videoOnRight && revive.labelScale===1);
  assert.ok(later.plain && later.fontSize<revive.fontSize && later.height>=88 && later.width>=150);
  assert.ok(revive.x===0 && later.x===0);
  assert.equal(modal.gap,6,'两处触控区紧凑排布且不重叠');
  assert.equal(modal.panelHeight/2+later.y-later.height/2,0,'下次吧触控区延伸至弹窗底边');
  assert.equal(revive.y-revive.height/2-(later.y+later.labelY),38,'复活按钮下沿与下次吧文字中心的距离');
  checkReviveMessage(modal);
  await page.touchscreen.tap(modal.gapPoint.x,modal.gapPoint.y);
  assert.equal(await page.evaluate(()=>!!__require('UIManager').uimanager.modal),true);
  await page.screenshot({path:path.join(out,'revive-'+item.name+'-'+width+'.png')});
  const accept=item.name==='rival'||item.name==='leading';
  await clickScene(accept?'复活':'下次吧');
  await page.waitForFunction(()=>!__toolVisualPreview.locked);
  assert.deepEqual(await page.evaluate(()=>__toolVisualPreview.previewActions.splice(0)),[[accept?'requestRevive':'finishGame','文案验收']]);
 }
 const sound=await page.evaluate(()=>{const audio=__require('AudioManager').audioManager,loader=__require('AssetLoader');audio.previewAudioOwner=true;audio.webFocused=true;audio.appVisible=true;const captured=[],original=cc.audioEngine.playEffect;cc.audioEngine.playEffect=(clip,loop)=>{captured.push({name:clip.name,loaded:clip.loaded,url:clip.nativeUrl,loop});return original.call(cc.audioEngine,clip,loop);};audio.playSound('bomb');audio.playSound('lightning');cc.audioEngine.playEffect=original;return captured;});assert.equal(sound.length,2);assert.deepEqual(sound.map(s=>s.name),['sound_bomb','sound_sd']);assert.ok(sound.every(s=>s.loaded&&!s.loop));
 for(const sample of sound){const url=new URL(sample.url,page.url());const response=await fetch(url);assert.equal(response.status,200);const bytes=Buffer.from(await response.arrayBuffer());assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),crypto.createHash('sha256').update(fs.readFileSync('assets/bundles/effects/sound/'+sample.name+'.mp3')).digest('hex'),'运行时音效必须与用户原文件一致');}
 await page.goto(origin+'/?localApi=1&autostart=1&toolVisuals=1&reviveDemo=1');
 await page.waitForFunction(()=>window.cc && cc.director.getScene() &&
  __require('UIManager').uimanager.currentModal?.getChildByName('panel')?.getChildByName('button_下次吧'));
 await page.waitForTimeout(350);
 const demo=await inspect();
 assert.deepEqual(demo.buttons.map(b=>b.text),['复活','下次吧']);
 const message=checkReviveMessage(demo);
 await page.screenshot({path:path.join(out,'revive-demo-'+width+'.png')});
 // 模拟中途取消，必须重新展示两个选项，且不消耗复活机会。
 await page.evaluate(()=>{
  const g=cc.director.getScene().getComponentsInChildren(cc.Component).find(c=>c.pieceLayer && c.hammerButton);
  const accept=g.showRewardOffer;
  g.showRewardOffer=done=>{g.showRewardOffer=accept;done(false);};
 });
 await clickScene('复活');
 await page.waitForFunction(()=>__require('UIManager').uimanager.currentModal?.getChildByName('panel')?.scale===1);
 const retry=await inspect();
 assert.deepEqual(retry.buttons,demo.buttons);
 assert.deepEqual(checkReviveMessage(retry),message);
 assert.equal(await page.evaluate(()=>__require('ZyxGameModule').zyxGameModule.isGameOver()),true);
 if(width===320){
  await clickScene('下次吧');
  await page.waitForFunction(()=>__require('UIManager').uimanager.currentModal?.getComponentsInChildren(cc.Label)
   .some(l=>l.string==='本局结算'));
 }else{
  await clickScene('复活');
  await page.waitForFunction(()=>{
   const g=cc.director.getScene().getComponentsInChildren(cc.Component).find(c=>c.pieceLayer && c.hammerButton);
   return g?.reviveUsed&&!g.locked&&!__require('ZyxGameModule').zyxGameModule.isGameOver();
  });
 }
 assert.deepEqual(errors,[]);
 results.push({width,height,buttonHeight:96,buttonGap:32,balloonActionsAndVideo:true,compactMessage:true,
  reviveRivalScenarios:cases.length,reviveMessage:message,reviveGreen:true,revive:demo.buttons,reviveGap:demo.gap,
  bottomInset:demo.panelHeight/2+demo.buttons[1].y-demo.buttons[1].height/2,demo:width===320?'settled':'resumed',
  cancelRestoresPrompt:true,reviveTouchBranches:true,gapDoesNotClick:true,userAudioExactBytes:true,pageErrors:errors});
 await context.close();
}fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify(results,null,2));console.log('Modal and user audio checks passed:',results.length,'viewport sizes');}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
