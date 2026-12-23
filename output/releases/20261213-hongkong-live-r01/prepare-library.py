from pathlib import Path
import json
root=Path.cwd()
city=root/'city/hongkong'
design=root/'docs/art-sources/utopia-hongkong-20261211/round-06'
runtime=design/'production/runtime'
def write(p,obj): p.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
inventory=city/'originals/index.json'
rows=json.loads(inventory.read_text())
for row in rows:
    if 'pointIds' not in row: row['pointIds']=row['elementIds']
    row['elementIds']=row['groupIds']
write(inventory,rows)
files=[]
def add(p,name): files.append({'source':str(p.relative_to(root)),'path':name})
add(design/'production/element-owners.json','config/element-owners.json')
for n in ('group-plan.json','pricing-draft.json'):add(design/'production'/n,'authoring/production/'+n)
for n in ('build.cjs','regions.json','pixel-check.json'):add(runtime/n,'authoring/production/runtime/'+n)
for p in sorted((runtime/'plates').glob('*.png')):add(p,'authoring/production/runtime/plates/'+p.name)
for n in ('elements.json','prompts.md','refinement.json','README.md'):add(design/n,'authoring/'+n)
add(design/'A-star-ferry-breeze-refined.png','authoring/A-star-ferry-breeze-refined.png')
add(design/'annotated-map.png','notes/annotated-map.png')
for n in ('cocos/results.json','desktop-ending.png','complete-320.png','opening-320.png','share-390.jpg','motion-320.json'):add(root/'output/hongkong-trial'/n,'notes/validation/'+n)
add(root/'server/src/footprints-content/hongkong.json','config/published-source.json')
write(city/'sources.json',{'id':'hongkong','name':'香港','revision':'20261213-r01','stage':'production','master':str((design/'A-star-ferry-breeze-refined.png').relative_to(root)),'layers':str((runtime/'layers').relative_to(root)),'annotations':str((design/'elements.json').relative_to(root)),'files':files})
