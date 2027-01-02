import {t} from './locale.js'

// Keep the rotating copy separate from live progress and errors.
// Only approved lines should appear in the game.
const lines={
 coach:[['教练正在热身','Coach is warming up'],['先把肩膀放松','Drop your shoulders']],
 studio:[['挪开手边水杯','Move your cup aside'],['椅子稍往后挪','Scoot your chair back']],
 music:[['正在挑选歌单','Picking the playlist'],['工位记得戴耳机','Pop your earbuds in']],
 track:[['坐直，深呼吸','Sit tall, deep breath'],['准备跟上节拍','Ready for the beat']]
}

export function loadingTips(el){
 let current,timer
 return phase=>{
  if(phase===current)return
  clearInterval(timer)
  current=phase
  const tips=lines[phase]
  el.hidden=!tips?.length
  if(el.hidden)return
  let index=0
  function next(){
   el.textContent=t(...tips[index])
   index=(index+1)%tips.length
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    el.animate([{opacity:.35,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:280})
  }
  next()
  timer=setInterval(next,4000)
 }
}
