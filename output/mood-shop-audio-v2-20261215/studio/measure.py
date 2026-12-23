import os,sys
import numpy as np, scipy.signal as sg, soundfile as sf
ns=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B']
def note(m):return ns[m%12]+str(m//12-1)
def stats(file):
    a,R=sf.read(file,always_2d=True)
    y=a.mean(axis=1);z=(a[:,0]-a[:,1])/2
    rms=lambda x:np.sqrt(np.mean(x*x))
    db=lambda x:np.round(20*np.log10(x+1e-10),2)
    print(file, 's',len(a)/R,'rms',db(rms(y)), 'side',db(rms(z)),'peak',db(np.max(abs(a))),'corr',round(np.corrcoef(a.T)[0,1],2))
    print('loudness diff',db(np.percentile(np.std(y[:len(y)//4410*4410].reshape(-1,4410),axis=1),[1,10,25,50,75,90,99])))
    for c,label in [(y,'mid'),(z,'side')]:
        f,p=sg.welch(c,R,nperseg=8192,scaling='density')
        lim=[30,80,130,185,260,360,520,750,1050,1480,2100,3000,4300,6500,9200,13000,19000]
        print(label,lim[:-1],np.round([10*np.log10(p[(f>=lo)&(f<hi)].sum()*R/8192+1e-11) for lo,hi in zip(lim[:-1],lim[1:])],1))
        peaks=sg.find_peaks(p)[0]
        print('main',[(round(f[i]),note(round(69+12*np.log2(f[i]/440)))) for i in peaks[np.argsort(-p[peaks])[:16]]])
    hop=176
    for c,label in [(y,'mid'),(z,'side')]:
        bands=[]
        for low,hi in [(55,230),(230,1580),(1580,4000),(4000,12000)]:
            fil=sg.sosfilt(sg.butter(3,[low,hi],btype='bandpass',fs=R,output='sos'),c)
            power=np.std(fil[:len(c)//hop*hop].reshape(-1,hop),axis=1)
            flux=np.maximum(0,np.diff(np.log(.001+power)))
            f=np.fft.rfftfreq(65536,hop/R)*60; spec=abs(np.fft.rfft(flux-flux.mean(),65536));ix=sg.find_peaks(spec*(f>42)*(f<800),distance=17)[0]
            print(label,low,[(round(f[j],1).item(),round(spec[j])) for j in ix[np.argsort(-spec[ix])[:7]]])
            on=sg.find_peaks(flux[:int(R/hop*8)],height=np.quantile(flux,.986),distance=12)[0];print('on',np.round(on*hop/R,3))
if __name__=='__main__':
    for file in sys.argv[1:]:stats(file)
