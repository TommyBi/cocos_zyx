"""Restore the original visible pigments over the registered Kunming underpaint."""
from pathlib import Path
from runpy import run_path
import hashlib
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
LAYERS = ROOT / 'layers'
REVIEW = ROOT / 'review'
SHARED = ROOT.parents[2] / 'utopia-chengdu-20261201-new/production/assemble.py'
compositing = run_path(str(SHARED))
peel, over = compositing['peel'], compositing['over']


def read(file):
    return json.loads(file.read_text())


def write(file, data):
    file.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def matte(item, size):
    """One contour per connected component, with a soft exterior for cast shadows."""
    mask = Image.new('L', size)
    draw = ImageDraw.Draw(mask)
    for path in item['polygons']:
        draw.polygon([tuple(pt) for pt in path], 255)
    for path in item.get('holes', []):
        draw.polygon([tuple(pt) for pt in path], 0)
    radius = item['feather']
    return mask.filter(ImageFilter.MaxFilter(2 * radius + 1)).filter(ImageFilter.GaussianBlur(radius * .65))


def main():
    LAYERS.mkdir(exist_ok=True)
    REVIEW.mkdir(exist_ok=True)
    annotations = read(ROOT.parent / 'elements.json')
    content = {e['number']: e for e in annotations['elements']}
    plan = read(ROOT / 'cuts.json')
    items = plan['items']
    route = plan['previewOrder']
    source = ROOT.parent / annotations['image']
    approved = Image.open(source).convert('RGB')
    assert hashlib.sha256(source.read_bytes()).hexdigest() == annotations['imageSha256']
    width, height = approved.size
    assert set(route) == {i['id'] for i in items} and len(set(route)) == len(items)
    assert sorted(plan['fixed'] + [n for i in items for n in i['points']]) == sorted(content)
    scene = np.asarray(approved).copy()
    origins = read(ROOT / 'underpaint/origins.json')
    plates = {k: Image.open(ROOT / 'underpaint' / coord['file']).convert('RGB') for k, coord in origins.items()}
    offers = {}
    owners = {n: 'base' for n in plan['fixed']}
    for paint_order, item in reversed(list(enumerate(items))):
        key, role = item['id'], item['plate']
        coverage = matte(item, approved.size)
        left, top, right, bottom = coverage.getbbox()
        left, top = max(0, left-2), max(0, top-2)
        right, bottom = min(width, right+2), min(height, bottom+2)
        local = (left, top, right, bottom)
        visible = scene[top:bottom, left:right].copy()
        coords = origins[role]
        clean = Image.fromarray(visible)
        clean.paste(plates[role], (coords['x']-left, coords['y']-top))
        mask = np.asarray(coverage.crop(local))
        difference = np.abs(np.asarray(clean).astype('int16') - visible.astype('int16')).max(axis=2)
        # Trace the painted subject within its contour. Holes and the registered
        # background on either side retain low alpha; solid pigments retain opacity.
        smooth = np.asarray(Image.fromarray(difference.astype('uint8')).filter(ImageFilter.MedianFilter(5))).astype('float32')
        pigment = np.clip((smooth - 12) * 8, 0, 255).astype('uint8')
        if role == 'sky':
            pigment = (difference > 0).astype('uint8') * 255
        tile, bare = peel(visible, np.asarray(clean), mask, pigment)
        scene[top:bottom, left:right] = bare
        sprite = Image.fromarray(tile)
        bbox = sprite.getchannel('A').getbbox()
        assert bbox, key
        x0,y0,x1,y1 = bbox
        crop = (max(0,x0-2), max(0,y0-2), min(sprite.width,x1+2), min(sprite.height,y1+2))
        sprite = sprite.crop(crop)
        sprite.save(LAYERS / (key+'.png'))
        pts = [content[n] for n in item['points']]
        owners.update({e['number']: key for e in pts})
        mx, my = pts[0]['anchor']
        offers[key] = dict(id=key, label=item['label'], marker=dict(x=mx,y=my),paintOrder=paint_order,
            layer=dict(file=key+'.png',x=left+crop[0],y=top+crop[1],width=sprite.width,height=sprite.height))
    split = height//2
    bases = []
    empty = Image.fromarray(scene)
    for idx,(top,bottom) in enumerate(((0,split),(split,height)),1):
        filename = f'base-{idx}.png'
        empty.crop((0,top,width,bottom)).save(LAYERS/filename)
        bases.append(dict(file=filename,x=0,y=top,width=width,height=bottom-top))
    window = dict(x=78,y=12,width=860,height=550,pixelWidth=440,pixelHeight=282)
    write(LAYERS/'manifest.json',dict(title=annotations['title'],canvas=dict(width=width,height=height),windowCrop=window,
        bases=bases,unlocks=[offers[k] for k in route]))
    write(ROOT/'element-owners.json',dict(revision=annotations['revision'],source='../elements.json',
        points=[dict(number=n,id=e['id'],name=e['name'],owner=owners[n]) for n,e in content.items()]))
    partial = scene.copy()
    shortlist = route[:12]
    for item in items:
        key = item['id']
        layer = offers[key]['layer']
        x,y,w,h = (layer[n] for n in ('x','y','width','height'))
        sprite = np.asarray(Image.open(LAYERS/layer['file']))
        for frame in ([scene,partial] if key in shortlist else [scene]):
            frame[y:y+h,x:x+w] = over(sprite,frame[y:y+h,x:x+w])
    viewer = dict(read(LAYERS/'manifest.json'), points=read(ROOT/'element-owners.json')['points'],
                  depths={i['id']: i['depth'] for i in items}, partialIds=shortlist)
    (ROOT/'viewer-data.js').write_text('window.kunmingLayers = ' + json.dumps(viewer,ensure_ascii=False) + ';\n')
    delta = np.any(scene!=np.asarray(approved),axis=2)
    assert not delta.any()
    write(REVIEW/'pixel-check.json', dict(pixels=width*height,differentPixels=int(delta.sum()),masterSha256=annotations['imageSha256'],
          pieces=len(items),fixedPoints=len(plan['fixed']),linkedPoints=len(content),partialIds=shortlist))
    sheet = Image.new('RGB',(3*314,558))
    for idx,frame in enumerate((empty,Image.fromarray(partial),approved)):
        sheet.paste(frame.resize((314,558),Image.Resampling.LANCZOS),(idx*314,0))
    sheet.save(REVIEW/'progression.jpg',quality=94,subsampling=0)
    print(f'{len(items)} pieces; {len(content)} annotations; {width*height} matching pixels')


if __name__ == '__main__':
    main()
