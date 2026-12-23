const {layerPlates,contains,margin,LARGE}=require('../../server/src/nightShapes'),{generate}=require('../../server/src/nightLevels');
const rot=(v,d)=>{const a=d*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return {x:c*v.x-s*v.y,y:c*v.y+s*v.x}}
function cover(above,below){
 const res=[]
 for(const [i,q] of below.entries())for(const v of q.pins){
 const w=rot(v,q.angle);w.x+=q.x;w.y+=q.y;
 for(const s of above){
 const t=rot({x:w.x-s.x,y:w.y-s.y},-s.angle);
 if(contains(s.edge,t)||margin(s.edge,t)<46||s.pins.some(p=>Math.hypot(t.x-p.x,t.y-p.y)<78))res.push([i,s.depth])
 }}
 return res;
}
for(let d=0;d<=16;d+=2){
 const layers=generate(3,20261214).layers.slice(2,7);layers[3].turn=layers[4].turn=layers[0].turn+d
 const result={}
 for(let k=1;k<=3;k++)for(let a=0;a<5;a++)for(let b=0;b<5;b++){
 const z=cover(layerPlates({...layers[k],style:a}),layerPlates({...layers[4],style:b}))
 for(const [i,j] of z)result[[i,j,a]]=(result[[i,j,a]]||0)+1
 }
 console.log(d,[3,4,5].map(j=>[0,1,2,3,4].filter(a=>!result[[0,j,a]]&&!result[[1,j,a]])))
}
