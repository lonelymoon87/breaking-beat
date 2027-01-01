// Web serves binary media. The sandbox instead loads sibling scripts, and
// the self-contained edition already has every payload in memory.
export async function audioBytes(assets,id,signal){
 const lobby=id==='lobby',get=()=>lobby?assets.lobby:assets.songs[id]
 if(assets.web){
  const response=await fetch(get(),{signal})
  if(!response.ok)throw Error('Audio HTTP '+response.status)
  return response.arrayBuffer()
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
