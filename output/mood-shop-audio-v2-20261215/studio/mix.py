from duo import *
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
music=np.zeros((val(42),2))
for i in range(3):
    music[val(14*i):val(14*i+13.65)]=phrase(5+i,0,13.65)
export('music',music)
variants=['','-2','-3']
taps=np.zeros((val(6.3),2))
for i in range(3):
    for j,t in enumerate([.19,.66,1.016,1.527]):
        y=read('P%d%s'%(i+1,variants[j%3]))
        start=val(i*2.1+t)
        taps[start:start+len(y)]=y
export('clicks',taps)
cues=json.loads(Path('cues.json').read_text())
length=cues['frame']/30
mix=phrase(5,0,length)*.73*.87
choice={'hole':'H1','sweep':'S1-6','melt':'D3','basket':'B2','pick':'P1'}
n=p=0
for typ,f in cues['cues']:
    key=choice[typ]
    if typ=='basket':
        key+='-'+str(n%3+1);n+=1
    if typ=='pick':
        key+=variants[p%3];p+=1
    y=read(key);start=val(f/30);mix[start:start+len(y)]+=.82*y
assert abs(mix).max()<.94
print('movie',length,'peak',abs(mix).max())
sf.write(bank/'v2-mix.wav',mix,R,'PCM_24')
sp.run(['ffmpeg','-loglevel','error','-y','-i',dest/'round.mp4','-i',bank/'v2-mix.wav','-metadata','comment='+credits,'-c:v','copy','-c:a','aac','-b:a','224k','-movflags','+faststart','../demo.mp4'],check=True)
