"""Decode the deliverables. Locate original music and synthesized cue independently."""
import numpy as np, json,subprocess as sp
from pathlib import Path
from scipy import signal
sr=44100
def pcm(p):
 return np.frombuffer(sp.check_output(['ffmpeg','-loglevel','error','-i',str(p),'-ac','1','-ar',str(sr),'-f','f32le','-']),'<f')
def check(name,track):
 prefix='proof/verify-'+name
 meta=json.load(open(prefix+'.json'))
 streams=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',prefix+'.mp4']))['streams']
 assert [s['codec_name'] for s in streams]==['h264','aac'] and streams[0]['avg_frame_rate']=='60/1'
 assert 14<float(streams[0]['duration'])<16 and abs(float(streams[0]['duration'])-float(streams[1]['duration']))<.002
 # Read actual lit BEAT dots in the decoded 1280x800 video, independent of the rAF log.
 raw=sp.check_output(['ffmpeg','-loglevel','error','-i',prefix+'.mp4','-vf','crop=72:12:1014:240,format=gray','-f','rawvideo','-'])
 dots=np.frombuffer(raw,'u1').reshape(-1,12,4,18)[:,4:9,:,6:12].mean(axis=(1,3))
 y=pcm(prefix+'.mp4');music=pcm('assets/'+str(track)+'.mp3')
 # Reproduce only the signal path of the supplied recording to remove music
 # before searching for the original Web Audio metronome transient.
 w=2*np.pi*20000/sr;c=np.cos(w);alpha=np.sin(w)/(2*10**(-3/20))
 filtered=signal.lfilter(np.array([1-c,2-2*c,1-c])/2,[1+alpha,-2*c,1-alpha],music)*.74*.78
 diffs=[];events=[];deltas=[]
 for seg in meta['edits'][1:]:
  a=seg['source'];n=seg['frames']*735;start=seg['frame']*735
  off=round(sr*a);chunk=y[start:start+n];margin=round(.12*sr)
  t=off+margin
  corr=signal.correlate(chunk,filtered[t:off+n-margin],mode='valid')
  lag=np.argmax(corr)-margin
  diffs.append(round(float(lag*1000/sr),4))
  ref=filtered[max(0,off):off+n]
  residual=chunk-np.pad(ref,(max(0,-off),0))
  deltas.extend(seg['offsetMs'])
  for b in range(-4,120):
   dt=meta['zero']+b*meta['step']-a
   if dt<.033 or dt>n/sr-.12:continue
   cue=b<0
   f=(1240 if b==-1 else 846) if cue else (1048 if b%2 else (746 if b%4 else 920))
   end=680 if cue else 376
   x=np.arange(2600)/sr
   k=np.log(end/f)/.095
   v=.16 if cue else .00136*68
   click=np.sin(2*np.pi*f*np.expm1(k*x)/k)*np.where(x<.002,v*x/.002,v*(.00001/v)**((x-.002)/.093))
   j=round(dt*sr);window=residual[j-1280:j+1280+len(x)]
   cross=signal.correlate(window,click,mode='valid')
   ix=np.argmax(cross);offset=(ix-1280)/sr
   conf=cross[ix]/np.linalg.norm(click)/np.linalg.norm(window[ix:ix+len(x)])
   # First encoded rAF on or after the beat (BEAT number changes there).
   f0=next(i for i,e in enumerate(seg['offsetMs']) if i/60+e/1000>=dt)
   window=dots[start//735+f0-3:start//735+f0+4]
   first=next(i for i,row in enumerate(window) if row.max()>170 and row.argmax()==b%4)
   assert first==3,(name,b,first,window)
   events.append(dict(beat=b,clickMs=round(float(offset*1000),3),correlation=round(float(conf),3),visualMs=round(float((f0/60-dt-offset)*1000),3)))
 out=dict(track=track,musicLagMs=diffs,frameMaxMs=max(map(abs,deltas)),frameP95Ms=round(float(np.percentile(np.abs(deltas),95)),3),events=events)
 print(name,out)
 return out
data=[check('arm-fast-groove',8),check('neck-ui-readability',1)]
Path('proof/encoded-sync.json').write_text(json.dumps(data,indent=2))
for a in data:
 assert max(map(abs,a['musicLagMs']))<1
 assert a['frameMaxMs']<=20
 assert all(abs(e['clickMs'])<2 and e['correlation']>.25 and abs(e['visualMs'])<=20 for e in a['events'])
