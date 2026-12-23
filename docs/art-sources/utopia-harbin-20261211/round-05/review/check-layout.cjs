const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dir = path.resolve(__dirname, '..');
const data = require('../elements.json');
const plan = require('../production/group-plan.json');
const owners = require('../production/element-owners.json');
const {lockAnchor, visibleLocks, lockHeight, lockWidth} = require('../../../../../assets/bundles/home/FootprintsMarkerLayout');
const master = fs.readFileSync(path.join(dir, data.image));
const hash = crypto.createHash('sha256').update(master).digest('hex');
assert.equal(hash, data.imageSha256);
assert.equal(hash, plan.imageSha256);
const unique = list => assert.equal(list.length, new Set(list).size);
const gids = plan.groups.map(g => g.id);
unique(gids);
unique(plan.groups.map(g => g.paintOrder));
assert.deepEqual(plan.groups.map(g => g.order), plan.groups.map((_, i) => i+1));
const ids = data.elements.map(e => e.id);
unique(ids);
assert.deepEqual(owners.points, data.elements.map(({number,id,name,owner}) => ({number,id,name,owner})));
assert.deepEqual([...plan.base.pointIds,...plan.groups.flatMap(g => g.pointIds)].sort(), [...ids].sort());
for(const g of [plan.base,...plan.groups]){
    assert.deepEqual(data.elements.filter(e => e.owner===g.id).map(e=>e.id),g.pointIds);
    assert.ok(g.pointIds.length>0);
}
for (const e of data.elements) {
    const [x,y] = e.anchor, [l,t,r,b] = e.bounds;
    assert.ok(0<=l && l<=x && x<r && r<=942 && 0<=t && t<=y && y<b && b<=1670, e.id);
    assert.ok(e.sourceKeys.every(k => data.sources[k]) && e.related.every(k => ids.includes(k)), e.id);
}
assert.equal(master.readUInt32BE(16),data.canvas.width);
assert.equal(master.readUInt32BE(20),data.canvas.height);
assert.deepEqual(data.elements.map(e=>e.number),ids.map((_,i)=>i+1));
for (const g of plan.groups) {
    assert.ok(0<=g.marker.x && g.marker.x<data.canvas.width && 0<=g.marker.y && g.marker.y<data.canvas.height);
}
const {prepareCities,readContentSource} = require('../../../../../server/src/footprints-cities');
const draft = require('../production/pricing-draft.json');
assert.deepEqual(gids,draft.order);
const content=readContentSource();
content.cities=content.cities.filter(c=>c.id!==draft.id);
content.cities.push({...draft,art:{elements:plan.groups.map(({id,label})=>({id,label}))}});
const {published}=prepareCities(undefined,{content,includeTrial:true});
const {entryCost,unlocks}=published.get(draft.id);
const beans=unlocks.reduce((n,u)=>n+u.beanCost,0);
const videos=unlocks.filter(u=>u.unlockMethod==='video').length;
assert.deepEqual([entryCost,beans,videos],[50,130,Math.ceil(gids.length*.30)]);
assert.equal(plan.groups.length,30);
const stories=require('../../../../../city/harbin/stories.json');
for (const s of stories.stories) {
    assert.deepEqual([...new Set(s.elementIds.map(id=>data.elements.find(e=>e.id===id).owner))],s.groupIds);
    assert.ok(s.groupIds.every(id=>gids.includes(id)));
}
const results=[];
for(const [w,h,top,bottom] of [[320,568,0,0],[390,844,57,34]]){
    const scale=Math.max(750/w,1334/h), width=w*scale, height=h*scale;
    const bounds={left:-width/2+70,right:width/2-70,bottom:-height/2+Math.max(12,bottom*scale)+93,top:height/2-Math.max(16,top*scale+7)-155};
    const fit=1.012*Math.min(width/942,height/1670);
    const items=plan.groups.map(g=>({id:g.id,spot:lockAnchor({x:(g.marker.x-471)*fit,y:(835-g.marker.y)*fit},bounds,[])}));
    for(const item of items) assert.ok(Math.abs(item.spot.x)+lockWidth/2<=width/2 && Math.abs(item.spot.y)+lockHeight/2<=height/2);
    const first=visibleLocks(items.slice(0,3),[]);
    assert.equal(first.length,3);
    let triples=0, deferredTriples=0;
    for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++)for(let k=j+1;k<items.length;k++){
        const shown=visibleLocks([items[i],items[j],items[k]],[]);
        assert.equal(shown[0],items[i]);
        for(let n=1;n<shown.length;n++)for(const {spot} of shown.slice(0,n)){
            assert.ok(Math.abs(spot.x-shown[n].spot.x)>=lockWidth || Math.abs(spot.y-shown[n].spot.y)>=lockHeight);
        }
        triples++; if(shown.length<3)deferredTriples++;
    }
    const adjacentDeferred=[];
    for(let i=0;i+2<items.length;i++) if(visibleLocks(items.slice(i,i+3),[]).length<3)adjacentDeferred.push(i+1);
    assert.deepEqual(adjacentDeferred,[]);
    results.push({viewport:[w,h],adjacentDeferred,first:first.map(({id})=>id),triples,deferredTriples});
}
console.log(JSON.stringify({cityId:data.cityId,masterSha256:hash,points:ids.length,fixed:plan.base.pointIds.length,groups:gids.length,draft:{tier:draft.pricing.tier,entryCost,beans,videos,total:entryCost+beans},method:'项目锁布局函数；设计数据，静态手机视口；未使用游戏运行包',results},null,2));
