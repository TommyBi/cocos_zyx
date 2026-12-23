/* Local sky study from the eleventh painting. Coordinates in this file are source pixels. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {PNG}=require('pngjs'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),v11=path.resolve(root,'../v11'),layers='production/runtime/layers/',out=root+'/'+layers,old=v11+'/'+layers,review=__dirname+'/review/';
const png=f=>PNG.sync.read(fs.readFileSync(f)),write=(f,p)=>fs.writeFileSync(f,PNG.sync.write(p)),json=(f,p)=>fs.writeFileSync(f,JSON.stringify(p,null,2)+'\n');
const original=png(v11+'/hutong-to-guomao.png'),W=original.width,H=original.height;
const m=require(old+'manifest.json'),plan=require(root+'/../v10/production/groups.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const priorHash=hash(fs.readFileSync(v11+'/hutong-to-guomao.png'));assert.equal(priorHash,'84bc91fe5bc5b4aed979db134fb72be8cceca2b2fa682a2c09370c04eafbde5a');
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
function composite(dst,tile,l){
 for(let j=0;j<l.height;j++)for(let i=0;i<l.width;i++){
  const p=4*((j+l.y)*W+i+l.x),q=4*(j*l.width+i),a=tile.data[q+3];
  if(a)for(let c=0;c<3;c++)dst[p+c]=Math.round((a*tile.data[q+c]+(255-a)*dst[p+c])/255);
 }
}
const priorBase=Buffer.concat(m.bases.map(b=>png(old+b.file).data));
const base=Buffer.from(priorBase),others=new Map(),paintOrder=()=>m.unlocks.slice().sort((a,b)=>a.paintOrder-b.paintOrder);
const before=Buffer.from(base);
for(const g of paintOrder()){
 const tile=png(old+g.layer.file);
 composite(before,tile,g.layer);
 if(g.id!=='east-glass')others.set(g.id,tile);
 if(!['west-office','east-tower','east-glass'].includes(g.id))fs.copyFileSync(old+g.layer.file,out+g.layer.file);
}
assert(before.equals(original.data),'The previous artwork must restore exactly');
// Put back the source sky and the buildings originally hidden behind the two ordinary office towers.
// Both were separate overlays in v10. The new Guomao group replaces their silhouettes.
const sky=png(root+'/../v10/'+layers+'base-1.png');
for(let row=304;row<641;row++){
 const start=(W*row+1500)*4;
 sky.data.copy(base,start,start,(W*row+1841)*4);
}
// Use the original clean skyline to remove the edges of buildings hidden by v10's old blue towers.
const clean=scale(png(root+'/../v10/originals/clean-city.png'),W,1216);
const grade=[];
for(let y=0;y<650;y+=20){
 const shifts=[[],[],[]];
 for(let j=y;j<y+20;j++)for(let x=0;x<W;x+=3){
  const p=(j*W+x)*4,b=original.data;
  if(b[p+2]-b[p+1]<19||b[p+1]-b[p]<15||b[p+2]<182||b[p+2]-b[p]>133)continue;
  for(let c=0;c<3;c++)shifts[c].push(b[p+c]-clean[p+c]);
 }
 grade.push(shifts.map(s=>s.sort((a,b)=>a-b)[s.length>>1]||0));
}
function cleanRoofline(x,y,a){
 const p=(y*W+x)*4,t=Math.max(0,y/20-.5),i=Math.floor(t),f=t-i;
 for(let c=0;c<3;c++){
  const shift=grade[i][c]*(1-f)+grade[Math.min(i+1,grade.length-1)][c]*f;
  base[p+c]=Math.min(255,Math.max(0,Math.round(base[p+c]*(1-a)+(clean[p+c]+shift*smooth((620-y)/100))*a)));
 }
}
mask('1499,392 1540,391 1585,435 1692,430 1710,575 1718,636 1580,670 1546,667 1499,643 1498,597',12,cleanRoofline);
// Restore the lower edge to the China Zun layer where its old backing used to be visible.
const zun=others.get('china-zun'),zl=m.unlocks.find(g=>g.id==='china-zun').layer;
mask('1386,555 1436,531 1440,594 1432,605 1388,608',8,(x,y,a)=>{
 cleanRoofline(x,y,a);
 const p=(y*W+x)*4,q=((y-zl.y)*zl.width+x-zl.x)*4;
 if(priorBase.readUInt32LE(p)===base.readUInt32LE(p))return;
 let alpha=Math.max(zun.data[q+3],Math.round(255*a),1);
 for(let c=0;c<3;c++){
  const goal=original.data[p+c],below=base[p+c];
  if(below!==goal)alpha=Math.max(alpha,Math.ceil(255*Math.abs(goal-below)/(goal>below?255-below:below)));
 }
 for(let c=0;c<3;c++)zun.data[q+c]=Math.round((255*original.data[p+c]-(255-alpha)*base[p+c])/alpha);
 zun.data[q+3]=alpha;
});
write(out+zl.file,zun);
const rawStadiums=png(root+'/originals/olympic-green.png'),rawCbd=png(root+'/originals/china-world.png');
assert.deepEqual([rawStadiums.width,rawStadiums.height,rawCbd.width,rawCbd.height],[1470,1070,1401,1123]);
const stadiums={data:scale(rawStadiums,357,287),width:357,height:287,x:388,y:493,sx:357/390,sy:287/284};
const cbd={data:scale(rawCbd,910,730),width:910,height:730,x:972,y:164,sx:1,sy:1};
function group(id,label,plate,marker,polys,order){
 const g=m.unlocks.find(u=>u.id===id),previous=others.get(id);
 const parts=polys.map(([fade,shape])=>[fade,shape.split(' ').map(point=>{
  const [x,y]=point.split(',').map(Number);return [Math.round(x*plate.sx),Math.round(y*plate.sy)];
 })]);
 const xs=parts.flatMap(([,pts])=>pts.map(p=>p[0]+plate.x)),ys=parts.flatMap(([,pts])=>pts.map(p=>p[1]+plate.y));
 if(previous){xs.push(g.layer.x,g.layer.x+previous.width-1);ys.push(g.layer.y,g.layer.y+previous.height-1)}
 const x=Math.min(...xs),y=Math.min(...ys),width=Math.max(...xs)-x+1,height=Math.max(...ys)-y+1;
 const im=new PNG({width,height}),file=id+'.png';
 if(previous)PNG.bitblt(previous,im,0,0,previous.width,previous.height,g.layer.x-x,g.layer.y-y);
 for(const [fade,pts] of parts)mask(pts.map(a=>a.join(',')).join(' '),fade,(i,j,f)=>{
   const source=(j*plate.width+i)*4,target=((j+plate.y-y)*width+i+plate.x-x)*4;
   const alpha=Math.round(f*255);
   if(alpha>im.data[target+3]){plate.data.copy(im.data,target,source,source+3);im.data[target+3]=alpha}
 });
 Object.assign(g,{label,marker:{x:marker[0],y:marker[1]},paintOrder:order,layer:{x,y,width,height,file}});
 others.set(id,im);write(out+file,im);
}
// Preserve each tower's existing pixels. The venue masks meet along the treeline with no shared glass or steel.
group('west-office','电视塔与水立方',stadiums,[488,578],[
 [2.5,'45,185 67,179 100,179 155,186 157,207 164,214 163,226 102,227 78,221 49,225']
],80);
group('east-tower','奥林匹克塔与鸟巢',stadiums,[623,623],[
 [3,'151,182 155,172 170,165 187,163 219,166 237,169 271,169 305,163 326,163 340,167 344,179 339,199 345,212 349,230 311,238 290,231 241,236 203,227 160,228 160,207']
],81);
// The skyline is cut around all five rooflines. Keep the original China Zun in the gap even if it unlocks last.
group('east-glass','国贸新老楼群',cbd,[1587,556],[
 [2,'246,330 256,325 273,323 275,315 296,314 309,305 313,316 318,318 321,322 327,321 329,315 333,322 340,323 350,328 351,338 351,581 334,581 334,592 288,594 287,578 247,577'],
 [2,'355,501 367,499 369,493 393,492 394,496 420,495 423,491 460,492 462,495 551,499 554,496 567,497 573,503 573,581 548,582 549,603 507,603 485,599 438,597 428,593 385,593 355,588'],
 [2.5,'534,331 539,248 545,181 551,101 589,92 615,102 625,315 629,315 633,309 655,308 667,312 669,320 683,324 690,329 690,583 583,583 583,474 557,474 555,478 538,477 536,450 534,442'],
 [2.5,'701,516 701,369 704,296 708,199 708,161 754,148 777,159 779,208 785,294 788,427 787,516 733,517 733,532 701,532']
],82);
for(const b of m.bases)crop(out+b.file,base,b.x,b.y,b.width,b.height);
const full=Buffer.from(base),restored=Buffer.from(base);
for(const g of paintOrder()){
 composite(full,others.get(g.id),g.layer);composite(restored,png(out+g.layer.file),g.layer);
}
const areas=[[425,639,715,737],[1205,253,1842,795]],count=[0,0];let changedOutside=0,diff=0;
for(let i=0;i<W*H;i++){
 if(full.readUInt32LE(i*4)!==original.data.readUInt32LE(i*4)){const j=areas.findIndex(([l,t,r,b])=>i%W>=l&&i%W<r&&Math.floor(i/W)>=t&&Math.floor(i/W)<b);if(j===-1)changedOutside++;else count[j]++}
 if(full.readUInt32LE(i*4)!==restored.readUInt32LE(i*4))diff++;
}
const report={canvas:m.canvas,priorHash,areas,changedInside:count,changedOutside,diff,groups:m.unlocks.length,video:plan.filter(g=>!g.beans).length,beans:plan.reduce((s,g)=>s+g.beans,0)};
console.log(report);assert.equal(changedOutside,0);assert.equal(diff,0);
write(root+'/hutong-to-guomao.png',asPNG(full));json(out+'manifest.json',m);
report.sha256=hash(fs.readFileSync(root+'/hutong-to-guomao.png'));json(review+'pixels.json',report);
crop(root+'/skyline-before.png',original.data,0,0,W,926);
for(const [name,x,y,w,h] of [['skyline',0,0,W,926],['olympic-green',260,297,600,543],['guomao',950,140,932,755]]){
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
const {caption,completionQuote}=require(path.resolve(root,'../../../../server/src/footprints-content/beijing.json'));
const prices=Object.fromEntries(plan.map(g=>[g.id,g.beans]));
fs.writeFileSync(__dirname+'/progression/manifest.js','window.beijingProgress = '+JSON.stringify({...m,prices,entryCost:50,caption,completionQuote})+';\n');
