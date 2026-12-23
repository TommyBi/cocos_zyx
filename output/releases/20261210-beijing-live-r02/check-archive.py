from pathlib import Path
from zipfile import ZipFile
import json,hashlib
d=Path(__file__).parent
p=Path('city/beijing/packages/20261210-r02')
a=json.loads((p/'archive.json').read_text())
z=p/a['archive']
sha=lambda b:hashlib.sha256(b).hexdigest()
assert sha(z.read_bytes())==a['files'][z.name]['sha256']
city=next(c for c in json.loads((d/'cities.json').read_text())['cities'] if c['id']=='beijing')
with ZipFile(z) as src:
    inventory=json.loads((p/'inventory.json').read_text())['files']
    read=lambda f:src.read('beijing/'+f)
    for f,meta in inventory.items():
        raw=read(f)
        assert sha(raw)==meta['sha256'] and len(raw)==meta['bytes'],f
        if f.startswith(('layers/','master/','production/','config/')) or f in ('index.html','phone.png'):src.extract('beijing/'+f,d/'unpacked')
    game=json.loads(read('config/game.json'))['game']
    assert [o['id'] for o in game['offers']]==city['order']
    assert sum(o['unlockMethod']=='video' for o in game['offers'])==10 and sum(o['beanCost'] for o in game['offers'])==90
    assert game['entryCost']==50 and game['completionQuote']==city['completionQuote'] and game['caption']==city['caption']
    assert a['stage']=='production' and a['points']==51 and a['originals']==20 and a['elements']==30
    assert json.loads(read('runtime/manifest.json'))==city['art']
    for f,m in city['art']['files'].items():assert sha(read('runtime/'+f))==m['sha256']
    assert sha(read('master/scene.png'))==json.loads(read('config/annotations.json'))['imageSha256']
    report=dict(revision=a['revision'],archiveSha256=sha(z.read_bytes()),assetsVerified=len(inventory),points=a['points'],groups=a['elements'],originals=a['originals'],videoCount=10,beans=90,entryCost=game['entryCost'],sameRuntime=True)
    (d/'archive-verified.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(report)
