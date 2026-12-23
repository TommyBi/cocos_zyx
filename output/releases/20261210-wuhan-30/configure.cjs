const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve('docs/art-sources/utopia-wuhan-20261209/round-05');
const file=n=>path.join(root,n);
const plan=require(file('production/group-plan-12.json')), data=require(file('elements.json')),city=require('../../../server/src/footprints-content/wuhan.json');
const add=[
['west-cloud','sky','江面上方的云朵',200,291,'几朵小云顺着江的方向排开，最亮的那一笔，刚好落在云边。','蓝天和远山之间的霞色。'],
['evening-cloud','sky','天边的晚霞',818,219,'右边一大团云托着最后一点日光，往下看，江面也亮起了同样的颜色。','右上方的浅蓝天空。'],
['west-towers','bank','江边的高楼',57,388,'一排楼靠着江边站开。夕阳从侧面照过去，给每扇朝西的窗子镶了金边。','远山与岸边树冠。'],
['bank-skyline','bank','汉口沿岸楼群',277,382,'沿着堤岸看过去，两座高楼从远山前探出头来，楼群在江弯处慢慢变小。','后方山脊与江湾。'],
['bund-houses','bank','沿江的街坊',66,475,'江边一栋挨一栋的小楼，在树影里只露出几扇窗。沿着这排窗走，就到了钟楼。','岸边绿树与步道。'],
['bund-clock','bank','江岸钟楼',165,446,'从左岸的一排屋顶里，找出尖尖的钟楼。隔着这么宽的江，仿佛也听得到报时声。','钟楼背后的树色。'],
['hill-homes','bank','山脚下的人家',755,452,'江对面的屋子顺着山脚排开，红瓦掩在树里。这会儿，有人该推开窗喊家里人吃饭了。','对岸山坡的林木。'],
['river-light','river','一江碎金',864,631,'落日把江面照出一条金色的小路。水波一动，整条路就散成了碎金。','蓝灰色水纹。'],
['river-foam','river','江心白浪',572,754,'一弯白浪从洲头绕了出来。船已经走远了，水面还记得它拐过的弯。','洲头向外的平缓江水。'],
['island-street','bank','洲头小街',211,618,'白墙和瓦顶沿着窄窄的岸线向前伸，到了洲头，让出一小片树荫。','洲头树丛和岸墙。'],
['red-roofs','bank','近岸的红瓦屋',100,749,'几座红屋顶藏在金黄的树梢里。再往下看，临江的小路正好绕着它们拐了个弯。','树冠与近岸山坡。'],
['slope-homes','bank','半山楼院',804,817,'顺着坡望下去，楼房一层比一层低。站在这儿，一眼就能望过屋顶看见江。','坡下江水和远处枝叶。'],
['terrace-awning','table','坡上凉棚',867,1008,'藤叶爬上架子，浅色的布篷在风里兜了个弯。走累了，来这里找一块阴凉。','延续露台地砖、栏杆与树篱。'],
['gold-tree','path','石阶旁的银杏色秋树',549,953,'树枝在石阶上方撑开一片金黄。风从江上来，光斑就在地上跑。','树后的水面、灌木和栏杆。'],
['left-bush','path','坡边的红叶',89,1130,'最靠近草坡的这一丛叶子已经红透了，沿着石阶往下走，还是满眼的绿。','保留草坡和绿色灌木。'],
['wildflowers','path','石阶下的小花',635,1556,'石阶下有一小丛花，开得比台阶还高。小朋友蹲下来，刚好能和它们打个照面。','还原坡脚与末级石阶。'],
['grass-leaves','path','落在草坡上的叶子',297,1608,'几片红叶在草尖上打了个滚。离得近了，叶脉和锯齿都看得清。','草坡上的细草和明暗变化。'],
['flower-border','path','台阶边的花丛',536,1217,'下了几级台阶，身旁这道绿篱开满了橙红色的小花，一直开到平台边。','保留绿色篱笆、石柱、平台。']
];
const masks=require(file('production/runtime/regions.json'));
let groups=plan.groups.map(g=>({...g,paintOrder:g.paintOrder+30}));
for(const [i,[id,zone,label,x,y,copy,restore]] of add.entries()){
 let e=data.elements.find(e=>e.id===id);
 if(!e){e={number:data.elements.length+1,id,zone,contentKind:'画面解读',sourceKeys:[],related:[]};data.elements.push(e)}
 const points=masks[id].slice(1).flatMap(s=>s.split(' ').map(t=>t.split(',').map(Number)));
 const X=points.map(p=>p[0]),Y=points.map(p=>p[1]);
 const bounds=[Math.max(0,Math.min(...X)),Math.max(0,Math.min(...Y)),Math.min(941,Math.max(...X)),Math.min(1672,Math.max(...Y))];
 Object.assign(e,{name:label,anchor:[x,y],bounds,owner:id,includes:label,feedback:{type:'局部取景',cue:'放大'+label+'。',copy}});
 groups.push({id,label,paintOrder:i+1,marker:{x,y},pointIds:[id],include:label+'。',restore});
}
const byId=Object.fromEntries(groups.map(g=>[g.id,g]));
plan.groups=city.order.map((id,i)=>({...byId[id],order:i+1}));
plan.base.pointIds=data.elements.filter(e=>e.owner==='base').map(e=>e.id);
plan.base.retain='天光、远山、两岸绿树、江湾与护岸、扶手和石阶、平台浅水与草坡。';
assert.equal(data.elements.length,48);
const save=(f,d)=>fs.writeFileSync(file(f),JSON.stringify(d,null,2)+'\n');
save('elements.json',data); save('production/group-plan.json',plan);
save('production/element-owners.json',{revision:data.revision,source:plan.source,points:data.elements.map(({id,number,name,owner})=>({number,id,name,owner}))});
const html=fs.readFileSync(file('index.html'),'utf8').replace(/<script id="catalog".*<\/script>/,'<script id="catalog" type="application/json">'+JSON.stringify(data)+'</script>').replace(/^const groupPlan=.*$/m,'const groupPlan='+JSON.stringify(Object.fromEntries(plan.groups.map(g=>[g.id,g])))+';');
fs.writeFileSync(file('index.html'),html);
