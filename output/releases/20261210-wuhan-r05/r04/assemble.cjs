/* Run from the repository root. Generated clean plates are registered to the two original crop rectangles. */
const fs = require('node:fs'), path = require('node:path');
const { execFileSync: run } = require('node:child_process');
const { createHash } = require('node:crypto'), assert = require('node:assert/strict');
const { PNG } = require('pngjs');
const here = __dirname, root = path.resolve(here, '../..'), W = 941, H = 1672;
const plan = JSON.parse(fs.readFileSync(path.join(here, '../group-plan-12.json')));
const masterBytes = fs.readFileSync(path.join(root,'E3-hanyang-family-crayfish.png'));
assert.equal(createHash('sha256').update(masterBytes).digest('hex'),plan.imageSha256);
const master = PNG.sync.read(masterBytes).data, scene = Buffer.from(master);
const layers = path.join(here,'layers'); fs.mkdirSync(layers,{recursive:true});
function plate(name,h,y) {
  const data = run('ffmpeg',['-loglevel','error','-i',path.join(here,'plates',name+'.png'),'-vf','scale='+W+':'+h+':flags=lanczos','-frames:v','1','-f','rawvideo','-pix_fmt','rgba','-'],{maxBuffer:10e6});
  return {data,y};
}
const upper=plate('upper',1020,0), empty=plate('empty-foreground',744,928), family=plate('without-family',744,928);
function save(name,buffer,width,height){fs.writeFileSync(path.join(layers,name),PNG.sync.write({width,height,data:buffer}));}
function region(source,points,blend=5) {
  const vertices=points.trim().split(/\s+/).map(s=>s.split(',').map(Number));
  const xs=vertices.map(p=>p[0]),ys=vertices.map(p=>p[1]);
  for(let y=Math.max(0,Math.min(...ys));y<Math.min(H,Math.max(...ys)+1);y++)
  for(let x=Math.max(0,Math.min(...xs));x<Math.min(W,Math.max(...xs)+1);x++){
    let inside=false,d=Infinity;
    for(let i=0,j=vertices.length-1;i<vertices.length;j=i++){
      const [a,b]=vertices[i],[c,e]=vertices[j],dx=c-a,dy=e-b;
      if((b>y)!=(e>y)&&x<(c-a)*(y-b)/(e-b)+a)inside=!inside;
      const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
      d=Math.min(d,Math.hypot(x-a-t*dx,y-b-t*dy));
    }
    if(!inside)continue;
    const k=(y*W+x)*4,q=((y-source.y)*W+x)*4,alpha=Math.min(1,d/blend);
    for(let c=0;c<3;c++)scene[k+c]=Math.round(scene[k+c]*(1-alpha)+source.data[q+c]*alpha);
  }
}
function line(x1,y1,x2,y2){
  for(let y=y1;y<=y2;y++){
    const x0=Math.round(x1+(x2-x1)*(y-y1)/(y2-y1));
    for(let x=x0-4;x<=x0+4;x++){
      const k=4*(y*W+x),l=4*(y*W+x0-6),r=l+48,t=(x-x0+6)/12;
      const alpha=Math.min(1,(5-Math.abs(x-x0))/2);
      for(let c=0;c<3;c++)scene[k+c]=Math.round(scene[k+c]*(1-alpha)+alpha*(scene[l+c]*(1-t)+scene[r+c]*t));
    }
  }
}
function teaBehindFamily(){
  region(family,'617,1218 669,1196 707,1202 717,1237 755,1234 789,1219 866,1228 899,1262 881,1313 901,1362 896,1386 837,1407 742,1402 640,1385 602,1345 591,1298',12);
}
function women(){
 const mask=PNG.sync.read(fs.readFileSync(path.join(here,'plates/mother-daughter-matte.png')));
 for(let j=0;j<mask.height;j++)for(let x=0;x<W;x++){
   const k=(j*W+x)*4,i=(928*W)*4+k;
   const alpha=Math.min(1,mask.data[k]/70);
   if(alpha)for(let c=0;c<3;c++)scene[i+c]=Math.round(scene[i+c]*(1-alpha)+family.data[k+c]*alpha);
 }
}
const removals={
 'river-ferry':()=>region(upper,'-10,992 134,964 191,947 203,926 229,905 271,900 302,917 307,943 263,964 222,973 160,992 100,1000 65,998 -10,999',6),
 'autumn-canopy':()=>region(upper,'-60,-60 505,-60 520,25 471,64 429,107 370,151 249,160 227,249 144,246 116,314 53,330 -60,329',34),
 'mother-daughter-puddle':()=>{
  women();
  region(family,'522,1392 561,1387 604,1395 641,1394 683,1375 707,1370 750,1379 798,1374 856,1387 922,1395 952,1415 954,1517 850,1511 748,1529 655,1520 550,1533 497,1493',18);
 },
 'hill-pavilion':()=>region(upper,'191,714 224,697 247,681 278,678 291,700 331,704 331,755 305,773 308,807 239,812 210,780 188,764',5),
 'plane-trail':()=>region(upper,'159,184 292,151 396,126 409,111 437,117 473,110 474,131 420,144 322,158 218,185 158,193',4),
 'stair-walker':()=>region(empty,'362,1143 400,1138 413,1151 416,1180 425,1207 416,1233 412,1276 376,1279 370,1251 362,1221 359,1180',4),
 'river-barge':()=>region(upper,'573,610 647,608 655,598 692,605 766,625 775,646 745,654 660,641 621,627 577,622',5),
 'umbrella-table':()=>region(empty,'409,1082 451,1054 499,1046 551,1069 553,1098 541,1121 546,1157 527,1182 475,1196 438,1197 430,1179 431,1157 417,1152 410,1126 407,1096',5),
 'yellow-crane-tower':()=>region(upper,'814,341 844,327 879,340 884,369 882,395 865,405 824,399 814,374',4),
 'hillside-tea-table':()=>region(empty,'543,1118 577,1072 641,1039 671,1033 700,1016 754,1010 812,1020 856,1028 900,1014 976,1009 990,1509 933,1530 819,1551 545,1533 515,1494 522,1431 532,1383 540,1338 532,1299 551,1262 549,1211 542,1181',26),
 'yangtze-bridge':()=>region(upper,'-15,508 137,505 186,499 212,484 236,479 252,497 259,479 282,478 288,503 953,473 953,569 811,566 737,579 654,583 526,589 401,605 321,587 233,607 178,584 -15,587',5),
 'father-son-kite':()=>{
   line(646,165,533,496);line(602,400,570,498);line(564,494,530,600);line(530,600,483,750);line(483,750,438,900);line(438,900,409,1000);line(409,1000,391,1100);line(391,1100,382,1164);line(448,1303,416,1453);
   region(upper,'405,156 482,139 504,121 492,52 735,43 785,69 782,219 718,263 648,274 593,281 510,285 432,289 399,254',26);
   region(family,'-50,968 245,977 318,1046 312,1177 224,1261 217,1388 177,1507 202,1624 123,1651 -50,1643',34);
   region(family,'243,1412 280,1382 281,1319 296,1228 341,1203 381,1216 422,1239 427,1269 488,1268 500,1393 433,1425 398,1509 383,1563 303,1566 245,1496',19);
 }
};
const groups=plan.groups.map(g=>({id:g.id,label:g.label,order:g.order,paintOrder:g.paintOrder,marker:g.marker}));
for(const g of [...groups].sort((a,b)=>b.paintOrder-a.paintOrder)){
  const shown=Buffer.from(scene);removals[g.id]();
  let l=W,r=-1,t=H,b=-1,n=0;
  for(let i=0;i<W*H;i++)if(shown.readUInt32LE(i*4)!==scene.readUInt32LE(i*4)){
    l=Math.min(l,i%W);r=Math.max(r,i%W);t=Math.min(t,Math.floor(i/W));b=Math.max(b,Math.floor(i/W));n++;
  }
  assert(n>0,g.id);
  const w=r-l+1,h=b-t+1,rgba=Buffer.alloc(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const a=4*((t+y)*W+l+x);if(shown.readUInt32LE(a)!==scene.readUInt32LE(a))rgba.writeUInt32LE(shown.readUInt32LE(a),4*(y*w+x));
  }
  g.layer={file:g.id+'.png',x:l,y:t,width:w,height:h};save(g.layer.file,rgba,w,h);
}
// With the family hidden the full stool and stove feet are painted on the open terrace.
const tea=groups.find(g=>g.id==='hillside-tea-table');
const variantBefore=Buffer.from(scene);
const originalTea=PNG.sync.read(fs.readFileSync(path.join(layers,tea.layer.file)));
for(let y=0;y<originalTea.height;y++)for(let x=0;x<originalTea.width;x++){
  const k=4*(y*originalTea.width+x);
  if(originalTea.data[k+3])scene.writeUInt32LE(originalTea.data.readUInt32LE(k),4*((tea.layer.y+y)*W+tea.layer.x+x));
}
const reference=Buffer.from(scene);
teaBehindFamily();
const vx=585,vy=1190,vw=327,vh=223,variant=Buffer.alloc(vw*vh*4);
for(let y=0;y<vh;y++)for(let x=0;x<vw;x++){
  const i=((vy+y)*W+vx+x)*4;
  if(reference.readUInt32LE(i)!==scene.readUInt32LE(i))variant.writeUInt32LE(scene.readUInt32LE(i),4*(y*vw+x));
}
const overlap={file:'tea-without-family.png',x:vx,y:vy,width:vw,height:vh};
save(overlap.file,variant,vw,vh);
variantBefore.copy(scene);
const bases=[0,836].map((y,i)=>{const h=836,file='base-'+(i+1)+'.png';save(file,scene.subarray(y*W*4,(y+h)*W*4),W,h);return {file,x:0,y,width:W,height:h}});
const manifest={title:'龟山把风筝托起来',canvas:{width:W,height:H},windowCrop:{x:0,y:289,width:941,height:603,pixelWidth:440,pixelHeight:282},bases,unlocks:groups};
for(const g of [...groups].sort((a,b)=>a.paintOrder-b.paintOrder)){
 const {file,x,y,width,height}=g.layer,rgba=PNG.sync.read(fs.readFileSync(path.join(layers,file))).data;
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){const k=4*(j*width+i);if(rgba[k+3])scene.writeUInt32LE(rgba.readUInt32LE(k),4*((y+j)*W+x+i));}
}
assert(scene.equals(master),'full composition differs');
fs.writeFileSync(path.join(layers,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
fs.writeFileSync(path.join(here,'manifest.js'),'window.wuhanProgress = '+JSON.stringify({...manifest,overlap})+';\n');
fs.writeFileSync(path.join(here,'pixel-check.json'),JSON.stringify({masterSha256:plan.imageSha256,width:W,height:H,layers:groups.length,differentPixelsAtFull:0},null,2)+'\n');
