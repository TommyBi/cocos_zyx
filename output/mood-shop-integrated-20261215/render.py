"""Render the approved mix from V3. Use the very same performance, mastering gain and loop point."""
from pathlib import Path
import os, sys, uuid, json, subprocess as sp
import numpy as np, soundfile as sf
out=Path(__file__).resolve().parent
root=out.parent.parent
studio=out.parent/'mood-shop-audio-v3-20261215'/'studio'
sys.path.insert(0,str(studio))
import band, instruments
assets=root/'assets/bundles'
R=44100
def save(file,x,tag=''):
    assert abs(x).max()<.99
    if file.suffix=='.wav':
        sf.write(file,x,R)
    else:
        sp.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(R),'-ac','2','-i','pipe:0',
                '-b:a','192k' if tag else '192k','-metadata','comment='+tag,'-metadata','title='+('摇椅上的午后' if tag else file.stem),file],input=x.astype('<f4').tobytes(),check=True)
    z,s=sf.read(file)
    assert s==R and (len(x)==len(z) if tag or file.suffix=='.wav' else 0<=len(z)-len(x)<R/1000)
    if not tag:
        ratio=np.sqrt(np.sum(z*z)/np.sum(x*x))
        if abs(ratio-1)>.003:
            assert file.suffix=='.mp3'
            sp.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(R),'-ac','2','-i','pipe:0','-b:a','192k',file],input=(x/ratio).astype('<f4').tobytes(),check=True)
            z,s=sf.read(file)
        assert abs(np.sqrt(np.sum(z*z)/np.sum(x*x))-1)<.005
        assert np.corrcoef(x.flatten(),z[:len(x)].flatten())[0,1]>.99
    print(file.name,len(z),round(20*np.log10(np.max(abs(z))),2))
    meta=Path(str(file)+'.meta')
    if not meta.exists():
        meta.write_text(json.dumps(dict(ver='2.0.3',uuid=str(uuid.uuid4()),importer='audio-clip',downloadMode=0,duration=round(len(x)/R,6),subMetas={}),indent=2))
def mix(self,gains):
    # Isolate the lead after its room reflections. The limiter and master fader stay fixed.
    orig=studio/'M8.wav'
    ref,s=sf.read(orig)
    old=json.loads((studio/'M8-notes.json').read_text())
    assert s==R and old['events']==self.notes
    stem=self.stems['lead']
    os.chdir(out)
    instruments.dest=out
    original(self,gains)
    assert (out/'M8.wav').read_bytes()==orig.read_bytes()
    roll=old['preroll']
    eq=[(16,-29),(41,-3),(62,0),(116,.3),(185,-.2),(302,-1),(466,-.55),(730,-1.1),(1210,-1.6),(2300,-2.5),(3460,-2),(6000,-1.6),(9100,-4),(17000,-16)]
    lead=instruments.tone(stem.astype('float64'),eq)
    bus=instruments.tone(sum(self.stems.values()).astype('float64'),eq)
    def master(x):return np.roll(.845*np.tanh(x/.845),roll,axis=0)
    before=master(bus)
    scale=np.sum(ref*before)/np.sum(before**2)
    assert np.max(abs(before*scale-ref))<2e-7
    final=master(bus-lead/3)*scale
    print('original master exact, scale',scale,'lead 2/3, remaining stems unchanged')
    save(assets/'music/music_mood_shop.mp3',final,instruments.credits)
    sf.write(out/'M8-final.wav',final,R,subtype='PCM_24')
    for f in ('M8.wav','M8.mp3','soloM8.mp3','M8-notes.json'):(out/f).unlink()
original=band.Band.printmix
band.Band.printmix=mix
band.rocker()
for src,name in [('P','pick'),('B3-1','drop1'),('B3-2','drop2'),('B3-3','drop3'),('H3','slot'),('S1-5','sweep5'),('S1-6','sweep6'),('S1-7','sweep7'),('D3','melt')]:
    x,s=sf.read(studio.parent/'preview'/(src+'.wav'));assert s==R
    if src=='P':assert np.array_equal(x[:,0],x[:,1])
    save(assets/'home/sound'/('mood_'+name+('.wav' if src=='P' else '.mp3')),x[:,0]*1.25 if src=='P' else x*.75)
