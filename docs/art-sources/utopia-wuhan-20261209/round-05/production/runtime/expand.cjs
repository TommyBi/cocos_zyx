// Use the first 12 sprites as foreground. Each new background pixel has one owner,
// even where feathered underpainting masks meet.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {PNG} = require('pngjs');
const plan = require('../group-plan.json');
const masks = require('./regions.json');
const scene = require('./original/manifest.json');
const {width:W,height:H} = scene.canvas;
const dest = path.join(__dirname,'layers');
const input = name => path.join(__dirname,'original',name);
const read = f => PNG.sync.read(fs.readFileSync(f)).data;
const json = value => JSON.stringify(value,null,2)+'\n';
const save = (tile,data) => fs.writeFileSync(path.join(dest,tile.file),PNG.sync.write({...tile,data}));
fs.mkdirSync(dest,{recursive:true});
const old = new Map(scene.unlocks.map(g=>[g.id,g.layer]));
const original = Buffer.concat(scene.bases.map(b=>read(input(b.file))));
const under = Buffer.concat(['river','slope'].map(name=>execFileSync('ffmpeg',[
    '-loglevel','error','-i',path.join(__dirname,'../progression/plates',name+'-quiet.png'),
    '-vf','scale='+W+':'+H/2+':flags=lanczos','-frames:v','1','-f','rawvideo','-pix_fmt','rgba','-',
],{maxBuffer:original.length})));
assert.equal(under.length,original.length);
// Both plates meet in open water. Blend reflected margins across the join.
for(let y=H/2-42;y<H/2;y++){
    const t=(y-H/2+42)/84;
    for(let x=400;x<W;x++)for(let c=0;c<3;c++){
        const a=(Math.min(y,H-1-y)*W+x)*4+c, b=(Math.max(y,H-1-y)*W+x)*4+c;
        const upper=under[a],lower=under[b];
        under[a]=Math.round((1-t)*upper+t*lower);
        under[b]=Math.round(t*upper+(1-t)*lower);
    }
}
// Carry the wooded bank from the river plate behind the residential slope.
// Let the foot of the hill meet the terrace hedge even before the tree unlocks.
for(let y=780;y<1108;y++)for(let x=513;x<W;x++){
    const depth=y-(844-(x-640)*0.176);
    const inset=Math.min(1,Math.max(0,(x-513)/82),Math.max(0,(depth+48)/46),Math.max(0,(1108-y)/28));
    if(!inset)continue;
    const u=Math.round((W-1-x)*0.57), v=Math.round(688+depth*0.391);
    const i=(y*W+x)*4, j=(v*W+u)*4;
    for(let c=0;c<3;c++)under[i+c]=Math.round(under[i+c]*(1-inset)+under[j+c]*inset);
}
// Register the treeline behind the left approach to the feet of its columns.
// It supports the bridge even when the island street is still locked.
for(let y=526;y<626;y++)for(let x=0;x<345;x++){
    const dst=(y*W+x)*4, src=dst+22*W*4;
    const leaf=Math.max(0,Math.min(1,(Math.max(under[src],under[src+1])-under[src+2]+2)/22));
    const fade=Math.max(0,Math.min(1,(y-526)/24,(588+x*.14-y)/19,(626-y)/28,(345-x)/55));
    const alpha=leaf*fade;
    for(let c=0;c<3;c++)under[dst+c]=Math.round(under[src+c]*alpha+under[dst+c]*(1-alpha));
}
const owner = new Int16Array(W*H).fill(-1);
const opacity = new Float32Array(W*H);
function mask(index, feather, polygon) {
    const vertices = polygon.split(' ').map(s=>s.split(',').map(Number));
    const X=vertices.map(p=>p[0]), Y=vertices.map(p=>p[1]);
    for(let y=Math.max(0,Math.min(...Y));y<Math.min(H,Math.max(...Y));y++)
    for(let x=Math.max(0,Math.min(...X));x<Math.min(W,Math.max(...X));x++){
        let inside=false, distance=Infinity;
        for(let i=0,j=vertices.length-1;i<vertices.length;j=i++){
            const [a,b]=vertices[i],[c,d]=vertices[j],dx=c-a,dy=d-b;
            if((b>y)!=(d>y)&&x<a+dx*(y-b)/dy)inside=!inside;
            const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
            distance=Math.min(distance,Math.hypot(x-a-t*dx,y-b-t*dy));
        }
        if(!inside)continue;
        const p=y*W+x;
        const alpha=Math.min(1,distance/feather);
        if(alpha>=opacity[p]){opacity[p]=alpha;owner[p]=index;}
    }
}
const ids=Object.keys(masks);
for(const [i,id] of ids.entries()){
    const [width,...shapes]=masks[id];
    for(const shape of shapes)mask(i,width,shape);
}
const floor=Buffer.from(original);
const boxes=ids.map(()=>({l:W,r:-1,t:H,b:-1}));
for(let p=0;p<owner.length;p++){
    if(owner[p]<0)continue;
    const x=p%W, y=Math.floor(p/W), i=p*4;
    for(let c=0;c<3;c++)floor[i+c]=Math.round(original[i+c]*(1-opacity[p])+under[i+c]*opacity[p]);
    if(floor.readUInt32LE(i)===original.readUInt32LE(i)){owner[p]=-1;continue;}
    const box=boxes[owner[p]];
    box.l=Math.min(box.l,x);box.r=Math.max(box.r,x);box.t=Math.min(box.t,y);box.b=Math.max(box.b,y);
}
// Cover the bilinear sampling footprint at internal joins. The lower sprite
// repeats its neighbour's original colour for one pixel, never into clear sky.
function covered(index,x,y){
    const id=owner[y*W+x];
    if(id===index)return true;
    if(id<index)return false;
    for(let v=Math.max(0,y-1);v<=Math.min(H-1,y+1);v++)
    for(let u=Math.max(0,x-1);u<=Math.min(W-1,x+1);u++)
        if(owner[v*W+u]===index)return true;
    return false;
}
for(const box of boxes){
    box.l=Math.max(0,box.l-1); box.r=Math.min(W-1,box.r+1);
    box.t=Math.max(0,box.t-1); box.b=Math.min(H-1,box.b+1);
}
const unlocks=plan.groups.map(({id,label,order,paintOrder,marker})=>{
    let layer=old.get(id);
    if(layer)fs.copyFileSync(input(layer.file),path.join(dest,layer.file));
    else {
        const index=ids.indexOf(id), {l,r,t,b}=boxes[index];
        assert(r>=l&&b>=t,id);
        layer={file:id+'.png',x:l,y:t,width:r-l+1,height:b-t+1};
        const data=Buffer.alloc(layer.width*layer.height*4);
        for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
            const p=y*W+x;
            if(covered(index,x,y))data.writeUInt32LE(original.readUInt32LE(p*4),((y-t)*layer.width+x-l)*4);
        }
        save(layer,data);
    }
    return {id,label,order,paintOrder,marker,layer};
});
for(const b of scene.bases)save(b,floor.subarray(b.y*W*4,(b.y+b.height)*W*4));
// A line cut from a flattened painting carries the truss behind it. Separate
// the pale thread at bridge crossings so lighting the kite first reveals no steel.
function separateThread(){
    const group=id=>unlocks.find(g=>g.id===id).layer;
    const bridge=group('yangtze-bridge'), kite=group('father-son-kite');
    const b=read(path.join(dest,bridge.file)), k=read(path.join(dest,kite.file));
    const guide=[[479,576],[494,570],[511,564],[526,554],[540,549],[565,541],[598,530],[628,521]];
    for(let row=0;row<bridge.height;row++){
        const y=bridge.y+row;
        const segment=guide.findIndex(([v])=>v>=y);
        if(segment<=0)continue;
        const [y0,x0]=guide[segment-1], [y1,x1]=guide[segment];
        const center=x0+(x1-x0)*(y-y0)/(y1-y0);
        for(let x=507;x<=593;x++){
            const i=((y-kite.y)*kite.width+x-kite.x)*4, j=(row*bridge.width+x-bridge.x)*4;
            if(k[i+3]!==255||b[j+3]!==255)continue;
            // Retain only the narrow, warm highlight. Solve its backing colour so
            // the same rounded source-over operation still reproduces every pixel.
            const profile=Math.max(0,Math.min(1,1.75-Math.abs(x-center)));
            let alpha=Math.round(255*.33*profile);
            if(y>529||y<503){
                // Keep the interpolated water below the thread. Invert source-over
                // using the least opacity that keeps every channel in gamut.
                alpha=0;
                if(y>529||(profile>0&&k[i]-b[j]>2)){
                    for(let c=0;c<3;c++){
                        const diff=k[i+c]-b[j+c];
                        if(diff)alpha=Math.max(alpha,Math.ceil(255*Math.abs(diff)/(diff>0?255-b[j+c]:b[j+c])));
                    }
                }
                for(let c=0;c<3;c++){
                    if(!alpha)b[j+c]=k[i+c];
                    k[i+c]=alpha?Math.round((255*k[i+c]-(255-alpha)*b[j+c])/alpha):0;
                }
            }else{
                for(let c=0;c<3;c++){
                    const ink=[245,225,202][c],target=k[i+c];
                    const lo=alpha?Math.ceil((255*target-255*(255-alpha))/alpha):0;
                    const hi=alpha?Math.floor(255*target/alpha):255;
                    k[i+c]=alpha?Math.max(lo,Math.min(hi,ink)):0;
                    b[j+c]=Math.round((255*target-k[i+c]*alpha)/(255-alpha));
                }
            }
            k[i+3]=alpha;
        }
    }
    save(bridge,b);
    save(kite,k);
}
separateThread();
const master=read(path.join(__dirname,'../../E3-hanyang-family-crayfish.png'));
const sprites=unlocks.map(g=>({...g,pixels:read(path.join(dest,g.layer.file))})).sort((a,b)=>a.paintOrder-b.paintOrder);
function paint(visible) {
    const frame=Buffer.from(floor);
    for(const {layer:g,pixels,order} of sprites){
        if(!visible(order))continue;
        for(let y=0;y<g.height;y++)for(let x=0;x<g.width;x++){
            const i=((g.y+y)*W+g.x+x)*4, j=(y*g.width+x)*4, alpha=pixels[j+3];
            if(!alpha)continue;
            for(let c=0;c<3;c++)frame[i+c]=Math.floor((alpha*pixels[j+c]+(255-alpha)*frame[i+c]+127)/255);
        }
    }
    return frame;
}
function changed(a,b){
    let n=0;
    for(let i=0;i<a.length;i+=4)if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>=12)n++;
    return n;
}
let prev=floor;
const checks=unlocks.map(({id,order})=>{
    const next=paint(n=>n<=order), step=changed(next,prev), alone=changed(paint(n=>n===order),floor), last=changed(paint(n=>n!==order),master);
    assert(Math.min(step,alone,last)>100,id+' has no visible contribution');
    prev=next;
    return {id,step,alone,last};
});
assert(prev.equals(master),'Full scene does not reproduce E3');
scene.unlocks=unlocks;
fs.writeFileSync(path.join(dest,'manifest.json'),json(scene));
fs.writeFileSync(path.join(__dirname,'pixel-check.json'),json({masterSha256:plan.imageSha256,width:W,height:H,groups:unlocks.length,differentPixelsAtFull:0,minimumChannelDelta:12,checks}));
const city=JSON.parse(fs.readFileSync(process.argv[2]||path.resolve('server/src/footprints-content/wuhan.json')));
assert.deepEqual(city.order,unlocks.map(g=>g.id));
const {elementPrices,videoElements,beanIncreases}=city.pricing;
const prices=Object.fromEntries(city.order.map(id=>[id,videoElements.includes(id)?0:elementPrices[id]+(beanIncreases[id]||0)]));
fs.writeFileSync(path.join(__dirname,'manifest.js'),'window.wuhanProgress = '+JSON.stringify({...scene,prices,entryCost:50})+';\n');
console.table(checks);
