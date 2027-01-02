import {decodedAudio} from './media.js'
import {songPreview} from './preview.js'
import {lobbyAudio} from './lobby.js'
import {deadline} from './deadline.js'
export function audio(assets){
 const cache=new Map()
 let ctx,epoch,src,bus,music,cues,stopNodes=[]
 const events=[]
 let mode='idle',anchor=0,at=0,analyser,primed=false
 const bins=new Uint8Array(128),clock=()=>performance.now()/1000
 function now(){
  const wall=clock()
  if(mode==='idle')return anchor
  const time=ctx.currentTime-epoch
  if(Number.isFinite(time)&&time>anchor){anchor=time;at=wall}
  // Never advance a silent workout on a synthetic clock.
  if(wall-at>.4||!Number.isFinite(time))mode='interrupted'
  return anchor
 }
 // Correlate the output device with performance time. Ignore zero/stale
 // timestamps during warm-up or device changes. Keep input judging at now().
 function displayTime(){
  const source=now()
  if(mode!=='audio')return source
  const stamp=ctx.getOutputTimestamp?.()
  const device=stamp?.contextTime+(performance.now()-stamp?.performanceTime)/1000
  const lag=ctx.currentTime-device
  const latency=stamp?.contextTime>0&&lag>=0&&lag<.35?lag:Math.min(.35,ctx.outputLatency||0)
  const predicted=source-latency+1/120
  return lastDisplay=Math.max(lastDisplay,predicted)
 }
 let lastDisplay=-Infinity
 function silence(){
  analyser=null;bins.fill(0)
  for(let n of stopNodes){try{n.stop()}catch{}}
  stopNodes=[];bus?.disconnect();bus=music=cues=null
 }
 function stop(){silence();mode='idle'}
 const context=()=>ctx??=new AudioContext({latencyHint:'interactive',sampleRate:44100})
 // Both operations must be initiated in the input stack. In particular,
 // never wait for the network before activating the iOS audio session.
 function unlock(){
  const audio=context()
  if(audio.state==='running'&&primed)return
  const resume=audio.state==='running'?undefined:deadline(audio.resume(),1500)
  if(!primed||resume){
   try{
    const pulse=audio.createBufferSource()
    pulse.buffer=audio.createBuffer(1,1,audio.sampleRate)
    pulse.connect(audio.destination)
    pulse.onended=()=>pulse.disconnect()
    pulse.start();primed=true
   }catch{}
  }
  return resume
 }
 const lobby=lobbyAudio(context,assets,unlock)
 const preview=songPreview(context,load,lobby,id=>cache.has(id))
 async function prepare(c,controller,progress){
  const quiet=lobby.stop()
  try{return await load(c.info,controller,progress)}finally{await quiet}
 }
 async function load(info,controller=new AbortController(),progress){
  const {id}=info,{signal}=controller
  try{
   lobby.defer()
   const resume=unlock()
   if(resume)await resume
   if(signal.aborted||ctx.state!=='running')return null
   const buffer=cache.get(id)??await decodedAudio(ctx,assets,id,signal,progress,info.duration)
   if(signal.aborted)return null
   const stamp=ctx.currentTime
   cache.set(id,buffer)
   // A running flag alone does not prove the output device clock ticks.
   for(let i=0;i<25&&ctx.currentTime===stamp&&!signal.aborted;i++)
    await new Promise(resolve=>setTimeout(resolve,16))
   if(!signal.aborted&&ctx.state==='running'&&ctx.currentTime>stamp)return buffer
  }catch{ /* Only the caller can cancel. Errors must show retry. */ }
  return null
 }
 function tone(when,f,d,v,to=f){
  if(!bus||mode!=='audio')return
  const o=ctx.createOscillator(),g=ctx.createGain()
  o.frequency.setValueAtTime(f,when);o.frequency.exponentialRampToValueAtTime(to,when+d)
  g.gain.setValueAtTime(.00001,when);g.gain.linearRampToValueAtTime(v,when+.002);g.gain.exponentialRampToValueAtTime(.00001,when+d)
  o.connect(g);g.connect(cues);o.start(when);o.stop(when+d+.01);stopNodes.push(o)
 }
 function play(c,buffer,from,p,until=c.stop,joining=false){
  stop()
  anchor=from;at=clock();lastDisplay=-Infinity
  try{
   if(!buffer||ctx.state!=='running'||!Number.isFinite(ctx.currentTime))return false
   mode='audio'
   schedule(c,buffer,from,p,until,joining)
   return true
  }catch{stop();return false}
 }
 function schedule(c,buffer,from,p,until,joining){
  bus=ctx.createGain();bus.gain.value=p.muted?0:1;bus.connect(ctx.destination)
  cues=ctx.createGain();cues.gain.value=p.click/68;cues.connect(bus)
  analyser=ctx.createAnalyser();analyser.fftSize=256;analyser.smoothingTimeConstant=.68
  src=ctx.createBufferSource();src.buffer=buffer
  const filter=ctx.createBiquadFilter(),vol=music=ctx.createGain(),gain=.74*p.volume/100
  filter.frequency.value=20000;filter.Q.value=-3;vol.gain.value=gain
  src.connect(filter).connect(vol).connect(analyser).connect(bus)
  const begin=ctx.currentTime+(joining?0:.085);epoch=begin-from;anchor=from-(joining?0:.085)
  src.start(begin,from,Math.min(buffer.duration,until)-from);stopNodes.push(src)
  function bell(t,type){
   if(t<from-.001||t>until+.001)return
   const at=epoch+t
   events.push({type,t})
   tone(at,785,.109,.09,440)
  }
  for(let b=-4;b<c.r.chartBeats;b++){
   const t=c.when(b)
   if(t<from-.001||t>=until-.001)continue
   const cue=b<0||!joining&&from>0&&t<from+(c.game?4:2)*c.step-.001
   const accent=(b+4)%4
   tone(epoch+t,accent%2?1450:202,.079,cue?.12:68*(accent%2?.00098:.00146),accent%2?615:76)
   tone(epoch+t,cue?(b===-1?1240:846):accent%2?1048:accent?746:920,.095,cue?.16:68*.00136,cue?680:376)
  }
  for(const s of c.segments){
   if(s.end<from||s.time>until)continue
   if(!c.game&&s.time>=from-.001)tone(epoch+s.time,s.kind==='rest'?622:730,.22,.075,s.kind==='rest'?370:781)
   if(!c.game&&s.kind==='hold')for(let j=Math.min(2,s.beats-1);j>=1;j--)bell(s.end-c.step*j,'wood')
  }
 }
 function mute(p){
  preview.levels(p)
  lobby.mute(p.muted)
  if(bus){
   bus.gain.value=p.muted?0:1
   music.gain.value=.74*p.volume/100
   cues.gain.value=p.click/68
  }
 }
 return {unlock,mute,lobby,preview,prepare,play,stop,now,displayTime,events,get mode(){return mode},
 spectrum(){analyser?.getByteFrequencyData(bins);return bins},
 switchChart(c,p){play(c,cache.get(c.info.id),Math.max(0,now()),p,c.stop,true)},feedback(grade,fever,release){
  if(!bus)return
  const t=ctx.currentTime
  if(['WRONG','EARLY','BAD','MISS'].includes(grade))return tone(t,168,.14,.13,53)
  tone(t,grade==='PERFECT'?1240:760,.10,.078,580)
  if(release||grade==='PERFECT')tone(t+.013,1650,release?.24:.09,.06,2450)
  if(fever)tone(t+.05,960,.35,.11,1750)
 },get live(){return mode==='audio'&&ctx?.state==='running'&&src?.buffer.duration>now()}}
}
