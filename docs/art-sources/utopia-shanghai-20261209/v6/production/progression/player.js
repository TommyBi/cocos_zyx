const plan = window.shanghaiProgress;
const byId = id => document.getElementById(id);
const scene = byId('scene');
const ctx = scene.getContext('2d', { alpha:false });
const detail = byId('detail');
const closeup = detail.getContext('2d', { alpha:false });
const groups = plan.unlocks;
const ordered = groups.map((g,i)=>({...g,stage:i+1})).sort((a,b)=>a.paintOrder-b.paintOrder);
const images = new Map();
const base = document.createElement('canvas');
base.width=scene.width; base.height=scene.height;
const total=groups.length;
const step=byId('step'), play=byId('play'), prev=byId('prev'), next=byId('next'), locate=byId('locate');
const speeds=byId('speed');
let current=0, running=false, ready=false, timer=0, tick=0;
let opacity=new Float32Array(total);
const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));

async function load({file}){
    const image=new Image();
    image.src='../runtime/layers/'+file;
    await image.decode();
    images.set(file,image);
}

function draw(){
    ctx.drawImage(base,0,0);
    for(const group of ordered){
        const alpha=opacity[group.stage-1];
        if(alpha===0) continue;
        ctx.globalAlpha=alpha;
        ctx.drawImage(images.get(group.layer.file),group.layer.x,group.layer.y);
    }
    ctx.globalAlpha=1;
    const item=groups[current-1];
    const cropWidth=item?clamp(Math.max(item.layer.width,item.layer.height*1.35)*1.12,148,800):870;
    const cropHeight=cropWidth*detail.height/detail.width;
    const focus=item?item.marker:{x:470,y:570};
    const left=clamp(focus.x-cropWidth/2,0,scene.width-cropWidth);
    const top=clamp(focus.y-cropHeight/2,0,scene.height-cropHeight);
    closeup.drawImage(scene,left,top,cropWidth,cropHeight,0,0,detail.width,detail.height);
}

function describe(){
    step.value=current;
    const label=current?groups[current-1].label:'滨江空景';
    byId('label').textContent=label;
    const item=groups[current-1];
    const price=byId('price');
    if(item){
        const cost=item.unlockMethod==='video' ? '看视频点亮' : '点亮 '+item.beanCost+' 豆';
        const spent=groups.slice(0,current).reduce((sum,offer)=>sum+offer.beanCost,plan.entryCost);
        price.textContent=cost+' · 含门票累计 '+spent+' 豆';
    }else{
        price.textContent='门票 '+plan.entryCost+' 豆';
    }
    const quote=byId('scene-quote');
    quote.textContent=current===0 ? plan.caption : current===total ? plan.completionQuote : '';
    quote.hidden=!quote.textContent;
    byId('count').textContent=String(current).padStart(2,'0')+' / '+total;
    step.setAttribute('aria-valuetext',current+' / '+total+'，'+label);
    prev.disabled=!ready||current===0;
    next.disabled=!ready||current===total;
    play.textContent=running?'暂停':current===total?'重新播放':current?'继续播放':'从空景播放';
    play.setAttribute('aria-pressed',String(running));
    const pin=byId('marker');
    pin.hidden=!locate.checked||current===0;
    if(current){
        const {x,y}=groups[current-1].marker;
        pin.style.left=100*x/scene.width+'%';
        pin.style.top=100*y/scene.height+'%';
    }
}

function go(n,animate=true){
    current=clamp(n,0,total);
    cancelAnimationFrame(tick);
    const from=opacity.slice();
    const target=opacity.map((_,i)=>Number(i<current));
    const start=performance.now();
    const duration=animate && !matchMedia('(prefers-reduced-motion: reduce)').matches?460:0;
    function paint(now){
        const t=duration?Math.min(1,(now-start)/duration):1;
        const smooth=t*t*(3-2*t);
        opacity=from.map((v,i)=>v+(target[i]-v)*smooth);
        draw();
        if(t<1) tick=requestAnimationFrame(paint);
    }
    describe();
    paint(start);
}

function pause(){
    running=false;
    clearTimeout(timer);
    describe();
}

function schedule(){
    clearTimeout(timer);
    if(!running) return;
    timer=setTimeout(()=>{
        go(current+1);
        if(current===total) pause();
        else schedule();
    },Number(speeds.value));
}

function toggle(){
    if(running){pause();return;}
    if(current===total) go(0,false);
    running=true;describe();schedule();
}
play.onclick=toggle;
prev.onclick=()=>{pause();go(current-1);};
next.onclick=()=>{pause();go(current+1);};
step.oninput=()=>{const n=Number(step.value);pause();go(n,false);};
locate.onchange=describe;
speeds.onchange=schedule;
document.addEventListener('visibilitychange',()=>{if(document.hidden && running) pause();});

(async()=>{
    try{
        await Promise.all([...plan.bases,...groups.map(g=>g.layer)].map(load));
        const under=base.getContext('2d',{alpha:false});
        for(const tile of plan.bases) under.drawImage(images.get(tile.file),tile.x,tile.y);
        step.max=String(total);ready=true;step.disabled=false;play.disabled=false;
        const initial=Number(new URLSearchParams(location.search).get('step'));
        go(Number.isInteger(initial) ? clamp(initial,0,total) : 0,false);
        if(!new URLSearchParams(location.search).has('paused') && !matchMedia('(prefers-reduced-motion: reduce)').matches) toggle();
    }catch(error){
        console.error(error);
        byId('label').textContent='图层载入失败，请刷新页面';
    }
})();
