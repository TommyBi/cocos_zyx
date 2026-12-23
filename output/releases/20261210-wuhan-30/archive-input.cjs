const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),assert=require('node:assert/strict');
const {PNG}=require('pngjs');
const a='docs/art-sources/utopia-wuhan-20261209/round-05',p=a+'/production',city='city/wuhan',rev='20261210-r04',review=city+'/review/'+rev;
const read=f=>fs.readFileSync(f,'utf8'), load=f=>JSON.parse(read(f)),write=(f,s)=>fs.writeFileSync(f,s),save=(f,o)=>write(f,JSON.stringify(o,null,2)+'\n'), sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const spec=load(city+'/sources.json'), d=load('server/src/footprints-content/wuhan.json');
const check=load(__dirname+'/continuity.json'),cocos=load(__dirname+'/cocos/results.json'),runtime='server/src/footprints-art/v4/wuhan/manifest.json', art=load(runtime);
const plan=load(p+'/group-plan.json');
assert.deepEqual(cocos.failures,[]);
assert.deepEqual(plan.groups.map(g=>g.id),d.order);
const {elementPrices:e,videoElements:v,beanIncreases:add}=d.pricing;
const price=id=>v.includes(id)?'视频':(e[id]+(add[id]||0))+' 豆';
const table=plan.groups.map(g=>'| '+[g.order,g.label,price(g.id),g.paintOrder,g.include,g.restore].join(' | ')+' |').join('\n');
write(p+'/README.md',`# 武汉 E3 · 30 处点亮

[播放点亮过程](progression/index.html) · [逐点审画](../index.html) · [分组数据](group-plan.json) · [逐点归属](element-owners.json)

沿岸客船先开进画面，天边泛起晚霞，平台旁的花开了。第 6 步让母女踩水，第 23 步远望黄鹤楼，最后把红燕子交给父子。人物动作、相连道具、水花与倒影随主体一起出现。48 处讲解中有 4 处属于底景，其他 44 处对应 30 个购买 ID。

门票 50 豆。装饰合计 130 豆。9 处视频点各移出 2 豆，18 处付豆点各补 1 豆，母女、长江大桥和父子保持原价。21 处付豆点与 9 处视频点各得一星。顺序控制下一批锁，绘制顺序决定遮挡。

| 顺序 | 点亮内容 | 消耗 | 绘制顺序 | 一起出现 | 移走后补画 |
| ---: | --- | --- | ---: | --- | --- |
${table}

[全亮像素核验与逐步可见像素数](runtime/pixel-check.json) · [320 像素宽下的分步变化](progression/preview-check.json)
`);
let old=read(p+'/progression/README.md').split('## 局部补画依据')[1];
write(p+'/progression/README.md',`# 武汉 E3 点亮预览

[逐步点亮 30 处](index.html) · [回到 48 处标注](../../index.html)

网页直接读取 \`../runtime/layers/\` 和 \`../runtime/manifest.js\`。支持暂停、拖动、标出位置、逐件独显、母女与茶桌合看。视频点仅标注观看要求。实际 Cocos 试玩由本地服务模拟观看完成。

从仓库根目录依次执行本目录的 \`node assemble.cjs\`、上级 runtime 目录的 \`node export.cjs\` 和 \`node expand.cjs\` 时，需为脚本传入相对于仓库根目录的路径。前两步以 \`group-plan-12.json\` 复原既有 12 组遮挡，写入本目录的 layers 和 runtime/original。最后一步按 \`group-plan.json\` 与 \`regions.json\` 将其余景物单独分层，输出 30 组。脚本使用 Node、pngjs 与 FFmpeg。

补画河岸和坡地的两张原稿分别为 [river-quiet](plates/river-quiet.png) 和 [slope-quiet](plates/slope-quiet.png)。以 E3 的两块空景为参考，由 ImageGen 分别补全山水和无人的台阶。配准到 941 × 836 后在江面接合，保留楼院下方的林坡。相邻透明层各自负责一件主体，后层在与前层接触处多保留一像素同色边，避免缩放采样露出底景。

[全亮像素核对](../runtime/pixel-check.json) · [浏览器逐步检查](preview-check.json)

## 局部补画依据${old}`);
write(a+'/README.md',read(a+'/README.md').replace(/2026-12-10 已按 E3.*$/m,'2026-12-10 已按 E3 进入标注与分组。48 处讲解覆盖六个区域，其中 4 处属于固定底景，其余归入 30 个点亮组。9 组视频，21 组付豆。[逐点审画](index.html) · [带编号全图](annotated-map.png) · [分组与补画说明](production/README.md)'));
fs.mkdirSync(review+'/cocos',{recursive:true});
for(const file of ['opening-table-first.png','family-first-quote.png','family-first-share.jpg','table-first.json','family-first.json','migration.json','continuity.json','cocos/results.json'])fs.copyFileSync(path.join(__dirname,file),review+'/'+file);
save(review+'/group-plan.json',{...plan,source:'annotations.json'});
const report={stage:spec.stage,revision:check.revision,previous:check.prior,priorCitiesIdentical:true,cityIds:load(__dirname+'/cities.json').cities.map(c=>c.id),city:d.id,caption:d.caption,completionQuote:d.completionQuote,shareFocus:d.shareFocus,entryCost:50,decorationCost:130,video:v,videoPercent:30,artSha256:sha(runtime),artFiles:Object.keys(art.files).length,artBytes:Object.values(art.files).reduce((s,z)=>s+z.bytes,0)};
save(review+'/source-verified.json',report);
write(review+'/README.md',`# 武汉 · 龟山把风筝托起来

2026 年 12 月 10 日，华中第一站本地候选版。开篇「过早了冇？走，我请客！」。全亮寄语「白云悠悠过千年，你我何妨闲半天？」。

## 试玩与分享

门票 50 豆，装饰共 130 豆。21 个付豆点加 9 个模拟视频点，共 30 星。320 × 568 先点小龙虾桌，390 × 844 先点母女，两次都从购票玩到全亮，再重进、续玩和预览分享。旧版已全亮的本机试玩角色保留原 12 个 ID，补回 74 豆差价后可点满其余 18 处。补差仅限武汉本机试玩。

[开篇](opening-table-first.png) · [全点亮](family-first-quote.png) · [分享卡](family-first-share.jpg) · [小屏记录](table-first.json) · [长屏记录](family-first.json) · [12 处升级至 30 处](migration.json)

## 复核

两块底景、30 组无损图层逐像素复原 941 × 1672 的 E3。Cocos Web Mobile 验收两档手机尺寸和原画尺寸的 0、26、30 组状态，两档手机还检查了首页掠影与透明度。微信真机与真实激励视频待目标环境验证。

[合成结果](cocos/results.json) · [快照与原 ID](continuity.json) · [候选资源摘要](source-verified.json)
`);
const originals=load(spec.originals).filter(row=>!['river-quiet','slope-quiet'].includes(row.id));
originals.find(row=>row.id==='hanyang-family-crayfish').elementIds=[...d.order];
const masks=Object.keys(load(p+'/runtime/regions.json'));
for(const [i,id] of ['river-quiet','slope-quiet'].entries()){
 const source=p+'/progression/plates/'+id+'.png',file=id+'.png';
 fs.copyFileSync(source,city+'/originals/'+file);
 const {width,height}=PNG.sync.read(fs.readFileSync(source));
 originals.push({id,file,label:['空景补画 · 两岸与江湾','空景补画 · 坡地和平台'][i],source,size:[width,height],sha256:sha(source),elementIds:i?masks.slice(11):masks.slice(0,12)});
}
save(spec.originals,originals);
spec.revision=rev;
spec.scope='武汉 E3 本地候选包，含 30 组点亮、9 处视频、48 处讲解、9 份原稿与补画、候选定价、试玩及进度衔接记录。';
const files=spec.files.filter(row=>row.path!=='notes/overlap.png').map(row=>({...row,source:row.source.replace('20261210-r03/',rev+'/')}));
function addFile(source,where){if(!files.some(row=>row.path===where))files.push({source,path:where})}
addFile(review+'/migration.json','notes/migration.json');
for(const rel of fs.readdirSync(p,{recursive:true})){
 if(!/\.(?:js|cjs|md|json|png|html)$/.test(rel)||rel.startsWith('runtime/original/'))continue;
 addFile(p+'/'+rel,'design/round-05/production/'+rel);
}
spec.files=files;
save(city+'/sources.json',spec);
console.log(report);
