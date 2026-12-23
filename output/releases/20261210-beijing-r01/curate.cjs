const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..'),art='docs/art-sources/utopia-beijing-20261209',v=art+'/v10',c='city/beijing',revision='hutong-to-guomao-v10';
process.chdir(root);
const read=f=>JSON.parse(fs.readFileSync(f)),write=(f,data)=>fs.writeFileSync(f,JSON.stringify(data,null,2)+'\n');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const layout=read(v+'/production/runtime/layers/manifest.json'),evidence=read(__dirname+'/source-verified.json'),master=v+'/hutong-to-guomao.png';
const imageSha256=sha(fs.readFileSync(master));assert.equal(imageSha256,evidence.masterSha256);
const zones=Object.entries({sky:'从银杏枝头望国贸',park:'林中的天坛与水道',crossing:'列车、车流与游船',lane:'胡同里的早点铺',bank:'河岸上的秋装',friends:'人力车和镜头里的人'}).map(([id,name])=>({id,name}));
const sources={
 tiantan:{title:'北京市公园管理中心 · 祈年殿',url:'https://gygl.beijing.gov.cn/mlgy/mlgy_gyjg01/201912/t20191211_1048233.html'},
 canal:{title:'首都之窗 · 通惠河的两段遗产',url:'https://www.beijing.gov.cn/renwen/zt/2020dyhwhj/yhzds/202011/t20201105_2129506.html'},
 ferry:{title:'首都之窗 · 通州北运河游船',url:'https://www.beijing.gov.cn/renwen/whrl/rdtj/202108/t20210824_2475306.html'},
 cctv:{title:'OMA · 央视总部大楼',url:'https://www.oma.com/projects/cctv-headquarters'},
 zun:{title:'KPF · 中国尊的建筑设计',url:'https://www.kpf.com/project/citic-tower-china-zun'}
};
const elements=[];let zone;
function point(id,name,owner,anchor,bounds,copy,source,related=[]){
 const [x,y]=anchor,[l,t,r,b]=bounds;assert(l<=x&&x<r&&t<=y&&y<b&&l>=0&&t>=0&&r<=941&&b<=1672,id);
 elements.push({number:elements.length+1,id,zone,name,anchor:anchor.map(n=>n*2),bounds:bounds.map(n=>n*2),owner,includes:name,
 feedback:{type:'局部取景',cue:'查看原画细节',copy},contentKind:source?'地标取材与画面解读':'画面解读与情境创作',sourceKeys:source?[source]:[],related});
}
zone='sky';
point('ginkgo-crown','一树金扇','ginkgo-sky',[149,76],[0,0,405,219],'从画面左上角伸进来的一树银杏，叶柄小得像线，扇缘却挨得密密的。',null,['flying-leaf','leaf-on-stone']);
point('flying-leaf','飞过高楼的一片叶','ginkgo-sky',[548,95],[515,70,588,125],'有一片叶子先离开枝头，正好飘到最高的楼旁。');
point('autumn-cloud','一笔薄云','autumn-clouds',[462,148],[359,115,627,187],'远处只留一小排浅云。顺着云底往右看，楼顶朝阳的一面也亮了。');
point('west-windows','窗格里的天光','west-office',[404,261],[368,208,441,324],'蓝灰色的玻璃上，一层层窄窗把天空切成长短不同的细条。');
point('angled-loop','央视总部的空中一角','cctv',[514,228],[436,181,612,354],'央视总部大楼的两翼在高处相接。透过中间的空隙，还能看见更远处的一排楼。','cctv',['tower-waist']);
point('tower-waist','中国尊的收腰','china-zun',[685,158],[637,28,734,331],'中国尊的轮廓取意于古代礼器“尊”。从地面往上看，楼身先收窄，到了顶端又舒展开来。','zun',['angled-loop']);
point('warm-crown','楼顶的一线金色','east-tower',[788,201],[751,154,828,320],'一抹金色横过楼冠，向光的窗框和背光的楼面正好分开。');
point('east-glass-wall','最东边的玻璃楼','east-glass',[875,249],[831,161,928,329],'右边这栋楼的窗格又密又匀。隔着一条窄缝，它和左边的邻居各自接住一片蓝天。');
zone='park';
point('temple-eaves','祈年殿的三重蓝檐','temple-of-heaven',[183,354],[131,309,235,392],'祈年殿的蓝琉璃瓦檐绕成三圈，一层比一层小。林子再深，也能认出树梢上这一点蓝。','tiantan',['white-terrace','park-trees']);
point('white-terrace','白石圆台','temple-of-heaven',[158,394],[94,380,279,415],'祈年殿立在三层汉白玉圆台上。远远看去，石栏在屋檐下方连成一条亮线。','tiantan');
point('park-trees','殿前的整片树林','base',[315,406],[221,353,416,483],'金黄的树冠从殿前一直铺到桥边。楼群退到林子背后，殿和城之间有了距离。');
point('vermilion-wall','林隙中的红墙','base',[95,439],[17,407,301,472],'树冠间只露出一段红墙。往近处看，胡同门边也有这样的红色。',null,['gate-color']);
point('canal-bend','楼群间的水道','base',[535,410],[444,365,676,459],'这道弯取意于大运河的通惠河段。画家把它与天坛、国贸收进同一幅秋景，实际地点之间还有很长一段路。','canal',['canal-boat']);
zone='crossing';
point('carriage','地铁车厢里的乘客','subway',[574,519],[396,466,786,560],'一扇车窗接着一扇车窗。里面有人站着，有人坐着，窗外的秋天也跟着往后退。',null,['train-head']);
point('train-head','弯道上的车头','subway',[862,508],[776,451,927,564],'车头向右探出，两盏灯已经到了桥的这一头，最后一节车厢还在林子前面。');
point('viaduct','桥墩之间的空隙','base',[683,589],[469,553,768,659],'两根桥墩之间刚好框住一片金黄。再低一些，就能看见另一层桥上的车。');
point('west-cars','桥头一前一后的小车','west-taxi',[451,668],[378,624,503,700],'黄色出租车刚开过来，身后还有一辆蓝灰色的小车，车顶只比栏杆高出一点。');
point('white-sedan','白色小轿车','white-car',[568,665],[516,621,616,693],'白色轿车驶到两辆黄车之间，车窗里映着一小块天。');
point('east-cab','快追上公交车的出租车','east-taxi',[699,683],[642,643,758,710],'这辆黄车开在靠近栏杆的车道上，车头与公交车尾就差一点儿。');
point('blue-bus','蓝白公交车','city-bus',[845,654],[742,602,941,707],'公交车和上面的列车朝同一个方向开。站在桥下看，有两排车窗一起滑过金黄的树梢。',null,['carriage']);
point('arches','桥洞下的散步道','base',[682,742],[521,690,814,794],'桥拱下还有一条小路。数一数，过桥的人和从桥下穿过的人，谁离水面更近？');
point('canal-boat','红白游船','canal-ferry',[815,814],[722,766,902,858],'北京通州的北运河上可以乘船看两岸。画里的红白小船刚钻出桥洞，窗边坐满了看风景的人。','ferry',['canal-bend','boat-reflection']);
point('boat-reflection','船尾的亮纹','canal-ferry',[724,831],[658,801,816,863],'船身带过的白色细纹渐渐散开，把水里的金色倒影摇成了碎片。');
zone='lane';
point('gray-tiles','灰瓦的弧线','base',[101,806],[0,716,204,864],'从院门向左看，瓦片一列搭着一列。檐口的小圆头也跟着屋顶排出一道斜线。');
point('branch-at-eaves','贴着瓦檐的银杏','eaves-ginkgo',[133,695],[0,543,306,864],'这根枝条就在眼前，连扇面上从叶柄散开的细纹都看得见。',null,['ginkgo-crown']);
point('gate-color','垂花门上的彩画','painted-gate',[333,849],[253,778,433,945],'朱红木构托着一块青绿彩画。屋檐给它挡住直射的光，花纹反倒看得更清楚。');
point('falling-gold','风穿过门洞','door-leaves',[375,1034],[266,949,413,1095],'从红门前飘过去的几片银杏叶，一片竖着，一片横着。风刚好在这里拐了个弯。');
point('flower-carving','青砖上的卷叶纹','brick-carving',[235,988],[210,896,266,1087],'砖雕里的叶子向上卷，石头凹进去的地方留下深色细线。');
point('stone-drum','门边的抱鼓石','drum-stone',[344,1117],[297,1066,389,1189],'门边这块石头的侧面像一面小鼓，正中间还藏着一朵花。',null,['chrysanthemums']);
point('chrysanthemums','墙边一盆秋菊','flowerpots',[431,1109],[375,1052,484,1180],'墙边有一大盆黄菊花，后面还探出一小簇粉色。路过的人在这里停下拍照。');
point('bakery-window','刚打开的木窗','shop-open',[103,899],[0,830,198,970],'早晨，街上还有长长的影子，木窗里已经亮着暖灯。往里看，架子上放着一摞杯碗。');
point('baker','低头忙活的师傅','shaobing',[77,993],[15,921,142,1074],'师傅挽起袖子，低头忙着手上的活儿。隔着半扇窗，等早点的人能看见他每一个动作。',null,['sesame-roll']);
point('sesame-roll','一筐芝麻烧饼','shaobing',[71,1093],[14,1040,144,1149],'竹筐里，最上面那个烧饼微微鼓起，边上烤得深一些，芝麻一粒粒黏在饼面上。');
point('steam','杯口的热气','shaobing',[141,1044],[105,968,178,1128],'一缕热气在杯口打了个弯。门外的人穿上了风衣，正适合双手捧一杯热的。');
zone='bank';
point('stone-rail','沿水伸远的石栏','base',[737,918],[645,866,939,993],'从右边那根石柱开始数，越往桥下走，栏杆之间看上去就越窄。');
point('friends-on-path','树下相遇的两拨人','promenade',[496,893],[438,833,550,974],'浅紫毛衣的姑娘和同伴迎面走来，背着包的人往桥下去。大家在银杏树下错身。');
point('scarf','驼色外套和红围巾','red-scarf',[610,940],[586,903,651,984],'沿河走远的两个人，一个戴针织帽，一个把红围巾绕了两圈，留下一截垂在肩后。');
point('walking-pair','并肩往回走','river-date',[564,932],[536,899,595,973],'两个人边走边说话，脑袋微微转向彼此，脚下的步子倒是一快一慢。');
point('olive-jacket','橄榄绿外套和帆布袋','canvas-tote',[487,987],[466,944,511,1032],'帆布袋斜斜搭在肩头。她贴着墙边走，给身旁拍照的三个人留出位置。');
point('photo-trio','河岸三人的秋装','canal-photo',[546,1037],[489,936,620,1129],'墨绿棒球夹克、酒红开衫、短风衣，三个人的衣服各有各的颜色。为了看清手机屏幕，他们又往中间靠了靠。',null,['raised-phone','olive-jacket']);
point('raised-phone','蝴蝶结旁的手机','canal-photo',[593,984],[539,948,620,1032],'扎着浅色蝴蝶结的姑娘把手机举过肩头。等船划到桥洞外，这张照片就齐了。',null,['canal-boat']);
zone='friends';
point('rickshaw-canopy','暗红色的车篷','hutong-rickshaw',[743,982],[606,924,870,1099],'一圈细细的金边沿着车篷起伏。篷里稍暗，乘客抬头时，眼镜边缘就亮起来了。');
point('guide','师傅指的方向','hutong-rickshaw',[813,1042],[751,986,921,1148],'师傅一只手稳着车把，另一只手指向前方。听他讲到要紧处，乘客也跟着抬起了头。',null,['visitor','rickshaw-wheel']);
point('visitor','听讲解的乘客','hutong-rickshaw',[698,1045],[657,997,761,1126],'乘客的目光追着师傅的手，举起的手机也转了过去。刚刚给自己拍的照片，等会儿再看。',null,['guide','coffee']);
point('coffee','留在膝边的咖啡','hutong-rickshaw',[726,1110],[693,1076,758,1143],'手机举得高高的，咖啡却稳稳地放在膝边。杯盖上还压着一根手指。');
point('rickshaw-wheel','车轮和倒影','hutong-rickshaw',[854,1273],[799,1141,924,1416],'一根根细辐条聚到轮心，前轮下面还跟着一圈浅浅的倒影。');
point('turn-in-lane','会拐弯的石路','base',[542,1201],[478,1134,625,1402],'石板路中间有一条浅边，从人力车旁绕过花盆，一直把人送到水边。');
point('leaf-on-stone','落在脚边的金扇子','paving-leaves',[764,1615],[650,1486,841,1669],'路面上这一片银杏叶平平展开，细细的叶柄还指着刚才吹来的方向。',null,['flying-leaf']);
point('laughing-friend','笑得眯起眼的朋友','photo-friends',[166,1253],[20,1119,271,1388],'墨镜早推到了头顶。朋友还没把那张照片翻出来，她自己先笑得闭上了眼。',null,['phone-screen']);
point('hand-over-mouth','忍不住的笑','photo-friends',[376,1314],[259,1139,504,1431],'穿浅色外套的姑娘一只手掩着笑，另一只手已经点向了屏幕。',null,['phone-screen']);
point('phone-screen','两个人的手机相册','photo-friends',[264,1435],[163,1353,420,1542],'手机的正面朝着她们，咱们看不见照片。光看两个人的表情，就知道这一张得留着。',null,['hand-over-mouth','laughing-friend']);
const ids=layout.unlocks.map(g=>g.id);
assert.equal(new Set(elements.map(e=>e.id)).size,elements.length);
assert.deepEqual(new Set(elements.map(e=>e.owner)),new Set([...ids,'base']));
for(const e of elements)for(const j of e.related)assert(elements.find(v=>v.id===j),j);
const data={cityId:'beijing',revision,title:layout.title,image:'hutong-to-guomao.png',approval:{date:'2026-12-10',version:'v10',stage:'母图与 30 组点亮确认，本地候选版'},imageSha256,
 canvas:{...layout.canvas,origin:'top-left',units:'source-pixel',bounds:'[left,top,right,bottom)'},usage:'讲解编号沿画面从上到下。点亮按独立分组计星，天坛、国贸与运河采用艺术合景。',zones,sources,elements};
const srcLabels={
'city-composition':'第九稿全景底稿','park-and-city':'天坛公园与国贸天际线','train-and-road':'轨道交通、桥面和游船','people-at-gate':'门前翻看照片的两位朋友','hutong-breakfast':'胡同门楼、银杏和早点铺','hutong-rickshaw':'师傅讲解与乘客拍照','canal-promenade':'河岸步道构图与人群底稿',
'promenade-fashion':'河岸游客秋装定稿','without-girls':'前景两位朋友身后的石板路','carbase':'红篷人力车后的河岸和路面','clean-bridge':'轨道、桥面及水面底景','clean-city':'远景天空与园林底景','clean-door':'灰墙、瓦檐与铺面底景','clean-lane':'胡同路面与街角底景','no-near':'拍照三人组身后的路面','without-walkers':'行人身后的岸边步道'};
const oldGroups={
'city-composition':ids,'park-and-city':ids.filter(id=>['china-zun','east-glass','west-office','east-tower','autumn-clouds','temple-of-heaven','cctv','ginkgo-sky'].includes(id)),
'train-and-road':['subway','west-taxi','east-taxi','city-bus','white-car','canal-ferry'],'people-at-gate':['photo-friends'],'hutong-breakfast':['shop-open','drum-stone','shaobing','door-leaves','painted-gate','eaves-ginkgo','flowerpots','brick-carving'],'hutong-rickshaw':['hutong-rickshaw'],'canal-promenade':['red-scarf','canvas-tote','river-date','canal-photo','promenade','flowerpots']};
const renamed={carbase:'rickshaw-underpaint','no-near':'photo-trio-underpaint','without-walkers':'promenade-underpaint','without-girls':'friends-underpaint'};
const originals=[];fs.mkdirSync(c+'/originals',{recursive:true});
for(const n of [9,10]){
 const folder=art+'/v'+n+'/originals';
 for(const row of read(folder+'/index.json')){
  const key=path.parse(row.file).name,id=renamed[key]||key,source=folder+'/'+row.file,file=id+'.png';
  const bytes=fs.readFileSync(source);assert.equal(sha(bytes),row.sha256);
  const original={id,label:srcLabels[key],file,source,size:[bytes.readUInt32BE(16),bytes.readUInt32BE(20)],sha256:row.sha256,elementIds:row.elementIds||oldGroups[key]};
  assert(original.label&&original.elementIds.length>0);
  const dest=c+'/originals/'+file;if(!fs.existsSync(dest))fs.copyFileSync(source,dest,fs.constants.COPYFILE_EXCL);assert.equal(sha(fs.readFileSync(dest)),row.sha256);originals.push(original);
 }
}
const pointIds=owner=>elements.filter(e=>e.owner===owner).map(e=>e.id);
const under={city:'延续原位置的天空、远楼与林冠。',bridge:'接续桥面、护栏、轨道或水纹，保持桥孔的透视。',door:'补齐砖墙、灰瓦与门楼木构。',lane:'接好门边和路沿的石板、花盆与墙根。',near:'保留花盆边缘，接上拍照人群身后的步道。',walk:'补足行人背后的石栏、树干与铺地。',cab:'沿车篷、车轮和投影还原石板路及河岸。',girls:'沿头发和衣袖外缘还原灰墙、路面、树影与路沿。'};
const paint=read(v+'/production/groups.json');
const groups=layout.unlocks.map(({id,label,order,paintOrder,marker})=>({id,label,order,paintOrder,marker,pointIds:pointIds(id),include:elements.filter(e=>e.owner===id).map(e=>e.name).join('、')+'。',restore:under[paint.find(p=>p.id===id).plate],originals:originals.filter(r=>r.elementIds.includes(id)).map(o=>o.file)}));
const plan={cityId:'beijing',revision,imageSha256,units:'母图左上原点，像素',source:'../elements.json',base:{id:'base',pointIds:pointIds('base'),retain:'远处的楼群、园林红墙、桥梁水道、石栏、胡同灰墙与青石路保持连续。'},groups};
const owners={revision,source:'../elements.json',points:elements.map(({number,id,name,owner})=>({number,id,name,owner}))};
const stories={cityId:'beijing',kind:'情境创作',synopsis:'北京的秋天，三位朋友停在河边等游船入镜。人力车从身边过，师傅朝前一指，车上的游客也举起了手机。胡同口，刚出炉的烧饼还冒着热气。',stories:[
 {id:'leave-the-sound-on',elementIds:['guide','visitor','coffee','train-head'],title:'这回录一段',text:'师傅说到桥那边，列车恰好开过，盖住了半句。小伙子把手机换到录像，笑着说：“您再讲一遍吧，我想把您的声音也带回去。”'},
 {id:'one-more-second',elementIds:['photo-trio','raised-phone','canal-boat','flying-leaf'],title:'再等一秒',text:'“船要来了。”三个人挤在一块儿等着。按下快门那一刻，一片银杏叶刚好挡住船头。她们翻了半天，最后还是把这张选作了群头像。'},
 {id:'breakfast-bet',elementIds:['sesame-roll','laughing-friend','hand-over-mouth','phone-screen'],title:'说好只买一个',text:'出门前两人约好只分一个烧饼。翻相册时才看清，玻璃窗里的倒影，分明是两个人都伸出了两根手指。'}
]};
for(const story of stories.stories){story.kind='情境创作';story.groupIds=[...new Set(story.elementIds.map(id=>elements.find(p=>p.id===id).owner))]}
write(c+'/originals/index.json',originals);write(c+'/stories.json',stories);
write(v+'/elements.json',data);write(v+'/production/element-owners.json',owners);write(v+'/production/group-plan.json',plan);
const template=fs.readFileSync('docs/art-sources/utopia-shanghai-20261209/v6/index.html','utf8');
const html=template.replace(/<script id="catalog" type="application\/json">.*?<\/script>/,'<script id="catalog" type="application/json">'+JSON.stringify(data)+'</script>')
 .replace(/^const groupPlan=.*$/m,'const groupPlan='+JSON.stringify(Object.fromEntries(groups.map(g=>[g.id,g])))+';')
 .replaceAll('上海 · 下班，去江边吹风','北京 · 胡同望国贸').replace('上海滨江全景，步道、陆家嘴和倚栏看江的人们','银杏胡同、天坛、国贸、运河和沿岸游客').replaceAll('B-north-bund-after-work.png',data.image).replaceAll('shanghai-elements','beijing-elements').replaceAll('selfie-clothes','photo-trio')
 .replace('1024/1536','1882/3344').replaceAll('height:1536px','height:1819px').replace('拟议反馈','看图方式').replace('拆件归属','点亮归属').replace("+'。'+g.include+' 补画时，'+g.restore","+' · '+(costs[g.id]?costs[g.id]+' 豆':'看视频')").replace('function renderDetail(){','const costs='+JSON.stringify(Object.fromEntries(paint.map(g=>[g.id,g.beans])))+';\n function renderDetail(){')
 .replace('Math.max(W,view.clientWidth)','Math.max(W/2,view.clientWidth)').replace("map.classList.toggle('zoomed',zoomed)","map.classList.toggle('zoomed',zoomed);map.style.setProperty('--pinSize',Math.min(24,Math.max(13,width/24))+'px')")
 .replace('</style>','.map .pin{min-width:var(--pinSize);height:var(--pinSize);font-size:clamp(8px,calc(var(--pinSize)*.51),12px)} .sheetpic .pin{height:22px;min-width:22px} .map .pin:focus-visible{z-index:5} #box{pointer-events:none} @media(max-width:760px){header{align-items:flex-start;flex-direction:column;gap:4px}header h1{font-size:21px;white-space:nowrap}header span{white-space:nowrap}.toolbar .plain{padding-inline:6px}.detailhead canvas{height:67.5px}.map:not(.zoomed) .pin{box-shadow:none}.viewer{height:clamp(310px,55dvh,610px)}} </style>');
assert(!/shanghai|上海|下班，去江边/.test(html));
fs.writeFileSync(v+'/index.html',html);
console.log(elements.length+' points '+groups.length+' groups '+originals.length+' originals');
