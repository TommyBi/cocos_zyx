from pathlib import Path
from zipfile import ZipFile
import json,hashlib
p=Path('city/wuhan/packages/20261210-r05')
a=json.loads((p/'archive.json').read_text())
z=p/a['archive']
sha=lambda b:hashlib.sha256(b).hexdigest()
assert sha(z.read_bytes())==a['files'][z.name]['sha256']
with ZipFile(z) as src:
    inventory=json.loads((p/'inventory.json').read_text())['files']
    read=lambda f:src.read('wuhan/'+f)
    for f,meta in inventory.items():
        raw=read(f)
        assert sha(raw)==meta['sha256'] and len(raw)==meta['bytes'],f
    game=json.loads(read('config/game.json'))['game']
    assert len(game['offers'])==30 and sum(o['unlockMethod']=='video' for o in game['offers'])==9 and sum(o['beanCost'] for o in game['offers'])==130
    design='design/round-05/production/'
    assert len(json.loads(read(design+'runtime/layers/manifest.json'))['unlocks'])==30
    assert b'../runtime/manifest.js' in read(design+'progression/index.html')
    for f in inventory:
        if f.startswith('layers/'):assert read(f)==read(design+'runtime/'+f)
    report=dict(revision=a['revision'],archiveSha256=sha(z.read_bytes()),assetsVerified=len(inventory),points=a['points'],groups=a['elements'],originals=a['originals'],videoCount=9,beans=130,entryCost=game['entryCost'],samePreviewLayers=True)
    Path(__file__).with_name('archive-verified.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(report)
