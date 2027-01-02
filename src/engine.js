import {TRACKS} from './catalog.js'
export const seconds=(beats,bpm)=>beats*60/bpm
export const direction=k=>/_L|L$/.test(k)?-1:/_R|R$/.test(k)?1:0
export const clamp=x=>Math.min(1,Math.max(0,x))
export const display=t=>(Math.max(0,t)).toFixed(1)
export const lanes=[
 ['left','←','A','#62ffe0'],['up','↑','W','#67d8ff'],['center','●','SPACE','#ffe56a'],
 ['down','↓','S','#ffac67'],['right','→','D','#ff799f']
]
export const bindings=Object.fromEntries(lanes.flatMap(([key,,letter])=>key==='center'?[['Space',key]]:
 [['Key'+letter,key],['Arrow'+key[0].toUpperCase()+key.slice(1),key]]))
export function lane(code){
 if(code.startsWith('circle'))return 'center'
 if(direction(code))return direction(code)<0?'left':'right'
 if(['shrug_up','inhale','k_hold','q_squeeze','armsUp','wristUp','dorsi','raise'].includes(code))return 'up'
 if(['shrug_drop','close','exhale','k_relax','release','armsRest','wristDown','plantar','lower'].includes(code))return 'down'
 return 'center'
}
export function chart(r,info,game){
 const step=seconds(1,info.bpm),start=info.phase+4*step,when=b=>start+b*step,notes=[],cues=[]
 const segments=r.segments.map((s,i)=>({...s,i,time:when(s.startBeat),duration:s.beats*step,end:when(s.startBeat+s.beats)}))
 // Mark the first beat of each authored phrase, including sustained releases.
 for(const [i,s] of segments.entries()){
  s.change=i>0&&s.phrase!==segments[i-1].phrase
  const hold=s.kind==='hold',dir=direction(s.code),key=lane(s.code)
  for(let j=0;j<s.beats;j+=s.cycle||s.beats){
   const beat=s.startBeat+j
   const n={s,dir,key,beat,t:when(beat),type:hold?'hold':'tap'}
   if(hold)n.tail=s.end
   cues.push(n)
   if(!game||s.kind==='rest')continue
   notes.push(n)
   if(hold)notes.push({s,dir,key,beat:beat+s.beats,t:s.end,type:'end'})
  }
 }
 return {r,game,step,segments,start,notes,cues,when,end:when(r.chartBeats),stop:Math.min(info.duration,when(r.chartBeats+2)),info}
}
export function locate(c,t){return c.segments.find(s=>s.end>t)||c.segments.at(-1)}
export const hitWindow=.135
const epsilon=1e-9
const points={PERFECT:1000,GREAT:750,GOOD:600}
export class Round{
 constructor(c){Object.assign(this,{c,index:0,combo:0,max:0,score:0,fever:0,empty:0,breaks:0,counts:{PERFECT:0,GREAT:0,GOOD:0,MISS:0,WRONG:0,EARLY:0,BAD:0},held:null,misses:new Map()})}
 get accuracy(){return this.index?Math.floor(this.score/this.index)/10:0}
 feedbackAt(grade,t,key,release=false){
  this.counts[grade]++
  this.last={grade,t,key,release}
  this.feedback?.(grade,key,release)
 }
 judge(grade,t,key,source){
  const note=this.c.notes[this.index++]
  this.held=null
  const queued=this.queued
  this.queued=null
  this.empty=0
  if(points[grade]){
   if(note.type==='hold'){
    const {combo,max,score,fever}=this
    this.beforeHold={combo,max,score,fever,grade}
   }
   this.combo++
   this.max=Math.max(this.combo,this.max)
   this.score+=points[grade]
   if(grade==='PERFECT')this.fever=Math.min(12,this.fever+1)
   if(note.type==='hold')this.held={key,source,note}
  }else{
   this.misses.set(note.s.name,(this.misses.get(note.s.name)||0)+1)
   this.combo=this.fever=0
   this.breaks++
   // A failed head forfeits its release points without a second miss popup.
   if(note.type==='hold')this.index++
   this.lastFailure=note
  }
  this.feedbackAt(grade,t,key??note.key,note.type==='end'&&!!points[grade])
  // A release and the following press can arrive in either order.
  if(queued){
   this.input(queued.t,true,queued.key,queued.source)
   if(queued.up!=null)this.input(queued.up,false,queued.key,queued.source)
  }
 }
 restartHold(){
  if(!this.held)return
  const {grade,...snapshot}=this.beforeHold
  Object.assign(this,snapshot)
  this.counts[grade]--
  this.index--
  this.queued=null
  this.held=null
 }
 tick(t){
  if(!this.c.game)return
  while(t>this.c.notes[this.index]?.t+hitWindow+epsilon)this.judge('MISS',t)
 }
 input(t,down,key,source=key){
  if(!this.c.game||!key)return
  this.tick(t)
  const n=this.c.notes[this.index],dt=n?Math.abs(t-n.t):Infinity
  if(down&&this.held){
   const next=this.c.notes[this.index+1]
   if(!this.queued&&source!==this.held.source&&dt<=hitWindow+epsilon&&next?.t===n.t&&next.key===key)
    this.queued={key,source,t}
   return
  }
  if(!down){
   if(this.queued?.source===source)this.queued.up=t
   if(this.held?.source!==source||this.held.key!==key)return
   this.judge(dt>hitWindow+epsilon?'EARLY':dt<=.060+epsilon?'PERFECT':'GREAT',t,key)
  }else{
   if(dt<=hitWindow+epsilon){
    this.judge(key!==n.key?'WRONG':dt<=.050+epsilon?'PERFECT':dt<=.095+epsilon?'GREAT':'GOOD',t,key,source)
   }else if(dt>.165+epsilon){
    // Preserve a late MISS through the 30 ms grace band, including between frames.
    if(this.last?.grade==='MISS'&&t-this.lastFailure.t<=.165+epsilon)return
    this.fever=Math.max(0,this.fever-3)
    if(++this.empty===2){this.combo=0;this.breaks++}
    this.feedbackAt('BAD',t,key)
   }
  }
 }
 result(){
  if(this.c.game)return {full:!this.breaks&&this.index>0,worst:[...this.misses].sort((a,b)=>b[1]-a[1])[0],score:this.score,accuracy:this.accuracy,rank:this.accuracy>=95?'S':this.accuracy>=90?'A':this.accuracy>=80?'B':'C',max:this.max,counts:this.counts}
  const a=this.c.segments
  return {holds:a.filter(s=>s.kind==='hold').length,contractions:a.filter(s=>['k_hold','q_squeeze'].includes(s.code)).length,switches:a.length-1}
 }
}
const day=d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')
export function daily(now=new Date()){
 // Local calendar ordinal avoids a repeated or skipped recommendation at DST.
 const ordinal=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000
 const n=TRACKS.length,stride=n%5?5:1
 const {id,slot}=TRACKS[((ordinal*stride)%n+n)%n]
 return {key:day(now),id,track:Math.floor(slot/3),tier:slot%3}
}
export function checkin(history,now=new Date()){
 const key=day(now),count=history[key]=(history[key]||0)+1
 let streak=0,d=new Date(now)
 while(history[day(d)]){streak++;d.setDate(d.getDate()-1)}
 return {key,count,streak}
}
