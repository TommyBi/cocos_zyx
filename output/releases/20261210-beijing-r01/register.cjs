const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const read=f=>JSON.parse(fs.readFileSync(f)),write=(f,data)=>fs.writeFileSync(f,JSON.stringify(data,null,2)+'\n');
const rev='20261210-r01',release='output/releases/20261210-beijing-r01',city='city/beijing',review=city+'/review/'+rev,art='docs/art-sources/utopia-beijing-20261209',v=art+'/v10';
const files=[],add=(source,file)=>{assert(fs.statSync(source).isFile(),source);files.push({source,path:file})};
const copy=(from,to)=>{fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to)};
const report=read(release+'/source-verified.json'),test=read(release+'/cocos/results.json');
assert.equal(test.results.length,9);assert.deepEqual(test.failures,[]);
const hashes=read('server/src/footprints-art/v4/beijing/manifest.json').files;
assert.equal(Object.keys(hashes).length,50);
for(const size of ['small','large']){
 const p=read(release+'/play-'+size+'.json');assert(p.shareCard&&p.completionVisible&&p.continued&&p.freshSave);assert.equal(p.simulatedVideos,10);assert.equal(p.stars,30);assert.equal(p.paid,140);
}
const spec={id:'beijing',name:'北京',title:'胡同望国贸',route:'华北',station:1,revision:rev,stage:'review-candidate',
 scope:'北京第十稿本地候选。30 组点亮中 10 组看视频，另 20 组共 90 豆。含 51 处讲解、16 份原稿及补画、3 则创作故事与离线预览。',
 master:v+'/hutong-to-guomao.png',masterSha256:report.masterSha256,annotations:v+'/elements.json',ownership:v+'/production/element-owners.json',elementGroups:v+'/production/group-plan.json',layers:v+'/production/runtime/layers',originals:city+'/originals/index.json',stories:city+'/stories.json',files};
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(spec.master)).digest('hex'),report.masterSha256);
fs.mkdirSync(review+'/portable',{recursive:true});
for(const [src,dest] of [[spec.ownership,'config/element-owners.json'],[spec.elementGroups,'config/group-plan.json'],[v+'/production/groups.json','authoring/groups.json'],[v+'/production/compose.cjs','authoring/compose.cjs'],[v+'/production/progression/manifest.js','production/progression/manifest.js'],[v+'/annotated-map.png','annotated-map.png'],[v+'/phone.png','phone.png'],[v+'/promenade.png','promenade.png'],[v+'/production/review/beijing-unlock.mp4','preview.mp4'],[v+'/production/review/pixels.json','notes/pixels.json'],[v+'/production/review/preview-check.json','notes/preview-check.json'],[v+'/originals/index.json','authoring/v10-originals.json'],[art+'/v9/originals/index.json','authoring/v9-originals.json'],[art+'/v9/hutong-to-guomao.png','authoring/v9-base.png']])add(src,dest);
function portable(src,dest,edit){
 const file=review+'/portable/'+dest.replaceAll('/','-');
 fs.writeFileSync(file,edit(fs.readFileSync(src,'utf8')));add(file,dest);
}
portable(v+'/index.html','index.html',s=>s.replaceAll('hutong-to-guomao.png','master/scene.png').replace('href="production/group-plan.json"','href="config/group-plan.json"'));
portable(v+'/production/progression/index.html','production/progression/index.html',s=>s.replace('../../hutong-to-guomao.png','../../master/scene.png'));
portable(v+'/production/progression/player.js','production/progression/player.js',s=>s.replace('../runtime/layers/','../../layers/'));
const originals=read(spec.originals);
portable(v+'/originals/prompts.md','notes/prompts-v10.md',s=>{
 for(const o of originals.filter(o=>o.source.includes('/v10/')))s=s.replaceAll(']('+path.basename(o.source)+')','](../originals/'+o.file+')');
 return s.replace('../production/compose.cjs','../authoring/compose.cjs');
});
portable(art+'/v9/README.md','notes/prompts-v9.md',s=>'# 第九稿 · 原画制作记录\n\n'+s.slice(s.indexOf('## 内置 ImageGen 提示词')).replaceAll('](originals/','](../originals/'));
for(const n of [1,2,3,4,5,6,7,8]){
 const dir=art+'/v'+n;
 for(const f of fs.readdirSync(dir).sort()){
  if(/^([A-E]-.+\.png|README\.md|prompts\.md|five-concepts\.jpg|phone-comparison\.jpg|comparison\.jpg|hutong-to-guomao\.png|jingshan-palace-axis\.png)$/.test(f))
    add(dir+'/'+f,'design/v'+n+'/'+f);
 }
}
for(const file of ['guide-check.json','source-verified.json','transition.json','play-small.json','play-large.json','motion-320.json','motion-390.json','share-390.jpg','station-320.png','complete-390.png','cocos/results.json']){
 const target=review+'/'+path.basename(file);copy(release+'/'+file,target);add(target,'notes/'+path.basename(file));
}
add(review+'/README.md','README.md');
write(city+'/sources.json',spec);
console.log(files.length+' mapped files',test.homeResults.length+' home tests');
