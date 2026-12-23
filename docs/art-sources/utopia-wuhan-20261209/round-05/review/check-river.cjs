// Check actual source pixels at the bridge, two freighters and the near ferry.
// Sweep each independent switch on an empty landscape and on an otherwise full one.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {PNG} = require('pngjs');
const root = path.resolve(__dirname,'..');
const dir = path.join(root,'production/runtime/layers');
const read = name => PNG.sync.read(fs.readFileSync(name)).data;
const scene = require(path.join(dir,'manifest.json'));
const {width} = scene.canvas;
const base = Buffer.concat(scene.bases.map(b=>read(path.join(dir,b.file))));
const master = read(path.join(root,'E3-hanyang-family-crayfish.png'));
const water = execFileSync('ffmpeg',['-loglevel','error','-i',path.join(root,'production/progression/plates/upper.png'),
    '-vf','scale=941:1020:flags=lanczos','-frames:v','1','-f','rawvideo','-pix_fmt','rgba','-'],{maxBuffer:base.length});
const layers = scene.unlocks.map(g=>({...g.layer,id:g.id,z:g.paintOrder,data:read(path.join(dir,g.layer.file))})).sort((a,b)=>a.z-b.z);
const ids=['yangtze-bridge','river-barge','river-ferry','river-light','father-son-kite'];
const probes=[
    ['west-pier',0,413,574,33,32], ['second-pier',0,560,563,25,27], ['third-pier',0,686,553,24,31],
    ['diagonal-shadow',0,463,570,48,12], ['east-pier',0,797,540,16,21],
    ['far-vessel',1,859,556,50,16], ['far-reflection',1,867,571,34,6],
    ['freighter',1,650,616,47,24], ['freighter-reflection',1,649,642,93,15],
    ['freighter-wake',1,596,615,38,6],
    ['ferry',2,217,919,59,30], ['ferry-reflection',2,227,953,37,11], ['ferry-wake',2,119,980,20,7],
];
const stats=probes.map(([name,group,x,y,w,h])=>({name,owner:ids[group],x,y,w,h,maxError:0,checked:0}));
for(const all of [false,true]) for(let mask=0;mask<1<<ids.length;mask++){
    const active=id=>ids.includes(id)?!!(mask&(1<<ids.indexOf(id))):all;
    const shown=layers.filter(g=>active(g.id));
    for(const probe of stats) {
        const expected=active(probe.owner)?master:water;
        for(let y=probe.y;y<probe.y+probe.h;y++)for(let x=probe.x;x<probe.x+probe.w;x++){
            const i=4*(y*width+x);
            let pixel=base.readUInt32LE(i);
            for(const g of shown){
                if(x<g.x||x>=g.x+g.width||y<g.y||y>=g.y+g.height)continue;
                const j=((y-g.y)*g.width+x-g.x)*4,alpha=g.data[j+3];
                if(alpha===255)pixel=g.data.readUInt32LE(j);
                else if(alpha)for(let c=0;c<3;c++){
                    const v=Math.floor(((pixel>>>(8*c)&255)*(255-alpha)+g.data[j+c]*alpha+127)/255);
                    pixel=(pixel&~(255<<(8*c)))|(v<<(8*c));
                }
            }
            for(let c=0;c<3;c++){
                const d=Math.abs((pixel>>>(8*c)&255)-expected[i+c]);
                if(d>probe.maxError)Object.assign(probe,{maxError:d,worst:{all,mask,x,y}});
            }
            probe.checked++;
        }
    }
}
console.log(JSON.stringify({switches:ids,combinations:64,probes:stats},null,2));
assert.deepEqual(stats.filter(p=>p.maxError).map(p=>[p.name,p.maxError]),[]);
