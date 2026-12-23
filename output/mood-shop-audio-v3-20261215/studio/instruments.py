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

@lru_cache(None)
def strings(kind,key):
    piano=kind=='keys'
    x=patch(4 if piano else 0,key).copy()
    t=np.arange(len(x))/R
    if piano:
        x=tone(x,[(60,-18),(140,-3),(330,0),(470,-2),(660,-6),(1000,-12),(1600,-18),(2400,-26),(5500,-37)])
        x*=np.exp(-.66*t)[:,None]
    else:
        # Soft, close nylon. Mellow the bridge noise without slowing down the pluck.
        x=tone(x,[(55,-18),(130,-2),(245,1),(455,.6),(620,-1),(1070,-3.2),(1570,-4.8),(2700,-7),(4500,-9),(7800,-17),(11000,-21)])
        x*=np.exp(-.43*t)[:,None]
        if kind=='chop':x=filt(x,2450);x*=np.exp(-2.3*t)[:,None]
    return x/rms(x[val(.012):val(.165)])
def noise(rng,t,a,b):
    x=filt(rng.normal(size=len(t)),[a,b],'bandpass')
    return x/rms(x)
def drum(kind,rng):
    # Layered quiet kit. No clock, click or other metronome track.
    d={'kick':.309,'brush':.295,'skin':.207,'sand':.113,'tap':.159,'open':.18,'drag':.281,'muted':.074}[kind]
    t=np.arange(val(d))/R;u=t/d
    v=rng.uniform(.97,1.03)
    if kind=='kick':
        p=2*pi*(58*t+53*.021*(1-np.exp(-t/.021))+46*.004*(1-np.exp(-t/.004)))*v
        y=(np.sin(p)+.3*np.sin(2*p+.16)+.074*np.sin(3*p))*np.exp(-t/.079)
        y+=.086*noise(rng,t,170,1030)*np.exp(-t/.018)
        y=np.tanh(1.25*y)*sstep(t/.0037)
    if kind=='brush':
        p=2*pi*v*(207*t+.585*(1-np.exp(-t/.015)))
        ring=(np.sin(p)+.48*np.sin(1.63*p+.6)+.23*np.sin(2.25*p))*np.exp(-t/.035)
        dust=noise(rng,t,310,2870)+.317*noise(rng,t,2220,6840)
        y=(ring*.48+dust*(.36*np.exp(-t/.046)+.14*np.exp(-t/.109))+.26*noise(rng,t,258,1170)*np.exp(-t/.032))*sstep(t/.005)
    if kind=='drag':
        y=(noise(rng,t,490,3350)+.34*noise(rng,t,2000,5200))*np.sin(pi*u)**2
    if kind in ['sand','open']:
        # The sand inside a shaker moves as a group, with a softer return motion.
        strokes=np.zeros(len(u))
        for j in range(18):
            strokes+=rng.uniform(.04,.24)*np.exp(-((u-rng.uniform(.09,.65))/rng.uniform(.012,.06))**2)
        e=(u**1.68)*np.exp(-u*8.9)
        y=(noise(rng,t,2900,7900)+.48*noise(rng,t,1560,4700))*(.59+strokes)*e
    if kind in ['tap','skin']:
        f=355 if kind=='tap' else 178
        p=2*pi*v*(f*t+.34*(1-np.exp(-t/.012)))
        y=(np.sin(p)+.39*np.sin(1.5*p)+.43*np.sin(2.63*p+.09))*np.exp(-t/(.023 if kind=='tap' else .041))
        y+=noise(rng,t,520,2850)*.35*np.exp(-t/.016)
        y*=sstep(t/.0028)
    if kind=='muted':
        y=noise(rng,t,249,1620)*sstep(t/.003)*np.exp(-t/.012)
    y*=sstep((1-u)/.3)
    return y/rms(y[:val(.066)])
@lru_cache(None)
def lowString(p):
    # Wound string bass. The resonator contributes audible phone harmonics.
    f=hz(p)
    t=np.arange(val(1.46))/R
    a=patch(0,p+12).mean(axis=1)
    a=ss.resample_poly(a,2,1)
    a=filt(a[:len(t)],min(7.3*f,783))
    a/=rms(a[val(.02):val(.15)])
    ph=2*pi*f*(t+.00064*(1-np.exp(-t/.027)))
    x=sum(amp*np.sin(ph*h*(1+.000032*h*h)+.17*h)*np.exp(-t*dec) for h,amp,dec in [(1,1,1.6),(2,.63,2.9),(3,.325,4.4),(4,.18,6),(5,.101,8)])
    # Keep phases reinforcing in the body of each note.
    ln=min(len(x),len(a))
    x[:ln]+=a*.235*np.sign(np.dot(x[:val(.1)],a[:val(.1)]))
    x=filt(x,740)
    return np.tanh(x*.9)
def electric(p,d):
    t=np.arange(val(d))/R
    phase=2*pi*hz(p)*t
    y=np.sin(phase+.245*np.sin(2*phase)*np.exp(-t*5.9))+.16*np.sin(2.001*phase+.03)*np.exp(-t*4.5)
    y*=np.exp(-1.31*t)*(.968+.032*np.cos(t*22))
    return y
class Band:
    def __init__(self,id,title,tempo,swing,bars=24):
        self.num=id;self.title=title;self.tempo=tempo;self.q=60/tempo
        self.bars=bars;self.swing=swing;self.n=val(bars*4*self.q)
        self.stems={k:np.zeros((self.n,2),dtype='float32') for k in ('lead','bass','guitar','keys','drums','accent')}
        self.rng=np.random.default_rng(6980+id);self.notes=[]
    def at(self,bar,beat):
        b=bar*4+beat
        # A laid back offbeat, but every chorus has exactly the same sample count.
        return self.q*(b+(self.swing-.50)*(1-np.cos(2*pi*b))/2)+.006*np.sin(b*pi/4)
    def insert(self,k,x,start,pan,amp):
        if x.ndim==1:x=x[:,None]
        x=x*np.sqrt([1-pan,1+pan])*amp
        i=val(start)%self.n;a=min(len(x),self.n-i)
        self.stems[k][i:i+a]+=x[:a]
        if a<len(x):self.stems[k][:len(x)-a]+=x[a:]
    def note(self,k,b,t,p,d,amp,sound,slip=0):
        p=midi(p) if isinstance(p,str) else p
        rng=self.rng
        start=self.at(b,t)+slip+rng.normal(0,.0048 if k=='bass' else .0069)
        duration=self.q*d*rng.uniform(.96,1.038)
        onset,release,pan={'lead':(.0045,.191,.056),'keys':(.022,.36,.338),'chop':(.004,.089,-.366),
          'bass':(.006,.116,-.026),'ep':(.014,.315,.31),'phrase':(.0038,.196,-.21)}[sound]
        if sound=='bass':x=lowString(p)
        elif sound=='ep':x=electric(p,duration+release)
        else:x=strings(sound,p)
        y=x[:val(duration+release)]
        rt=np.arange(len(y))/R
        env=sstep(rt/onset)*np.exp(-np.maximum(0,rt-duration)*5.33/release)*sstep((rt[-1]-rt)/.019)
        y=y*(env if y.ndim==1 else env[:,None])
        gain=amp*rng.uniform(.95,1.05)
        self.notes.append([k,b,t,p,d,sound,round(start,5),round(gain,4)])
        self.insert(k,y,start,pan,gain)
    def hit(self,b,t,kind,level,delay=0):
        rng=self.rng
        pan={'kick':0,'skin':.21,'tap':-.23,'brush':-.091,'drag':-.22,'sand':.325,'open':.325,'muted':-.37}[kind]
        dt=delay+rng.normal(0,.0034 if kind=='kick' else .0072)
        dt-=.017 if kind in ['sand','open'] else .003
        self.insert('drums' if kind in ['kick','brush'] else 'accent',drum(kind,rng),self.at(b,t)+dt,pan,level*rng.uniform(.945,1.062))
    def chord(self,b,t,pitches,d,loud,style):
        keys=style in ['keys','ep']
        roll=self.rng.uniform(.011,.022) if not keys else .018
        for j,p in enumerate(pitches):
            self.note('keys' if keys else 'guitar',b,t,p,d,loud*(1-.085*j),style,.012+roll*j)
        if not keys and d<.4:self.hit(b,t,'muted',.128*loud,.008)
    def melody(self,b,notes,amp=1):
        for row in notes.split():
            if row=='-':continue
            parts=row.split('/');t=float(parts[0]);p=parts[1];d=float(parts[2])
            vol=float(parts[3]) if len(parts)==4 else .83
            self.note('lead',b,t,p,d,vol*amp,'lead',.018)
    def printmix(self,gains):
        info={'title':self.title,'bpm':self.tempo,'bars':self.bars,'frames':self.n,'events':self.notes}
        def room(x,wet):
            # Wrap reflections at the measure boundary.
            dry=x.mean(axis=1)
            u=np.arange(val(1.09))/R
            for ch in (0,1):
                h=noise(self.rng,u,203,3380)*sstep((u-.017)/.033)*np.exp(-u*6.91)
                h/=np.linalg.norm(h)
                for offset,a in zip([.009,.016,.028,.045],[.4,-.3,.22,-.18]):h[val(offset+self.rng.uniform(0,.004))]+=a
                r=ss.fftconvolve(dry,h);r[:len(h)-1]+=r[self.n:]
                x[:,ch]+=wet*r[:self.n]
            return x
        db=lambda x:round(20*np.log10(rms(x)),2)
        for (k,x),dbTarget,wet in zip(self.stems.items(),gains,[.184,.036,.16,.23,.094,.1]):
            if not dbTarget:continue
            x*=10**(dbTarget/20)/rms(x)
            room(x,wet)
        x=sum(self.stems.values()).astype('float64')
        x=tone(x,[(16,-29),(41,-3),(62,0),(116,.3),(185,-.2),(302,-1),(466,-.55),(730,-1.1),(1210,-1.6),(2300,-2.5),(3460,-2),(6000,-1.6),(9100,-4),(17000,-16)])
        x=.845*np.tanh(x/.845)
        # Place the edit slightly ahead of the kick so the very first transient plays in full.
        z=x[-val(.124):-val(.090)]
        cut=val(.124)-int(np.argmin(abs(z).max(axis=1)+np.max(abs(np.gradient(z,axis=0)),axis=1)))
        x=np.roll(x,cut,axis=0);info['preroll']=cut
        name='M%d'%self.num
        path=Path(name+'.wav')
        sf.write(path,x,R,subtype='PCM_24')
        s=sp.run(['ffmpeg','-nostats','-hide_banner','-i',path,'-af','ebur128=peak=true','-f','null','-'],stderr=sp.PIPE,text=True,check=True).stderr
        loud=float(re.findall(r'I:\s*([-0-9.]+) LUFS',s)[-1])
        scale=min(10**((-19.8-loud)/20),.852/abs(x).max())
        x*=scale
        info['stem_levels_pre_master']={k:float(db(v)) for k,v in self.stems.items()}
        print(name,info['title'],self.n/R,info['stem_levels_pre_master'],'scale',round(scale,2),'peak',round(20*np.log10(abs(x).max()),2),flush=True)
        sf.write(path,x,R,subtype='PCM_24')
        # Four-bar melody solo, same notes, same order and level as in the ensemble.
        solo=np.roll(self.stems['lead'],cut,axis=0)[:val(self.q*16)]*scale
        solo[:val(.031)]*=np.linspace(0,1,val(.031))[:,None]
        solo[-val(.19):]*=np.linspace(1,0,val(.19))[:,None]
        sf.write(bank/(name+'-solo.wav'),solo,R)
        tag=credits if self.num==8 else 'Guitar: FreePats Spanish Classical Guitar, Roberto, CC0. Original arrangement and instrumental synthesis.'
        for f,save in [(path,dest/(name+'.mp3')),(bank/(name+'-solo.wav'),dest/('solo'+name+'.mp3'))]:
            sp.run(['ffmpeg','-loglevel','error','-y','-i',f,'-b:a','224k','-metadata','comment='+tag,'-metadata','title='+self.title,save],check=True)
        Path(name+'-notes.json').write_text(json.dumps(info,ensure_ascii=False))
