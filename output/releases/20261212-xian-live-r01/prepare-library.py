import hashlib,json,os,shutil
from pathlib import Path
from PIL import Image
root=Path.cwd(); c=root/'city/xian'; o=c/'originals'; p=Path(os.environ['P']); seven=p.parent; six=seven.parent/'round-06'; one=seven.parent/'round-01'
rows=json.loads((p/'subjects.json').read_text()); ids=[r[0] for r in rows]
def write(path,obj): path.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
def rel(path): return str(path.relative_to(root))
mapped=[]
def attach(source,path): mapped.append({'source':rel(source),'path':path})
originals=[]
def add(src,name,label,keys):
 dest=o/(name+'.png')
 if not dest.exists(): shutil.copyfile(src,dest)
 assert dest.read_bytes()==src.read_bytes()
 originals.append({'id':name,'label':label,'file':dest.name,'sourceName':src.name,'source':rel(src),'size':list(Image.open(dest).size),'sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'elementIds':keys})
add(six/'sources/B-noodle-lane.png','noodle-lane','面馆长街 B 稿',ids)
add(six/'sources/sign-master.png','biang-sign','面馆招牌字形参考',['biang-sign'])
add(seven/'sources/B-noodle-lane-retouch.png','noodle-maker-lane','师傅、母女与鼓楼精修原稿',['noodle-maker','rabbit-walk','drum-tower','belt-noodles'])
for name,label,keys in [('empty-street','去人空街',ids),('behind-bag','书包背后的衣裤与街面',['satchel','drum-noodle-counter']),('behind-counter','柜台和窗下补画',['drum-noodle-counter','noodle-maker','soup-stove']),('open-lane','中景街面补画',['bench-friends','evening-walk','tang-portrait']),('photographer','街角摄影与花摊补画',['tang-portrait','flower-stall']),('seated-customer','书包背后的等面人和座椅',['satchel','drum-noodle-counter'])]:
 add(p/'plates'/(name+'.png'),name,label,keys)
write(o/'index.json',originals)
write(c/'descriptions.json',{r[0]:r[6] for r in rows})
write(c/'stories.json',{'cityId':'xian','kind':'创作提案','synopsis':'夏夜的鼓楼亮了灯。面馆窗口，师傅把面抻开，年轻人握着冰峰等面，母女牵着手从街口走过。','stories':[{'id':'waiting-at-the-counter','title':'等面的小会儿','text':'师傅把面带抻到两臂之间。男孩正要喝汽水，看见面条一荡，又把瓶子放低了一点。','elementIds':['noodle-maker','drum-noodle-counter','belt-noodles']},{'id':'a-seat-for-the-bag','title':'给书包留个座','text':'书包占了圆凳，猫在桌下睡觉。男孩把垂下来的肩带往回收了收，省得小姑娘提着兔灯经过时绊脚。','elementIds':['satchel','sleepy-cat','rabbit-walk']}]})
attach(seven/'B7-noodle-lane.png','authoring/B7-noodle-lane.png')
for f in sorted(p.iterdir()):
 if f.is_file() and f.name!='pricing-draft.json': attach(f,'authoring/production/'+f.name)
for f in sorted((p/'plates').iterdir()): attach(f,'authoring/production/plates/'+f.name)
for folder in (one,six):
 for f in sorted(folder.glob('[A-E]-*.png')): attach(f,'design/'+folder.name+'/'+f.name)
 for n in ['prompts.md','source-index.json']: attach(folder/n,'design/'+folder.name+'/'+n)
for f in (seven/'prompt.md',seven/'source-index.json',seven/'README.md'): attach(f,'design/round-07/'+f.name)
attach(six/'sources/B-lettering.svg','design/lettering/noodle-sign-and-bottle.svg')
for n in ('satchel-comparison.png','bag-detail-customer.png','step-0.png','step-13.png','step-26.png'):attach(p/'proofs'/n,'design/proofs/'+n)
for n in ('in-game.json','station-320.png','ending-320.png','satchel-320.png','cocos/results.json'):
 attach(root/'output/xian-trial/satchel-fix'/n,'notes/validation/'+n)
attach(root/'server/src/footprints-content/xian.json','config/published-source.json')
write(c/'sources.json',{'id':'xian','name':'西安','revision':'20261212-r01','stage':'production','master':rel(seven/'B7-noodle-lane.png'),'layers':rel(p/'layers'),'files':mapped})
