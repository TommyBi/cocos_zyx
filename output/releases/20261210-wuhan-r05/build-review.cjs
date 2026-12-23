const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH),{pathToFileURL}=require('node:url');
const scenes=[
 {label:'船已点亮',caption:'第 26 步，长船和远船都已出现，大桥还未点亮。',titles:['修复前','修复后','大桥点亮后'],frames:['before-river26','after-river26','after-river29']},
 {label:'船未点亮',caption:'第 25 步，船底倒影和航迹随船一起隐藏。',titles:['修复前','修复后','两条船点亮后'],frames:['before-river25','after-river25','after-river26']},
 {label:'近岸客船',caption:'白船经过近岸，船底倒影和两道尾浪随船出现。',titles:['修复前','修复后','白船点亮后'],frames:['before-noferry','after-noferry','after-ferry25']}
];
const images=Object.fromEntries([...new Set(scenes.flatMap(o=>o.frames))].map(f=>[f,'data:image/png;base64,'+fs.readFileSync(path.join(__dirname,f+'.png')).toString('base64')]));
const html=`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>武汉 · 江面倒影</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f8f5ec;color:#243e38;font:15px/1.4 "PingFang SC",sans-serif}main{max-width:785px;margin:auto;padding:20px 18px 24px}header,nav{display:flex;justify-content:space-between;align-items:center;gap:4px}h1{font:700 24px "Songti SC",serif;margin:0}button{background:transparent;border:0;border-radius:6px;font:inherit;padding:7px 12px;color:#456259;cursor:pointer}button[aria-pressed=true]{color:white;background:#39675b}p{font-size:14px;margin:10px 0;color:#526b61}figure{margin:12px 0 0;position:relative}canvas{display:block;width:100%;height:auto;border-radius:5px}figcaption{position:absolute;top:8px;left:8px;padding:3px 10px;border-radius:4px;font-size:14px;color:white;background:#234b41eb}figure:first-of-type figcaption{background:#81513feb}
@media(max-width:564px){main{padding:14px 8px}header{display:block}nav{justify-content:start;margin-top:8px}button{font-size:14px;padding:6px 10px}figcaption{font-size:12px;top:3px;left:3px;padding:2px 6px}p{font-size:13px}}
</style>
<main><header><h1>武汉 · 江面倒影</h1><nav aria-label="切换画面"></nav></header><p aria-live="polite"></p><section></section></main>
<script>
const scenes=${JSON.stringify(scenes)}, sources=${JSON.stringify(images)};
let turn=0;
async function show(index){
 const seq=++turn, info=scenes[index];
 const frames=await Promise.all(info.frames.map(async file=>{const img=new Image();img.src=sources[file];await img.decode();return img;}));
 if(seq!==turn)return;
 document.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
 document.querySelector('p').textContent=info.caption;
 const section=document.querySelector('section');section.replaceChildren();
 frames.forEach((img,i)=>{
  const fig=document.createElement('figure'),c=document.createElement('canvas'),caption=document.createElement('figcaption');
  const [x,y,w,h]=index===2?[0,20,350,161]:[282,32,659,226];c.width=w;c.height=h;
  c.getContext('2d').drawImage(img,x,y,w,h,0,0,w,h);
  caption.textContent=info.titles[i];fig.append(c,caption);section.append(fig);
 });
 document.body.dataset.ready=index;
}
scenes.forEach(({label},i)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>show(i);document.querySelector('nav').append(b);});
show(0);
</script></html>`;
const out=path.join(__dirname,'river-review.html');fs.writeFileSync(out,html);
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--allow-file-access-from-files']});
 try{
 const page=await browser.newPage({viewport:{width:700,height:820},deviceScaleFactor:1.5});
 await page.goto(pathToFileURL(out).href);
 for(const i of [0,1,2]){
  await page.locator('button').nth(i).click();
  await page.waitForFunction(i=>Number(document.body.dataset.ready)===i,i);
  assert.equal(await page.locator('canvas').count(),3);
  await page.locator('main').screenshot({path:path.join(__dirname,['bridge','barge','ferry'][i]+'-comparison.png')});
 }
 const preview=pathToFileURL(path.join(path.dirname(process.env.FOOTPRINTS_MASTER),'production/progression/index.html')).href;
 for(const step of [25,26,29]){
  await page.goto(preview+'?step='+step);await page.waitForSelector('#step:enabled');
  assert.equal(await page.inputValue('#step'),String(step));
  const num=await page.evaluate(async uri=>{
    const img=new Image();img.src=uri;await img.decode();
    const q=document.createElement('canvas');q.width=941;q.height=285;
    q.getContext('2d').drawImage(img,0,0);
    const a=q.getContext('2d').getImageData(0,0,941,285).data;
    const b=document.querySelector('#scene').getContext('2d').getImageData(0,430,941,285).data;
    return a.reduce((sum,c,k)=>sum+(Math.abs(c-b[k])>1?1:0),0);
  },images['after-river'+step]);
  console.log(step,num);assert.equal(num,0);
 }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
