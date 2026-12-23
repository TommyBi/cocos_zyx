/* Local sky study from the approved tenth painting. Coordinates in this file are source pixels. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {PNG}=require('pngjs'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),v10=path.resolve(root,'../v10'),layers='production/runtime/layers/',out=root+'/'+layers,old=v10+'/'+layers,review=__dirname+'/review/';
const png=f=>PNG.sync.read(fs.readFileSync(f)),write=(f,p)=>fs.writeFileSync(f,PNG.sync.write(p)),json=(f,p)=>fs.writeFileSync(f,JSON.stringify(p,null,2)+'\n');
const original=png(v10+'/hutong-to-guomao.png'),W=original.width,H=original.height;
const full=Buffer.from(original.data),m=require(old+'manifest.json'),plan=require(v10+'/production/groups.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const priorHash=hash(fs.readFileSync(v10+'/hutong-to-guomao.png'));assert.equal(priorHash,'e6cf562db7df098951d846a8de3e781b2170260e0f67da4fb4bedc0adfdfc074');
const asPNG=(data,width=W,height=H)=>({data,width,height});
const crop=(f,rgba,x,y,width,height)=>{const t=new PNG({width,height});PNG.bitblt(asPNG(rgba),t,x,y,width,height,0,0);write(f,t)};
function scale(img,w,h){
 return execFileSync('ffmpeg',['-v','error','-f','rawvideo','-s',img.width+'x'+img.height,'-pix_fmt','rgba','-i','pipe:0','-vf','scale='+w+':'+h+':flags=lanczos','-frames:v','1','-pix_fmt','rgba','-f','rawvideo','pipe:1'],{input:img.data,maxBuffer:34e6});
}
const smooth=q=>q<=0?0:q>=1?1:q*q*(3-2*q);
function mask(coords,feather,visit){
 const pts=coords.split(' ').map(s=>s.split(',').map(Number)),y=pts.map(p=>p[1]);
 const edges=pts.map(([a,b],j)=>{const [c,d]=pts[(j+1)%pts.length],dx=c-a,dy=d-b;return {a,b,c,d,dx,dy,r:1/(dx*dx+dy*dy)}});
 for(let j=Math.min(...y);j<Math.max(...y);j++){
  const cuts=edges.filter(e=>(e.b>j)!==(e.d>j)).map(e=>e.a+(j-e.b)*e.dx/e.dy).sort((a,b)=>a-b);
  for(let k=0;k<cuts.length;k+=2)for(let i=Math.ceil(cuts[k]);i<cuts[k+1];i++){
   let ds=feather*feather;
   for(const {a,b,dx,dy,r} of edges){const u=i-a,v=j-b,s=Math.min(1,Math.max(0,(u*dx+v*dy)*r));ds=Math.min(ds,(u-s*dx)**2+(v-s*dy)**2)}
   const alpha=smooth(Math.sqrt(ds)/feather);if(alpha>0)visit(i,j,alpha)
  }
 }
}
const mix=(img,p,source,q,a)=>{for(let c=0;c<3;c++)img[p+c]=Math.round(img[p+c]*(1-a)+source[q+c]*a)};
const twins=png(root+'/originals/beijing-observation-towers.png'),guomao=png(root+'/originals/guomao-bronze-towers.png');
assert.equal(twins.width,1354);assert.equal(guomao.width,1576);
// The illustration offered one extra rear disc. Stop the cut at the left shaft and let the adjacent painted sky through.
const clear=Buffer.from(twins.data);
mask('846,701 884,704 885,710 887,912 870,912 868,900 849,898',4,(x,y,a)=>{
 const p=4*(y*twins.width+x),q=4*(y*twins.width+x-46);
 mix(clear,p,twins.data,q,a);
});
const left=scale(asPNG(clear,twins.width,twins.height),596,512),right=scale(guomao,870,551);
const originalBase=Buffer.concat(m.bases.map(b=>png(old+b.file).data));
const trio=['east-glass','west-office','east-tower'];
function composite(dst,tile,l){
 for(let j=0;j<l.height;j++)for(let i=0;i<l.width;i++){
  const p=4*((j+l.y)*W+i+l.x),q=4*(j*l.width+i),a=tile.data[q+3];
  if(a)for(let c=0;c<3;c++)dst[p+c]=Math.round((a*tile.data[q+c]+(255-a)*dst[p+c])/255);
 }
}
const others=new Map();
for(const g of m.unlocks.slice().sort((a,b)=>a.paintOrder-b.paintOrder)){
 const f=g.layer.file,tile=png(old+f);
 if(trio.includes(g.id))composite(originalBase,tile,g.layer);
 else {fs.copyFileSync(old+f,out+f);others.set(g.id,tile)}
}
const before=Buffer.from(originalBase);
for(const g of m.unlocks.slice().sort((a,b)=>a.paintOrder-b.paintOrder))if(others.has(g.id))composite(before,others.get(g.id),g.layer);
assert(before.equals(original.data),'Pre-existing layers overlap a modified building');
// Use the new, lower roofline and the same painted sky between both towers.
const leftShape='431,500 470,481 471,357 503,357 507,422 607,426 686,440 733,499 739,554 741,579 741,594 717,596 717,687 688,696 605,693 559,681 505,683 444,674 431,638';
const leftAt=(x,y)=>4*((y-228)*596+x-250);
// Equalize the two source plates at the contact line, within their clear sky only.
for(let y=356;y<650;y++)for(let x=410;x<750;x++){
 const q=leftAt(x,y),weight=smooth((left[q+2]-left[q+1]-18)/16)*smooth((left[q+2]-198)/23);
 const band=smooth((y-423)/120),gain=(4+10*band)*(1-.55*smooth((y-590)/52));
 for(const [c,n] of [gain,gain*.59,-1.7].entries())left[q+c]=Math.max(0,Math.min(255,Math.round(left[q+c]+n*weight)));
}
mask(leftShape,6,(x,y,a)=>{
 const p=4*(y*W+x),q=leftAt(x,y);
 const f=y>589 && (x>700||x<449)?Math.min(1,a*16):a;mix(full,p,left,q,f);mix(originalBase,p,left,q,f)
});
const eastOffset=[1001,355];
const bronze='1206,621 1219,618 1250,617 1250,605 1295,604 1308,607 1309,617 1328,615 1356,623 1356,720 1363,719 1363,712 1391,712 1391,702 1406,702 1406,690 1498,690 1508,694 1508,700 1516,701 1528,706 1528,712 1548,714 1548,723 1552,723 1552,616 1569,606 1597,605 1598,595 1651,593 1668,599 1669,605 1685,605 1714,617 1713,692 1712,747 1524,747 1523,782 1480,782 1470,791 1468,769 1411,769 1410,760 1366,760 1364,754 1326,754 1325,742 1218,742 1217,712 1206,712';
mask(bronze,4,(x,y,a)=>mix(full,4*(y*W+x),right,4*((y-eastOffset[1])*870+x-eastOffset[0]),y>726?Math.min(1,a*4):a));
const subjects=[
 {id:'west-office',label:'中央广播电视塔',x:486,y:505,z:80,shape:'459,352 516,352 518,535 501,594 499,642 472,643 470,597 452,533',margin:7,sky:-36},
 {id:'east-tower',label:'奥林匹克塔',x:654,y:528,z:81,shape:'616,455 688,455 693,626 673,631 654,646 635,644 619,632',margin:6,sky:-81},
 {id:'east-glass',label:'国贸的咖色双塔',x:1622,y:679,z:82,shape:bronze,margin:4}
];
// Remove only the narrow silhouettes in the left insert, retaining its small intervening rooftops.
for(const g of subjects.filter(g=>g.sky))mask(g.shape,g.margin,(x,y,a)=>{
 const p=(y*W+x)*4;
 if(g.id==='west-office' && y>=638)return;
 if(g.id==='east-tower' && (y>639||y>630&&x>=662||y>628&&x<=632))return;
 const sx=g.id==='west-office'?x+58:x+g.sky;
 const sy=y<=601?y:601-(y-601);
 const index=leftAt(sx,sy);
 if(y>602){
  const offset=(y-sy)/2,reference=leftAt(g.id==='west-office'?505:574,Math.min(y,615));
  const delta=[0,1,2].map(c=>Math.round(left[index+c]+(left[reference+c]-left[index+c])*Math.min(.8,offset/29)));
  mix(originalBase,p,delta,0,a);
 }else mix(originalBase,p,left,index,a);
});
const base=originalBase;
for(const b of m.bases)crop(out+b.file,base,b.x,b.y,b.width,b.height);
const restored=Buffer.from(base);
for(const g of m.unlocks.slice().sort((a,b)=>a.paintOrder-b.paintOrder))if(others.has(g.id))composite(restored,others.get(g.id),g.layer);
// Extract the three landmark layers in their actual draw order. Round-trip straight alpha with integer precision.
for(const s of subjects){
 const pts=s.shape.split(' ').map(n=>n.split(',').map(Number)),x=pts.map(p=>p[0]),y=pts.map(p=>p[1]);
 const x0=Math.min(...x),y0=Math.min(...y),width=Math.max(...x)-x0+1,height=Math.max(...y)-y0+1;
 const im=new PNG({width,height}),file=s.id+'.png',layer={x:x0,y:y0,width,height,file};
 mask(s.shape,s.margin,(i,j,f)=>{
 const p=4*(j*W+i),q=4*((j-y0)*width+i-x0);
 let a=Math.max(1,Math.round(f*255));
 for(let c=0;c<3;c++){const goal=full[p+c],below=restored[p+c];if(below!==goal)a=Math.max(a,Math.ceil(255*Math.abs(goal-below)/(goal>below?255-below:below)))}
 for(let c=0;c<3;c++)im.data[q+c]=Math.round((255*full[p+c]-(255-a)*restored[p+c])/a);
 im.data[q+3]=a;
 });
 const g=m.unlocks.find(g=>g.id===s.id);
 Object.assign(g,{label:s.label,marker:{x:s.x,y:s.y},paintOrder:s.z,layer});
 write(out+file,im);composite(restored,im,layer);others.set(s.id,im)
}
const areas=[[398,352,741,708],[1105,573,1785,899]],count=[0,0];let changedOutside=0,diff=0;
for(let i=0;i<W*H;i++){
 if(full.readUInt32LE(i*4)!==original.data.readUInt32LE(i*4)){const j=areas.findIndex(([l,t,r,b])=>i%W>=l&&i%W<r&&Math.floor(i/W)>=t&&Math.floor(i/W)<b);if(j===-1)changedOutside++;else count[j]++}
 if(full.readUInt32LE(i*4)!==restored.readUInt32LE(i*4))diff++;
}
const report={canvas:m.canvas,priorHash,areas,changedInside:count,changedOutside,diff,groups:m.unlocks.length,video:plan.filter(g=>!g.beans).length,beans:plan.reduce((s,g)=>s+g.beans,0)};
console.log(report);assert.equal(changedOutside,0);assert.equal(diff,0);
write(root+'/hutong-to-guomao.png',asPNG(full));json(out+'manifest.json',m);
report.sha256=hash(fs.readFileSync(root+'/hutong-to-guomao.png'));json(review+'pixels.json',report);
crop(root+'/skyline-before.png',original.data,0,0,W,926);
for(const [name,x,y,w,h] of [['skyline',0,0,W,926],['tv-and-olympic',176,189,756,711],['guomao',917,276,965,672]]){
 crop(root+'/'+name+'.png',full,x,y,w,h);
}
for(const width of [390,320]){
 const height=Math.round(H*width/W);write(root+'/phone-'+width+'.png',asPNG(scale(asPNG(full),width,height),width,height));
}
fs.copyFileSync(root+'/phone-390.png',root+'/phone.png');
for(const n of [0,3,14,26,29,30]){
 const rendered=Buffer.from(base);
 for(const g of m.unlocks.slice().sort((a,b)=>a.paintOrder-b.paintOrder))if(g.order<=n)composite(rendered,others.get(g.id),g.layer);
 crop(review+'sky-'+n+'.png',rendered,0,0,W,925);
 if(n===30)assert(rendered.equals(full));
}
const prices=Object.fromEntries(plan.map(g=>[g.id,g.beans]));
fs.writeFileSync(__dirname+'/progression/manifest.js','window.beijingProgress = '+JSON.stringify({...m,prices,entryCost:50})+';\n');
