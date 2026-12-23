const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const city='city/wuhan',rev='20261210-r05',review=city+'/review/'+rev;
const specFile=city+'/sources.json';
const load=file=>JSON.parse(fs.readFileSync(file));
const save=(file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');
const spec=load(specFile);
const art='server/src/footprints-art/v4/wuhan/manifest.json';
const files=load(art).files;
const round=path.dirname(spec.master), plan=load(spec.elementGroups);
const previous=load(city+'/review/20261210-r04/source-verified.json'),check=load(__dirname+'/continuity.json');
assert.equal(check.prior,previous.revision);
const water=load(__dirname+'/water.json');
assert.equal(water.combinations,64);assert.equal(water.probes.length,13);assert(water.probes.every(p=>p.maxError===0));
const results=load(__dirname+'/cocos/results.json');
assert.deepEqual(results.failures,[]);assert.equal(results.results.length,9);assert.equal(results.homeResults.length,4);
assert.equal(load(round+'/production/runtime/pixel-check.json').differentPixelsAtFull,0);
assert.equal(load(__dirname+'/table-first.json').stars,30);assert.equal(load(__dirname+'/family-first.json').stars,30);
fs.mkdirSync(review+'/cocos',{recursive:true});
for(const file of ['opening-table-first.png','family-first-quote.png','family-first-share.jpg','table-first.json','family-first.json','continuity.json','cocos/results.json','river-review.html','bridge-comparison.png','barge-comparison.png','ferry-comparison.png'])fs.copyFileSync(path.join(__dirname,file),review+'/'+file);
save(review+'/group-plan.json',{...plan,source:'annotations.json'});
const report={...previous,revision:check.revision,previous:check.prior,priorCitiesIdentical:true,artSha256:crypto.createHash('sha256').update(fs.readFileSync(art)).digest('hex'),artFiles:Object.keys(files).length,artBytes:Object.values(files).reduce((s,z)=>s+z.bytes,0)};
save(review+'/source-verified.json',report);
fs.writeFileSync(review+'/README.md',`# 武汉 · 江面倒影修正

[切换查看三处修复](river-review.html) · [桥影](bridge-comparison.png) · [货船](barge-comparison.png) · [客船](ferry-comparison.png)

第 25 步，江心没有货船与大桥。第 26 步，长船和远处小船带着紧贴船底的倒影出现。第 29 步，大桥、桥墩和斜贯江面的桥影一同出现。近岸白船与两股尾浪同属第 1 步。风筝线与桥面交叉处使用半透明线条，单独点亮风筝时不会带出一截桥梁。

沿用 E3 全亮母图、原来 30 个点亮 ID、顺序、价格和 9 个视频点。无损全亮重合成与定稿逐像素一致。开篇、结尾、分享取景和进度规则均未更改。

## 验收记录

在空景与其余景物全亮两种背景下，分别开关大桥、货船、客船、江面反光和风筝线。64 种组合下，13 个取样区域分别与净水面补画或定稿比对，像素通道最大偏差为 0。Cocos Web Mobile 检查 320 × 568、390 × 844 及 941 × 1672 下的 0、26、30 处点亮，以及两种手机尺寸的首页掠影。两次试玩按不同顺序完成 30 星、重进与分享预览。视频为本地模拟。

[合成结果](cocos/results.json) · [小屏试玩](table-first.json) · [长屏试玩](family-first.json) · [候选快照衔接](continuity.json) · [资源摘要](source-verified.json)
`);
spec.revision=rev;
spec.scope='武汉 E3 候选版，修复桥影、两条货船的水面倒影和客船尾浪，保留 30 处点亮、9 个视频点及 48 处讲解。含江面显隐对照和 Cocos 验收。';
spec.files=spec.files.filter(row=>row.path!=='notes/migration.json').map(row=>({...row,source:row.source.replace('/review/20261210-r04/','/review/'+rev+'/')}));
function add(source,dest){if(!spec.files.some(row=>row.path===dest))spec.files.push({source,path:dest});}
for(const name of ['river-review.html','bridge-comparison.png','barge-comparison.png','ferry-comparison.png'])add(review+'/'+name,'notes/'+name);
for(const name of ['river-check.json','check-river.cjs'])add(round+'/review/'+name,'design/round-05/review/'+name);
save(specFile,spec);
console.log(report.artSha256,report.artFiles,report.artBytes);
