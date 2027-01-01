import {audioBytes} from './media.js'
import {songPreview} from './preview.js'
import {lobbyAudio} from './lobby.js'
import {deadline} from './deadline.js'
export function audio(assets){
 const {songs}=assets
 let ctx,cache,epoch,src,bus,music,cues,stopNodes=[]
 const events=[]
 let mode='idle',anchor=0,at=0,retry,media,analyser
 const bins=new Uint8Array(128),clock=()=>performance.now()/1000
 function now(){
  const wall=clock()
  if(mode==='idle')return anchor
  if(mode==='silent'){
   const t=anchor+wall-at
   // If the device wakes, replace all stale scheduled cues at the live chart offset.
   if(retry&&ctx.state==='running'&&ctx.currentTime>retry.stamp+.004){
    const {c,buffer,p,until}=retry
    if(t<until-.05)play(c,buffer,t,p,until,true)
   }
   return t
  }
  const time=media?media.currentTime:ctx.currentTime-epoch
  if(Number.isFinite(time)&&time>anchor){anchor=time;at=wall}
  if(wall-at>.22||!Number.isFinite(time)){
   const t=anchor+wall-at
   if(retry)retry.stamp=ctx.currentTime
   silence();mode='silent'
   return t
  }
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
  if(media){media.pause();media.removeAttribute('src');media=null}
  analyser=null;bins.fill(0)
  for(let n of stopNodes){try{n.stop()}catch{}}
  stopNodes=[];bus?.disconnect();bus=music=cues=null
 }
 function stop(){silence();mode='idle';retry=null}
 const context=()=>ctx??=new AudioContext({latencyHint:'interactive',sampleRate:44100})
 const lobby=lobbyAudio(context,assets)
 const preview=songPreview(context,load,lobby)
 async function prepare(c){
  const quiet=lobby.stop()
  try{return await load(c.info)}finally{await quiet}
 }
 async function load(info){
  try{
   context()
   await deadline(ctx.resume(),900)
   return await deadline(decode(info.id),assets.web?15000:4000)
  }catch{
   if(cache?.id===info.id&&!cache.buffer)cache=null
   return null
  }
 }
 // Starting a workout while preview audio loads shares the same request.
 // A late decode cannot overwrite the latest selected track.
 function decode(id){
  if(cache?.id===id)return cache.pending
  const entry=cache={id}
  entry.pending=audioBytes(assets,id).then(bytes=>ctx.decodeAudioData(bytes))
   .then(buffer=>entry.buffer=buffer).catch(error=>{
    if(cache===entry)cache=null
    throw error
   })
  return entry.pending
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
   if(!buffer||!Number.isFinite(ctx.currentTime))throw Error('media')
   mode='audio';retry={c,buffer,p,until}
   schedule(c,buffer,from,p,until,joining)
  }catch{
   stop();mode='silent'
   if(!songs[c.info.id])return
   try{
    const a=media=new Audio(assets.web?songs[c.info.id]:'data:audio/mpeg;base64,'+songs[c.info.id])
    a.volume=.74*p.volume/100;a.muted=p.muted
    a.currentTime=from;mode='media'
    a.play().catch(()=>{if(media===a){silence();mode='silent'}})
   }catch{silence();mode='silent'}
  }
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
   if(!c.game&&s.kind==='hold')for(let j=2;j>=1;j--)bell(s.end-c.step*j,'wood')
  }
 }
 function mute(p){
  preview.levels(p)
  lobby.mute(p.muted)
  if(media){media.muted=p.muted;media.volume=.74*p.volume/100}
  if(bus){
   bus.gain.value=p.muted?0:1
   music.gain.value=.74*p.volume/100
   cues.gain.value=p.click/68
  }
 }
 return {mute,lobby,preview,prepare,play,stop,now,displayTime,events,get mode(){return mode},
 spectrum(){analyser?.getByteFrequencyData(bins);return bins},
 switchChart(c,p){play(c,cache?.id===c.info.id?cache.buffer:null,Math.max(0,now()),p,c.stop,true)},feedback(grade,fever,release){
  if(!bus)return
  const t=ctx.currentTime
  if(['WRONG','EARLY','BAD','MISS'].includes(grade))return tone(t,168,.14,.13,53)
  tone(t,grade==='PERFECT'?1240:760,.10,.078,580)
  if(release||grade==='PERFECT')tone(t+.013,1650,release?.24:.09,.06,2450)
  if(fever)tone(t+.05,960,.35,.11,1750)
 },get live(){return mode==='media'?!media.paused:mode==='audio'&&ctx?.state==='running'&&src?.buffer.duration>now()}}
}
