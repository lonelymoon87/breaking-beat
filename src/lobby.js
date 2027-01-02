import {decodedAudio} from './media.js'
import grid from '../charts/lobby.json'

const duration=grid.samples/grid.rate, lead=grid.offset/grid.rate
const wall=()=>performance.now()/1000
export function lobbyAudio(context,assets,unlock){
 let transfer,progress=0,failed=false,output,muted=false,loading=false,buffer,active,intent,origin=wall(),stopping=Promise.resolve()
 const bins=new Uint8Array(128)
 async function preload(onProgress){
  const ctx=context()
  if(!buffer){
   const controller=transfer=new AbortController()
   failed=false
   buffer=decodedAudio(ctx,assets,'lobby',controller.signal,value=>{progress=value;onProgress?.()},duration+lead)
    .catch(error=>{
     if(transfer===controller){buffer=null;failed=true}
     throw error
    }).finally(()=>{if(transfer===controller)transfer=null})
  }
  return buffer
 }
 function defer(){
  if(!assets.web||!transfer)return
  stop();transfer.abort();transfer=null;buffer=null
 }
 function stop(fade=.21){
  intent=null
  loading=false
  if(!active)return stopping
  const {source,gain,ctx,epoch}=active
  const now=ctx.currentTime,end=now+fade
  origin=wall()-(now-epoch)
  active=null
  const param=gain.gain,value=param.value
  param.cancelScheduledValues(now)
  param.setValueAtTime(value,now)
  param.linearRampToValueAtTime(0,end)
  // Also disconnect if the device clock stalls or the context is suspended.
  stopping=new Promise(resolve=>{
   const done=()=>{clearTimeout(timer);gain.disconnect();resolve()}
   const timer=setTimeout(done,fade*1000+25)
   source.onended=done
   source.stop(end)
  })
  return stopping
 }
 async function start(volume,fade=.6){
  if(!volume)return stop()
  // Multiple gesture events can race with a blocked autoplay attempt. Any
  // successful resume may fulfil the same intent, until stop() retires it.
  const request=intent??={}
  Object.assign(request,{volume,fade})
  try{
   const ctx=context()
   if(active&&ctx.state==='running'){
    if(active.volume!==volume){
     active.gain.gain.setTargetAtTime(.74*.26*volume/100,ctx.currentTime,.025)
     active.volume=volume
    }
    return
   }
   // Retry synchronously in the gesture, even if autoplay's promise is still pending.
   const resume=unlock()
   if(resume)await resume
   if(request!==intent)return
   // A slow Web download is still useful. Share it across renders and let
   // stop() cancel playback without discarding the decoded buffer.
   loading=ctx.state==='running'
   const [decoded]=await Promise.all([preload(),stopping])
   if(request!==intent||active||ctx.state!=='running'||!Number.isFinite(ctx.currentTime))return
   volume=request.volume
   fade=request.fade
   const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
   const analyser=ctx.createAnalyser(),gain=ctx.createGain()
   analyser.fftSize=256;analyser.smoothingTimeConstant=.86
   filter.frequency.value=9000;filter.Q.value=-3
   source.buffer=decoded;source.loop=true
   source.loopStart=lead;source.loopEnd=lead+duration
   if(!output){
    output=ctx.createGain();output.gain.value=muted?0:1;output.connect(ctx.destination)
   }
   source.connect(filter).connect(analyser).connect(gain).connect(output)
   // Start at the silent clock's position so unlocking never resets the pose.
   const now=ctx.currentTime,elapsed=wall()-origin
   gain.gain.setValueAtTime(0,now)
   gain.gain.linearRampToValueAtTime(.74*.26*volume/100,now+fade)
   source.start(now,lead+elapsed%duration)
   active={source,analyser,gain,ctx,volume,epoch:now-elapsed}
  }catch{} // A denied resume is retried on the next gesture.
  finally{if(request===intent)loading=false}
 }
 function sample(){
  let t=wall()-origin
  if(active&&active.ctx.state==='running'){
   const {ctx,epoch,analyser}=active
   t=ctx.currentTime-epoch
   origin=wall()-t
   analyser.getByteFrequencyData(bins)
   return {beat:(t-grid.phase)*grid.bpm/60,bins}
  }
  return {beat:(t-grid.phase)*grid.bpm/60}
 }
 return {start,stop,sample,preload,defer,get progress(){return progress},get failed(){return failed},get running(){try{return context().state==='running'}catch{return false}},get loading(){return loading},mute(value){muted=value;if(output)output.gain.value=value?0:1},get live(){return active?.ctx.state==='running'}}
}
