from pathlib import Path
import json,numpy as np,soundfile as sf, subprocess as sp, shutil
R=44100
preview=Path('../preview')
def sec(x):return round(x*R)
def mp3(out,data):
    sf.write('compare.wav',data,R,'PCM_24')
    sp.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i','compare.wav','-b:a','192k','../'+out+'.mp3'],check=True)
    Path('compare.wav').unlink()
def envelope(x,t):
    n=sec(t);x[:n]*=np.linspace(0,1,n)[:,None];x[-n:]*=np.linspace(1,0,n)[:,None]
def sample(k):
    x,sr=sf.read(preview/(k+'.wav'))
    assert sr==R
    return x
def bed(i,secs):
    x,sr=sf.read('M%d.wav'%i,frames=sec(secs))
    envelope(x,.32)
    return x
medley=[]
for i in range(1,5):
    x=bed(i,13.5)
    medley.extend([x,np.zeros((sec(.5),2))])
mp3('music',np.vstack(medley))
matrix=np.zeros((sec(26),2))
for i,(key,count) in enumerate(zip('PBHSD',[3,1,1,1,1])):
    for k in range(3):
        part=sample(key+str(k+1)+('-6' if key=='S' else ''))
        for r in range(count):
            start=sec(.26+5.25*i+k*1.45+r*.324)
            matrix[start:start+len(part)]+=part
mp3('effects',matrix)
markers=json.loads(Path('cues.json').read_text())
choice={'hole':'H1','basket':'B2','melt':'D3','sweep':'S1-6','pick':'P1'}
length=markers['frame']/30
mix=bed(1,length)*.56
mix[-R:]*=np.linspace(1,0,R)[:,None]
n=0
for key,f in markers['cues']:
    name=choice[key]
    if key=='basket':name+='-'+str(n%3+1);n+=1
    piece=sample(name);start=sec(f/30)
    mix[start:start+len(piece)]+=.82*piece
assert abs(mix).max()<.94
sf.write('mix.wav',mix,R,'PCM_24')
sp.run(['ffmpeg','-loglevel','error','-y','-i',preview/'round.mp4','-i','mix.wav','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart','../demo.mp4'],check=True)
print('Frame count',markers['frame'],'seconds',length,'peak',abs(mix).max())
