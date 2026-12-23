"""Three short contacts and two quieter alternate takes of each for rapid collection."""
from duo import *
rng=np.random.default_rng(525)
def air(t,l,h):
    y=filt(rng.normal(size=len(t)),[l,h],'bandpass')
    return y/rms(y)
def puff(t,d):
    return sstep(t/(d*.13))*sstep((d-t)/(d*.87))
def bump(t,f,drop,rate):
    return np.sin(2*pi*f*(t+drop*rate*(1-np.exp(-t/rate))))
def save(y,name):
    t=np.arange(len(y))/R
    y*=sstep(t[:,None]/.00135)*sstep((t[-1]-t[:,None])/.009)
    y=filt(y,118,'highpass')
    y*=min(.414/np.max(abs(y)),.076/rms(y[:val(.065)]))
    sf.write(dest/(name+'.wav'),y,R)
for alt in range(3):
    tag='' if not alt else '-'+str(alt+1)
    v=[1,1.059,.974][alt]
    # Fingertip damping a plucked string: two real guitar attacks smothered under the finger.
    t=np.arange(val(.096))/R
    p=instrument('g',[62,64,62][alt],0)[:len(t)]
    q=instrument('g',[69,71,67][alt],0)[:len(t)]
    y=filt(.84*p+.37*np.roll(q,val(.0029),axis=0),2600)*np.exp(-t[:,None]*57)
    y+=(.42*air(t,565,2980)*puff(t,.018)+.64*bump(t,322*v,.65,.012)*puff(t,.036))[:,None]
    save(y,'P1'+tag)
    # A curled paper corner under a thumb. Low thump, brief fibrous sound then a lighter release.
    t=np.arange(val(.083))/R
    x=np.zeros(len(t))
    for onset,d,h,level in [(0,.012,2820,.292),(.009,.026,1890,.192),(.024,.032,3960,.104)]:
        x+=level*air(t,360,h)*puff(t-onset,d)
    for j in range(16):
        x+=rng.uniform(.061,.19)*puff(t-rng.uniform(0,.032),rng.uniform(.001,.006))*air(t,700,4230)
    x+=.53*bump(t,283*v,.49,.009)*puff(t,.028)+.19*bump(t,589*v,1.12,.005)*puff(t-.007,.026)
    x+=.41*bump(t-.015,209*v,.64,.012)*puff(t-.015,.04)
    save(np.column_stack([x,x]),'P2'+tag)
    # Felted piano. The impact dominates. The little harmonics are allowed to bloom briefly after release.
    t=np.arange(val(.121))/R
    x=instrument('p',[76,79,74][alt],7)[:len(t)]
    x=filt(x,2480)*np.exp(-t[:,None]*38)
    x+=(.85*bump(t,287*v,.73,.011)*puff(t,.043)+.53*air(t,280,1380)*puff(t,.017))[:,None]
    save(x,'P3'+tag)
