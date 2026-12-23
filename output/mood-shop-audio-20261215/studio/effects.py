from pathlib import Path
import numpy as np, scipy.signal as ss, soundfile as sf
import math,sys,shutil
pi=np.pi
R=44100
out=Path('../preview'); out.mkdir(exist_ok=True)
rng=np.random.default_rng(281)
def sec(n):return int(round(n*R))
def times(d):return np.arange(sec(d))/R
def rms(a):return np.sqrt(np.mean(a*a))
def smooth(t):return .5-.5*np.cos(pi*np.clip(t,0,1))
def band(a,lo,hi,n=2):
    return ss.sosfilt(ss.butter(n,[lo,hi],fs=R,btype='bandpass',output='sos'),a)
def noise(t,lo,hi):
    v=band(rng.normal(size=t.size),lo,hi)
    return v/rms(v)
def phase(f):return 2*pi/R*np.cumsum(f)
class Sound:
    def __init__(self,d):self.a=np.zeros((sec(d),2))
    def add(self,x,start,amp=1,pan=0):
        n=sec(start);x=x[:len(self.a)-n]
        self.a[n:n+len(x)]+=amp*x[:,None]*np.sqrt([1-pan,1+pan])
    def save(self,name,loud=-18,peak=-4,wet=.065):
        # Early reflections in a small room. Keep the very end of every cue silent.
        a=self.a;t=times(.167)
        if wet:
            for ch in range(2):
                h=noise(t,250,4100)*np.exp(-t*38)*smooth((t-.009)/.006)
                h/=np.linalg.norm(h)
                a[:,ch]+=wet*ss.fftconvolve(a[:,ch],h)[:len(a)]
        t=np.arange(len(a))/R
        a*= (smooth(t/.00035)*smooth((t[-1]-t)/.022))[:,None]
        a=ss.sosfilt(ss.butter(2,75,fs=R,btype='highpass',output='sos'),a,axis=0)
        m=sec(.09)
        power=np.cumsum(np.pad((a*a).mean(axis=1),(1,0)))
        loudest=np.sqrt(np.max((power[m:]-power[:-m])/m))
        a*=min(10**(loud/20)/loudest,10**(peak/20)/np.max(abs(a)))
        sf.write(out/(name+'.wav'),a,R)
        return a
    def wood(self,start,hz,gain=1,size=1,pan=0,soft=.5):
        t=times(.181*size);u=t/size
        modes=[(1,1,.022),(1.57,.42,.012),(2.31,.57,.016),(3.78,.36,.009),(5.06,.2,.007),(6.31,.14,.005)]
        a=sum(v*np.sin(2*pi*hz*k*(t+.00035*(1-np.exp(-u*250))))*np.exp(-u/d) for k,v,d in modes)
        a+=noise(t,1000,6600)*.42*np.exp(-u*270)+noise(t,140,1200)*.46*np.exp(-u*121)
        a+=.43*np.sin(2*pi*hz*.51*t)*np.exp(-u*60)
        self.add(a*smooth(u/(.0008+.0015*soft)),start,gain,pan)
    def tint(self,start,f,gain,d=.2,pan=0,bell=.16):
        t=times(d);p=2*pi*f*t
        a=np.sin(p)+bell*np.sin(2.002*p)*np.exp(-10*t)+bell*.39*np.sin(3.96*p)*np.exp(-16*t)
        self.add(a*smooth(t/.005)*np.exp(-t*5.4/d)*smooth((d-t)/.018),start,gain,pan)
    def drop(self,start,f,gain=1,d=.086,rise=1.71,pan=0,air=.12):
        t=times(d);v=t/d
        freq=f*(1+(rise-1)*(1-np.exp(-v*4.2))**1.65)
        p=phase(freq);a=np.sin(p)+.2*np.sin(p*2.01)+.05*np.sin(p*3.08)
        a+=air*noise(t,460,3700)*np.exp(-11*v)
        self.add(a*smooth(v/.066)*np.exp(-5.75*v)*smooth((1-v)/.2),start,gain,pan)
    def woosh(self,start,d,amp,low,high,p=.0):
        t=times(d);u=t/d
        self.add(noise(t,low,high)*np.sin(pi*u)**1.7,start,amp,p)
def pin(k):
    a=Sound([.115,.15,.128][k])
    if k==0:
        a.wood(.002,647,.73,.79);a.wood(.014,960,.13,.57);a.woosh(.003,.037,.035,2600,6200)
    elif k==1:
        a.drop(.003,493,.83,.085,1.8);a.tint(.021,1174,.18,.127);a.wood(0,860,.23,.45)
    else:
        a.woosh(0,.022,.18,1130,4700);a.wood(.003,365,.6,.6);a.drop(.016,810,.88,.086,.61)
    a.save('P'+str(k+1),-23,-7)
def basket(k):
    notes=[]
    for i in range(3):
        a=Sound(.26)
        f=[[428,534,641],[784,988,1175],[370,493,587]][k][i]
        if k==0:
            a.wood(.002,f,.7,.95);a.wood(.012,f*1.39,.17,.64)
            a.woosh(0,.063,.071,1100,3600);a.tint(.006,f,.37,.18)
        elif k==1:
            a.tint(.003,f,.68,.234,0,.24);a.wood(.002,f*.66,.38,.6);a.tint(.02,f*2,.078,.156)
        else:
            a.drop(0,f,.88,.095,1.52);a.wood(.004,327,.53,.85);a.woosh(.007,.079,.044,480,2790)
            a.drop(.039,f*1.48,.21,.068,1.41)
        notes.append(a.save('B%d-%d'%(k+1,i+1),-22,-7))
    a=Sound(.4)
    for i,n in enumerate(notes):a.a[sec(.07*i):sec(.07*i)+len(n)]+=n*(.83+i*.085)
    sf.write(out/('B%d.wav'%(k+1)),a.a,R)
def hole(k):
    a=Sound(.68)
    a.woosh(.009,.36,[.026,.02,.012][k],245,2050)
    if k==0:
        a.wood(.08,327,.58);a.wood(.205,414,.78,.88);a.wood(.381,492,1.16,1.34)
        a.wood(.421,753,.32,.56);a.wood(.453,815,.092,.39)
    elif k==1:
        a.wood(.083,430,.53);a.wood(.251,635,.62);a.tint(.272,1174,.19,.235)
        a.wood(.381,544,1.04,1.1);a.tint(.384,1568,.225,.283);a.tint(.458,1976,.085,.21)
    else:
        a.wood(.019,294,.78,1.5);a.woosh(.092,.15,.055,390,1400)
        for i in range(5):a.wood(.144+.047*i,357+i*26,.122+.023*i,.46)
        a.wood(.381,267,1.4,1.7);a.wood(.401,548,.6);a.wood(.477,629,.21,.55)
    a.save('H%d'%(k+1),-18,-4)
def broom(k,n):
    d=.13+.087*n+.24
    a=Sound(d)
    t=times(d);v=t/d
    # 拂过桌面的两次起伏。刷头扫到单格时，短促的刷毛摩擦和弹响由左向右。
    env=smooth(t/.14)*smooth((d-t)/.235)*(.7+.3*np.sin(4*pi*v-.82))
    grain=ss.sosfilt(ss.butter(1,53,fs=R,output='sos'),rng.normal(size=len(t)))
    env*=np.clip(1+.23*grain/rms(grain),.2,1.75)
    dry=noise(t,335,[1710,2550,1340][k])+.43*noise(t,1570,[5280,6980,3900][k])
    dry=env*dry
    a.add(dry,0,[.127,.11,.14][k])
    for j in range(int(d*285)):
        st=rng.uniform(.02,d-.06);p=st/d
        u=times(.04);fr=rng.uniform(860,4300)
        a.add(noise(u,.82*fr,1.17*fr)*np.exp(-155*u)*smooth(u/.001),st,
              env[sec(st)]*rng.uniform(.015,.114),.75*p-.375)
    for i in range(n):
        s=.13+.087*i
        p=.66*(i/(n-1)-.5)
        a.woosh(s-.037,.088,.117,1130,4210,p)
        if k==0:a.wood(s,421+28*i,.24,.55,p)
        elif k==1:a.drop(s,427+43*i,.32,.079,1.46,p)
        else:
            a.wood(s,280+31*i,.48,.65,p);a.wood(s+.017,679,.123,.55,p)
    if k==1:a.tint(d-.23,1397,.091,.23,.28)
    if k==2:a.woosh(d-.26,.255,.126,350,1280,.24)
    a.save('S%d-%d'%(k+1,n),-18.5,-5)
def dissolve(k):
    a=Sound(.89);impact=.89*.13
    f=[285,440,202][k]
    t=times(impact)
    a.add(np.sin(phase(1280-695*(t/impact)**2))*np.sin(pi*t/impact)**2,0,.11)
    a.drop(impact,f*1.22,1.08,.122,1.89);a.woosh(impact,.137,.091,780,5250)
    # .116 至 .712 秒液面下降。两层大小气泡，尾段留几颗轻微的水珠。
    a.woosh(.129,.67,[.031,.046,.019][k],620,4720)
    for j in range([61,98,48][k]):
        s=.125+.62*rng.beta(1.5,1.7)
        a.drop(s,rng.uniform(680,2100),rng.uniform(.015,.113),rng.uniform(.019,.052),rng.uniform(1.16,1.93),rng.uniform(-.42,.42))
    pats=[[(.2,1,.62),(.274,1.55,.41),(.355,.86,.86),(.414,1.1,.35),(.498,1.34,.81),(.61,.96,.69),(.69,1.65,.37),(.775,1.98,.26)],
          [(.189,1.37,.48),(.238,1.68,.26),(.311,1,.73),(.414,1.32,.64),(.482,1.76,.38),(.545,1.14,.57),(.629,1.53,.49),(.716,2,.33)],
          [(.22,.94,.86),(.329,1.27,.71),(.391,1.67,.29),(.493,1.04,.96),(.592,1.42,.64),(.667,1.13,.54),(.766,1.76,.56)]]
    for j,(s,h,g) in enumerate(pats[k]):
        a.drop(s,f*h,g,[.117,.084,.142][k],rng.uniform(1.5,2.43),(-1)**j*.16)
    if k==1:a.tint(.706,1568,.12,.181)
    a.save('D%d'%(k+1),-18,-4)
for k in range(3):
    pin(k);basket(k);hole(k);dissolve(k)
    for n in (5,6,7):broom(k,n)
for key,file in [('win','huanhu'),('loss','gameover')]:
    shutil.copyfile('../../../assets/bundles/effects/sound/sound_'+file+'.mp3',out/(key+'.mp3'))
