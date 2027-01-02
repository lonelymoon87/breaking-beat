// Tap the signal after the final gain, without changing the destination path.
// Report the initial state from the page itself. Evaluating script via DevTools
// before the first input can give the page transient user activation.
export function observeAudio(denyOnce){
 const resume=AudioContext.prototype.resume,connect=AudioNode.prototype.connect
 const start=AudioBufferSourceNode.prototype.start,samples=new Float32Array(2048)
 let ctx,output,meter,decoded=0,denyPulse=false
 window.suspendAudio=()=>ctx.suspend()
 const decode=AudioContext.prototype.decodeAudioData
 AudioContext.prototype.decodeAudioData=async function(...args){
  ctx=this
  const data=await decode.apply(this,args)
  decoded++
  return data
 }
 const sources=new Set()
 let firstSound
 document.addEventListener('click',e=>{
  if(!e.target.closest('#enterSound'))return
  const start=performance.now()
  const check=()=>{
   if(window.audioProbe().rms>0)firstSound=performance.now()-start
   else if(performance.now()-start<1000)requestAnimationFrame(check)
  }
  requestAnimationFrame(check)
 },true)
 window.firstSound=()=>firstSound
 AudioContext.prototype.resume=function(){
  ctx=this
  window.activation=navigator.userActivation.isActive
  if(denyOnce&&navigator.userActivation.isActive){
   denyOnce=false
   window.denied=denyPulse=true
   return Promise.reject(new DOMException('blocked','NotAllowedError'))
  }
  return resume.call(this)
 }
 AudioNode.prototype.connect=function(dest,...args){
  if(dest===this.context.destination){
   if(this.gain)output=this
   meter??=this.context.createAnalyser()
   connect.call(this,meter)
  }
  return connect.call(this,dest,...args)
 }
 AudioBufferSourceNode.prototype.start=function(...args){
  // A silent buffer can independently activate Chrome. Simulate denial
  // of both activation routes, not only the explicit resume call.
  if(denyPulse&&this.buffer?.length===1){denyPulse=false;return}
  start.apply(this,args)
  sources.add(this)
  this.addEventListener('ended',()=>sources.delete(this))
 }
 window.audioProbe=()=>{
  meter?.getFloatTimeDomainData(samples)
  return {state:ctx?.state,ui:document.querySelector('#lobby').dataset.state,
   gain:output?.gain?.value??null,loops:[...sources].filter(s=>s.loop&&s.buffer).length,
   count:sources.size,peak:Math.max(...samples),rms:Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length)}
 }
 window.addEventListener('load',async()=>{
  await beat.ready
  console.log('initial-audio '+JSON.stringify({...audioProbe(),decoded,gate:!!document.querySelector('#intro.ready'),activated:navigator.userActivation.hasBeenActive}))
 })
}
