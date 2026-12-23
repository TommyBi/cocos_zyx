"""Regression evidence for the exposed upper railing, including the live Cocos frame."""
from pathlib import Path
import json
import numpy as np
from PIL import Image,ImageChops,ImageDraw,ImageFont
out=Path(__file__).resolve().parent
prev=out.parent/'20261210-shanghai-r04'
def scene(folder,n):
    return Image.open(folder/'frames'/f'{n:02}.png').convert('RGB')
def actual(folder):
    return Image.open(folder/'cocos/0-1024x1536@1-actual.png').convert('RGB')
change=[]
for i in range(31):
    new=scene(out,i)
    delta=ImageChops.difference(scene(prev,i),new).getbbox()
    if i>=22: assert not delta,(i,delta)
    if delta:
        x,y,r,b=delta
        assert 460<=x and 490<=y and r<=760 and b<=772,delta
    change.append(delta)
# Locate the high-contrast boundary between the pale coping and the shaded
# vertical face. Use unoccluded spans in the empty bay. Sample both sides
# of the reported join; a single missing piece breaks slope continuity.
def lip(image):
    lum=np.asarray(image.convert('L'),dtype=float)
    result=[]
    for x in range(515,694):
        y=round(.421*x+382)
        patch=np.mean([lum[y-11+round(.42*k):y+12+round(.42*k),x+k] for k in range(-3,4)],axis=0)
        result.append(int(np.argmax(patch[:-2]-patch[2:])+y-10))
    return np.array(result)
def steps(image):
    p=lip(image)
    # Remove the slope first, then take a median wider than a post foot
    # but narrower than an entire bay so thin bars cannot mimic a step.
    edge=np.median(np.lib.stride_tricks.sliding_window_view(p-.42*np.arange(515,694),15),axis=1)
    return round(float(np.max(abs(np.diff(edge)))),2)
before=steps(scene(prev,0));after=steps(scene(out,0))
print('Largest slope-adjusted curb step before and after',before,after)
assert before>4 and after<1 and steps(actual(out))<1
box=(443,510,788,725)
card=Image.new('RGB',(1394,492),'#faf4e8')
draw=ImageDraw.Draw(card);font=ImageFont.truetype('/System/Library/Fonts/Hiragino Sans GB.ttc',28)
for x,root,label,col in [(0,prev,'修复前','#865449'),(704,out,'修复后','#225f4a')]:
    draw.text((x+16,10),label,font=font,fill=col)
    card.paste(actual(root).crop(box).resize((690,430),Image.Resampling.LANCZOS),(x,62))
card.save(out/'promenade-comparison.png')
frames=Image.new('RGB',(1394,3*496),'#faf4e8')
d=ImageDraw.Draw(frames)
for j,(n,label) in enumerate([(0,'空景'),(6,'蓝衣跑者'),(8,'绿衣跑者'),(14,'灰衣跑者'),(18,'红衣跑者'),(22,'岸边人群')]):
    x=704*(j%2);y=496*(j//2)
    d.text((x+14,y+10),f'{n:02} / 30   {label}',font=font,fill='#28533e')
    frames.paste(scene(out,n).crop(box).resize((690,430),Image.Resampling.LANCZOS),(x,y+62))
frames.save(out/'promenade-stages.png')
report={'actualSource':'cocos/0-1024x1536@1-actual.png','checkFrames':len(change),'priorVersion':'20261210-r04','identicalStages':[i for i,b in enumerate(change) if not b],'oldMaxStepPx':before,'newMaxStepPx':after,'changedBounds':change}
(out/'promenade-check.json').write_text(json.dumps(report,indent=2)+'\n')
