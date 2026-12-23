/* All coordinates in the plan use the half-size drawing grid. Keep both pixels of every painted stroke. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto'),{PNG}=require('pngjs');
const root=path.resolve(__dirname,'..'),out=path.join(__dirname,'runtime/layers');
const read=file=>PNG.sync.read(fs.readFileSync(file)),save=(file,img)=>fs.writeFileSync(file,PNG.sync.write(img));
const source=read(path.resolve(root,'../v9/hutong-to-guomao.png')),W=source.width,H=source.height;
assert.equal(W,1882);assert.equal(H,3344);
function plate(file,x,y,w,h){
    const rgba=execFileSync('ffmpeg',['-v','error','-i',path.join(root,'originals',file+'.png'),'-vf','scale='+w+':'+h+':flags=lanczos','-pix_fmt','rgba','-f','rawvideo','pipe:1'],{maxBuffer:32e6});
    return {rgba,x,y,w,h};
}
const style=plate('promenade-fashion',776,1564,710,792);
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
/* Polygon interiors replace the occluded subject. The registration margin stays on the original background. */
function paint(target,src,points,margin,claim){
 const pts=points.trim().split(/\s+/).map(v=>v.split(',').map(x=>Number(x)*2));
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
 const minX=Math.max(0,src.x,Math.floor(Math.min(...xs))),maxX=Math.min(W,src.x+src.w,Math.ceil(Math.max(...xs)));
 const minY=Math.max(0,src.y,Math.floor(Math.min(...ys))),maxY=Math.min(H,src.y+src.h,Math.ceil(Math.max(...ys)));
 const lines=pts.map(([x,y],i)=>{const [a,b]=pts[(i+1)%pts.length],dx=a-x,dy=b-y;return {x,y,a,b,dx,dy,len:1/(dx*dx+dy*dy||1)}});
 for(let y=minY;y<maxY;y++){
  const cuts=[];for(const l of lines)if((l.y>y)!=(l.b>y))cuts.push(l.x+(y-l.y)*l.dx/l.dy);
  cuts.sort((a,b)=>a-b);
  for(let k=0;k<cuts.length;k+=2)for(let x=Math.max(minX,Math.ceil(cuts[k]));x<Math.min(maxX,cuts[k+1]);x++){
   let ds=4*margin*margin;
   for(const l of lines){const ax=x-l.x,ay=y-l.y,frac=Math.min(1,Math.max(0,(ax*l.dx+ay*l.dy)*l.len));ds=Math.min(ds,(ax-frac*l.dx)**2+(ay-frac*l.dy)**2)}
   const a=smooth(Math.sqrt(ds)/(margin*2)),p=y*W+x,i=4*p,j=4*((y-src.y)*src.w+x-src.x);
   if(!a)continue;
   for(let c=0;c<3;c++)target[i+c]=Math.round(target[i+c]*(1-a)+src.rgba[j+c]*a);
   if(claim)claim[p]=Math.max(1,Math.round(a*255));
  }
 }
}
paint(source.data,style,'438,838 478,842 514,845 605,874 658,914 649,959 632,978 614,1029 621,1083 610,1129 548,1139 498,1120 458,1097 461,1015 469,935 472,918 403,867',8);
save(path.join(root,'hutong-to-guomao.png'),source);
const crop=(img,x,y,width,height)=>{const result=new PNG({width,height});PNG.bitblt(img,result,x,y,width,height,0,0);return result};
save(path.join(root,'promenade.png'),crop(source,810,1616,641,687));

// Work front to back. Each tile carries only pixels changed by removing that element.
const plates={cab:plate('carbase',900,1640,982,1310),near:plate('no-near',826,1652,566,732),girls:plate('without-girls',0,2056,1882,1288),walk:plate('without-walkers',780,1598,694,780),city:plate("clean-city",0,0,W,1216),bridge:plate("clean-bridge",0,800,W,1160),door:plate("clean-door",0,966,1090,1398),lane:plate("clean-lane",0,1520,W,1824)};
// Align sky tones using only unchanged blue sky around the registered silhouettes.
const sky=plates.city;
for(let y=0;y<640;y+=20){
 const shifts=[[],[],[]];
 for(let j=y;j<y+20;j++)for(let x=0;x<W;x+=3){
  const p=(j*W+x)*4,b=source.data;
  if(b[p+2]-b[p+1]<19 || b[p+1]-b[p]<15 || b[p+2]<182 || b[p+2]-b[p]>133)continue;
  for(let c=0;c<3;c++)shifts[c].push(b[p+c]-sky.rgba[p+c]);
 }
 sky.rows??=[];sky.rows.push(shifts.map(s=>s.sort((a,b)=>a-b)[s.length>>1]||0));
}
for(let y=0;y<640;y++)for(let x=0;x<W;x++){
 const row=Math.max(0,y/20-.5),i=Math.floor(row),f=row-i;
 for(let c=0;c<3;c++){
 const p=4*(y*W+x)+c,shift=(1-f)*sky.rows[i][c]+f*sky.rows[Math.min(i+1,31)][c];
 sky.rgba[p]=Math.max(0,Math.min(255,sky.rgba[p]+Math.round(shift*smooth((620-y)/100))));
 }
}
// The umbrella in the clean promenade plate is in front of the two walkers.
for(let y=1920;y<1990;y++)for(let x=1238;x<1335;x++){
 const j=4*((y-1598)*694+x-780);
 if(x>1255+(1976-y)*.70||plates.walk.rgba[j]>plates.walk.rgba[j+2]+14){
   const k=4*((y-1598)*694+x-780-88);
   plates.walk.rgba.copy(plates.walk.rgba,j,k,k+4);
 }
}
const plan=JSON.parse(fs.readFileSync(path.join(__dirname,'groups.json')));
const scene={width:W,height:H,data:Buffer.from(source.data)},groups=[],layers=new Map();
const front=[30,27,4,13,22,28,11,16,26,2,18,7,19,10,20,25,1,9,15,5,17,23,6,12,8,21,14,24,29,3];
const previous=Buffer.alloc(scene.data.length),weights=new Uint8Array(W*H);
for(const [depth,n] of front.entries()){
 const g=plan[n-1],{id,label,x,y,plate:kind,polygon,feather}=g;
 scene.data.copy(previous);
 weights.fill(0);
 for(const points of polygon.split('|')) paint(scene.data,plates[kind],points,feather,weights);
 const xs=polygon.split(/[| ]/).map(s=>+s.split(',')[0]*2),ys=polygon.split(/[| ]/).map(s=>+s.split(',')[1]*2);
 const left=Math.max(0,Math.floor(Math.min(...xs)-1)),top=Math.max(0,Math.floor(Math.min(...ys)-1)),right=Math.min(W,Math.ceil(Math.max(...xs)+1)),bottom=Math.min(H,Math.ceil(Math.max(...ys)+1));
 const width=right-left,height=bottom-top,tile=new PNG({width,height}),file=id+'.png';
 let delta=0;
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const at=4*((top+j)*W+left+i),to=4*(j*width+i);
  let alpha=weights[at/4];
  if(!alpha)continue;
  // Reconstruct the original color across a soft edge with integer straight-alpha pixels.
  for(let c=0;c<3 && alpha<255;c++){
    const target=previous[at+c],below=scene.data[at+c];
    if(target!==below)alpha=Math.max(alpha,Math.ceil(255*Math.abs(target-below)/(target>below?255-below:below)));
  }
  for(let c=0;c<3;c++)tile.data[to+c]=Math.round((255*previous[at+c]-(255-alpha)*scene.data[at+c])/alpha);
  tile.data[to+3]=alpha;
  delta++;
 }
 assert(delta>100,id);
 save(path.join(out,file),tile);layers.set(id,tile);
 groups.push({id,label,order:n,paintOrder:100-depth,marker:{x:x*2,y:y*2},layer:{file,x:left,y:top,width,height}});
}
const bases=[0,1].map(i=>{const y=H/2*i,file='base-'+(i+1)+'.png';save(path.join(out,file),crop(scene,0,y,W,H/2));return {file,x:0,y,width:W,height:H/2}});
groups.sort((a,b)=>a.order-b.order);
const manifest={title:'胡同望国贸',canvas:{width:W,height:H},windowCrop:{x:0,y:226,width:1882,height:1206,pixelWidth:440,pixelHeight:282},bases,unlocks:groups};
const write=(file,object)=>fs.writeFileSync(file,JSON.stringify(object,null,2)+'\n');
write(path.join(out,'manifest.json'),manifest);
const order=groups.map(g=>g.id),prices=Object.fromEntries(plan.map(g=>[g.id,g.beans])),videoElements=order.filter(id=>!prices[id]);
const pricing={tier:'first',videoFraction:'1/3',elementPrices:Object.fromEntries(order.map(id=>[id,prices[id]?prices[id]-1:2])),videoElements,beanIncreases:Object.fromEntries(order.filter(id=>prices[id]).map(id=>[id,1]))};
assert.equal(videoElements.length,10);assert.equal(plan.filter(g=>g.beans===4).length,10);assert.equal(plan.filter(g=>g.beans===5).length,10);
const config={id:'beijing',name:'北京',region:'华北',trialOnly:true,caption:'走，带您逛逛北京城！',completionQuote:'胡同里的风不急，\n咱们慢慢逛。',shareFocus:0.69,order,pricing};
write(path.resolve(__dirname,'../../../../../server/src/footprints-content/beijing.json'),config);
fs.writeFileSync(path.join(__dirname,'progression/manifest.js'),'window.beijingProgress = '+JSON.stringify({...manifest,prices,entryCost:50})+';\n');
function compose(visible){
 const result={width:W,height:H,data:Buffer.from(scene.data)};
 for(const g of groups.filter(g=>visible.includes(g.order)).sort((a,b)=>a.paintOrder-b.paintOrder)){
  const tile=layers.get(g.id),{x,y,width,height}=g.layer;
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const p=4*(j*width+i);const a=tile.data[p+3]/255,q=4*((y+j)*W+x+i);if(a)for(let c=0;c<3;c++)result.data[q+c]=Math.round(a*tile.data[p+c]+(1-a)*result.data[q+c]);
  }
 }
 return result;
}
const all=compose(groups.map(g=>g.order));
assert(all.data.equals(source.data),'全亮图与原图不一致');
const review=path.join(__dirname,'review');
for(const n of [0,4,15,27,30]){
 const pick=compose(groups.slice(0,n).map(g=>g.order));
 execFileSync('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size',W+'x'+H,'-i','pipe:0','-vf','scale=941:1672:flags=lanczos','-frames:v','1',path.join(review,'stage-'+n+'.png')],{input:pick.data});
}
write(path.join(review,'pixels.json'),{width:W,height:H,sha256:createHash('sha256').update(source.data).digest('hex'),groups:order.length,video:videoElements.length,totalBeans:Object.values(prices).reduce((a,b)=>a+b),differentPixels:0});

