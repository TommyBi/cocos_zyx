from pathlib import Path
from base64 import b64encode
import numpy as np, json, soundfile as sf
def b64(p):return b64encode(p.read_bytes()).decode()
page=Path('listen.html').read_text()
report=json.loads(Path('../checks/audio.json').read_text())
pool={p.stem:b64(p) for p in sorted(Path('../preview').iterdir()) if p.stem in report or p.name=='round.mp4'}
waves={}
for k in ['M1','M2','M3','M4']:
 x,s=sf.read(k+'.wav')
 h=np.array([np.std(x) for x in np.array_split(x,88)])
 waves[k]=[round(float(a)) for a in (h/h.max())**.84*79+8]
for key,data in [('WAVES',waves),('INFO',report),('CUES',json.loads(Path('cues.json').read_text())),('POOL',pool)]:
 page=page.replace('@@'+key+'@@',json.dumps(data,ensure_ascii=False))
page=page.replace('@@BANNER@@',b64(Path('../../../assets/bundles/home/images/mood_shop_banner.jpg')))
Path('../listen').mkdir(exist_ok=True)
Path('../listen/index.html').write_text(page)
print('Standalone page',len(page),len(pool))
