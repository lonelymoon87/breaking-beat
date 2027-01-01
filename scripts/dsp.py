from pathlib import Path
import json, subprocess as sp, numpy as np
from scipy import signal,optimize
from concurrent.futures import ThreadPoolExecutor
bp=json.load(open('docs/choreo-blueprint.json'))
fs=22050
def read(path):return np.frombuffer(sp.check_output(['ffmpeg','-loglevel','error','-i',str(path),'-ac','1','-ar',str(fs),'-f','f32le','-']),'<f')
def flux(pcm,lo=800,hi=9000):
 y=signal.sosfilt(signal.butter(3,[lo,hi],'bandpass',fs=fs,output='sos'),pcm)
 env=np.sqrt(np.mean(y[:len(y)//44*44].reshape(-1,44)**2,axis=1))
 return np.maximum(env-np.pad(env[:-5],(5,0)),0)
def estimate(pcm,target,band=(800,9000),multiple=1):
 d=flux(pcm,*band)
 spec=np.abs(np.fft.rfft(d,2**20)); freqs=np.fft.rfftfreq(2**20,44/fs)*60/multiple
 ix=signal.find_peaks(spec)[0]; ix=ix[(freqs[ix]>60)&(freqs[ix]<135)]
 top=ix[np.argsort(-spec[ix])[:5]]
 i=ix[np.argmax(spec[ix]*np.exp(-.5*((freqs[ix]-target)/6)**2))]
 bpm=freqs[i]
 t=np.arange(len(d))*44/fs
 peaks=signal.find_peaks(d,distance=32,height=np.percentile(d,85))[0]
 times=t[peaks]
 step=60/bpm
 hist,_=np.histogram(times%step,120,(0,step),weights=d[peaks])
 score=hist+np.roll(hist,1)+np.roll(hist,-1)
 phase=(score.argmax()+.5)*step/120
 for _ in range(4):
  idx=np.rint((times-phase)/step)
  ok=np.abs(times-phase-idx*step)<.026
  step,phase=np.polyfit(idx[ok],times[ok],1,w=np.sqrt(d[peaks][ok]))
 return round(60/step,4),round(phase%step,5),freqs[top].round(2)
catalog=json.load(open('src/tracks.json'))
def raw(i):return Path('assets/raw')/(catalog[i]['source']+'.mp3')
def measure(i,pcm,target):
 # Jazz rides emphasize eighth notes. Fit their frequency, then resolve
 # alternate eighths against bass attacks instead of the syncopated ride.
 if catalog[i]['source']=='neck-std-92-b':
  b,_,top=estimate(pcm,target,(1500,9000),2)
  step=60/b
  d=flux(pcm,35,130)
  t=signal.find_peaks(d,distance=100,height=np.percentile(d,95))[0]
  hist=np.histogram(t*44/fs%step,120,(0,step),weights=d[t])[0]
  k=sum(np.roll(hist,j) for j in range(-5,6)).argmax()
  phase=(k+.5)*step/120
  return b,phase,top
 return estimate(pcm,target)
if __name__=='__main__':
 for i,row in enumerate(catalog):
  print(i,raw(i),measure(i,read(raw(i)),bp['tracks'][row['slot']]['bpm']),flush=True)
