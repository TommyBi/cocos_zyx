"""Check the disputed spectator and the runners in every visibility combination."""
from pathlib import Path
import json,itertools
from PIL import Image,ImageChops,ImageDraw,ImageFont
out=Path(__file__).resolve().parent
root=out.parents[2]
prod=root/'docs/art-sources/utopia-shanghai-20261209/v6/production'
layers=prod/'runtime/layers'
layout=json.loads((layers/'manifest.json').read_text())
master=Image.open(prod.parent/'B-north-bund-after-work.png').convert('RGB')
base=Image.new('RGB',master.size)
for b in layout['bases']:base.paste(Image.open(layers/b['file']),(b['x'],b['y']))
sprites={e['id']:(Image.open(layers/e['layer']['file']).convert('RGBA'), (e['layer']['x'],e['layer']['y'])) for e in sorted(layout['unlocks'],key=lambda g:g['paintOrder'])}
def render(ids):
    im=base.copy()
    for key,(tile,xy) in sprites.items():
        if key in ids:im.paste(tile,xy,tile.getchannel('A'))
    return im
def equal(a,b):return ImageChops.difference(a,b).getbbox() is None
def frame(n):return Image.open(out/'frames'/f'{n:02}.png').convert('RGB')
assert equal(render(sprites),master)
for i in range(31):
    box=(660 if i<30 else 784,1100,1024,1536)
    assert equal(frame(i).crop(box),base.crop(box)),i
runs=['bund-joggers','green-runner','bund-running-partners','red-runner']
crowd='quayside-workers'
patch=(497,522,524,568)
under=Image.open(prod/'progression/plates/street.png').convert('RGB').crop((497,68,524,114))
assert equal(base.crop(patch),under)
sheet=Image.new('RGB',(4*270,8*232),'#faf4e8'); cases=[]
for n,bits in enumerate(itertools.product([False,True],repeat=5)):
    enabled=[key for key,active in zip([crowd]+runs,bits) if active]
    im=render(enabled)
    assert equal(im.crop(patch),master.crop(patch) if crowd in enabled else under), enabled
    for k,head in zip(runs,[(534,534,541,542),(686,555,700,574),(575,545,586,553),(620,557,631,568)]):
        assert equal(im.crop(head),render([i for i in enabled if i!=k]).crop(head)) == (k not in enabled)
    sheet.paste(im.crop((469,512,739,743)),(n%4*270,n//4*232))
    cases.append(enabled)
sheet.save(out/'runner-combinations.png')
before=Image.open(out.parent/'20261210-shanghai-r03/frames/06.png').convert('RGB')
assert not equal(before.crop(patch),under)
after=render(['bund-ferry','bund-joggers','green-runner','river-lamps','river-glow','distant-boat','evening-cloud'])
box=(380,451,768,745)
card=Image.new('RGB',(1564,656),'#fbf5ec');draw=ImageDraw.Draw(card)
font=ImageFont.truetype('/System/Library/Fonts/Hiragino Sans GB.ttc',30)
for x,img,txt,color in [(0,before,'修复前','#74534b'),(788,after,'修复后','#2a5846')]:
    draw.text((x+21,10),txt,font=font,fill=color)
    card.paste(img.crop(box).resize((776,588),Image.Resampling.LANCZOS),(x,68))
card.save(out/'runner-comparison.png')
assert equal(frame(8).crop(patch),under)
counts=json.loads((prod/'progression/pixel-check.json').read_text())
assert len(counts['changedPixelsPerStep'])==30 and min(counts['changedPixelsPerStep'])>0
(out/'runner-check.json').write_text(json.dumps(dict(checkedCases=len(cases),spectatorBounds=patch,differentPixelsWithUnseenSpectator=0,source='progression/plates/street.png',fullSceneDifferentPixels=0,stableForegroundRailStages=31,cases=cases),indent=2)+'\n')
print('32 combinations, 31 rail states, 30 nonempty stages and exact master checked')
