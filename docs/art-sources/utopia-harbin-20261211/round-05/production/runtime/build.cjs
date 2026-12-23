// Slice the approved pixels from front to back. Each removed object exposes
// its registered underpainting. Reassembly in the opposite order is exact.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {PNG}=require('pngjs');
const plan=require('../group-plan.json'), shapes=require('./regions.json');
const out=path.join(__dirname,'layers'), qa=path.resolve(__dirname,'../../../../../../output/harbin-trial/proofs');
for(const dir of [out,qa])fs.mkdirSync(dir,{recursive:true});
const masterFile=path.join(__dirname,'../../A5-madier-ice-cream.png');
const masterBytes=fs.readFileSync(masterFile);
assert.equal(crypto.createHash('sha256').update(masterBytes).digest('hex'),plan.imageSha256);
const master=PNG.sync.read(masterBytes),{width:W,height:H}=master;
const plate=name=>{
    const image=PNG.sync.read(fs.readFileSync(path.join(__dirname,'../plates',name+'.png')));
    assert.deepEqual([image.width,image.height],[W,H]);
    return image.data;
};
const empty=plate('empty-square'),kiosk=plate('kiosk-customer'),street=plate('riverside');
const lamp=plate('lamp-square'),cart=plate('whole-cart');
const photo=master.data,rest=Buffer.from(photo);
const json=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n');
const save=(file,data,width=W,height=H)=>fs.writeFileSync(file,PNG.sync.write({width,height,data}));
const index=(x,y)=>4*(W*y+x);
const ramp=t=>Math.min(1,Math.max(0,t));
const blend=(a,b,t)=>Math.round(a+(b-a)*ramp(t));
function region(id){
    const [feather,...paths]=shapes[id];
    const opacity=new Float32Array(W*H);
    let left=W,top=H,right=-1,bottom=-1;
    for(const polygon of paths){
        const points=polygon.split(' ').map(v=>v.split(',').map(Number));
        const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
        const l=Math.max(0,Math.min(...xs)),r=Math.min(W,Math.max(...xs));
        const t=Math.max(0,Math.min(...ys)),b=Math.min(H,Math.max(...ys));
        left=Math.min(left,l);top=Math.min(top,t);right=Math.max(right,r);bottom=Math.max(bottom,b);
        const sides=points.map(([x,y],i)=>{
            const [u,v]=points[(i+1)%points.length],dx=u-x,dy=v-y;
            return {x,y,dx,dy,v,length:dx*dx+dy*dy};
        });
        for(let y=t;y<b;y++)for(let x=l;x<r;x++){
            let inside=false,dist=feather*feather;
            for(const s of sides){
                if((s.y>y)!=(s.v>y)&&x<s.x+s.dx*(y-s.y)/s.dy)inside=!inside;
                const u=x-s.x,v=y-s.y,k=ramp((s.dx*u+s.dy*v)/s.length);
                dist=Math.min(dist,(u-k*s.dx)**2+(v-k*s.dy)**2);
            }
            if(inside)opacity[y*W+x]=Math.max(opacity[y*W+x],Math.sqrt(dist)/feather);
        }
    }
    return {opacity,layer:{file:id+'.png',x:left,y:top,width:right-left,height:bottom-top}};
}
const mid=new Set(['riverside-taxi','river-bus','balloon-vendor','winter-portrait','pigeon-feeding','reader-puppy','green-postbox']);
function under(id,x,y,i,c){
    if(id==='sophia-ice-pops'){
        // The hidden legs must follow the customer even if the friends are bought first.
        return blend(kiosk[i+c],cart[i+c],(x-356)/100);
    }
    if(id==='sophia-windows'){
        const light=ramp((photo[i+1]-72)/140)*ramp((photo[i]-128)/100);
        return blend(rest[i+c],rest[i+c]*[.56,.5,.62][c]+[1,5,15][c],light);
    }
    if(id==='madier-ice-cream'){
        const edge= Math.min(ramp((x-190)/18),ramp((y-955)/18),ramp((1064-y)/12),ramp((324-x)/16));
        return blend(cart[i+c],lamp[i+c],edge);
    }
    if(id==='globe-lamp')return y<704?street[i+c]:cart[i+c];
    if(mid.has(id))return street[i+c];
    if(id==='ice-swan')return lamp[i+c];
    if(id==='winter-walk' || id==='church-photos' || id==='square-selfie')return lamp[i+c];
    if(id==='snow-firs' && x>360)return blend(empty[i+c],lamp[i+c],(x-360)/30);
    if(id==='songhua-skating' || id==='songhua-sled')return lamp[i+c];
    return empty[i+c];
}
// At the three crossings the front silhouette is thinner than its bounding contour.
// Use the registered rear plate to keep stalls, hair and sleeves with their owner.
// Keep the customer's shoulder and the illuminated wood on the kiosk layer
// when the friends are unlocked first. Follow the hairline in master pixels.
const hairline=[[0,1242],[70,1224],[105,1212],[133,1197],[155,1184],[172,1170],[191,1149],[207,1133],[223,1124],[240,1117],[246,1112],[252,1109],[262,1108],[267,1104],[280,1106],[290,1103],[298,1101],[306,1103],[314,1109],[327,1110],[336,1113],[344,1113],[350,1116],[357,1117],[366,1119],[376,1122]];
function hairTop(x){
    const k=hairline.findIndex(p=>p[0]>x);
    const [x0,y0]=hairline[k-1],[x1,y1]=hairline[k];
    return y0+(y1-y0)*(x-x0)/(x1-x0);
}
function inFront(id,x,y,i){
    if(id==='sophia-ice-pops' && x<376 && y<1245 && y<hairTop(x)) {
        const litStrand=x>238 && x<352 && y>hairTop(x)-10 && photo[i]>photo[i+2]+28 && photo[i]>155;
        if(!litStrand)return false;
    }
    if(id==='hawthorn-cart' && x>271 && y<882){
        // The navy coat behind the pink hat belongs to the two walkers.
        if(x>278 && y<811 && photo[i]<129 && photo[i+1]<120 && photo[i+2]>=photo[i]-10)return false;
        if(x>313 && y>=810 && y<879 && photo[i]<120 && photo[i+1]<117 && photo[i+2]>photo[i]-13)return false;
    }
    if(id==='globe-lamp' && y>711 && y<944 && Math.abs(x-256)>6 && photo[i]>1.8*photo[i+1] && photo[i]>130)return false;
    return true;
}
const sorted=[...plan.groups].sort((a,b)=>b.paintOrder-a.paintOrder);
const layers=new Map();
assert.deepEqual(Object.keys(shapes).sort(),plan.groups.map(g=>g.id).sort());
for(const {id} of sorted){
    const {opacity,layer}=region(id);
    const values=Buffer.alloc(4*layer.width*layer.height);
    const end=layer.y+layer.height;
    let count=0;
    for(let y=layer.y;y<end;y++)for(let x=layer.x;x<layer.x+layer.width;x++){
        const p=y*W+x,a=opacity[p];
        if(!a)continue;
        const i=4*p,j=4*((y-layer.y)*layer.width+x-layer.x);
        if(!inFront(id,x,y,i))continue;
        // The edge's fade lives on the underpainting. The extracted colour
        // is the complete, unquantized pixel above it, including fine hair.
        for(let c=0;c<3;c++){
            values[j+c]=rest[i+c];
            rest[i+c]=blend(rest[i+c],under(id,x,y,i,c),a);
        }
        values[j+3]=255;
        // A strand crossing the red boards or the pale glass has partial coverage.
        // Solve for its foreground colour under integer source-over rounding.
        if(id==='sophia-ice-pops' && x<365 && y<1480) {
            const rim=[[1080,328],[1095,290],[1107,266],[1118,225],[1135,207],[1160,181],[1185,149],[1206,114],
                [1225,93],[1247,87],[1264,86],[1274,77],[1297,55],[1326,47],[1347,47],[1360,39],
                [1380,39],[1409,27],[1441,6],[1461,0],[1480,-18]];
            const k=rim.findIndex(p=>p[0]>y);
            if(k>0){
                const [y0,x0]=rim[k-1],[y1,x1]=rim[k];
                const m=x0+(x1-x0)*(y-y0)/(y1-y0)+(y<1112?7:0);
                if(x<m-7 && y>1180 && y<1380) {
                    const [r,g,b]=[photo[i],photo[i+1],photo[i+2]];
                    const hair=(g>140 && g-b>15 && r>g+15) || (x>m-17 && g<106 && r<154 && b<98);
                    if(!hair){
                        const delta=Math.max(...[0,1,2].map(c=>Math.abs(rest[i+c]-photo[i+c])));
                        const keep=Math.min((1380-y)/40,Math.max((74-delta)/51,Math.min((90-x)/12,(m-x-12)/10)));
                        for(let c=0;c<3;c++)rest[i+c]=blend(rest[i+c],photo[i+c],keep);
                    }
                }
                if(x<=m+8){
                    let alpha=Math.round(255*ramp((x-m+2)/10));
                    for(let c=0;c<3;c++){
                        const bg=rest[i+c],diff=values[j+c]-bg;
                        if(diff)alpha=Math.max(alpha,Math.ceil((255*Math.abs(diff)-127)/(diff>0?255-bg:bg)));
                    }
                    if(alpha>0 && alpha<255){
                        for(let c=0;c<3;c++)values[j+c]=Math.max(0,Math.min(255,Math.round((255*values[j+c]-(255-alpha)*rest[i+c])/alpha)));
                        values[j+3]=alpha;
                    }
                    if(alpha===0)values.fill(0,j,j+4);
                }
            }
        }
        count+=Number(Math.max(...[0,1,2].map(c=>Math.abs(values[j+c]-rest[i+c])))>12);
    }
    assert.ok(count>0,id);
    save(path.join(out,layer.file),values,layer.width,layer.height);
    layers.set(id,{layer,values,count});
}
// The GPU bilinearly samples adjacent rear pixels just inside an opaque silhouette.
// Continue the visible rear colour one pixel inward to avoid a light or dark fringe.
function bleedRear(frontId,backId) {
    const {values:f,layer:a}=layers.get(frontId),{values:b,layer:z}=layers.get(backId);
    const old=Buffer.from(b);
    const offset=(l,x,y)=>((y-l.y)*l.width+x-l.x)*4;
    const alpha=(x,y)=> x<a.x||y<a.y||x>=a.x+a.width||y>=a.y+a.height?0:f[offset(a,x,y)+3];
    const visits=[[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[-1,1],[1,-1],[1,1]];
    for(let y=Math.max(z.y+1,a.y);y<Math.min(z.y+z.height-1,a.y+a.height);y++)
    for(let x=Math.max(z.x+1,a.x);x<Math.min(z.x+z.width-1,a.x+a.width);x++){
        if(alpha(x,y)!==255)continue;
        const j=offset(z,x,y);
        let sum=[0,0,0],weight=0;
        for(const [u,v] of visits){
            const n=offset(z,x+u,y+v);
            if(alpha(x+u,y+v)!==0 || old[n+3]!==255)continue;
            const w=u&&v?1:4;
            for(let c=0;c<3;c++)sum[c]+=w*old[n+c];
            weight+=w;
        }
        if(weight){
            for(let c=0;c<3;c++)b[j+c]=Math.round(sum[c]/weight);
            b[j+3]=255;
        }
    }
    save(path.join(out,z.file),b,z.width,z.height);
}
bleedRear('hawthorn-cart','long-coats');
bleedRear('globe-lamp','hawthorn-cart');
bleedRear('globe-lamp','fir-lights');
bleedRear('green-postbox','balloon-vendor');
bleedRear('winter-portrait','ice-swan');
const bases=[0,835].map((y,i)=>({file:'base-'+(i+1)+'.png',x:0,y,width:W,height:H/2}));
for(const b of bases)save(path.join(out,b.file),rest.subarray(index(0,b.y),index(0,b.y+b.height)),W,b.height);
const unlocks=plan.groups.map(({id,label,order,paintOrder,marker})=>({id,label,order,paintOrder,marker,layer:layers.get(id).layer}));
const scene={title:'下着雪，吃根冰棍',canvas:{width:W,height:H},windowCrop:{x:0,y:283,width:942,height:604,pixelWidth:440,pixelHeight:282},bases,unlocks};
json(path.join(out,'manifest.json'),scene);
const background=Buffer.concat(bases.map(b=>PNG.sync.read(fs.readFileSync(path.join(out,b.file))).data));
const stack=[...sorted].reverse().map(g=>{
    const {layer}=layers.get(g.id);
    return {...g,layer,rgba:PNG.sync.read(fs.readFileSync(path.join(out,layer.file))).data};
});
function compose(numbers){
    const frame=Buffer.from(background);
    for(const {order,layer,rgba} of stack){
        if(!numbers.includes(order))continue;
        for(let y=0;y<layer.height;y++)for(let x=0;x<layer.width;x++){
            const j=(y*layer.width+x)*4;
            if(!rgba[j+3])continue;
            const dst=index(x+layer.x,y+layer.y);
            if(rgba[j+3]===255)frame.writeUInt32LE(rgba.readUInt32LE(j),dst);
            else for(let c=0;c<3;c++)frame[dst+c]=Math.round((rgba[j+c]*rgba[j+3]+frame[dst+c]*(255-rgba[j+3]))/255);
        }
    }
    return frame;
}
const checks=[];
let previous=background;
const steps=[0,1,3,6,10,12,15,18,21,24,26,27,28,29,30];
for(let n=0;n<=unlocks.length;n++){
    const data=compose(unlocks.slice(0,n).map(g=>g.order));
    if(steps.includes(n))save(path.join(qa,'step-'+n+'.png'),data);
    if(n){
        let changed=0,visible=0;
        for(let i=0;i<data.length;i+=4){
            if(previous.readUInt32LE(i)===data.readUInt32LE(i))continue;
            changed++;
            if(Math.abs(previous[i]-data[i])+Math.abs(previous[i+1]-data[i+1])+Math.abs(previous[i+2]-data[i+2])>=48)visible++;
        }
        assert.ok(visible>0);
        checks.push({step:n,id:unlocks[n-1].id,changed,visible});
    }
    previous=data;
}
assert.ok(previous.equals(photo),'The restored picture differs from A5');
for(const ns of [[27],[30],[27,30],[10,21,24],[12,25],[1,12,25],[3,20,24],[6,17,18],[7,11,16,22,26]])save(path.join(qa,'only-'+ns.join('-')+'.png'),compose(ns));
json(path.join(__dirname,'pixel-check.json'),{cityId:'harbin',masterSha256:plan.imageSha256,differingPixels:0,canvas:scene.canvas,checks});
console.log('Harbin: registered',checks.length,'layers. Different pixels: 0. Smallest visible change:',checks.sort((a,b)=>a.visible-b.visible)[0]);
