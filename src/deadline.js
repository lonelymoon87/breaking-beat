export async function deadline(promise,ms){
 let timer
 try{
  return await Promise.race([promise,new Promise((_,reject)=>{
   timer=setTimeout(()=>reject(new Error('timeout')),ms)
  })])
 }finally{clearTimeout(timer)}
}
