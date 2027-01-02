import {avatar} from './avatar.js'
import {deadline} from './deadline.js'

// Time out stalled transfers, not slow ones. A living 15 KB/s connection
// can take over a minute to deliver a coach alongside the other assets.
async function download(source,size,retry,progress){
 const url=new URL(source,location.href)
 const early=window.beatCoachRequest
 if(early){
  delete window.beatCoachRequest
  if(early.url!==url.href)early.controller.abort()
 }
 const reuse=early?.url===url.href&&!retry
 const controller=reuse?early.controller:new AbortController()
 if(retry)url.searchParams.set('retry',Date.now()+'-'+retry)
 try{
  const response=await deadline(reuse?early.response:fetch(url.href,{signal:controller.signal,cache:retry?'reload':'default',priority:'high'}),20000)
  if(!response.ok)throw Error('HTTP '+response.status)
  const reader=response.body?.getReader()
  let bytes
  if(reader){
   const dst=new Uint8Array(size)
   let offset=0
   for(;;){
    const {value,done}=await deadline(reader.read(),20000)
    if(done)break
    dst.set(value,offset);offset+=value.length;progress(offset/size)
   }
   if(offset!==size)throw Error('Incomplete coach')
   bytes=dst.buffer
  }else bytes=await deadline(response.arrayBuffer(),90000)
  const header=new DataView(bytes)
  if(bytes.byteLength!==size||header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||header.getUint32(8,true)!==size)throw Error('Invalid GLB')
  if(globalThis.crypto?.subtle){
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
   const hash=Array.from(digest.slice(0,12),b=>b.toString(16).padStart(2,'0')).join('')
   if(hash!==url.searchParams.get('v'))throw Error('Unexpected coach version')
  }
  return bytes
 }catch(error){controller.abort();throw error}
}

export function coachLoader(assets,report){
 const models=[],pending=[],attempts=[],progress=[]
 function load(id,onBytes){
  if(models[id])return Promise.resolve(models[id])
  if(pending[id])return pending[id]
  const source=assets.models[id]
  const notify=(value,step=0)=>{progress[id]=value;report(id,value,step)}
  const run=async()=>{
   for(let i=0;;i++){
    if(i){notify(0,i);await new Promise(resolve=>setTimeout(resolve,500*2**(i-1)))}
    try{
     const bytes=assets.web?await download(source,assets.modelBytes[id],attempts[id]||0,notify):
      Uint8Array.from(atob(source),ch=>ch.charCodeAt()).buffer
     onBytes?.()
     notify(1)
     const model=await deadline(avatar(bytes),15000)
     return models[id]=model
    }catch(e){
     attempts[id]=(attempts[id]||0)+1
     console.warn('Coach',id,attempts[id],e.message)
     if(!assets.web||i>=2)throw e
    }
   }
  }
  return pending[id]=run().finally(()=>{pending[id]=null})
 }
 return {models,load,progress}
}
