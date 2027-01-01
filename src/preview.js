// A request owns the preview slot from the click through decode and playback.
// Retired requests must never start a source or bring back the lobby.
export function songPreview(context,load,lobby,cached){
 const duration=12,bins=new Uint8Array(128)
 let revision=0,id=null,active,pending
 function stop(){
  revision++;id=null
  pending?.abort();pending=null
  if(!active)return
  const {source,analyser,at}=active
  active=null
  source.onended=null
  analyser.disconnect()
  if(source.context.currentTime<at+duration)source.stop()
 }
 function levels(p){
  if(active)active.output.gain.value=p.muted?0:.74*p.volume/100
 }
 async function start(info,p,done,playing){
  stop()
  const request=revision
  id=info.id
  const finish=failed=>{
   if(request!==revision)return
   done(failed)
  }
  try{
   pending=new AbortController()
   const [buffer]=await Promise.all([load(info,pending),lobby.stop(cached(info.id)?.015:.175)])
   if(request!==revision)return
   pending=null
   const ctx=context()
   if(!buffer||ctx.state!=='running')return finish(true)
   const source=ctx.createBufferSource(),envelope=ctx.createGain()
   const analyser=ctx.createAnalyser(),output=ctx.createGain()
   analyser.fftSize=256;analyser.smoothingTimeConstant=.75
   source.buffer=buffer
   source.connect(envelope).connect(output).connect(analyser).connect(ctx.destination)
   const at=ctx.currentTime,step=60/info.bpm,offset=info.phase+16*step
   active={source,output,analyser,at,step}
   levels(p)
   envelope.gain.setValueAtTime(0,at)
   envelope.gain.linearRampToValueAtTime(1,at+.18)
   envelope.gain.setValueAtTime(1,at+duration-.35)
   envelope.gain.linearRampToValueAtTime(0,at+duration)
   source.onended=()=>finish(false)
   source.start(at,offset,duration)
   playing()
  }catch{finish(true)}
 }
 function sample(){
  if(!active)return
  const {analyser,at,step}=active,t=context().currentTime-at
  analyser.getByteFrequencyData(bins)
  return {beat:16+t/step,bins,progress:Math.min(1,t/duration)}
 }
 return {start,stop,levels,sample,get id(){return id},get live(){return !!active}}
}
