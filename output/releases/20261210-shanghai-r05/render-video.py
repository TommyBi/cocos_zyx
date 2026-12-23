from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json,sys,subprocess
d,t=map(Path,sys.argv[1:]);labels=['滨江空景']+[g['label'] for g in json.loads((d.parent/'group-plan.json').read_bytes())['groups']]
font=ImageFont.truetype('/System/Library/Fonts/Hiragino Sans GB.ttc',22)
ff=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','512x820','-r','24','-i','-','-c:v','libx264','-crf','18','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart',str(d/'shanghai-progress.mp4')],stdin=subprocess.PIPE)
for n,label in enumerate(labels):
 im=Image.open(t/'frames'/f'{n:02}.png').convert('RGB').resize((512,768),Image.Resampling.LANCZOS);frame=Image.new('RGB',(512,820),'#f7f3e8');frame.paste(im);draw=ImageDraw.Draw(frame);draw.text((13,779),f'{n:02} / {len(labels)-1}   {label}',font=font,fill='#29483e')
 if n:
  for k in range(1,11):ff.stdin.write(Image.blend(previous,frame,k/10).tobytes())
 ff.stdin.write(frame.tobytes()*(37 if n==len(labels)-1 else 22))
 previous=frame
ff.stdin.close();assert ff.wait()==0
