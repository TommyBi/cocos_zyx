"""Assemble the Guangzhou design preview from the approved painting and underpaint."""
import argparse
import hashlib
import json
import runpy
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
V2 = ROOT.parents[1]
SHARED = runpy.run_path(str(V2.parents[1] / 'utopia-chengdu-20261201-new/production/assemble.py'))
peel, over = SHARED['peel'], SHARED['over']


def save_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def make_mask(size, outlines, margin):
    mask = Image.new('L', size)
    pen = ImageDraw.Draw(mask)
    for outline in outlines:
        pen.polygon([tuple(map(int, xy.split(','))) for xy in outline.split()], fill=255)
    if margin:
        mask = mask.filter(ImageFilter.MaxFilter(1+2*margin))
    return mask.filter(ImageFilter.GaussianBlur(1 if margin < 3 else 2))


def assemble(frames):
    plan = json.loads((ROOT.parent/'group-plan.json').read_text())
    master_path = V2/'E-opera-tea-canton-tower-night.png'
    assert hashlib.sha256(master_path.read_bytes()).hexdigest() == plan['imageSha256']
    master = Image.open(master_path).convert('RGB')
    w,h = master.size
    empty = Image.open(ROOT/'plates/empty-stage.png').convert('RGB')
    assert empty.size == master.size
    bare_quay = empty.copy()
    bare_quay.paste(Image.open(ROOT/'plates/bare-quay.png'), (125,695))
    quay_origin = (202,755)
    without_bike = empty.copy()
    without_bike.paste(Image.open(ROOT/'plates/quay-without-bike.png'), quay_origin)
    bike = Image.new('L', master.size)
    bike.paste(Image.open(ROOT/'plates/lane-bicycle-coverage.png'), quay_origin)
    # Replace the complete wheel interiors and fine cable fringes in the empty
    # scene. Use the tighter pigment matte separately for the opaque bike.
    bike_removal = bike.filter(ImageFilter.MaxFilter(9))
    wheel_fill = ImageDraw.Draw(bike_removal)
    wheel_fill.ellipse((329,923,374,984),fill=255)
    wheel_fill.polygon([(271,930),(288,937),(299,953),(296,977),(285,990),
                        (271,996),(268,995),(273,963)],fill=255)
    bike_removal = bike_removal.filter(ImageFilter.GaussianBlur(0.8))
    # Pink edge pixels beside the cargo box belong to the flowering vine.
    rgb = np.asarray(master,dtype='int16')
    petals = (rgb[:,:,0] > rgb[:,:,1]+25) & (rgb[:,:,2] > rgb[:,:,1]+5)
    fringe_box = Image.new('L',master.size)
    ImageDraw.Draw(fringe_box).rectangle((352,864,407,924),fill=255)
    petals = ImageChops.multiply(fringe_box,Image.fromarray(petals.astype('uint8')*255))
    petals = petals.filter(ImageFilter.MaxFilter(5))
    bike_removal = ImageChops.subtract(bike_removal,ImageChops.subtract(petals,bike))
    planter = Image.new('L', master.size)
    planter.paste(Image.open(ROOT/'plates/quay-planter-coverage.png'), quay_origin)
    outlines = json.loads((ROOT/'contours.json').read_text())
    layers = ROOT/'layers'
    layers.mkdir(exist_ok=True)
    scene = np.array(master)
    tiles = {}
    pieces = {}
    groups = plan['groups']
    assert set(outlines) | {'lane-bicycle'} == {g['id'] for g in groups}
    for g in sorted(groups, key=lambda g: -g['paintOrder']):
        key = g['id']
        margin = {'tea-service':0, 'pastry-plates':0, 'opera-case':0, 'tea-cups':0, 'sesame-and-pudding':0, 'stained-glass-light':0}.get(key,4)
        mask = bike_removal if key == 'lane-bicycle' else make_mask(master.size,outlines[key],margin)
        if key == 'flowers-quay':
            mask = ImageChops.subtract(ImageChops.lighter(mask,petals), planter)
        if key == 'tea-and-opera':
            # The balcony and water under the three figures share one continuous repaint.
            # Extend the transition out into open water to avoid tracing a human silhouette.
            balcony = Image.new('L', master.size)
            ImageDraw.Draw(balcony).rectangle((0,949,w,h),fill=255)
            balcony = balcony.filter(ImageFilter.GaussianBlur(14))
            # The left bank is behind the balcony. Keep its paving, planter and
            # both wheels with the quay, even where they cross foreground height.
            bank = Image.new('L',master.size)
            ImageDraw.Draw(bank).polygon([(190,830),(460,830),(460,977),(386,1008),
                                          (309,1024),(202,1025),(190,1015)], fill=255)
            balcony = ImageChops.subtract(balcony, bank.filter(ImageFilter.GaussianBlur(3)))
            mask = ImageChops.lighter(mask,balcony)
        box = mask.getbbox()
        x,y,r,b = box
        region = scene[y:b,x:r]
        plate = bare_quay if key == 'flowers-quay' else empty
        if key == 'lane-bicycle':
            plate = without_bike
        back = np.array(plate.crop(box))
        if key in {'canton-tower','lantern-boat'}:
            # Match low-frequency sky or water colours to the surrounding original.
            known = 1 - np.asarray(mask)/255
            def smooth(values):
                return np.asarray(Image.fromarray(np.uint8(np.clip(values,0,255))).filter(ImageFilter.GaussianBlur(31)),dtype=float)
            weight = smooth(known*255)/255
            residual = scene.astype(float)-np.asarray(plate)
            for channel in range(3):
                correction = (smooth((residual[:,:,channel]*.5+128)*known)/(weight+.00001)-128)*2
                correction[weight<.08] = 0
                back[:,:,channel] = np.clip(back[:,:,channel]+np.clip(correction[y:b,x:r],-35,35),0,255)
        if key == 'tea-and-opera':
            # Preserve the narrow purple reflection for the tower's own step.
            yy,xx = np.ogrid[y:b,x:r]
            tint = np.clip((region[:,:,0].astype(float)-region[:,:,1]-17)/46,0,1)
            tint *= np.exp(-((xx-700)/17)**2-((yy-973)/39)**2)
            back = (back*(1-tint[:,:,None])+region*tint[:,:,None]).astype('uint8')
        if key in {'lit-windows','round-tower-lights'}:
            # Turn window lights off while preserving the skyline and its structure.
            ceiling = np.array([45.,59.,80.])
            excess = np.maximum(region.astype(float)-ceiling,0)
            back = np.uint8(region.astype(float)-excess*.9)
        if key == 'stained-glass-light':
            # Retain the tracery and a little ambient warmth behind the glass.
            back = np.uint8(region * [0.30,0.40,0.55] + [10,13,20])
        coverage = np.asarray(mask.crop(box))
        ink = np.asarray(bike.crop(box)) if key == 'lane-bicycle' else None
        tile,region[:] = peel(region,back,coverage,ink)
        tiles[key] = tile
        name = key+'.png'
        Image.fromarray(tile).save(layers/name)
        pieces[key] = dict(id=key,label=g['label'],paintOrder=g['paintOrder'],marker=g['marker'],
                           layer=dict(file=name,x=x,y=y,width=r-x,height=b-y))
    Image.fromarray(scene).save(layers/'empty.png')
    # Runtime export uses two lossless base tiles on the master pixel grid.
    runtime_bases = []
    for i,(top,bottom) in enumerate(((0,h//2),(h//2,h)),1):
        file = f'base-{i}.png'
        Image.fromarray(scene[top:bottom]).save(layers/file)
        runtime_bases.append(dict(file=file,x=0,y=top,width=w,height=bottom-top))
    save_json(layers/'manifest.json',dict(title='等你收腔',canvas=dict(width=w,height=h),
              windowCrop=dict(x=30,y=816,width=880,height=564,pixelWidth=440,pixelHeight=282),
              bases=runtime_bases,unlocks=[dict(pieces[g['id']]) for g in groups]))
    pricing = json.loads((ROOT.parent/'pricing.json').read_text())
    for key, piece in pieces.items():
        video = key in pricing['videoElements']
        piece['unlockMethod'] = 'video' if video else 'beans'
        piece['beanCost'] = 0 if video else pricing['elementPrices'][key] + pricing['beanIncreases'].get(key,0)
    manifest = dict(title='等你收腔',caption=plan['caption'],completionQuote=plan['completionQuote'],
                    entryCost=50,canvas=dict(width=w,height=h),
                    bases=[dict(file='empty.png',x=0,y=0,width=w,height=h)],
                    unlocks=[pieces[g['id']] for g in groups])
    (ROOT/'manifest.js').write_text('window.guangzhouProgress = '+json.dumps(manifest,ensure_ascii=False)+';\n')
    if frames:
        frames.mkdir(exist_ok=True,parents=True)
    last = scene
    changes = []
    for step in range(len(groups)+1):
        canvas = scene.copy()
        for group in sorted(groups[:step],key=lambda g:g['paintOrder']):
            key = group['id']
            layer = pieces[key]['layer']
            x,y = layer['x'],layer['y']
            dest = canvas[y:y+layer['height'],x:x+layer['width']]
            dest[:] = over(tiles[key],dest)
        if step:
            count = int(np.any(canvas!=last,axis=2).sum())
            assert count > 0
            changes.append(count)
        if frames:
            Image.fromarray(canvas).save(frames/f'{step:02}.png')
        last = canvas
    assert np.array_equal(last,np.asarray(master))
    save_json(ROOT/'pixel-check.json',dict(masterSha256=plan['imageSha256'],width=w,height=h,
              steps=len(changes),changedPixelsPerStep=changes,differentPixelsAtFull=0))
    print('Verified all',len(changes),'unlocks and',w*h,'final pixels')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--frames',type=Path)
    assemble(parser.parse_args().frames)
