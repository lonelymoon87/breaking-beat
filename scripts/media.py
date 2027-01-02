from dsp import *
def run(*args):
 r=sp.run(['ffmpeg','-hide_banner','-nostats','-y',*map(str,args)],stderr=sp.PIPE,check=True)
 return r.stderr.decode()
def loud(*args):
 log=run(*args,'-f','null','-')
 return json.loads(log[log.rindex('{'):log.rindex('}')+1])
def peaks(d,grid):
 return np.array([np.argmax(d[max(0,int((g-.06)*fs/44)):int((g+.06)*fs/44)])+max(0,int((g-.06)*fs/44)) for g in grid])*44/fs
def build(i):
 slot=catalog[i]['slot'];target=bp['tracks'][slot]['bpm'];count=bp['routines'][slot]['chartBeats']
 src=raw(i);mp3=f'assets/{i}.mp3'
 pcm=read(src)
 b,ph,_=measure(i,pcm if i<12 else pcm[:110*fs],target)
 step=60/b
 # The alternate kick has the clean attack in Neon Pulse. Begin on it,
 # preserving the four-beat count and keeping the phase within a beat.
 offset=round(step*44100) if src.stem=='core-fast-104-b' else 0
 if offset:pcm=pcm[round(offset*fs/44100):]
 # Resolve subdivisions with a kick & snare phase histogram.
 scores=[]
 for a,z in [(50,150),(150,780),(800,9000)]:
  d=flux(pcm,a,z);ix=signal.find_peaks(d,distance=32,height=np.percentile(d,85))[0]
  h=np.histogram((ix*44/fs)%step,120,(0,step),weights=d[ix])[0]
  h=sum(np.roll(h,j) for j in range(-3,4));scores.append(h/h.max())
 combined=sum(scores)
 phase=(np.argmax(combined)+.5)*step/120
 if phase>step-.04:phase=0
 if abs(ph-phase)<.035:phase=ph
 if i>=12:
  # Refit on the actual excerpt, away from the generated tail.
  clip=pcm[:int((count+6)*step*fs)]
  b,ph,_=measure(i,clip,target)
  bpm=round(b,3);step=60/bpm
  if src.stem=='neck-std-92-b' or abs(ph-phase)<.04:phase=ph
  grid=phase+np.arange(count+6)*step
  phase=round(max(0,phase+np.median(peaks(flux(clip),grid)-grid)),5)
 duration=round(phase+(count+6)*step,5 if i<12 else 6)
 assert duration+offset/44100<112
 assert duration<len(pcm)/fs
 base=['-i',src,'-af']
 pre=(f'aresample=44100,atrim=start_sample={offset},asetpts=PTS-STARTPTS,' if offset else '')+f'atrim=end={duration},afade=t=out:st={duration-.85}:d=0.85,'
 norm='loudnorm=I=-14:TP=-1.8:LRA=11'
 scan=loud(*base,pre+norm+':print_format=json')
 norm+=''.join(':measured_'+k+'='+scan['input_'+k.lower()] for k in ['I','TP','LRA','thresh'])+':offset='+scan['target_offset']+':linear=true'
 gain=0
 for _ in range(7):
  run(*base,pre+norm+f',volume={gain}dB'+(f',aresample=44100,atrim=end_sample={round(duration*44100)}' if i>=12 else ''),'-ar',44100,'-ac',2,'-b:a','80k',mp3)
  result=loud('-i',mp3,'-af','loudnorm=print_format=json')
  peak=float(result['input_tp']);lufs=float(result['input_i'])
  delta=min(-1.15-peak,-14-lufs)
  if peak<=-1 and (abs(delta)<.12 or abs(lufs+14)<.15):break
  gain+=min(delta,-.65) if peak>-1 else delta
 y=read(mp3)
 b2,ph2,_=measure(i,y,target)
 if i<12:bpm=round(b2,2)
 step=60/bpm
 grid=phase+np.arange(count+6)*step
 high=peaks(flux(y),grid)
 mid=peaks(flux(y,150,780),grid)
 # robust phase fit from weighted high-band vote; keep a constant tempo for holds
 shift=np.median(high-grid)
 if i<12:phase=round(max(0,phase+shift),5)
 grid=phase+np.arange(count+6)*step
 mid=peaks(flux(y,150,780),grid)
 rawErr=np.abs(grid-mid)[4:4+count]*1000
 # Independent consensus on local peaks across three passbands
 mid=np.median([mid,peaks(flux(y,780,3000),grid),peaks(flux(y,3000,9500),grid)],axis=0)
 err=np.abs(grid-mid)[4:4+count]*1000
 info=dict(id=i,midP95=round(np.percentile(rawErr,95),2),name=src.stem,bpm=bpm,estimate=b2,phase=phase,duration=len(y)/fs,mae=round(err.mean(),2),p95=round(np.percentile(err,95),2),lufs=lufs,tp=peak)
 if i>=12:info['sourceOffsetSamples']=offset
 print(info,ph,ph2,flush=True)
 return dict(**info,beats=grid.round(6).tolist(),reference=mid.round(6).tolist())
if __name__=='__main__':
 with ThreadPoolExecutor(4) as pool:
  import sys
  first=int(sys.argv[1]) if len(sys.argv)>1 else 0
  charts=json.load(open('charts/beats.json'))[:first] if first else []
  charts+=list(pool.map(build,range(first,len(catalog))))
 Path('charts/beats.json').write_text(json.dumps(charts,indent=1))
