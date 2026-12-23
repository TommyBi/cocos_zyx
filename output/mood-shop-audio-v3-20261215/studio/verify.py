import json, subprocess as sp,re,numpy as np, soundfile as sf
from pathlib import Path
root=Path('../preview')
report={}
for f in sorted(root.iterdir()):
    if f.suffix not in ['.mp3','.wav']: continue
    a,s=sf.read(f,always_2d=True)
    n=len(a)
    assert np.isfinite(a).all() and n>0 and abs(a).max()<.996 and abs(a).max()>.02
    report[f.stem]={'seconds':round(n/s,6),'peak_dbfs':round(20*np.log10(abs(a).max()),2)}
    if f.stem.startswith('M'):
        m,fs=sf.read(f.stem+'.wav')
        assert len(m)==len(a) and fs==s and len(m)==json.loads(Path(f.stem+'-notes.json').read_text())['frames']
        stats=sp.run(['ffmpeg','-hide_banner','-nostats','-i',f,'-af','ebur128=peak=true','-f','null','-'],stderr=sp.PIPE,text=True).stderr
        loud=float(re.findall(r'I:\s*([-0-9.]+) LUFS',stats)[-1])
        assert abs(loud+20)<.55
        for arr in [m,a]:
            section=np.concatenate([arr[-s//5:],arr[:s//5]])
            assert np.max(abs(arr[0]-arr[-1]))<np.percentile(abs(np.diff(section,axis=0)),99.95)
            assert np.min([np.std(arr[:1300]),np.std(arr[-1300:])])>.001
        report[f.stem].update(lufs=loud,frames=n,join_peak=round(max(abs(a[0]-a[-1])),6))
    elif f.stem[0] in 'SDH' and f.suffix=='.wav':
        target=.68 if f.stem[0]=='H' else .89 if f.stem[0]=='D' else .13+.087*int(f.stem[-1])+.24
        assert n==round(s*target)
    elif f.stem.startswith('soloM'):
        original=json.loads(Path(f.stem[4:]+'-notes.json').read_text())
        assert n==round(s*16*60/original['bpm'])
        assert s==44100
    elif f.stem=='P':
        assert n==round(.091*s)
        assert np.argmax(abs(np.fft.rfft(a.mean(axis=1),s))) in range(204,216)
        assert -17.1<report['P']['peak_dbfs']<-16.7
    elif f.stem in ('win','loss'):
        assert Path('../../../assets/bundles/effects/sound/sound_'+('huanhu' if f.stem=='win' else 'gameover')+'.mp3').read_bytes()==f.read_bytes()
    if f.stem[0] in 'BSDH' or f.stem in ('win','loss'):
        assert f.read_bytes()==(Path('../../mood-shop-audio-v2-20261215/preview')/f.name).read_bytes()
    print(f.stem,report[f.stem])
Path('../checks/audio.json').write_text(json.dumps(report,indent=2))
