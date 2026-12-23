'use strict';
const $=id=>document.getElementById(id), plan=window.beijingProgress;
const groups=plan.unlocks, ordered=groups.slice().sort((a,b)=>a.paintOrder-b.paintOrder);
const view=$('scene'),scene=document.createElement('canvas'),detail=$('detail');
scene.width=plan.canvas.width;scene.height=plan.canvas.height;
const ctx=scene.getContext('2d',{alpha:false}),lens=detail.getContext('2d',{alpha:false});
const display=view.getContext('2d',{alpha:false});
const previews=[];
// Halve in stages to avoid aliasing on rails and rooftops at small phone widths.
function downsample(source,targetWidth){
 for(let level=0;source.width>targetWidth*2;level++){
  if(!previews[level]){
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(source.width/2);canvas.height=Math.ceil(source.height/2);
   previews[level]=canvas.getContext('2d',{alpha:false});
  }
  const next=previews[level];
  next.drawImage(source,0,0,next.canvas.width,next.canvas.height);
  source=next.canvas;
 }
 return source;
}
// The detail inset is landscape. Keep faces, shoes and the photographer's phone in frame.
const closeUps={
 'west-office':[260,269,463], 'east-tower':[306,300,350], 'east-glass':[753,256,640],
 'canal-photo':[549,1045,540], 'hutong-rickshaw':[773,1068,532],
 'photo-friends':[285,1306,765], 'shaobing':[92,1032,515],
 'china-zun':[686,176,740], 'shop-open':[108,982,697],
};
const base=document.createElement('canvas'),images=new Map(),focusSelect=$('focus'),step=$('step');
base.width=plan.canvas.width;base.height=plan.canvas.height;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const cost=g=>plan.prices[g.id],method=g=>cost(g)?cost(g)+' 豆':'模拟看视频';
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let history=[],solo=null,active=null,ready=false,playing=false,timer=0,frame=0;
let opacity=new Float32Array(groups.length);
const visible=()=>solo?[solo]:history;
const pending=()=>groups.filter(g=>!history.includes(g)).slice(0,3);
const num=n=>String(n).padStart(2,'0');
const icon=(video)=>'<svg viewBox="0 0 20 20" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">'+(video?'<rect x="1.5" y="3" width="17" height="14" rx="3"/><path d="M8 6.5v7l6-3.5Z" fill="currentColor" stroke="none"/>':'<rect x="3.5" y="8" width="13" height="10" rx="2"/><path d="M6 8V6a4 4 0 0 1 8 0v2M10 12v2"/>')+'</svg>';
for(const group of groups)focusSelect.add(new Option(num(group.order)+'　'+group.label+' · '+method(group),group.id));
function draw(){
 ctx.globalAlpha=1;ctx.drawImage(base,0,0);
 for(const g of ordered){
  const a=opacity[g.order-1];if(a<=0)continue;
  ctx.globalAlpha=a;ctx.drawImage(images.get(g.layer.file),g.layer.x,g.layer.y);
 }
 ctx.globalAlpha=1;
 const tw=Math.max(1,Math.round(view.clientWidth*devicePixelRatio)),th=Math.round(tw*scene.height/scene.width);
 if(view.width!==tw||view.height!==th){view.width=tw;view.height=th;}
 display.imageSmoothingQuality='high';
 display.drawImage(downsample(scene,tw),0,0,tw,th);
 const preset=closeUps[active?.id],box=active?.layer;
 const center=preset?{x:preset[0]*2,y:preset[1]*2}:active?.marker||{x:918,y:790};
 const w=preset?preset[2]*2:box?clamp(Math.max(box.width*1.35,box.height*1.85),400,scene.width):scene.width;
 const h=w*detail.height/detail.width;
 const x=clamp(center.x-w/2,0,scene.width-w),y=clamp(center.y-h/2,0,scene.height-h);
 lens.imageSmoothingQuality='high';
 lens.drawImage(scene,x,y,w,h,0,0,detail.width,detail.height);
}
function pinPosition(node,x,y){
 node.style.left=x*100/scene.width+'%';node.style.top=y*100/scene.height+'%';
}
function markers(){
 const layer=$('locks');layer.replaceChildren();
 if(!ready||solo||playing||!$('show').checked||!layer.clientWidth)return;
 const width=layer.clientWidth,height=layer.clientHeight,used=[];
 for(const g of pending()){
  const marker=document.createElement('button'),video=!cost(g);
  marker.className='pin'+(video?' movie':'');
  marker.innerHTML=icon(video)+(video?'视频':cost(g)+' 豆');
  marker.title=g.label+' · '+method(g);marker.setAttribute('aria-label',marker.title);
  const x=clamp(g.marker.x/scene.width*width,36,width-36);
  const y0=g.marker.y/scene.height*height;
  const y=[0,-43,43,-86,86,-129,129].map(off=>clamp(y0+off,20,height-20)).find(v=>used.every(p=>Math.abs(x-p.x)>76||Math.abs(v-p.y)>38));
  if(y===undefined)continue;
  used.push({x,y});marker.style.left=x+'px';marker.style.top=y+'px';
  marker.onclick=()=>{if(pending().includes(g))unlock(g);};
  layer.append(marker);
 }
}
function update(){
 const list=visible(),n=list.length,finished=n===groups.length;
 $('count').textContent=num(n)+' / '+groups.length;
 $('title').textContent=finished?'全城已点亮':active?active.label:plan.caption;
 $('beans').textContent=list.reduce((s,g)=>s+cost(g),0);
 $('videos').textContent=list.filter(g=>!cost(g)).length;
 $('how').textContent=finished?plan.completionQuote:solo?'单独预览 · '+method(solo)+' · 选择「按进度查看全景」返回':active?'第 '+num(active.order)+' 组　'+(cost(active)?cost(active)+' 颗开心豆':'模拟看视频 · 免豆')+'　·　'+(playing?'正在逐件点亮':'已点亮'):'点击画面中的锁点，或自动播放全部 30 组。';
 step.value=n;step.setAttribute('aria-valuetext',n+' / 30');
 $('play').innerHTML=(playing?'暂停':finished?'重新播放':n&&!solo?'继续播放':'自动播放')+' <span>'+(playing?'Ⅱ':'▶')+'</span>';
 $('play').setAttribute('aria-pressed',String(playing));
 $('prev').disabled=!ready||(!solo&&!n);$('next').disabled=!ready||finished;
 markers();
}
function render(animate=false,flash=false){
 cancelAnimationFrame(frame);const list=visible();active=list.at(-1)||null;
 const from=opacity.slice(),to=groups.map(g=>Number(list.includes(g)||(solo?.id==='shaobing'&&g.id==='shop-open')));
 const start=performance.now(),duration=animate&&!reduced.matches?510:0;
 function tick(time){
  const t=duration?clamp((time-start)/duration,0,1):1,scale=t*t*(3-2*t);
  opacity=from.map((a,i)=>a+(to[i]-a)*scale);draw();
  if(t<1)frame=requestAnimationFrame(tick);
 }
 update();tick(start);const ring=$('ring');ring.classList.remove('flash');
 if(active&&flash){pinPosition(ring,active.marker.x,active.marker.y);void ring.offsetWidth;ring.classList.add('flash');}
}
function stop(){clearTimeout(timer);playing=false;}
function clearSolo(){solo=null;focusSelect.value='';}
function progress(n){stop();clearSolo();history=groups.slice(0,n);render();}
function unlock(g){if(!g||history.includes(g))return;history.push(g);if(history.length===groups.length)stop();render(true,true);}
function schedule(){
 clearTimeout(timer);if(!playing)return;
 timer=setTimeout(()=>{unlock(pending()[0]);schedule();},Number($('speed').value));
}
$('play').onclick=()=>{
 if(playing){stop();update();return;}
 if(solo||history.length===groups.length)progress(0);
 playing=true;update();if(!history.length)unlock(pending()[0]);schedule();
};
$('prev').onclick=()=>{stop();if(solo)clearSolo();else history.pop();render(true);};
$('next').onclick=()=>{stop();if(solo){const next=groups[solo.order];if(next){solo=next;focusSelect.value=next.id;}else clearSolo();render(false,true);}else unlock(pending()[0]);};
step.oninput=()=>progress(Number(step.value));$('empty').onclick=()=>progress(0);$('full').onclick=()=>progress(groups.length);
$('speed').onchange=schedule;$('show').onchange=markers;
focusSelect.onchange=()=>{stop();solo=groups.find(g=>g.id===focusSelect.value);render(false,!!solo);};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){stop();update();}});
new ResizeObserver(()=>{if(ready)draw();markers();}).observe(view);
async function init(){
 const controls=[...document.querySelectorAll('select,button,input')];
 controls.forEach(c=>c.disabled=true);
 try{
  await Promise.all([...plan.bases,...groups.map(g=>g.layer)].map(async t=>{
   const im=new Image();im.src='../runtime/layers/'+t.file;
   await im.decode();images.set(t.file,im);
  }));
  const bg=base.getContext('2d',{alpha:false});for(const t of plan.bases)bg.drawImage(images.get(t.file),t.x,t.y);
  controls.forEach(c=>c.disabled=false);ready=true;render();
  const query=new URLSearchParams(location.search);
  if(query.has('step'))progress(clamp(Number(query.get('step'))||0,0,groups.length));
  if(query.get('play')==='1'&&!reduced.matches)$('play').click();
 }catch(e){$('title').textContent='图层载入失败';$('how').textContent='请在包含图层的原目录中打开预览。';console.error(e);}
}
init();
