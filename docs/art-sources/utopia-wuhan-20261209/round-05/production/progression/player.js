const plan = window.wuhanProgress;
const byId = id => document.getElementById(id);
const scene = byId('scene');
const ctx = scene.getContext('2d', { alpha:false });
const detail = byId('detail');
const closeup = detail.getContext('2d', { alpha:false });
const groups = plan.unlocks;
const ordered = groups.map((g,i)=>({...g,stage:i+1}));
const paintLayers=[...ordered].sort((a,b)=>a.paintOrder-b.paintOrder);
const focus=byId('focus');
for(const g of groups)focus.add(new Option(g.label,g.id));
focus.add(new Option('虾锅茶桌和踩水母女','tea-family'));
function selectedIds(){
    if(focus.value==='tea-family')return ['hillside-tea-table','mother-daughter-puddle'];
    return focus.value ? [focus.value] : [];
}
const images = new Map();
const base = document.createElement('canvas');
base.width=scene.width; base.height=scene.height;
const total=groups.length;
const step=byId('step'), play=byId('play'), prev=byId('prev'), next=byId('next'), locate=byId('locate');
const speeds=byId('speed');
let current=0, running=false, ready=false, timer=0, tick=0;
let opacity=new Float32Array(total);
const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));

async function load(src){
    const image=new Image();
    image.src=src;
    await image.decode();
    images.set(src,image);
}

function draw(){
    ctx.drawImage(base,0,0);
    for(const group of paintLayers){
        const alpha=opacity[group.stage-1];
        if(alpha===0) continue;
        ctx.globalAlpha=alpha;
        ctx.drawImage(images.get('../runtime/layers/'+group.layer.file),group.layer.x,group.layer.y);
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
    const ids=selectedIds();
    const label=focus.value?focus.selectedOptions[0].text:current?groups[current-1].label:'龟山空景';
    byId('label').textContent=label;
    byId('count').textContent=String(focus.value?ids.length:current).padStart(2,'0')+' / '+total;
    const visible=focus.value?ids:groups.slice(0,current).map(g=>g.id);
    const beans=visible.reduce((sum,id)=>sum+plan.prices[id],0);
    const videos=visible.filter(id=>plan.prices[id]===0).length;
    const cost=plan.prices[groups[current-1]?.id];
    const action=!current?'门票 '+plan.entryCost+' 豆':visible.length===2&&focus.value?'组合预览':cost===0?'看视频点亮':cost+' 豆点亮';
    byId('price').textContent=action+'　·　装饰 '+beans+'/130 豆　·　视频 '+videos+'/9';
    step.setAttribute('aria-valuetext' ,current+' / '+total+'，'+label);
    step.disabled=!ready||!!focus.value;
    prev.disabled=!ready||current===0||!!focus.value;
    next.disabled=!ready||current===total||!!focus.value;
    play.textContent=focus.value?'播放全部':running?'暂停':current===total?'重新播放':current?'继续播放':'从空景播放';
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
    const ids=selectedIds();
    const target=opacity.map((_,i)=>Number(focus.value?ids.includes(groups[i].id):i<current));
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
    if(focus.value){focus.value='';go(0,false);}
    if(current===total) go(0,false);
    running=true;describe();schedule();
}
focus.onchange=()=>{
    pause();
    const index=groups.findIndex(g=>g.id===selectedIds()[0]);
    go(index<0?0:index+1,false);
};
play.onclick=toggle;
prev.onclick=()=>{pause();go(current-1);};
next.onclick=()=>{pause();go(current+1);};
step.oninput=()=>{const n=Number(step.value);pause();go(n,false);};
locate.onchange=describe;
speeds.onchange=schedule;
document.addEventListener('visibilitychange',()=>{if(document.hidden && running) pause();});

(async()=>{
    try{
        await Promise.all([...plan.bases,...groups.map(g=>g.layer)].map(tile=>load('../runtime/layers/'+tile.file)));
        const under=base.getContext('2d',{alpha:false});
        for(const tile of plan.bases) under.drawImage(images.get('../runtime/layers/'+tile.file),tile.x,tile.y);
        ready=true;focus.disabled=false;step.disabled=false;play.disabled=false;
        go(0,false);
        const query=new URLSearchParams(location.search);
        if([...focus.options].some(o=>o.value && o.value===query.get('group'))){focus.value=query.get('group');focus.onchange();return;}
        const frame=Number(query.get('step'));
        if(query.has('step')&&Number.isInteger(frame)&&frame>=0&&frame<=total){go(frame,false);return;}
        if(!query.has('paused') && !matchMedia('(prefers-reduced-motion: reduce)').matches) toggle();
    }catch(error){
        console.error(error);
        byId('label').textContent='图层载入失败，请刷新页面';
    }
})();
