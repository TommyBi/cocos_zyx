// Reproduce with Node, pngjs and sharp. All painted infills are registered ImageGen inputs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sharp=require('sharp'),{PNG}=require('pngjs');process.chdir(__dirname);
const rows=require('./subjects.json'),regions=require('./regions.json');
const masterFile='../B7-noodle-lane.png',bytes=fs.readFileSync(masterFile);
const digest=crypto.createHash('sha256').update(bytes).digest('hex');
assert.equal(digest,'20d9f7ae775370853dbe3033997ee1da95f394852e00ee6a5e806dc428db5628');
const {width:W,height:H,data:master}=PNG.sync.read(bytes),rest=Buffer.from(master);
const layers='layers',qa='proofs';for(const d of [layers,qa])fs.mkdirSync(d,{recursive:true});
const raw=(data,w=W,h=H)=>sharp(data,{raw:{width:w,height:h,channels:4}});
const write=(file,data,w,h)=>raw(data,w,h).png({compressionLevel:5}).toFile(file);
const save=(file,v)=>fs.writeFileSync(file,JSON.stringify(v,null,2)+'\n');
const inputs={empty:'empty-street',bag:'behind-bag',counter:'behind-counter',lane:'open-lane',photo:'photographer'};
const plates={},pieces=new Map(),report=[];
const min=Math.min,max=Math.max,round=Math.round,clamp=t=>min(1,max(0,t));
async function mask(region){
 const [f,,d]=region;
 const pts=[...d.matchAll(/(-?[0-9.]+)\s+(-?[0-9.]+)/g)].map(a=>[Number(a[1]),Number(a[2])]);
 const xs=pts.map(p=>p[0]*2),ys=pts.map(p=>p[1]*2),pad=16;
 const x=max(0,Math.floor(min(...xs))-pad),y=max(0,Math.floor(min(...ys))-pad);
 const width=min(W,Math.ceil(max(...xs))+pad)-x,height=min(H,Math.ceil(max(...ys))+pad)-y;
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="'+[x/2,y/2,width/2,height/2].join(' ')+'"><path fill="white" d="'+d+'"/></svg>';
 const val=await sharp(Buffer.from(svg)).extractChannel(3).blur(f).raw().toBuffer();
 return {x,y,width,height,val};
}
function reveal(id,x,y,plate){
 // Only the pixels occluded by a nearer group come from an intermediate exposure.
 if(id==='satchel'&&x<778&&y<1526&&y>1254)return plates.bag;
 if(id==='satchel'&&x<632&&y>=1526)return plates.bag;
 if(id==='drum-noodle-counter'&&y<1073&&x>548)return plates.counter;
 if(id==='flower-sill'&&x>124&&y>184&&y<360)return plates.bag;
 if(id==='noodle-maker'&&y>799&&y<974&&x>189&&x<356)return plates.counter;
 if(id==='noodle-maker'&&y<807&&x>67&&x<192)return plates.counter;
 if(id==='noodle-maker'&&x<59&&y<925)return plates.counter;
 if(id==='chili-chopsticks'&&x>425&&y<1262)return plates.photo;
 if(['spring-onions','chili-chopsticks'].includes(id)&&y>1290)return plates.photo;
 if((id==='belt-noodles'||id==='roujiamo')&&x>=288&&x<=430&&y<1356)return plates.bag;
 if(id==='belt-noodles'&&x<138&&y<1380)return plates.bag;
 if(id==='belt-noodles'||id==='roujiamo')return plates.photo;
 if(id==='flower-stall'&&y<980&&(x>894||y<894||y>935))return plates.photo;
 if(id==='white-dog'&&x>834&&y<1025)return plates.bag;
 if(id==='rabbit-walk'&&y<873&&(x>725||x<604||y<772))return plates.bag;
 if(id==='tang-portrait'&&y<719)return plates.lane;
 if(id==='bench-friends'&&y<748)return plates.empty;
 if(id==='bench-friends'&&x<510)return plates.lane;
 if(id==='evening-walk'&&x<540&&y>675)return plates.empty;
 return plate;
}
function edge(id,x,y,i,t){
 const [r,g,b]=[master[i],master[i+1],master[i+2]];
 if(id==='drum-noodle-counter'&&x>557&&y<1032){
   const right=[[892,554],[903,582],[910,596],[916,617],[928,628],[941,633],[953,648],[966,654],[983,656],[1001,652],[1015,642],[1032,622]];
   const k=right.findIndex(p=>p[0]>=y);
   if(k>0){const [v,a]=right[k-1],[w,b]=right[k];const line=a+(b-a)*(y-v)/(w-v);
    if(x>line+4&&r>128)return 0;
    if(x>line+1&&r>149&&g>117)return 0;}
 }
 if(id==='rabbit-walk' && x>720 && y<867 && r>g*1.48 && g<110)return 0;
 if(id==='rabbit-walk'&&x<596&&y<841&&r<120&&b<131&&r<g+25)return 0;
 
 return t;
}
function over(dst,{layer:L,data}){
 for(let y=0;y<L.height;y++)for(let x=0;x<L.width;x++){
  const j=4*(y*L.width+x),a=data[j+3];if(!a)continue;
  const i=4*((y+L.y)*W+x+L.x);for(let c=0;c<3;c++)dst[i+c]=round((data[j+c]*a+dst[i+c]*(255-a))/255);
 }
}
function compose(ids){
 const frame=Buffer.from(rest);const show=new Set(ids);
 for(const [,p] of [...pieces].reverse())if(show.has(p.id))over(frame,p);
 return frame;
}
async function build(){
 assert.equal(rows.length,26);assert.equal(new Set(rows.map(r=>r[4])).size,rows.length);
 assert.deepEqual(rows.map(r=>r[0]).sort(),Object.keys(regions).sort());
 await Promise.all(Object.entries(inputs).map(async([k,name])=>{plates[k]=await sharp('plates/'+name+'.png').resize(W,H,{fit:'fill'}).ensureAlpha().raw().toBuffer()}));
 for(const [id] of [...rows].sort((a,b)=>b[4]-a[4])){
  const reg=regions[id],{val,...L}=await mask(reg);L.file=id+'.png';
  const data=Buffer.alloc(L.width*L.height*4);let changed=0;
  for(let dy=0;dy<L.height;dy++)for(let dx=0;dx<L.width;dx++){
   const n=dy*L.width+dx,j=4*n,maskAlpha=val[n];if(!maskAlpha)continue;
   const x=L.x+dx,y=L.y+dy,i=4*(y*W+x),t=edge(id,x/2,y/2,i,clamp((maskAlpha-1)/253));if(!t)continue;
   const plate=reveal(id,x/2,y/2,plates[reg[1]]);
   let a=round(255*t),delta=0;
   for(let c=0;c<3;c++){
     const fg=rest[i+c],bg=round(fg+(plate[i+c]-fg)*t),diff=fg-bg;
     data[j+c]=fg;rest[i+c]=bg;delta=max(delta,Math.abs(diff));
     if(diff)a=max(a,Math.ceil((255*Math.abs(diff)-127)/(diff>0?255-bg:bg)));
   }
   if(!delta){data.fill(0,j,j+4);continue}
   // Solve the inverse of 8-bit source-over for partially covered edge pixels.
   for(let c=0;c<3;c++)data[j+c]=max(0,min(255,round((255*data[j+c]-(255-a)*rest[i+c])/a)));
   data[j+3]=a;if(delta>15)changed++;
  }
  assert(changed>1000,id);
  pieces.set(id,{id,layer:L,data});report.push({id,changed});
 }
 await require('./refine-satchel.cjs')(pieces,rest,master,W);
 for(const {layer:L,data} of pieces.values())await write(layers+'/'+L.file,data,L.width,L.height);
 const bases=[];for(const [n,y] of [0,H/2].entries()){
  const b={file:'base-'+(n+1)+'.png',x:0,y,width:W,height:H/2};
  await write(layers+'/'+b.file,rest.subarray(4*W*y,4*W*(y+b.height)),W,b.height);bases.push(b);
 }
 const unlocks=rows.map(([id,label,x,y,paintOrder],k)=>({id,label,order:k+1,paintOrder,marker:{x:2*x,y:2*y},layer:pieces.get(id).layer}));
 const manifest={title:'等面的时候',canvas:{width:W,height:H},windowCrop:{x:0,y:594,width:1942,height:1244,pixelWidth:440,pixelHeight:282},bases,unlocks};
 save(layers+'/manifest.json',manifest);
 // Read back the actual PNGs. Every full-scene channel, including opaque alpha, must match.
 for(const {layer:L,id} of pieces.values())pieces.get(id).data=PNG.sync.read(fs.readFileSync(layers+'/'+L.file)).data;
 for(const b of bases)PNG.sync.read(fs.readFileSync(layers+'/'+b.file)).data.copy(rest,4*W*b.y);
 const ids=rows.map(r=>r[0]),full=compose(ids);
 assert(full.equals(master),'Master mismatch');
 const satchel=compose(['satchel']),customer=compose(['drum-noodle-counter']);
 const together=compose(['drum-noodle-counter','satchel']);
 // These pixels were previously drawn with the bag even when the customer was still locked.
 const exposed=[[218,179],[194,261],[168,345],[158,361],[146,394],[130,450],[102,505],[83,525],[52,709],[88,752]];
 for(const [x,y] of exposed)for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
  const i=4*((2400+y+dy)*W+1140+x+dx);
  assert(satchel.subarray(i,i+4).equals(rest.subarray(i,i+4)),'Clothing drawn with satchel');
  assert(customer.subarray(i,i+4).equals(master.subarray(i,i+4)),'Visible customer detail lost');
 }
 const satchelCrop={left:1140,top:2400,width:700,height:840};
 for(const [name,buf] of Object.entries({empty:rest,satchel,customer,together})){
  await raw(buf).extract(satchelCrop).png().toFile(qa+'/bag-detail-'+name+'.png');
 }
 await write(qa+'/empty.png',rest);await write(qa+'/reconstructed.png',full);
 const small=async(buf,w=320)=>raw(buf).resize(w).removeAlpha().raw().toBuffer();
 const base=await small(rest);
 const compare=(buf)=>{let n=0;for(let i=0;i<buf.length;i+=3)
   if(max(...[0,1,2].map(c=>Math.abs(buf[i+c]-base[i+c])))>=16)n++;return n};
 for(const row of report){const buf=compose([row.id]);
  if(row.id==='satchel'||row.id==='drum-noodle-counter'){
   row.changed=0;for(let i=0;i<buf.length;i+=4)if(max(Math.abs(buf[i]-rest[i]),Math.abs(buf[i+1]-rest[i+1]),Math.abs(buf[i+2]-rest[i+2]))>15)row.changed++;
  }
  row.visibleAt320=compare(await small(buf));assert(row.visibleAt320>40,row.id);await raw(buf).resize(320).png().toFile(qa+'/solo-'+row.id+'.png')}
 const stops=[0,7,13,20,26];
 for(const k of stops){const frame=compose(ids.slice(0,k));await raw(frame).resize(390).png().toFile(qa+'/step-'+k+'.png')}
 for(const [name,keys] of Object.entries({front:['drum-noodle-counter','noodle-maker','sleepy-cat'],rear:['rabbit-walk','flower-stall','window-dinner','soup-stove','chili-chopsticks','tang-portrait'],alternate:ids.filter((_,i)=>i%2)})){
 await raw(compose(keys)).resize(720).png().toFile(qa+'/'+name+'.png')}
 const trial={sha256:digest,width:W,height:H,unlocks:rows.length,differentPixels:0,verifiedPixels:W*H,threshold320:16,groups:report.reverse()};
 save('pixel-check.json',trial);
 console.log('RGBA exact',W*H,'pixels;',rows.length,'objects; minimum visible area at 320px',min(...report.map(r=>r.visibleAt320)));
}
build().catch(e=>{console.error(e);process.exitCode=1});
