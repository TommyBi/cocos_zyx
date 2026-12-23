from instruments import *
def export(name,y):
    assert np.max(abs(y))<.98
    path=bank/(name+'.wav')
    sf.write(path,y,R,'PCM_24')
    sp.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',path,'-metadata','comment='+credits,'-b:a','224k',dest.parent/(name+'.mp3')],check=True)
def read(name):
    y,s=sf.read(dest/(name+'.wav'))
    assert s==R
    return y
def phrase(i,start,length):
    y,s=sf.read('M%d.wav'%i,start=val(start),frames=val(length))
    assert s==R
    t=np.arange(len(y))/R
    return y*sstep(t[:,None]/.041)*sstep((length-t[:,None])/.72)
# Four measures for each theme, plus a breath before the next excerpt.
pieces=[]
for i in [8,9,10]:
    dur=16*60/json.loads(Path('M%d-notes.json'%i).read_text())['bpm']
    pieces.extend([phrase(i,0,dur),np.zeros((val(.35),2))])
export('music',np.concatenate(pieces))
cues=json.loads(Path('cues.json').read_text())
length=cues['frame']/30
mix,s=sf.read(dest/'M8.mp3',frames=val(length))
assert s==R
u=np.arange(len(mix))[:,None]/R
mix*=.73*.87*np.clip(u/.32,0,1)*np.clip((11.8-u)/.96,0,1)
choice={'hole':'H3','sweep':'S1-6','melt':'D3','basket':'B3','pick':'P'}
n=0
for typ,f in cues['cues']:
    key=choice[typ]
    if typ=='basket':
        key+='-'+str(n%3+1);n+=1
    y=read(key);start=val(f/30);mix[start:start+len(y)]+=.82*y
assert abs(mix).max()<.94
print('movie',length,'peak',abs(mix).max())
sf.write(bank/'v3-mix.wav',mix,R,'PCM_24')
sp.run(['ffmpeg','-loglevel','error','-y','-i',dest/'round.mp4','-i',bank/'v3-mix.wav','-metadata','comment='+credits,'-c:v','copy','-c:a','aac','-b:a','224k','-movflags','+faststart','../demo.mp4'],check=True)
