"""Original duo. Score grid: two pulses per cell, three subdivisions per pulse.
Renders exclusively from instrument note banks, without a reference recording."""
from functools import lru_cache
from pathlib import Path
import json, re, os, sys, subprocess as sp
import numpy as np, soundfile as sf, scipy.signal as ss
R=44100
bank=Path(os.environ.get('BANK','.'))
dest=Path('../preview')
pi=np.pi
def hz(p): return 440*2**((p-69)/12)
def midi(k): return 12*(int(k[-1])+1)+'C D EF G A B'.index(k[0])+k.count('#')-k.count('b')
def val(t):return int(round(R*t))
def sstep(x):return .5-.5*np.cos(pi*np.clip(x,0,1))
def rms(x):return (np.mean(x*x)+1e-15)**.5
def filt(x,f,kind='lowpass',n=2):return ss.sosfilt(ss.butter(n,f,btype=kind,output='sos',fs=R),x,axis=0)
def tone(x,pts):
    n=len(x); f=np.fft.rfftfreq(n,1/R)
    gain=10**(np.interp(np.log(f+1),np.log(np.array(pts)[:,0]+1),np.array(pts)[:,1])/20)
    if x.ndim==2:gain=gain[:,None]
    return np.fft.irfft(np.fft.rfft(x,axis=0)*gain,n,axis=0)
def mapfiles(pat):
    return {midi(re.match('[A-G]#?[0-9]',f.stem)[0]):f for f in bank.glob(pat)}
banks={v:mapfiles('grand/v%d/package/audio/*.mp3'%v) for v in [4,7,10,13]}
banks[0]=mapfiles('SpanishClassicalGuitar-SFZ*/samples/*.flac')
credits='Piano: Salamander Grand Piano V3, Alexander Holm, CC BY 3.0 https://creativecommons.org/licenses/by/3.0/ https://archive.org/details/SalamanderGrandPianoV3 . Notes retuned, voiced and mixed. Guitar: FreePats Spanish Classical Guitar, Roberto, CC0.'
@lru_cache(None)
def patch(v,p):
    # Body and snap recorded at different hammer velocities. Keep the natural decay and stereo image.
    nearest=min(banks[v],key=lambda x: abs(x-p))
    if v==0 and p<46:nearest=45 if p>=43 else 40
    x,s=sf.read(banks[v][nearest],always_2d=True)
    x=x[:int(3.25*s)]
    if s!=R:x=ss.resample_poly(x,R,s,axis=0)
    n=max(0,np.argmax(np.max(abs(x),axis=1)>np.max(abs(x))*.032)-val(.0045 if v else .0028))
    x=x[n:]
    y=x[:val(.63)];q=np.abs(np.fft.rfft(y*np.hanning(len(y))[:,None],R*5,axis=0)).sum(1)
    F=hz(nearest)
    ix=np.arange(round(4.9*F),round(5.095*F))
    measured=ix[q[ix].argmax()]/5
    shift=hz(p)/measured
    x=ss.resample(x,round(len(x)/shift),axis=0)
    y=x[:,0];z=x[:,-1]
    # The spaced pair sometimes has a strongly out-of-phase fundamental. Use a stable centre on phone speakers.
    if v:
        mid=.63*y+.37*z
        side=(z-y)/2
        r=val(.22)
        if rms(mid[:r])<.6*rms(y[:r]):mid=.84*y+.16*z
        side=side-np.dot(side[:r],mid[:r])/np.dot(mid[:r],mid[:r])*mid
        side*=min(.92,.48*rms(mid[:r])/rms(side[:r]))
        x=np.column_stack([mid-side,mid+side])
    else:x=np.repeat(x[:,:1],2,axis=1)
    x=filt(x,63 if not v else 123,'highpass',2)
    return x
def component(x,h,f,ratio):
    y=filt(x,[f*h*.948,f*h*1.052],'bandpass',2)
    return y*(ratio/(rms(y[val(.022):val(.172)])+1e-6))
@lru_cache(None)
def instrument(kind,p,v):
    x=patch(v,p).copy();f=hz(p)
    t=np.arange(len(x))/R; mono=x.mean(axis=1)
    if kind=='p':
        # Front-of-note bell and a softer, rounder tail. Register changes colour, not just pitch.
        x/=rms(x[val(.015):val(.171)])
        if p>=60:
            u=.091 if p>74 else .155
            h2=component(mono,2,f,u)
            h3=component(mono,3,f,.14 if 68<=p<=73 else .033)
            x+=(h2+h3)[:,None]*np.exp(-1.25*t[:,None])
        x=tone(x,[(45,-20),(146,-6),(265,-1),(550,0),(910,0),(1500,1.5),(2400,-4),(3900,-8),(6700,-16),(12500,-32)])
        x*=np.exp(-.4*t[:,None])
    elif kind=='b':
        # Thumbed nylon low strings: keep the fundamental above the phone cutoff and damp the upper partials.
        x=tone(x,[(40,-13),(.75*f,0),(f,3),(f*1.48,0),(2*f,-8),(3.1*f,-10),(5.6*f,-14),(1800,-16),(3200,-20),(12000,-26)])
        z=component(mono,1,f,.126)
        x+=z[:,None]
        x*=np.exp(-.42*t[:,None])
    else:
        x=tone(x,[(70,-12),(136,0),(260,1),(780,-1),(1450,-4),(2800,-5),(5100,-7),(14200,-11)])
        x*=np.exp(-.83*t[:,None])
    x/=rms(x[val(.009):val(.169)])
    return x.astype('float32')

class Duo:
    def __init__(self,num,bpm,seq,title,space=.125):
        self.num=num;self.title=title;self.space=space;self.step=60/bpm/3;self.bpm=bpm
        self.seq=seq.split(); self.size=len(self.seq)
        self.rng=np.random.default_rng(70311+num)
        self.n=val(self.size*6*self.step)
        self.mix=np.zeros((self.n,2));self.notes=[]; self.bal=[0,0,0];self.graces=[]
    def add(self,x,at,pan=0):
        n=val(at)%self.n
        if x.ndim==1:x=x[:,None]
        x=x*np.sqrt([1-pan,1+pan])
        i=min(len(x),self.n-n)
        self.mix[n:n+i]+=x[:i]
        if len(x)>i:self.mix[:len(x)-i]+=x[i:]
    def pos(self,b,t):
        j=(b*6+t)
        return j*self.step+.018*np.sin(j/48*2*pi)+.011*np.sin(j/24*pi*2)
    def finger(self,at,p,amp,slide=False):
        r=self.rng;d=r.uniform(.05,.108) if slide else r.uniform(.027,.064)
        t=np.arange(val(d))/R;u=t/d
        n=r.normal(size=len(t))
        y=filt(n,[820,4600],'bandpass',1)
        y=filt(y,3300)
        if slide:
            mod=np.cumsum(r.uniform(840,1460)*(1+.36*np.sin(3*u)))*2*pi/R
            y+=.14*np.sin(mod)*np.sin(u*pi*6)
        else:y+=.52*filt(n,[270,1040],'bandpass')+np.sin(2*pi*hz(p)*t)*.33
        self.add(y*np.sin(u*pi)**1.8*amp,at,-.35)
    def strike(self,b,t,k,p,beats,amp,delay=0,detune=.0):
        if isinstance(p,str):p=midi(p)
        rand=self.rng
        dt=self.pos(b,t)+delay
        dur=beats*self.step*rand.uniform(.942,1.048)
        if k=='p':
            v=13 if amp>.89 else 10 if amp>.61 else 7 if amp>.36 else 4
            release=.28 if beats>1.5 else .165
            spread=.168+(p-72)*.008;attack=.0021
        elif k=='b':
            v=0;release=.147;spread=-.182;attack=.0048
        else:
            v=0;release=.099 if beats<1.5 else .141;spread=-.485+.007*(p-57);attack=.0021
        y=instrument(k,p,v)
        nn=min(len(y),val(dur+release));u=np.arange(nn)/R
        speed=2**((rand.uniform(-1.65,1.65)+detune)/1200)
        indices=np.minimum(np.arange(nn)*speed,len(y)-1.01)
        whole=indices.astype('int32')
        y=y[whole]+(y[whole+1]-y[whole])*(indices-whole)[:,None]
        env=sstep(u/attack)*np.exp(-np.maximum(0,u-dur)*(5.3/release))*sstep((u[-1]-u)/.013)
        y*=env[:,None]
        amp*=rand.uniform(.907,1.077)
        if k=='p':
            amp*= (.74+amp*.35)*(1.12 if p<73 else .943)
        elif k=='g':
            amp*=1.165
        else:
            amp*=.93+.115*np.sin((b%8+.4)*np.pi/2)
        self.add(y*amp,dt,spread)
        self.notes.append([round(dt,5),k,p,round(dur,4),round(amp,4),v])
    def lead(self,b,phrase,vol=1.,k='p',transpose=0):
        # onset, note, length, intensity. A preceding lower-case g puts the phrase on the guitar.
        levels=(.84,.64,.77,.567,.62,.456,.64,.6)
        for j,item in enumerate(phrase.split()):
            if item=='-':continue
            z=item.split('/')
            time=float(z[0]);p=z[1];beats=float(z[2])
            instrumentName=k
            if p.startswith('g'):instrumentName='g';p=p[1:]
            loud=float(z[3]) if len(z)>3 else levels[j%8]
            start=self.rng.normal(.012,.016)+(time%3==2)*self.rng.uniform(-.018,.005)+.012*np.cos((b+j)*1.37)
            for idx,key in enumerate(p.split('+')):
                if '~' in key:
                    prev,key=key.split('~')
                    self.strike(b,time-.367,instrumentName,midi(prev)+transpose,.29,.38*vol,start)
                self.strike(b,time,instrumentName,midi(key)+transpose,beats,vol*loud*(.48 if idx else 1),start+.012*idx)
    def guitar(self,b,ch,pattern,vol=1):
        # Voicings are written low to high. The two lower notes are alternate bass notes.
        c=[midi(x) for x in ch.split()]
        for j,item in enumerate(pattern):
            t,key,d,a=item
            r=self.rng
            offset=(.024 if key in ('x','y','z') else .003)+r.normal(0,.010)
            if key in ('x','y','z'):
                group={'x':c[2:],'y':c[2:4],'z':c[-2:]}[key].copy()
                if t>=4:group.reverse()
                start=self.pos(b,t)+offset
                self.finger(start-.012,c[2],a*.26*vol)
                roll=r.uniform(.006,.016)
                for i,p in enumerate(group):self.strike(b,t,'g',p,d,a*vol*(1-.065*i),offset+i*roll)
                if d<=1.55:self.finger(start+d*self.step,c[2],.052*vol)
            else:
                self.strike(b,t,'b' if key<=1 else 'g',c[key],d,a*vol,offset)
        if b%4==3 and self.rng.random()<.8:
            self.finger(self.pos(b,5.4),c[0],.088*vol,True)
    def finish(self):
        n=self.n
        # Non-repeating early reflections and a very short piano-room tail. Tails wrap around the loop.
        orig=self.mix.copy();mono=orig.mean(axis=1)
        t=np.arange(val(1.03))/R
        for ch in range(2):
            h=self.rng.normal(size=len(t))*sstep((t-.012)/.031)*np.exp(-6.75*t)
            h=filt(filt(h,120,'highpass'),3410)
            h=h/np.linalg.norm(h)
            for off,gain in zip([.008,.015,.026,.041,.053],[.34,-.37,.29,.25,-.19]):
                h[val(off+self.rng.uniform(-.002,.002))]+=gain
            y=ss.fftconvolve(mono,h);y[:len(h)-1]+=y[n:]
            self.mix[:,ch]+=self.space*y[:n]
        x=self.mix
        mid=x.mean(axis=1)
        side=(x[:,0]-x[:,1])*.5
        side+=tone(side,[(20,-27),(100,-19),(155,-9),(311,-10),(599,-31),(1670,-31),(3100,-23)])
        x=np.column_stack([mid+side,mid-side])
        x=tone(x,[(25,-33),(65,-1.5),(109,.95),(166,.5),(242,.94),(316,-1.43),(413,1.57),(500,.9),(664,.4),(838,-1.18),(1160,-1.75),(1494,.7),(1920,0),(3100,-1),(4200,-1),(8000,-1),(14400,-7)])
        # Round only the rare loudest attacks. Retain the contrast between the piano and the left-hand answers.
        x/=rms(x)
        x=np.tanh(x*.062)/.062
        name='M'+str(self.num)
        # Move the edit point to a low-energy stereo zero crossing just before the first attack.
        z=x[-val(.112):-val(.040)]
        cut=val(.112)-np.argmin(abs(z).max(axis=1)+np.linalg.norm(np.gradient(z,axis=0),axis=1))
        x=np.roll(x,cut,axis=0)
        path=Path(name+'.wav')
        sf.write(path,x*.10,R,subtype='PCM_24')
        report=sp.run(['ffmpeg','-hide_banner','-nostats','-i',path,'-af','ebur128=peak=true','-f','null','-'],stderr=sp.PIPE,text=True,check=True).stderr
        loud=float(re.findall(r'I:\s*([-0-9.]+) LUFS',report)[-1])
        x*=min(.10*10**((-19.8-loud)/20),.872/np.max(abs(x)))
        sf.write(path,x,R,subtype='PCM_24')
        sp.run(['ffmpeg','-loglevel','error','-y','-i',path,'-b:a','224k','-metadata','comment='+credits,'-metadata','title='+self.title,dest/(name+'.mp3')],check=True)
        Path(name+'-notes.json').write_text(json.dumps(dict(title=self.title,bpm=self.bpm,frames=int(n),preroll=int(cut),events=sorted(self.notes)),ensure_ascii=False))
        print(name,self.title,len(self.notes),round(len(x)/R,3),round(20*np.log10(np.max(abs(x))),2),flush=True)
