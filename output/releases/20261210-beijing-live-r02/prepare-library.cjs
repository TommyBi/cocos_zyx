const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),digest=f=>require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const read=f=>fs.readFileSync(f,'utf8'),get=f=>JSON.parse(read(f)),save=(f,o)=>fs.writeFileSync(f,JSON.stringify(o,null,2)+'\n'),copy=(s,t)=>fs.copyFileSync(s,t);
const d='output/releases/20261210-beijing-live-r02',root='docs/art-sources/utopia-beijing-20261209',v=root+'/v12',old=root+'/v10',c='city/beijing',rev='20261210-r02',review=c+'/review/'+rev,portable=review+'/portable',prod=v+'/production',prog=prod+'/progression';fs.mkdirSync(portable,{recursive:true});
const orig=get(d+'/previous-originals.json'),src=get(d+'/previous-library-source.json'),st=get(d+'/previous-stories.json');
for(const version of ['v11','v12']){
 const folder=root+'/'+version+'/originals/',inFiles=get(folder+'index.json').assets;
 for(const [i,f] of inFiles.entries()){
  const from=folder+f.file, dest=c+'/originals/'+f.file;
  assert.equal(f.sha256,digest(from));assert(!orig.find(o=>o.file===f.file));if(fs.existsSync(dest))assert.equal(f.sha256,digest(dest));else copy(from,dest);
  orig.push({id:f.file.slice(0,-4),label:(version==='v11'?['中央广播电视塔与北京奥林匹克塔','国贸茶色楼群初稿']:['水立方与鸟巢','国贸新老楼群定稿'])[i],file:f.file,source:from,size:f.size,sha256:f.sha256,elementIds:f.ids});
 }
}
save(c+'/originals/index.json',orig);
const a=get(old+'/elements.json'),o=get(old+'/production/element-owners.json'),p=get(old+'/production/group-plan.json'),layout=get(prod+'/runtime/layers/manifest.json');
const master=v+'/hutong-to-guomao.png',sha=digest(master);assert.equal(sha,get(v+'/originals/index.json').fullImageSha256);
a.revision=o.revision=p.revision='hutong-to-guomao-v12';a.imageSha256=p.imageSha256=sha;a.approval={date:'2026-12-10',version:'v12',stage:'华北首站，30 组点亮'};
a.usage='沿用原讲解编号。天坛、奥林匹克公园、电视塔、国贸和运河采用艺术合景，距离与方位经过调整。';
Object.assign(a.sources,{green:{title:'北京旅游网 · 奥林匹克公园',url:'https://s.visitbeijing.com.cn/index.php/line/990'},trade:{title:'中国国贸 · 国贸写字楼',url:'https://www.cwtc.com/gmxzl.html'},tradeA:{title:'SOM · 国贸三期 A 座',url:'https://www.som.com/projects/china-world-trade-center-3a/'},tradeB:{title:'SOM · 国贸三期 B 座',url:'https://www.som.com/projects/china-world-trade-center-3b/'}});
const desc={
'west-office':['中央广播电视塔与水立方','顺着细长的塔身往下看，银杏树梢间露出一片蓝。水立方外墙上的泡泡挤在一起，每一格都映着不同深浅的天光。',['green'],['warm-crown']],
'east-tower':['北京奥林匹克塔与鸟巢','几支高低错落的塔冠像花一样张开。脚下的鸟巢藏在树梢后面，交错的银灰色钢梁围出一道弧线。',['green'],['west-windows']],
'east-glass':['国贸新老楼群','两座茶色老写字楼之间，横着低低的酒店。再往后看，一座楼向上收窄，另一座的斜面一层层叠起，正好把中国尊框在中间。',['trade','tradeA','tradeB'],['tower-waist','angled-loop']]};
for(const g of p.groups){
 const e=layout.unlocks.find(x=>x.id===g.id);assert(e);for(const k of ['marker','paintOrder','label','order'])g[k]=e[k];
 g.originals=orig.filter(s=>s.elementIds.includes(g.id)).map(s=>s.file);
 if(desc[g.id]){
   const entry=a.elements.find(x=>x.owner===g.id),[name,copy,sourceKeys,related]=desc[g.id],{x,y,width,height}=e.layer;
   Object.assign(entry,{name,includes:name,anchor:[e.marker.x,e.marker.y],bounds:[x,y,x+width,y+height],sourceKeys,related});entry.feedback.copy=copy;
   o.points.find(x=>x.id===entry.id).name=name;g.include=name+'。';g.restore='露出背后的城市和树冠，保留其他独立地标。';
 }
}
for(const e of a.elements){assert(e.related.every(k=>a.elements.some(z=>z.id===k)));assert(e.sourceKeys.every(k=>a.sources[k]));}
save(v+'/elements.json',a);save(prod+'/element-owners.json',o);save(prod+'/group-plan.json',p);
const base=read(c+'/review/20261210-r01/portable/index.html');
for(const zip of [true,false]){
 const data={...a,image:zip?'master/scene.png':'hutong-to-guomao.png'};
 let html=base.replace(/(<script id="catalog" type="application\/json">).*?(<\/script>)/,(_,l,r)=>l+JSON.stringify(data)+r)
 .replace(/^const groupPlan=.*$/m,'const groupPlan='+JSON.stringify(Object.fromEntries(p.groups.map(g=>[g.id,g])))+';')
 .replace("const artURL='master/scene.png';","const artURL='"+data.image+"';");
 if(!zip)html=html.replace('config/group-plan.json','production/group-plan.json');
 fs.writeFileSync(zip?portable+'/index.html':v+'/guide.html',html);
}
fs.writeFileSync(portable+'/production-progression-index.html',read(prog+'/index.html').replaceAll('../../hutong-to-guomao.png','../../master/scene.png'));
fs.writeFileSync(portable+'/production-progression-player.js',read(prog+'/player.js').replaceAll('../runtime/layers/','../../layers/'));
save(c+'/stories.json',st);
Object.assign(src,{revision:rev,stage:'production',scope:'北京第十二稿。30 组点亮，含 10 个视频点和 20 个开心豆点。收录 51 处讲解、20 份原稿与补画、3 则创作故事和离线解锁预览。',master,masterSha256:sha,annotations:v+'/elements.json',ownership:prod+'/element-owners.json',elementGroups:prod+'/group-plan.json',layers:prod+'/runtime/layers'});
src.files=src.files.filter(x=>x.path.startsWith('design/')||/^(authoring\/v(9|10)-|notes\/prompts-v|promenade.png)/.test(x.path));const add=(source,path)=>{assert(fs.existsSync(source),source);src.files.push({source,path})};
add(src.ownership,'config/element-owners.json');add(src.elementGroups,'config/group-plan.json');add(portable+'/index.html','index.html');
add(prog+'/manifest.js','production/progression/manifest.js');for(const k of ['index.html','player.js'])add(portable+'/production-progression-'+k,'production/progression/'+k);
for(const f of ['phone.png','skyline.png','olympic-green.png','guomao.png'])add(v+'/'+f,f);
for(const ver of ['v11','v12']){for(const f of ['index','prompts'])add(root+'/'+ver+'/originals/'+f+'.json','authoring/'+ver+'-'+f+'.json');add(root+'/'+ver+'/production/assemble.cjs','authoring/'+ver+'-assemble.cjs');}
for(const ver of ['v10','v11'])add(root+'/'+ver+'/hutong-to-guomao.png','design/'+ver+'/hutong-to-guomao.png');
add(prod+'/review/pixels.json','notes/pixels.json');add(d+'/offline/preview-check.json','notes/preview-check.json');add(d+'/cocos/results.json','notes/results.json');
for(const f of ['source-verified.json','transition.json','play-small.json','play-large.json','motion-320.json','motion-390.json','share-390.jpg','station-320.png','complete-390.png'])add(d+'/'+f,'notes/'+f);
fs.writeFileSync(review+'/README.md',`# 北京 · 胡同望国贸

华北第一站，第十二稿。解压后打开 index.html 查看 51 处画面讲解，点击“预览解锁过程”可试点各组，模拟视频不扣豆。建筑按插画构图安排，实际游览请以地图为准。

城市简介为“北京！北京！”。门票 50 颗开心豆，20 处各需 4 或 5 颗，共 90 颗。其余 10 处通过视频点亮。共 30 星。完成寄语保留在 config/game.json 内。

母图在 master/scene.png。按 layers/manifest.json 的坐标和绘制顺序叠放底图与 30 张无损裁片即可复原。图层以左上角为原点。原稿与局部补画收在 originals，制作脚本按工程目录留档，离线预览可直接在解压目录中运行。

第 3 组为国贸新老楼群，第 14 组为电视塔与水立方，第 29 组为奥林匹克塔与鸟巢。讲解与创作故事沿用稳定编号。第 24 组中国尊可独立点亮。8 处讲解属于固定底景，43 处随点亮组显示。
`);
add(review+'/README.md','README.md');save(c+'/sources.json',src);
console.log({originals:orig.length,files:src.files.length,points:o.points.length,groups:p.groups.length,sha})
