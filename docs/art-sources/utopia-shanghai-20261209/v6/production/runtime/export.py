"""Build the lossless Cocos sprites in depth order from the registered Shanghai plates."""
import hashlib
import json
from pathlib import Path
import runpy

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent
V6 = ROOT.parents[1]
PROGRESSION = ROOT.parent / 'progression'
preview = runpy.run_path(str(PROGRESSION / 'assemble.py'))
shared = runpy.run_path(str(V6.parents[1] / 'utopia-chengdu-20261201-new/production/assemble.py'))
plan = json.loads((ROOT.parent / 'group-plan.json').read_text())
master_file = V6 / preview['NAME']
assert hashlib.sha256(master_file.read_bytes()).hexdigest() == plan['imageSha256']
master = Image.open(master_file).convert('RGB')
plates = {}
for key, pos in preview['PLATES'].items():
    plate = master.copy()
    plate.paste(Image.open(PROGRESSION / 'plates' / (key + '.png')).convert('RGB'), pos)
    plates[key] = plate
# Continue the terrace paving through the small opening below its source crop.
plates['terrace-gap'] = ImageChops.offset(plates['terrace'], -150, 76)
for version in ['v3', 'v5']:
    plates[version] = Image.open(V6.parent / version / preview['NAME']).convert('RGB')

# Join the unobstructed bay to the *inside* of the first visible master post.
# The two plates have slightly different perspective. Register only the hidden
# span, leaving the visible right-hand posts and paving fixed during the fade.
def register_bay(plate):
    left, right = 604, 784
    # (destination y, source x at the right edge, source y at the right edge)
    anchors = [(1050,784,1050), (1120,766,1125), (1168,766,1180),
               (1370,768,1385), (1470,770,1489), (1510,770,1514), (1536,770,1536)]
    mesh = []
    for (top,xt,yt),(bottom,xb,yb) in zip(anchors, anchors[1:]):
        mesh.append(((left,top,right,bottom), (left,top,left,bottom,xb,yb,xt,yt)))
    registered = plate.transform(plate.size, Image.Transform.MESH, mesh, Image.Resampling.BICUBIC)
    bounds = (left, anchors[0][0], right, anchors[-1][0])
    plate.paste(registered.crop(bounds), bounds[:2])

register_bay(plates['bottom'])

# The curb behind the runners in v3 sits up to nine pixels above the clean
# plate. Fit a single strip to the two fixed ends, not a patch per runner.
def register_promenade(plate):
    # x, handrail y, stone lip y, offsets to the clean top rail and lip.
    anchors = [(463,568,585,0,0), (490,568,594,0,3), (520,568,603,0,7),
               (555,575,615,0,9), (600,586,634,0,8), (646,598,654,0,6),
               (692,609,674,1,4), (723,616,687,3,2), (747,620,696,3,0)]
    xs, *values = np.array(anchors).T
    columns = np.arange(xs[0],xs[-1]+1)
    top,lip,rail_dy,lip_dy = [np.interp(columns,xs,row) for row in values]
    mesh = []
    for x,t,b,dt,db in zip(columns.tolist(),top,lip,rail_dy,lip_dy):
        t,b = round(t),round(b)
        # Keep the water and pavement outside the rail in their original grid.
        lines = [(t-26,0),(t-6,dt),(t+4,dt),(b,db),(b+15,db),(b+55,0)]
        for (y,d),(end,e) in zip(lines,lines[1:]):
            if d or e:
                mesh.append(((x,y,x+1,end),(x,y+d,x,end+e,x+1,end+e,x+1,y+d)))
    registered = plate.transform(plate.size,Image.Transform.MESH,mesh,Image.Resampling.BICUBIC)
    for bounds,_ in mesh:
        plate.paste(registered.crop(bounds),bounds[:2])

register_promenade(plates['street'])
# The quiet plate was drawn for the same 1024 x 500 upper crop. Keep the
# original resolution on disk and sample it on the master grid only once.
quiet = Image.open(PROGRESSION/'plates/quiet-skyline.png').convert('RGB')
plates['quiet'] = master.copy()
plates['quiet'].paste(quiet.resize((1024,500),Image.Resampling.LANCZOS))

# The replacement skyline is cooler than the original sunset. Estimate its
# colour offset from unobstructed sky, excluding the roofs and antennae.
# Buildings can then fade independently without carrying a block of cloud.
def match_sky():
    source = np.asarray(plates['quiet'])[:458].astype(np.float32)
    target = np.asarray(master)[:458].astype(np.float32)
    y,x = np.ogrid[:458,:1024]
    sky = np.asarray(preview['polygon'](
        '100,231 160,22 681,-8 1025,-8 1025,300 1007,295 989,49 936,47 918,172 853,164 846,201 806,219 790,247 755,253 738,82 710,81 697,228 670,288 588,291 478,348 416,336 346,318 328,229 288,221 281,270 257,239 217,272 207,245',0))[:458] > 0
    valid = sky & (target[:,:,0]>180) & (target[:,:,2]>145) & (np.max(abs(target-source),axis=2)<64)
    def smooth(a):
        # Wide separable triangular filter, normalized across occluded areas.
        for axis,r in [(1,63),(0,43)]*2:
            a = a.swapaxes(0,axis)
            z = np.pad(a,((r+1,r),(0,0),(0,0))).cumsum(axis=0,dtype=np.float64)
            a = ((z[2*r+1:]-z[:-2*r-1])/(2*r+1)).swapaxes(0,axis)
        return a
    weight = valid[:,:,None]
    offset = smooth((target-source)*weight)/np.maximum(.04,smooth(weight))
    corrected = source + offset * np.clip((410-y)/95,0,1)[:,:,None]
    adjusted = plates['quiet'].copy()
    adjusted.paste(Image.fromarray(corrected.round().clip(0,255).astype(np.uint8)))
    # Preserve clear sky between adjacent towers. The sky itself belongs to
    # the cloud layer, so turning on a tower cannot change the weather.
    rgb = target.transpose(2,0,1)
    clear = ((rgb[0] > 182) & (rgb[1] > 140) & (rgb[2] > 154)
             & (rgb[0] > rgb[1] + 8) & (rgb[0] > rgb[2]-15))
    solid = Image.fromarray(np.where(clear,0,255).astype(np.uint8))
    solid = solid.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(1.5))
    mask = Image.new('L',master.size,255)
    mask.paste(solid.crop((0,0,1024,260)))
    # Gold glass and the lit needle are architecture even where their colour
    # matches the sunset. Keep the centres of these silhouettes opaque.
    for points in ('945,60 981,59 994,269 936,269','864,176 908,173 911,264 865,264',
                   '831,201 838,205 853,265 811,265','723,95 728,94 732,202 749,257 702,257 721,188'):
        mask = ImageChops.lighter(mask,preview['polygon'](points,1))
    return adjusted,mask

plates['sunset'], skyline_objects = match_sky()

# The blue runner is adjacent to a spectator. Keep every figure on its own
# side of the shared registration, including the feathered edges.
limits = {'bund-joggers':(524,555)}
# The opaque body is smaller than the area needed to recover all the edges
# and the shadow. Keep the glassy river and the stonework out of the matte.
runner_ink = {
    'bund-joggers':'524,563 528,549 534,545 531,536 534,531 541,531 544,535 542,545 548,548 553,562 546,568 547,586 542,610 544,626 537,628 534,613 530,585 531,566',
    'green-runner':'669,614 672,590 678,582 687,578 683,566 685,554 694,548 703,553 705,564 701,577 713,584 720,612 710,615 711,651 702,685 703,718 701,743 690,744 689,708 676,652 679,615',
    'bund-running-partners':'562,581 560,571 564,559 573,553 570,543 574,537 584,537 588,543 584,554 593,559 597,579 590,583 592,606 584,636 586,653 581,657 573,655 570,643 565,609 565,582',
    'red-runner':'605,617 605,602 608,578 617,572 612,566 619,551 629,547 639,559 635,572 645,583 646,606 639,608 641,632 631,661 628,686 633,708 620,709 619,695 611,688 615,664 609,638 612,615',
}
near_flowers = preview['polygon']('-10,1324 76,1284 107,1230 163,1220 192,1195 224,1206 267,1170 332,1144 660,1220 660,1550 -10,1550',0)

def light_plate(back, kind):
    # Leave the fixture, reflection texture and window mullions in the base.
    # The layer brings back only the warm light from the approved painting.
    rgb = np.asarray(back).astype(np.float32)
    red,green,blue = rgb.transpose(2,0,1)
    if kind == 'lamp':
        strength = np.clip((red-135)/75,0,1)
        unlit = np.stack([red*.39,green*.40,blue*.26+53],axis=2)
    elif kind == 'reflection':
        strength = np.clip((green-blue+27)/30,0,1)
        unlit = np.stack([red*.82,green*.80,blue*.89+15],axis=2)
    else:
        strength = np.clip((red-blue-10)/48,0,1)
        unlit = np.stack([red*.56,green*.58,blue*.57+24],axis=2)
    return Image.fromarray(np.rint(rgb+(unlit-rgb)*strength[:,:,None]).clip(0,255).astype(np.uint8))

hero = Image.open(ROOT / 'foreground-coverage.png').convert('L')
assert hero.size == master.size
# Include the portfolio at the left canvas edge and the fine hair outside the matte.
ImageDraw.Draw(hero).polygon([(0,1357),(75,1289),(141,1282),(196,1293),(157,1432),(0,1411)],fill=255)
# The foreground silhouette describes opaque ink, not the whole region to
# restore. Carry the continuous underpaint through the gaps between the people.
hero_area = hero.filter(ImageFilter.MaxFilter(19)).filter(ImageFilter.GaussianBlur(1.3))
# The unobstructed v5 hand gives a clean warm-skin matte against cool paving.
# Use it to avoid borrowing the rear woman's dark skirt or shoes at the fingers.
hand_box = (790, 776, 897, 862)
hand_source = np.asarray(plates['v5'].crop(hand_box)).astype(np.int16)
skin = np.clip((hand_source[:,:,1] - hand_source[:,:,2] - 2) * 18, 0, 255)
finger = Image.fromarray(skin.astype(np.uint8)).filter(ImageFilter.MedianFilter(3))
hand_outline = preview['polygon']('780,815 820,802 863,785 876,784 875,800 840,819 850,824 851,837 839,859 790,860',1)
finger = ImageChops.multiply(finger,hand_outline.crop(hand_box))
hero_area.paste(finger.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(.7)),hand_box[:2])
hero.paste(finger, hand_box[:2])
scene = np.array(master)
layers = ROOT / 'layers'
layers.mkdir(exist_ok=True)
unlocks = []
sprites = {}
for group in sorted(plan['groups'], key=lambda g: -g['paintOrder']):
    before = scene.copy()
    back = Image.fromarray(before)
    coverage = Image.new('L', master.size)
    def apply(plate, mask):
        global coverage
        key = group['id']
        if plate == 'sunset':
            mask = ImageChops.multiply(mask, skyline_objects)
        if key in limits:
            left,right = limits[key]
            mask.paste(0,(0,0,left,master.height))
            mask.paste(0,(right,0,master.width,master.height))
        if plate == 'flowerbed':
            mask = ImageChops.multiply(mask, near_flowers if key == 'hydrangea-bed'
                                       else ImageChops.invert(near_flowers))
        # Old revisions may still contain figures which have already been peeled away.
        if plate in ('v5', 'v3'):
            historical = master if plate == 'v5' else plates['v5']
            mask = ImageChops.multiply(mask, preview['difference'](historical, plates[plate]))
        source = light_plate(back,plate) if plate in ('unlit','reflection','lamp') else plates[plate]
        back.paste(source, (0,0), mask)
        coverage = ImageChops.lighter(coverage, mask)
    def restore(plate, points, blur):
        mask = preview['polygon'](points, blur)
        if group['id'] == 'after-work-couple':
            mask = ImageChops.lighter(mask, hero_area)
        apply(plate, mask)
    def box(plate, bounds):
        mask = Image.new('L', master.size)
        mask.paste(255, bounds)
        apply(plate, mask)
    preview['remove'](group['id'], restore, box)
    bounds = coverage.getbbox()
    if group['id'] == 'after-work-couple':
        # Full reconstruction alone cannot catch old hair or a second railing
        # showing through the negative spaces between the two silhouettes.
        for region in [(405,795,615,965), (302,1050,764,1536)]:
            assert back.crop(region).tobytes() == plates['bottom'].crop(region).tobytes(), region
    x,y,r,b = bounds
    ref = before[y:b,x:r]
    replaced = np.array(back.crop(bounds))
    # The plate was already feathered above. Recover a straight-alpha sprite
    # against this exact underpaint, including opaque foreground intersections.
    ink = np.array(hero.crop(bounds)) if group['id'] == 'after-work-couple' else None
    # Clothing can match the river or paving in value. Its opacity must not
    # depend on the contrast of the layer underneath when the crowd toggles.
    if group['id'] in runner_ink:
        ink = np.array(preview['polygon'](runner_ink[group['id']],1).crop(bounds))
    tile, bare = shared['peel'](ref, replaced, np.full(ref.shape[:2], 255, dtype=np.uint8), ink)
    scene[y:b,x:r] = bare
    image = Image.fromarray(tile)
    trim = image.getchannel('A').getbbox()
    assert trim
    image = image.crop(trim)
    filename = group['id'] + '.png'
    layer = dict(file=filename,x=x+trim[0],y=y+trim[1],width=image.width,height=image.height)
    sprites[group['id']] = (layer,np.array(image))
    unlocks.append({**{k:group[k] for k in ('id','label','paintOrder','marker')},'layer':layer})
runpy.run_path(str(ROOT/'finger.py'))['separate_hand'](
    scene, sprites, master, plates['v5'], plates['bottom'], shared['over'])
assert np.array_equal(scene[1100:,600:764], np.asarray(plates['bottom'])[1100:,600:764])
assert np.array_equal(scene[1100:,784:], np.asarray(master)[1100:,784:])
assert sprites['bund-joggers'][0]['x'] >= 524
assert np.array_equal(scene[522:568,498:524],np.asarray(plates['street'])[522:568,498:524])
# A perfect final composition does not protect the empty scene. Check the
# complete exposed band from above the handrail to below the stone curb.
yy,xx = np.ogrid[:master.height,:master.width]
span = (xx>=485) & (xx<700) & (yy>=xx*.25+425) & (yy<=xx*.427+395)
assert np.array_equal(scene[span],np.asarray(plates['street'])[span]), 'Split promenade railing'
for key,cx,cy in [('bund-joggers',538,560),('green-runner',693,628),
                  ('bund-running-partners',578,580),('red-runner',625,603)]:
    layer,tile = sprites[key]
    x,y = cx-layer['x'],cy-layer['y']
    assert tile[y-3:y+3,x-4:x+4,3].min()==255, f'Railing bleeding through {key}'
for layer,tile in sprites.values():
    Image.fromarray(tile).save(layers / layer['file'])
w,h = master.size
bases = []
for index, (top,bottom) in enumerate([(0,h//2),(h//2,h)],1):
    name = f'base-{index}.png'
    Image.fromarray(scene[top:bottom]).save(layers / name)
    bases.append(dict(file=name,x=0,y=top,width=w,height=bottom-top))
for offer in reversed(unlocks):
    layer,tile = sprites[offer['id']]
    x,y = layer['x'],layer['y']
    region = scene[y:y+layer['height'],x:x+layer['width']]
    region[:] = shared['over'](tile,region)
assert np.array_equal(scene,np.asarray(master))
by_id = {item['id']:item for item in unlocks}
manifest = dict(title='下班，去江边吹风',canvas=dict(width=w,height=h),
                windowCrop=dict(x=72,y=54,width=924,height=592,pixelWidth=440,pixelHeight=282),
                bases=bases,unlocks=[by_id[g['id']] for g in sorted(plan['groups'],key=lambda g:g['order'])])
(layers/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
