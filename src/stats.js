import {TRACKS} from './catalog.js'
import {checkin} from './engine.js'
import {t} from './locale.js'

const dayMs=86400000
const ordinal=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/dayMs
const iso=n=>new Date(n*dayMs).toISOString().slice(0,10)
const numberOfDay=key=>Date.UTC(...key.split('-').map((v,i)=>Number(v)-(i===1?1:0)))/dayMs
const shortKey=date=>date.split('-').map(Number).join('-')
export const dateString=(now=new Date())=>iso(ordinal(now))
export const emptyStats=()=>({history:[],checkins:{},totals:{seconds:0,sessions:0,workoutSessions:0,rhythmSessions:0,byZoneSeconds:[0,0,0,0],bestStreak:0}})

export function streaks(checkins,now=new Date()){
 let last=-Infinity,run=0,best=0
 for(const day of Object.keys(checkins).map(numberOfDay).filter(Number.isFinite).sort((a,b)=>a-b)){
  run=day===last+1?run+1:1
  best=Math.max(best,run);last=day
 }
 return {current:last>=ordinal(now)-1?run:0,best}
}
export function prune(p,now=new Date()){
 const cutoff=iso(ordinal(now)-364)
 p.history=p.history.filter(row=>row.date>=cutoff)
}
export function migrate(p,saved){
 if(!Array.isArray(saved.history)){
  Object.assign(p,emptyStats())
  // Earlier releases recorded only completed workouts. Never infer their length or zone.
  for(const [key,count] of Object.entries(saved.history??{})){
   const day=shortKey(key)
   if(!Number.isFinite(numberOfDay(key))||!Number.isSafeInteger(count)||count<=0)continue
   p.checkins[day]=(p.checkins[day]||0)+count
   p.totals.sessions+=count
  }
  p.totals.workoutSessions=p.totals.sessions
  p.totals.bestStreak=streaks(p.checkins).best
 }
 p.cooldown=saved.invite===false?0:[0,15,30,60].includes(saved.cooldown)?saved.cooldown:30
 p.invite=p.cooldown!==0
 const length=p.history.length
 prune(p)
 return !Array.isArray(saved.history)||length!==p.history.length||saved.cooldown!==p.cooldown
}
export function record(p,trackId,elapsed,result,now=new Date()){
 const zoneId=Math.floor(TRACKS[trackId].slot/3),seconds=Math.max(1,Math.round(elapsed))
 const mode=p.game?'rhythm':'workout',stats=p.totals
 const check=checkin(p.checkins,now)
 stats.sessions++
 stats[mode+'Sessions']++
 stats.seconds+=seconds
 stats.byZoneSeconds[zoneId]+=seconds
 stats.bestStreak=Math.max(check.streak,stats.bestStreak)
 p.history.push({ts:+now,date:dateString(now),zoneId,trackId,mode,seconds,
  score:result.score??null,rank:result.rank??null,accuracy:result.accuracy??null})
 prune(p,now)
 return check
}
export function heatmap(p,now=new Date()){
 const first=ordinal(now)-27
 const days=Array.from({length:28},(_,i)=>{
  const date=iso(first+i)
  return {date,count:p.checkins[shortKey(date)]||0,seconds:0,level:0}
 })
 for(const row of p.history){
  const day=days[numberOfDay(row.date)-first]
  if(day){day.seconds+=row.seconds;day.level=1+[60,120,180].filter(s=>day.seconds>=s).length}
 }
 return days
}
export function backup({history,totals,checkins}){
 return {format:'breaking-beat-history',version:1,history,totals,checkins}
}
export function parseBackup(text,now=new Date()){
 const data=JSON.parse(text)
 const require=ok=>{if(!ok)throw Error('Invalid history')}
 const object=o=>o&&typeof o==='object'&&!Array.isArray(o)
 const exact=(o,fields)=>{
  const keys=fields.split(' ')
  require(object(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k)))
 }
 const int=(n,max=1e10)=>Number.isSafeInteger(n)&&n>=0&&n<=max
 exact(data,'format version history totals checkins')
 const {history,totals:s,checkins}=data
 require(data.format==='breaking-beat-history'&&data.version===1&&object(checkins)&&Array.isArray(history))
 exact(s,'seconds sessions workoutSessions rhythmSessions byZoneSeconds bestStreak')
 for(const field of ['seconds','sessions','workoutSessions','rhythmSessions','bestStreak'])require(int(s[field]))
 require(Array.isArray(s.byZoneSeconds)&&s.byZoneSeconds.length===4&&s.byZoneSeconds.every(n=>int(n)))
 require(s.seconds===s.byZoneSeconds.reduce((a,b)=>a+b,0)&&s.sessions===s.workoutSessions+s.rhythmSessions)
 let count=0
 for(const [key,n] of Object.entries(checkins)){
  require(/^\d{4}-\d{1,2}-\d{1,2}$/.test(key)&&shortKey(iso(numberOfDay(key)))===key&&numberOfDay(key)<=ordinal(now)+1&&int(n,86400)&&n>0)
  count+=n
 }
 require(count===s.sessions&&streaks(checkins,now).best===s.bestStreak)
 const zones=[0,0,0,0],remaining={...checkins}
 let rhythms=0
 for(const row of history){
  exact(row,'ts date zoneId trackId mode seconds score rank accuracy')
  const {ts,date,zoneId,trackId,mode,seconds,score,rank,accuracy}=row
  require(int(ts,+now+60000)&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&typeof date==='string'&&date===iso(numberOfDay(date))&&Math.abs(Date.parse(date)-ts)<=38*3600000)
  require(Object.hasOwn(remaining,shortKey(date))&&--remaining[shortKey(date)]>=0&&int(trackId,TRACKS.length-1)&&zoneId===Math.floor(TRACKS[trackId].slot/3)&&int(seconds,86400)&&seconds>0)
  zones[zoneId]+=seconds
  if(mode==='rhythm'){
   rhythms++
   require(int(score,1000000)&&Number.isFinite(accuracy)&&accuracy>=0&&accuracy<=100&&rank===(accuracy>=95?'S':accuracy>=90?'A':accuracy>=80?'B':'C'))
  }else require(mode==='workout'&&score===null&&rank===null&&accuracy===null)
 }
 require(rhythms<=s.rhythmSessions&&history.length-rhythms<=s.workoutSessions&&zones.every((n,i)=>n<=s.byZoneSeconds[i]))
 const older=s.sessions-history.length,extra=s.seconds-zones.reduce((a,b)=>a+b,0)
 require(extra<=older*86400&&extra>=s.rhythmSessions-rhythms)
 const result={history,checkins,totals:s}
 prune(result,now)
 return result
}

const duration=s=>s<60?s+t(' 秒','s'):Math.floor(s/60)+t(' 分',' min')+(s%60?' '+s%60+t(' 秒','s'):'')
const sessions=n=>n+t(' 局',n===1?' session':' sessions')
export function statsPanel(p,names,title){
 const s=p.totals,days=heatmap(p),current=streaks(p.checkins).current
 const cards=[[t('累计时长','Total time'),s.seconds<60?duration(s.seconds):Math.floor(s.seconds/60)+t(' 分钟',' min')],
  [t('完成局数','Sessions'),s.sessions],[t('当前连续','Streak'),current+t(' 天',current===1?' day':' days')],[t('最长连续','Best streak'),s.bestStreak+t(' 天',s.bestStreak===1?' day':' days')]]
 const tip=d=>[d.date,sessions(d.count),duration(d.seconds)].join(' · ')
 const rows=p.history.slice().sort((a,b)=>b.ts-a.ts).slice(0,20).map(r=>{
  const time=new Date(r.ts).toTimeString().slice(0,5)
  return '<li><div><b>'+title(r.trackId)+'</b> · '+names[r.zoneId]+'<small>'+r.date+'　'+time+'</small></div><div>'+duration(r.seconds)+'<small>'+(r.mode==='workout'?t('锻炼','Workout'):t('音游','Rhythm')+' · '+r.score+' '+r.rank)+'</small></div></li>'
 }).join('')
 return `<div class="split"><h2>${t('记录','Stats')}</h2><button id="close">${t('返回','Back')}</button></div>
 <div class="summary">${cards.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')}</div>
 <div class="balance"><div><h3>${t('最近 4 周','Last 4 weeks')}</h3>
 <div class="heat">${days.map(d=>`<button class="level${d.level}" data-tip="${tip(d)}" aria-label="${tip(d)}"></button>`).join('')}</div>
 <output id="dayTip">${tip(days.at(-1))}</output></div>
 <div><h3>${t('部位分布','Time by area')}</h3>${names.map((name,i)=>{
  const n=s.byZoneSeconds[i],pct=s.seconds?Math.round(100*n/s.seconds):0
  return `<div class="zone">${name}<span>${duration(n)} · ${pct}%</span></div><div class="bar"><div style="width:${pct}%"></div></div>`
 }).join('')}</div></div>
 <h3>${t('最近训练','Recent sessions')}</h3>
 ${rows?'<ul>'+rows+'</ul>':'<p class="metric">'+t('还没有最近的训练，选一首喜欢的歌开始吧。','Pick a track to log your first session.')+'</p><button id="start" class="primary">'+t('立即开练','Start now')+'</button>'}
 <div class="links"><button id="exportStats">${t('导出记录','Export JSON')}</button><button id="importStats">${t('导入记录','Import JSON')}</button></div>
 <input hidden type="file" accept=".json,application/json" id="backupFile"><output role="status" id="backupStatus"></output>`
}
