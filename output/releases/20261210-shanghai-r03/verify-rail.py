"""Render comparable views at the same unlock step and check the stationary railing."""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont
import json, hashlib, io, zipfile

output = Path(__file__).resolve().parent
repo = output.parents[2]
source = repo / 'docs/art-sources/utopia-shanghai-20261209/v6'
with zipfile.ZipFile(repo / 'city/shanghai/packages/20261210-r02/shanghai-20261210-r02.zip') as previous:
    def layer(name):
        return previous.read('shanghai/layers/' + name)
    layout = json.loads(layer('manifest.json'))
    old = Image.new('RGB', (1024,1536))
    for b in layout['bases']:
        old.paste(Image.open(io.BytesIO(layer(b['file']))), (b['x'],b['y']))
    for item in sorted(layout['unlocks'][:2], key=lambda e:e['paintOrder']):
        b = item['layer']
        tile = Image.open(io.BytesIO(layer(b['file'])))
        old.paste(tile, (b['x'],b['y']), tile.getchannel('A'))

def frame(step):
    return Image.open(output / 'frames' / f'{step:02}.png').convert('RGB')
new = frame(2)
master = Image.open(source / 'B-north-bund-after-work.png').convert('RGB')
assert not ImageChops.difference(master,frame(14)).getbbox()
counts = []
for step in range(15):
    image = frame(step)
    rail = (660 if step < 14 else 784, 1100, 1024, 1536)
    assert not ImageChops.difference(new.crop(rail), image.crop(rail)).getbbox()
    counts.append({'unlocked':step, 'fixedRailBounds':rail, 'differentPixels':0})
(output / 'rail-check.json').write_text(json.dumps({'steps':counts, 'fullyLitDifference':0,
  'masterSha256':hashlib.sha256((source / 'B-north-bund-after-work.png').read_bytes()).hexdigest()}, indent=2)+'\n')
box=(196,708,1024,1536)
card = Image.new('RGB', (1668, 900), '#f9f4ea')
draw=ImageDraw.Draw(card)
font=ImageFont.truetype('/System/Library/Fonts/Hiragino Sans GB.ttc',31)
for x, scene, title, color in [(0,old,'修复前','#715449'),(840,new,'修复后','#265849')]:
    draw.text((x+20,12),title,font=font,fill=color)
    draw.text((x+798,12),'2 / 14',anchor='ra',font=font,fill=color)
    card.paste(scene.crop(box), (x,72))
card.save(output / 'rail-comparison.png')
new.crop((110,640,1024,1536)).save(output / 'repaired-detail.png')
print('Railing fixed across all 15 views, full scene identical to master.')
