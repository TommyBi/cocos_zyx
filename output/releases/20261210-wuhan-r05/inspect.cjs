const {PNG}=require('pngjs'),fs=require('fs'),path=require('path');
const root=process.env.FOOTPRINTS_SOURCE_DIR, read=file=>PNG.sync.read(fs.readFileSync(file));
const dir=process.argv[2]==='before'?path.join(__dirname,'r04/layers'):root;
const scene=require(path.join(dir,'manifest.json')), W=941,H=1672;
const base=Buffer.concat(scene.bases.map(b=>read(path.join(dir,b.file)).data));
const layers=[...scene.unlocks].sort((a,b)=>a.paintOrder-b.paintOrder).map(g=>({...g,pix:read(path.join(dir,g.layer.file)).data}));
function image(select){
 const frame=Buffer.from(base);
 for(const {id,order,pix,layer:{x,y,width,height}} of layers){
  if(!select(id,order))continue;
  for(let v=0;v<height;v++)for(let u=0;u<width;u++){
   const i=((v+y)*W+x+u)*4,j=(v*width+u)*4, a=pix[j+3];
   if(!a) continue;
   for(let c=0;c<3;c++) frame[i+c]=Math.floor((frame[i+c]*(255-a)+pix[j+c]*a+127)/255);
  }
 }
 return frame;
}
function crop(frame,name,x,y,w,h){
 const data=Buffer.alloc(w*h*4);
 for(let r=0;r<h;r++)frame.copy(data,r*w*4,((r+y)*W+x)*4,((r+y)*W+x+w)*4);
 fs.writeFileSync(path.join(__dirname,process.argv[2]+'-'+name+'.png'),PNG.sync.write({width:w,height:h,data}));
}
for(const step of [0,25,26,29,30]){
 const frame=image((id,n)=>n<=step);
 crop(frame,'river'+step,0,430,941,285);
 crop(frame,'ferry'+step,0,865,400,190);
}
const frame=image(id=>!['river-ferry','river-barge','yangtze-bridge','father-son-kite'].includes(id));
crop(frame,'noferry',0,865,400,190);
for(const key of ['river-barge','yangtze-bridge','river-ferry','father-son-kite']){
 const solo=image(id=>id===key),omit=image(id=>id!==key);
 for(const [name,f] of [['solo',solo],['without',omit]]){
   if(key==='river-ferry')crop(f,name+key,0,880,340,170);
   else crop(f,name+key,294,480,647,210);
 }
}
crop(image(id=>id==='yangtze-bridge'),'solo-wide',0,390,941,315);
crop(image(id=>id==='river-light'),'light',550,480,391,315);
crop(image(id=>id==='river-barge'||id==='river-light'),'light-boats',550,480,391,315);
crop(image(id=>id==='father-son-kite'),'kite-cut',495,435,125,210);
