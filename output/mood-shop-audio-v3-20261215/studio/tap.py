"""A single dry, low, repeatable finger contact. Both listening modes use the same PCM."""
import numpy as np, scipy.signal as ss, soundfile as sf
from pathlib import Path
R=44100
def soft(x):return .5-.5*np.cos(np.pi*np.clip(x,0,1))
def level(x):return float(20*np.log10(np.max(abs(x))))
t=np.arange(round(R*.091))/R
# A very short pitch settling motion; no gliding up, no bell or echo.
phi=2*np.pi*(203*t+56*.0078*(1-np.exp(-t/.0078))+9*.029*(1-np.exp(-t/.029)))
env=soft(t/.0036)*np.exp(-t/.026)*soft((.090-t)/.029)
body=np.sin(phi)+.355*np.sin(phi*2+.36)*np.exp(-t/.059)+.094*np.sin(3*phi-.24)*np.exp(-t/.027)
n=ss.sosfilt(ss.butter(2,[205,913],fs=R,btype='bandpass',output='sos'),np.random.default_rng(69).normal(size=len(t)))
contact=n/np.std(n)*.081*soft(t/.0018)*np.exp(-t/.0058)
y=ss.sosfilt(ss.butter(2,1150,fs=R,output='sos'),env*body+contact)
y*=soft((t[-1]-t)/.003)
y*=10**(-16.9/20)/np.max(abs(y))
sf.write('../preview/P.wav',np.column_stack([y,y]),R)
y,r=sf.read('../preview/P.wav');y=y[:,0]
x=np.zeros(round(R*3.22))
for s in [.12,.88,1.38,1.75,2.11,2.68]:
 i=round(s*R);x[i:i+len(y)]=y
sf.write('../clicks.wav',np.column_stack([x,x]),R)
spectrum=abs(np.fft.rfft(y,R))**2
print('ms',len(y)/R*1000,'peak',level(y),'rms strongest 40ms',10*np.log10(np.convolve(y*y,np.ones(1764)/1764,'valid').max()),'hz',np.argmax(spectrum),'power below 800Hz',spectrum[:801].sum()/spectrum.sum())
