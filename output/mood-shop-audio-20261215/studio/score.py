"""心情收纳铺原曲，谱面时值以四分音符为 1。运行时在此目录寻找解压后的 FreePats 音源。"""
from pathlib import Path
import re, math, json, sys, subprocess as sp
from functools import lru_cache
import numpy as np, soundfile as sf, scipy.signal as ss
R=44100
root=Path('.')
folder=Path('../preview')
def midi(p):
    if isinstance(p,int):return p
    return 12*(int(p[-1])+1)+'C D EF G A B'.index(p[0])+p.count('#')-p.count('b')
def notes(s):return [midi(x) for x in s.split()]
def hz(m):return 440*2**((m-69)/12)
def sec(t):return round(R*t)
def env(x):return .5-.5*np.cos(np.pi*np.clip(x,0,1))
def rms(x):return np.sqrt(np.mean(x*x))
def filt(x,h,kind='lowpass',n=2):
    return ss.sosfilt(ss.butter(n,h,fs=R,output='sos',btype=kind),x,axis=0)
def banks():
    files={}
    for name,pattern in [('g','Spanish*/samples/*.flac'),('p','UprightPianoKW-SFZ*/samples/*.flac')]:
        for f in root.glob(pattern):
            m=re.match('([A-G][#b]?[0-8])',f.stem)
            if not m:continue
            pitch=midi(m.group(1))
            if name=='p' and 'vH' in f.name: continue
            files.setdefault(name,{})[pitch]=f
    return files
patch=banks()
@lru_cache(None)
def sample(inst,m):
    center=min(patch[inst],key=lambda k: (abs(k-m),-k))
    f=patch[inst][center]
    a,sr=sf.read(f,always_2d=True,dtype='float32')
    a=a[:int(sr*6)]
    if sr!=R:a=ss.resample_poly(a,R,sr,axis=0)
    # 压低琴房底噪，保留触弦声。根据实录基频修正少量音高漂移。
    dry=a.mean(axis=1)
    start=max(0,np.argmax(abs(dry)>np.max(abs(dry))*.023)-sec(.003))
    a=a[start:];dry=dry[start:]
    v=dry[sec(.048):sec(.73)]
    spec=abs(np.fft.rfft(v*np.hanning(len(v)),R*5))
    F=hz(center);bins=np.arange(round(5*F*.978),round(5*F*1.023))
    measured=bins[spec[bins].argmax()]/5
    cents=1200*np.log2(measured/F)
    speed=2**((m-center)/12-(.94 if inst=='g' else .65)*cents/1200)
    if abs(speed-1)>.0001:a=ss.resample(a,round(len(a)/speed),axis=0)
    if a.shape[1]==1:a=np.repeat(a,2,axis=1)
    a=filt(a,49,'highpass')
    a/=rms(a[sec(.006):sec(.255)])+.0000001
    a=filt(a,7300 if inst=='g' else 6800)
    mono=a.mean(axis=1,keepdims=True)
    a=.56*a+.44*mono
    return a.astype('float32')
class Take:
    def __init__(self,no,bpm,beats,bars,space):
        self.no=no;self.bpm=bpm;self.beats=beats;self.bars=bars
        self.q=60/bpm;self.n=sec(self.q*beats*bars);self.space=space
        self.events=[];self.rng=np.random.default_rng(385+no)
        self.buf=np.zeros((self.n,2),dtype='float32')
    def time(self,b):
        # A gentle ritardando at phrase ends, periodic across the join.
        return b*self.q+.021*np.sin(2*np.pi*b/(self.beats*4))-.012*np.sin(2*np.pi*b/self.beats)
    def play(self,inst,b,t,m,d,g,offset=0):
        if isinstance(m,str):m=midi(m)
        k=b*self.beats+t
        onset=self.time(k)+offset+self.rng.normal(0,.0098)+(inst=='p')*.008
        g*=self.rng.uniform(.93,1.072)*(1+.045*math.sin(2*math.pi*k/self.beats/5.5))
        g*=.91 if m<44 else (1 if m<67 else .92)
        self.events.append((round(onset,5),inst,m,round(d*self.q,4),round(g,4)))
    def chord(self,inst,b,t,pitches,d,g,roll=.025):
        if isinstance(pitches,str):pitches=notes(pitches)
        for j,m in enumerate(pitches):self.play(inst,b,t,m,d,g*(.93**j),j*roll)
    def line(self,inst,b,mel,g,shift=0):
        # Entries in each bar are onset/pitch/sustain. Dashes denote a rest.
        if mel=='-':return
        for i,n in enumerate(mel.split()):
            t,key,d=n.split('/')
            self.play(inst,b,float(t),midi(key)+shift,float(d),g*[1,.87,.94,.83,.9,.81,.77][i])
    def render(self):
        for time,inst,m,length,gain in sorted(self.events):
            x=sample(inst,m)
            hold=length*self.rng.uniform(.953,1.045)
            release=.64 if inst=='p' else .295
            x=x[:sec(hold+release)]
            t=np.arange(len(x))/R
            x=filt(x,(2350+3450*gain if inst=='g' else 2010+3360*gain))
            fade=np.exp(-np.maximum(t-hold,0)*(5.1/release))*env((t[-1]-t)/.031)
            fade*=env(t/(.0038 if inst=='g' else .006))
            pos=sec(time)%self.n
            pan=(.136 if inst=='g' else -.104)+(m-57)*.0041
            y=x*fade[:,None]*np.sqrt([1-pan,1+pan])*gain
            end=min(len(x),self.n-pos)
            self.buf[pos:pos+end]+=y[:end]
            if end<len(x):self.buf[:len(x)-end]+=y[end:]
        mix=filt(np.vstack([self.buf[-R:],self.buf]),56,'highpass')[R:]
        # 程序生成一间小琴房。圆周卷积将前一轮残响放回开头，避免切掉吉他和钢琴的余韵。
        base=mix.mean(axis=1);rt=[1.85,1.5,2.5,1.44][self.no-1]
        t=np.arange(sec(rt))/R
        for ch in (0,1):
            h=self.rng.normal(size=t.size)*env((t-.019)/.032)*np.exp(-6.91*t/rt)
            h=filt(filt(h,208,'highpass'),4300)
            h=h/(np.linalg.norm(h)+1e-9)
            for ms,a in zip([13,22,41,58,77],[.35,-.23,.22,.14,-.1]):h[sec(ms*.001+self.rng.uniform(-.003,.003))]+=a
            wet=ss.fftconvolve(base,h)
            wet[:len(t)-1]+=wet[self.n:]
            mix[:,ch]+=wet[:self.n]*self.space
        # 在第一拍前选双声道同时过零的低能量点，避开编码器边界上的拨弦瞬态。
        candidates=mix[-sec(.14):-sec(.043)]
        cost=np.max(np.abs(candidates),axis=1)+np.linalg.norm(np.gradient(candidates,axis=0),axis=1)*.85
        preroll=sec(.14)-np.argmin(cost)
        mix=np.roll(mix,preroll,axis=0)
        # 保留自然力度，在 -20 LUFS 附近控制曲间音量。
        mix=np.tanh(.25*mix/(rms(mix)*2.3))
        name='M%d'%self.no;master=Path(name+'.wav')
        sf.write(master,mix,R,'PCM_24')
        stats=sp.run(['ffmpeg','-nostats','-hide_banner','-i',master,'-af','ebur128=peak=true','-f','null','-'],stderr=sp.PIPE,text=True).stderr
        loud=float(re.findall(r'I:\s*([-0-9.]+) LUFS',stats)[-1])
        mix*=min(10**((-20-loud)/20),.831/np.max(abs(mix)))
        sf.write(master,mix,R,'PCM_24')
        sp.run(['ffmpeg','-loglevel','error','-y','-i',master,'-b:a','192k','-map_metadata','-1',folder/(name+'.mp3')],check=True)
        Path(name+'-notes.json').write_text(json.dumps(dict(bpm=self.bpm,beats=self.beats,bars=self.bars,frames=self.n,preroll=int(preroll),events=sorted(self.events)),indent=1))
        print(name,len(self.events),self.n/R,'peak',np.max(abs(mix)),'join',abs(mix[0]-mix[-1]),flush=True)

def sunlight():
    # 窗边的晴天 · D。上行三度动机，第二段移到下属和弦，尾段转成吉他应答。
    a=Take(1,74,4,24,.22)
    chords={
      'D':'D3 A3 D4 F#4 E4','A/C#':'C#3 A3 C#4 E4 B3','Bm':'B2 F#3 A3 D4 F#4',
      'Bm/A':'A2 F#3 B3 D4 A3','G':'G2 D3 G3 B3 A3','D/F#':'F#2 D3 A3 D4 F#4',
      'Em':'E2 B2 G3 B3 D4','A':'A2 E3 A3 C#4 E4','F#m':'F#2 C#3 A3 C#4 E4',
      'As':'A2 E3 G3 D4 A3','G6':'G2 D3 E3 B3 D4','D/A':'A2 F#3 A3 D4 E4'}
    seq='D A/C# Bm Bm/A G D/F# Em A G F#m Em D G Bm Em As D A/C# Bm F#m G D/F# Em A'.split()
    tune=[
      '.5/F#4/1 1.5/A4/.45 2/B4/1.25 3.5/A4/.48','0/E4/2.3 2.75/D4/.24 3/E4/.47 3.5/F#4/.5',
      '0/A4/1.4 1.5/F#4/.5 2/D4/1.32 3.5/E4/.46','0/F#4/2.9',
      '.5/B4/.9 1.5/A4/.48 2/G4/1 3/D4/.86','0/A4/1.48 1.5/F#4/.49 2/E4/.74 3/D4/.79',
      '0/B3/1 1/D4/.5 1.5/E4/1.38 3/G4/.75','0/E4/2.34 3/A4/.45 3.5/B4/.47',
      '0/D5/1.96 2/B4/.9 3/A4/.83','0/C#5/1.45 1.5/A4/.4 2/F#4/1.72',
      '.5/G4/.86 1.5/A4/.45 2/B4/.85 3/E5/.55 3.5/D5/.47','0/A4/2.55 3/F#4/.46 3.5/A4/.45',
      '0/B4/1.45 1.5/D5/.5 2/B4/1.09 3.5/G4/.5','0/F#4/1.39 1.5/E4/.49 2/D4/1.55',
      '0/E4/1.5 1.5/G4/.5 2/F#4/.7 3/E4/.69','0/D4/1.9 2/C#4/1.15',
      '.5/F#4/.82 1.5/A4/.5 2/B4/.91 3/D5/.48 3.5/A4/.5','0/E4/1.97 2.5/A4/.43 3/E4/.82',
      '0/F#4/1.5 1.5/D4/.47 2/B3/.97 3/D4/.75','0/C#4/2.54',
      '.5/B4/1 1.5/A4/.49 2/G4/.98 3/B4/.61','0/A4/1.52 1.5/E4/.5 2/F#4/1.4',
      '0/E4/1 1/G4/.51 1.5/F#4/.35 2/D4/1.55','0/C#4/1.7 2/E4/1.47']
    for b,name in enumerate(seq):
        c=notes(chords[name]);l=[1,.92,1,.82,.93,.86,.82,.78][b%8]*(1.08 if 8<=b<14 else 1)
        gpattern=[[0,1,2,3,None,2,4,1],[0,None,1,2,3,2,1,None],[0,1,2,None,4,3,2,1],[0,None,2,3,1,2,None,None]][b%4]
        if b in [7,15,23]:gpattern=[0,1,2,3,None,1,2,None] if b!=23 else [0,1,2,3,None,1,None,None]
        for j,i in enumerate(gpattern):
            if i is None:continue
            a.play('g',b,j*.5,c[i],.38 if b==15 and i==3 else 2.85 if i==0 else min(1.34,4.06-j*.5),l*[.555,.32,.345,.373,.353,.287,.264,.291][j])
        if b%2==0 or b in [9,11,13,21]:
            a.play('p',b,0,c[0]-12 if c[0]>45 else c[0],3.38,.25)
        if 8<=b<16 or b in [3,17,19,22]:
            a.chord('p',b,1.12,c[1:3],2.57,.205)
        a.line('p' if not 16<=b<20 else 'g',b,tune[b],.72*l)
        if b in [3,7,11,19,23]:
            a.line('g' if b!=19 else 'p',b,['2.5/A3/.5 3/D4/.5 3.5/F#4/.49','2/E4/.56 2.75/G4/.25','2/D4/.49 2.5/E4/.5','2/E4/.49 2.5/F#4/.49 3/A4/.94','2.5/B3/.65 3.5/A3/.52'][[3,7,11,19,23].index(b)],.4)
    a.render()

def waltz():
    # 藤篮小圆舞 · G，吉他主唱，钢琴在三拍里交替留出第二、三拍。
    a=Take(2,84,3,32,.19)
    chords={'G':'G2 D3 B3 D4','D':'D3 A3 C4 F#4','Em':'E2 B2 G3 B3','C':'C3 G3 C4 E4',
        'Am':'A2 E3 G3 C4','Bm':'B2 F#3 A3 D4','G/B':'B2 D3 G3 B3','D/F#':'F#2 D3 A3 C4',
        'B7':'B2 F#3 A3 D#4','G/D':'D3 G3 B3 D4','E':'E2 B2 G#3 D4','Cm':'C3 G3 C4 Eb4'}
    seq='G D/F# Em Bm C G/B Am D G D/F# Em B7 C G/D D G C D Bm Em Am D G E Am D Bm Em C G/B Am D'.split()
    melody=[
      '0/B4/.93 1/A4/.41 1.5/G4/.41 2/D4/.81','0/F#4/1.81 2/A4/.45 2.5/B4/.43',
      '0/G4/.85 1/E4/1.38 2.5/D4/.42','0/F#4/1.82 2/D4/.86',
      '0/E4/1.17 1.5/G4/.46 2/C5/.87','0/B4/1.35 1.5/G4/.41 2/D4/.71',
      '0/C4/.83 1/E4/.86 2/B4/.74','0/A4/1.53 2/D4/.4 2.5/G4/.47',
      '0/B4/.96 1/A4/.42 1.5/G4/.39 2/D5/.77','0/A4/1.91 2/F#4/.82',
      '0/E4/.83 1/G4/.5 1.5/A4/.46 2/B4/.89','0/F#4/1.4 1.5/D#4/.4 2/B3/.79',
      '0/E4/.9 1/G4/.87 2/C5/.82','0/B4/1.29 1.5/G4/.38 2/D4/.83',
      '0/F#4/.8 1/E4/.47 1.5/D4/.47 2/A4/.73','0/G4/2.27',
      '.5/E5/.38 1/D5/1.02 2/C5/.79','0/A4/1.35 1.5/B4/.44 2/D5/.75',
      '0/F#5/.86 1/D5/1.5','0/B4/1.4 1.5/G4/.45 2/E4/.73',
      '0/A4/.88 1/C5/.89 2/B4/.94','0/A4/.81 1/F#4/.48 1.5/G4/.45 2/A4/.82',
      '0/B4/1.71 2/D5/.75','0/B4/1.41 1.5/G#4/.47 2/E4/.86',
      '0/C5/1.42 1.5/B4/.48 2/A4/.87','0/F#4/.92 1/A4/.96 2/D5/.84',
      '0/B4/.74 1/F#4/.82 2/D4/.84','0/E4/1.69 2/B3/.84',
      '0/C4/.95 1/E4/.5 1.5/G4/.49 2/B4/.81','0/G4/1.35 1.5/D4/.48 2/B3/.82',
      '0/A3/.85 1/C4/.92 2/E4/.71','0/D4/1.53 2/F#4/.41 2.5/A4/.43']
    for b,name in enumerate(seq):
        c=notes(chords[name]);lead='p' if 16<=b<24 else 'g';sub='p' if lead=='g' else 'g'
        l=[1,.963,.88,.84,.975,.91,.932,.83][b%8]
        a.line(lead,b,melody[b],l*.784)
        a.play(sub,b,0,c[0],1.9,.54*l)
        a.chord(sub,b,1,c[1:3] if b%3 else c[1:],.78,.31*l,.026)
        if b%4!=3:a.chord(sub,b,2,c[2:] if b%2 else c[1:3],.61,.258*l,.022)
        elif b!=31:a.play(sub,b,2,c[1],.76,.28*l)
        if b%4 in (0,2):a.play('g',b,.035,c[1],1.22,.265)
        if b in [1,7,11,15,19,23,27,31]:a.play(sub,b,2.52,notes(chords[seq[(b+1)%32]])[0]+12,.42,.29)
        if b in (15,19,27):a.chord('p',b,1.07,c[2:],1.53,.237)
    a.render()

def rain():
    # 雨后的信 · 四拍，F 大调与 d 小调。错开琴与吉他的回答，长音间留白。
    a=Take(3,62,4,20,.329)
    chords={
        'Dm':'D3 A3 C4 F4 A4','C':'C3 G3 C4 E4 G4','Bb':'Bb2 F3 A3 D4 F4',
        'F/A':'A2 F3 A3 C4 F4','Am':'A2 E3 G3 C4 E4','Gm':'G2 D3 Bb3 D4 F4',
        'Cs':'C3 G3 Bb3 D4 F4','F':'F2 C3 A3 C4 E4','C/E':'E2 C3 G3 C4 E4',
        'A7':'A2 E3 G3 C#4 E4','Em7b5':'E2 Bb2 G3 Bb3 D4','Bb6':'Bb2 F3 G3 D4 F4'}
    seq='Dm C Bb F/A Gm Dm Bb A7 F C/E Dm Am Bb F/A Gm Cs Bb Am Gm A7'.split()
    top=['0/A4/2.2 2.5/F4/.5 3/E4/.89','0/G4/2.86',
         '.5/F4/.95 1.5/D4/.48 2/C4/1.49','0/A3/1.7 2.5/C4/.5 3/F4/.92',
         '0/D4/1.25 1.5/Bb3/.47 2/A3/.91 3/Bb3/.96','0/C4/1.34 1.5/D4/.49 2/F4/1.7',
         '.5/F4/.5 1/A4/1.88 3/D5/.82','0/C#5/2.2 3/E4/.95',
         '0/A4/1.87 2/C5/.92 3/F5/.89','0/E5/1.42 1.5/D5/.49 2/G4/1.5',
         '0/F4/.95 1/A4/1.46 2.5/D5/.4 3/C5/.83','0/E4/2.58',
         '.5/F4/.5 1/A4/.5 1.5/Bb4/.4 2/D5/1.5','0/C5/1.25 1.5/G4/.45 2/A4/1.63',
         '0/Bb4/1.39 1.5/A4/.51 2/G4/1 3/D4/.69','0/F4/1.4 1.5/D4/.44 2/C4/1.61',
         '0/D4/1.64 2/A3/1.81','0/C4/.94 1/E4/1.47 2.5/C4/.5 3/A3/.81',
         '0/Bb3/1.35 1.5/D4/.48 2/G4/1.45','0/E4/1.94 2/C#4/1.49']
    answers={0:'3.5/A3/.49',1:'1.5/C4/.53 2/E4/.84 3/G4/.51 3.5/E4/.51',2:'3/Bb3/1',
        3:'.5/C4/.86 1.5/A3/.88',4:'2.5/D4/1.47',5:'3/A3/.45 3.5/D4/.49',
        7:'1.5/A3/.44 2/C#4/.49 2.5/E4/.72',8:'.5/C4/.7 1.5/F4/.55',
        9:'2.5/E4/.92',10:'3/A3/.96',11:'1.5/G3/.47 2/C4/.5 2.5/E4/.44 3/G4/.8',
        12:'3/F4/.52 3.5/D4/.42',13:'2.5/C4/.5 3/F4/.74',15:'2/G3/.53 2.5/Bb3/.51 3/E4/.91',
        16:'1.5/F4/.46 2/A4/1.46',17:'3.5/E4/.5',18:'1/Bb3/.74 2/D4/1.34',19:'3/E4/.81'}
    for b,name in enumerate(seq):
        c=notes(chords[name]);piano=b<4 or 8<=b<16
        l=[1,.86,.91,.78,.94,.88,1.03,.79][b%8]
        a.play('p',b,0,c[0]-(12 if c[0]>=46 else 0),3.7,.405*l)
        a.play('g',b,.48 if b%3 else 0,c[1],2.28,.338)
        if b%2==0:a.chord('p',b,1.01,c[1:3],2.85,.203,.083)
        else:a.play('p',b,.98,c[2],2.41,.237)
        a.line('p' if piano else 'g',b,top[b],.697*l)
        if b in answers:a.line('g' if piano else 'p',b,answers[b],.396*l)
        if b in [1,6,8,9,10,12,14,16]:a.chord('g',b,2.03,c[1:3],1.74,.22,.041)
    a.render()

def citrus():
    # 柚子苏打 · C，低音落在一、三拍，柔和的切分和弦与钢琴对话。
    a=Take(4,86,4,24,.183)
    chord={
      'C':'C3 G2 E3 B3 D4','A':'A2 E3 G3 C#4 E4','Dm':'D3 A2 F3 C4 E4',
      'G':'G2 D3 F3 B3 E4','Em':'E2 B2 G3 D4 F#4','Am':'A2 E3 G3 C4 E4',
      'F':'F2 C3 A3 C4 E4','Fm':'F2 C3 Ab3 C4 D4','E':'E2 B2 G#3 D4 F4',
      'C/E':'E2 C3 G3 B3 D4','G9':'G2 D3 F3 B3 D4','D':'D3 A2 F#3 C4 E4',
      'Bm':'B2 F#3 A3 D4 F#4','Gs':'G2 D3 F3 A3 C4'}
    seq='C Am Dm G Em A Dm G9 F Fm Em Am Dm D Gs G C Am Dm G Em A Dm G9'.split()
    top=['.5/E4/.44 1/G4/.78 2/B4/.5 2.5/A4/.77 3.5/G4/.49','0/E4/1.46 2/C4/.4 2.5/E4/.94',
      '.5/F4/.56 1/A4/.82 2/C5/.35 2.5/A4/.77 3.5/F4/.48','0/E4/1.16 1.5/D4/.86 3/B3/.62',
      '0/B4/.77 1/A4/.46 1.5/G4/1.33 3/E4/.79','0/C#4/.87 1/E4/.45 1.5/G4/.94 3/A4/.48 3.5/C#5/.43',
      '0/C5/1 1/A4/.45 1.5/F4/.74 2.5/E4/.39 3/D4/.88','0/B3/.92 1/D4/1.54',
      '.5/A4/1.36 2/G4/.45 2.5/E4/1.05','.5/Ab4/1.26 2/G4/.44 2.5/D4/1.02',
      '0/G4/.89 1/B4/.45 1.5/D5/.95 3/B4/.82','0/C5/1.54 2/E4/.5 2.5/G4/.47 3/A4/.83',
      '0/F4/.83 1/A4/.42 1.5/C5/1.25 3/A4/.58','0/E4/.8 1/F#4/.43 1.5/A4/.69 2.5/C5/1.32',
      '0/D5/1.24 1.5/C5/.92 3/A4/.81','0/B4/1.35 1.5/G4/1.42',
      '.5/E4/.47 1/G4/.85 2/B4/.45 2.5/A4/.74 3.5/G4/.45','0/E4/.98 1/C4/.39 1.5/E4/.8 2.5/G4/.51 3/C5/.76',
      '0/A4/.88 1/F4/.44 1.5/E4/.77 2.5/F4/.37 3/D4/.87','0/B3/1.24 1.5/D4/.4 2/E4/1.56',
      '.5/G4/.53 1/B4/.82 2/D5/.46 2.5/B4/1.3','0/A4/.97 1/G4/.42 1.5/E4/.86 2.5/C#4/.39 3/E4/.75',
      '0/F4/.88 1/A4/.44 1.5/E4/1.35 3/C4/.68','0/D4/1.16 1.5/B3/.66 3/G3/.87']
    for b,name in enumerate(seq):
        c=notes(chord[name]);l=[1,.88,.97,.84,1,.9,.93,.78][b%8]
        a.play('g',b,0,c[0],1.25,.503*l)
        a.play('g',b,2.016,c[1],1.02,.416*l)
        pts= [(0,.91),(1.5,.58),(3,.73)] if b%2==0 else [(.5,.68),(2,.88),(3.5,.38)]
        if b in [7,15,23]:pts= [(.49,.88),(1.51,1.23)]
        if b in [8,9,10,11]:pts= [(0,1.31),(2.5,.94)]
        for j,(t,d) in enumerate(pts):
            a.chord('p' if 8<=b<12 else 'g',b,t,c[2:5] if j!=1 or b%2 else c[2:4],d,(.24 if j==0 else .208)*l,.014)
        a.line('g' if 8<=b<12 else 'p',b,top[b],l*.692)
        if b in [0,3,5,8,9,12,16,18,20,22]:a.play('p',b,.06,c[0],2.23,.237)
        if b in (3,7,15,23):a.line('g',b,'2.5/D4/.38 3/G3/.76' if b in [7,15,23] else '3/D4/.68',.355)
    a.render()

if __name__=='__main__':
    for s in (sys.argv[1:] or '1234'):[sunlight,waltz,rain,citrus][int(s)-1]()
