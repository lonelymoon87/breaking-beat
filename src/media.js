import {deadline} from './deadline.js'
// Web serves binary media. The sandbox instead loads sibling scripts, and
// the self-contained edition already has every payload in memory.
async function audioBytes(assets,id,signal,progress,attempt){
 const lobby=id==='lobby',get=()=>lobby?assets.lobby:assets.songs[id]
 if(assets.web){
  const url=get()+(attempt?'&retry='+Date.now()+'-'+attempt:'')
  const response=await deadline(fetch(url,{signal,cache:attempt?'reload':'default'}),12000)
  if(!response.ok)throw Error('Audio HTTP '+response.status)
  if(!response.body?.getReader)return deadline(response.arrayBuffer(),120000)
  const size=Number(response.headers.get('Content-Length'))
  let loaded=0
  const reader=response.body.getReader(),chunks=[]
  for(;;){
   const {done,value}=await deadline(reader.read(),12000)
   if(done)break
   chunks.push(value);loaded+=value.byteLength
   progress(size?Math.min(99,Math.floor(loaded*100/size)):0,attempt)
  }
  if(size&&size!==loaded&&!response.headers.get('Content-Encoding'))throw Error('Incomplete audio')
  return new Blob(chunks).arrayBuffer()
 }
 if(!get())await new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  script.src=lobby?'lobby-bgm.js':'track-'+id+'.js'
  script.onload=()=>{script.remove();resolve()}
  script.onerror=()=>{script.remove();reject(Error('audio unavailable'))}
  document.head.append(script)
 })
 return Uint8Array.from(atob(get()),v=>v.charCodeAt(0)).buffer
}

// Progress renews the stall watchdog. A new selection retires the entire
// retry chain, including pending reads, backoff and unabortable decoding.
export async function decodedAudio(ctx,assets,id,signal,progress=()=>{},duration=0){
 for(let attempt=0;;attempt++){
  if(signal.aborted)throw signal.reason
  const controller=new AbortController(),abort=()=>controller.abort()
  signal.addEventListener('abort',abort,{once:true})
  try{
   progress(0,attempt)
   const bytes=await deadline(audioBytes(assets,id,controller.signal,progress,attempt),assets.web?180000:5000)
   if(signal.aborted)throw signal.reason
   const buffer=await deadline(ctx.decodeAudioData(bytes),assets.web?12000:5000)
   if(!buffer?.length||buffer.duration<duration-.1)throw Error('Incomplete audio')
   return buffer
  }catch(error){
   abort()
   if(!assets.web||signal.aborted||attempt>=2)throw error
   await new Promise(resolve=>setTimeout(resolve,500*2**attempt))
  }finally{signal.removeEventListener('abort',abort)}
 }
}
