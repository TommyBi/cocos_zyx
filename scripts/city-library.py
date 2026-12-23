"""Pack registered Footprints cities into portable, versioned art libraries."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import tempfile
import zipfile

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
CITY = ROOT / 'city'
PREFIX = 'cocos-zyx/city'
BUCKET = 'tcjstory-cocos-zyx'


def require(test, message):
    if not test:
        raise ValueError(message)


def dump(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode()


def read(path):
    return json.loads(path.read_bytes())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def identifier(value):
    require(re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', value), f'Invalid ID: {value}')
    return value


def safe_file(root, name):
    p = PurePosixPath(name)
    require(not p.is_absolute() and '..' not in p.parts and '\\' not in name, f'Invalid relative path: {name}')
    f = root / p
    require(f.is_file() and f.resolve().is_relative_to(root.resolve()), f'Unknown source: {name}')
    return f


def content(file):
    return file if isinstance(file, bytes) else file.read_bytes()


def game_config(city_id, stage='production'):
    script = """
// A review archive can carry playable trial content before the route opens.
const includeTrial = process.argv[2] === 'review-candidate';
const city = require('./server/src/footprints-cities').prepareCities(undefined, {includeTrial}).published.get(process.argv[1]);
if (city) {
  const {id, name, region, caption, completionQuote, shareFocus, entryCost, unlocks} = city;
  const prices = require('./server/src/footprints-pricing.json');
  const base = require('./server/src/footprints-content/' + id + '.json').pricing;
  console.log(JSON.stringify({id,name,region,caption,completionQuote,shareFocus,entryCost,
    tier:base.tier || null, tierBudget:prices.tiers[base.tier] || null,basePricing:base,
    offers:unlocks.map(({id,label,unlockMethod,beanCost})=>({id,label,unlockMethod,beanCost}))}));
} else { console.log('null'); }
"""
    return json.loads(subprocess.check_output(['node', '-e', script, city_id, stage], cwd=ROOT))


def verify_composition(files, manifest):
    canvas = manifest['canvas']
    size = canvas['width'], canvas['height']
    def image(path):
        return Image.open(io.BytesIO(content(files[path])))
    result = Image.new('RGBA', size)
    ordered = sorted(enumerate(manifest['unlocks']), key=lambda pair: pair[1].get('paintOrder',pair[0]))
    for layer in [*manifest['bases'], *(item['layer'] for _,item in ordered)]:
        img = image('layers/'+layer['file']).convert('RGBA')
        xy = layer['x'],layer['y']
        require(img.size==(layer['width'],layer['height']) and min(xy)>=0
                and xy[0]+img.width<=size[0] and xy[1]+img.height<=size[1], layer['file'])
        result.alpha_composite(img,xy)
    master = image('master/scene.png').convert('RGB')
    require(master.size==size and result.getchannel('A').getextrema()==(255,255)
            and not ImageChops.difference(result.convert('RGB'),master).getbbox(), 'Master reconstruction failed')


def package(city_dir):
    spec = read(city_dir/'sources.json')
    cid, revision = identifier(spec['id']),identifier(spec['revision'])
    require(cid == city_dir.name, 'City directory must match its ID')
    files = {}
    def add(name, payload):
        require(re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9./_-]*',name) and '..' not in name and name not in files, name)
        files[name] = payload
    add('master/scene.png',safe_file(ROOT,spec['master']))
    layers = safe_file(ROOT,spec['layers']+'/manifest.json').parent
    layout = read(layers/'manifest.json')
    add('layers/manifest.json',layers/'manifest.json')
    tiles = [*layout['bases'],*(e['layer'] for e in layout['unlocks'])]
    for name in sorted({t['file'] for t in tiles} | ({layout['poster']} if layout.get('poster') else set())):
        add('layers/'+name,safe_file(layers,name))
    for row in spec['files']:
        add(row['path'],safe_file(ROOT,row['source']))
    originals = read(city_dir/'originals/index.json')
    listed = {i['file'] for i in originals}
    require(len(listed)==len(originals) and listed=={p.name for p in (city_dir/'originals').iterdir() if p.is_file() and not p.name.startswith('.') and p.name!='index.json'}, 'Originals inventory mismatch')
    for row in originals:
        p = safe_file(city_dir/'originals',row['file'])
        require(sha(p.read_bytes())==row['sha256'] and list(Image.open(p).size)==row['size'],p.name)
        add('originals/'+row['file'],p)
    add('originals/index.json',city_dir/'originals/index.json')
    game = game_config(cid, spec['stage'])
    require(spec['stage'] in {'design-approved', 'review-candidate', 'production'}
            and bool(game) == (spec['stage'] != 'design-approved'), 'Archive status differs from game catalog')
    offers = layout['unlocks']
    ids = {e['id'] for e in offers}
    require(len(ids)==len(offers), 'Duplicate unlock IDs')
    for row in originals:
        require(row['label'] and set(row['elementIds']) <= ids, 'Unknown original art association: '+row['file'])
    order = [e['id'] for e in (game['offers'] if game else offers)]
    require(len(order)==len(ids) and set(order)==ids, 'Catalog and layer IDs differ')
    if game:
        runtime = ROOT/'server/src/footprints-art/v4'/cid
        live = read(runtime/'manifest.json')
        add('runtime/manifest.json',runtime/'manifest.json')
        refs = {live['blur'],live['window']['file'],*(b['file'] for b in live['bases'])}
        for e in live['elements']:
            refs.add(e['layer']['file'])
            if 'glimpse' in e: refs.add(e['glimpse']['file'])
        require(refs==set(live['files']), 'Runtime manifest mismatch')
        for name in sorted(refs):
            p = safe_file(runtime,name)
            require(sha(p.read_bytes())==live['files'][name]['sha256'] and p.stat().st_size==live['files'][name]['bytes'],name)
            add('runtime/'+name,p)
    stories = read(city_dir/'stories.json')
    require(stories['cityId']==cid, 'Stories city mismatch')
    descriptions = read(city_dir/'descriptions.json') if not spec.get('annotations') else {}
    if spec.get('annotations'):
        annotation = read(safe_file(ROOT,spec['annotations']))
        require(annotation['imageSha256']==sha(content(files['master/scene.png'])), 'Annotation master mismatch')
        annotation['image']='../master/scene.png'
        add('config/annotations.json',dump(annotation))
        owners = read(files['config/element-owners.json'])
        owners['source']='annotations.json'
        files['config/element-owners.json']=dump(owners)
        owner_by_id={p['id']:p['owner'] for p in owners['points']}
        points={e['id']:e for e in annotation['elements']}
        require(set(points)==set(owner_by_id) and set(owner_by_id.values())==ids|{'base'},'Incomplete annotation ownership')
        point_ids=set(points)
    else:
        require(set(descriptions)==ids,'Every element needs a description')
        point_ids=ids
    story_ids=set()
    for s in stories['stories']:
        identifier(s['id'])
        require(s['id'] not in story_ids and s['text'] and set(s['elementIds'])<=point_ids and s['elementIds'],s['id'])
        story_ids.add(s['id'])
    elements=[]
    for i,e in enumerate(offers):
        k=e['id']
        point_keys=[s for s,owner in owner_by_id.items() if owner==k] if spec.get('annotations') else [k]
        elements.append(dict(id=k,name=e['label'],art='layers/'+e['layer']['file'],marker=e['marker'],
            placement={key:e['layer'][key] for key in ('x','y','width','height')},paintOrder=e.get('paintOrder',i),
            description=descriptions.get(k) or ' '.join(points[s]['feedback']['copy'] for s in point_keys),
            pointIds=point_keys,originalFiles=['originals/'+r['file'] for r in originals if k in r['elementIds']],
            storyIds=[s['id'] for s in stories['stories'] if set(s['elementIds']).intersection(point_keys)]))
    add('config/elements.json',dump(dict(cityId=cid,elements=elements)))
    add('config/stories.json',dump(stories))
    add('config/game.json',dump(dict(stage=spec['stage'],game=game,order=order,
        orderKind='game' if game else 'design-preview')))
    add('config/city.json',dump(dict(schemaVersion=1,cityId=cid,name=spec['name'],title=layout['title'],revision=revision,
        stage=spec['stage'],canvas=layout['canvas'],coordinateSystem='source pixels from top left',
        master='master/scene.png',layout='layers/manifest.json',originals='originals/index.json',
        runtime='runtime/manifest.json' if game else None,elementCount=len(ids),pointCount=len(point_ids),
        synopsis=stories['synopsis'],config=sorted(name for name in files if name.startswith('config/')))))
    verify_composition(files, layout)
    inventory={}
    for name,value in sorted(files.items()):
        raw=content(value)
        inventory[name]={'bytes':len(raw),'sha256':sha(raw)}
    add('inventory.json',dump(dict(algorithm='SHA-256',files=inventory)))
    out = city_dir/'packages'/revision
    out.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as scratch:
        tmp=Path(scratch)
        archive=f'{cid}-{revision}.zip'
        with zipfile.ZipFile(tmp/archive,'w') as z:
            for name,value in sorted(files.items()):
                info=zipfile.ZipInfo(cid+'/'+name, (2000,1,1,0,0,0))
                info.create_system=3
                info.external_attr=0o100644<<16
                info.compress_type=zipfile.ZIP_DEFLATED
                z.writestr(info,content(value),compresslevel=6)
        with zipfile.ZipFile(tmp/archive) as z:
            require(z.testzip() is None,'ZIP CRC error')
            for name,row in inventory.items():
                require(sha(z.read(cid+'/'+name))==row['sha256'],name)
        # The loose config files alongside the ZIP are immediately usable by development tools.
        for name,value in files.items():
            if name.startswith('config/') or name=='inventory.json':
                p=tmp/name
                p.parent.mkdir(exist_ok=True)
                p.write_bytes(content(value))
        records={}
        for p in sorted(tmp.rglob('*')):
            if p.is_file():
                records[p.relative_to(tmp).as_posix()]={'bytes':p.stat().st_size,'sha256':sha(p.read_bytes())}
        desc=dict(cityId=cid,name=spec['name'],title=layout['title'],stage=spec['stage'],revision=revision,
                  archive=archive,assets=len(inventory),elements=len(ids),points=len(point_ids),
                  originals=len(originals),stories=len(stories['stories']),files=records)
        (tmp/'archive.json').write_bytes(dump(desc))
        if out.exists():
            require((out/'archive.json').read_bytes()==dump(desc),'Revision already exists with different content; select a new revision')
            for name,row in records.items():
                require(sha((out/name).read_bytes())==row['sha256'],f'Damaged local snapshot {out/name}')
        else:
            tmp.rename(out)
    return dict(cityId=cid,name=spec['name'],title=layout['title'],stage=spec['stage'],revision=revision,
                elements=len(ids),points=len(point_ids),originals=len(originals),stories=len(stories['stories']),
                local=f'{cid}/packages/{revision}/{archive}',objectKey=f'{PREFIX}/{cid}/{revision}/{archive}',
                archiveSha256=records[archive]['sha256'],bytes=records[archive]['bytes'],
                manifestKey=f'{PREFIX}/{cid}/{revision}/archive.json',manifestSha256=sha(dump(desc)))


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('action',choices=['pack','publish'])
    cli.add_argument('--city', type=identifier, help='Archive only this city and retain the other catalog entries')
    args=cli.parse_args()
    inputs=sorted(CITY.glob('*/sources.json'))
    if args.city:
        require(any(p.parent.name==args.city for p in inputs),'Unknown city '+args.city)
    baseline={}
    selected=[p for p in inputs if not args.city or p.parent.name==args.city]
    if args.city and args.action=='pack' and (CITY/'index.json').exists():
        baseline={r['cityId']:r for r in read(CITY/'index.json')['cities']}
    if args.city and args.action=='publish':
        if (CITY/'oss-receipt.json').exists():
            receipt=read(CITY/'oss-receipt.json')
            previous=safe_file(CITY/'catalogs',PurePosixPath(receipt['catalogKey']).name)
            require(sha(previous.read_bytes())==receipt['catalogSha256'],'Previous verified catalog has changed')
            baseline={r['cityId']:r for r in read(previous)['cities']}
        else:
            selected=inputs  # Bootstrap a complete remote catalog on the first publication.
    changed=[package(p.parent) for p in selected]
    require(changed,'No registered cities')
    baseline.update({r['cityId']:r for r in changed})
    rows=sorted(baseline.values(),key=lambda r:r['cityId'])
    catalog=dump(dict(schemaVersion=1,bucket=BUCKET,prefix=PREFIX,cities=rows))
    # Readers can use an immutable catalog snapshot even if two city versions are archived concurrently.
    catalog_key=f'{PREFIX}/catalogs/{max(r["revision"] for r in rows)}-{sha(catalog)[:16]}.json'
    with tempfile.NamedTemporaryFile(dir=CITY,delete=False) as stub:
        stub.write(catalog)
    os.replace(stub.name,CITY/'index.json')
    for r in changed:print(r['cityId'],r['elements'],'elements,',r['bytes'],'ZIP bytes',flush=True)
    if args.action=='publish':
        from city_oss import publish
        publish(CITY,ROOT,BUCKET,PREFIX,changed,catalog,catalog_key)


if __name__=='__main__':
    main()
