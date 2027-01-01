"""Check decoded deliverables against source excerpts and measured beat grids."""
from media import *
charts=json.load(open('charts/beats.json'))
# The masters share an appended 1.5 s announcement. Locate the real onset
# separately in each source (MP3 padding varies), then scan the encoded tail.
watermark=read(raw(12))[-round(1.5*fs):].astype(float)
def match(pcm):
 x=pcm.astype(float)
 n=len(watermark)
 power=np.cumsum(np.r_[0,x*x])
 score=signal.correlate(x,watermark,mode='valid')/(np.linalg.norm(watermark)*np.sqrt(np.maximum(power[n:]-power[:-n],1e-12)))
 k=int(np.argmax(score))
 return k,float(score[k])
def audit(row):
 i=row['id'];src=raw(i);c=charts[i];slot=row['slot']
 path=Path(f'release/web/audio/{i}.mp3')
 assert path.read_bytes()==Path(f'assets/{i}.mp3').read_bytes()
 y=read(path);x=read(src)
 offset=c.get('sourceOffsetSamples',0)
 start=round(offset*fs/44100)
 duration=len(y)/fs
 assert duration<112 and duration+offset/44100<=min(len(x)/fs,112) and duration==c['duration']
 at,positive=match(x[-2*fs:])
 margin=(len(x)-2*fs+at-start-len(y))/fs
 _,residual=match(y[-5*fs:])
 assert positive>.95 and margin>0 and residual<.25,(i,positive,margin,residual)
 beats=bp['routines'][slot]['chartBeats']+6
 assert abs(duration-c['phase']-beats*60/c['bpm'])<(.005 if i<12 else .0005)
 assert c['name']==src.stem and c['id']==i
 bpm,_,_=measure(i,y,bp['tracks'][slot]['bpm'])
 assert abs(bpm-c['bpm'])<.01,(i,bpm)
 grid=c['phase']+np.arange(beats)*60/c['bpm']
 error=peaks(flux(y),grid)-grid
 assert abs(np.median(error))<.01,(i,np.median(error))
 # Compare every 250 ms of the final four seconds (including the fade)
 # to the corresponding raw PCM. No extra tail can be appended or substituted.
 tail=[]
 for j in range(16):
  a=len(y)-round((16-j)*fs/4);b=len(y)-round((15-j)*fs/4)
  ref=x[start+a:start+b]*np.clip((len(y)-np.arange(a,b))/(.85*fs),0,1)
  tail.append(float(np.corrcoef(ref,y[a:b])[0,1]))
 assert min(tail)>.9,(i,tail)
 stats=loud('-i',path,'-af','loudnorm=print_format=json')
 assert abs(float(stats['input_i'])+14)<1 and float(stats['input_tp'])<=-1
 return dict(id=i,source=src.name,rawSeconds=round(len(x)/fs,4),duration=duration,bytes=path.stat().st_size,bpm=bpm,medianPhaseErrorMs=round(float(np.median(error))*1000,3),startSeconds=offset/44100,watermarkMarginSeconds=round(margin,5),masterMatch=round(positive,5),outputMatch=round(residual,5),minTailCorrelation=round(min(tail),5),lufs=float(stats['input_i']))
with ThreadPoolExecutor(4) as pool:rows=list(pool.map(audit,catalog))
Path('proof/audio-audit.json').write_text(json.dumps(rows,indent=2))
print('Decoded',len(rows),'tracks, minimum tail correlation',min(r['minTailCorrelation'] for r in rows))
