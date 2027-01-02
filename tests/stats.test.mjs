import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {emptyStats,record,heatmap,migrate,backup,parseBackup,streaks,dateString} from '../src/stats.js'
import {brand} from '../src/brand.js'

const key=brand.pluginId+'.preferences'
test('Calendar boundaries, legacy counts, streaks, zone totals and 365-day retention',()=>{
 const p=emptyStats(),today=new Date(2027,0,2,12)
 const old={history:{'2025-12-1':1,'2026-12-31':2,'2027-01-01':1},invite:false}
 migrate(p,old)
 assert.equal(p.cooldown,0)
 assert.deepEqual(streaks(p.checkins,today),{best:2,current:2})
 record(p,0,51,{},new Date(2026,0,2))
 record(p,4,80,{},new Date(2026,0,3))
 record(p,7,60,{},today)
 p.game=1
 record(p,22,75,{rank:'A',score:92000,accuracy:92},today)
 assert.equal(p.history.length,3)
 assert.deepEqual(p.totals,{sessions:8,workoutSessions:7,rhythmSessions:1,seconds:266,byZoneSeconds:[51,80,60,75],bestStreak:3})
 const days=heatmap(p,today)
 assert.equal(days.length,28)
 assert.equal(days[0].date,'2026-12-06')
 assert.deepEqual(days.at(-1),{count:2,seconds:135,level:3,date:'2027-01-02'})
 const data=backup(p)
 assert.deepEqual(parseBackup(JSON.stringify(data),today).history,p.history)
 for(const corrupt of [d=>d.totals.seconds++,d=>d.history[1].ts=-1,d=>d.history[1].mode='x',
  d=>d.history[1].trackId=88,d=>d.history[1].zoneId=3,d=>d.history[1].date='2027-02-29',
  d=>d.history[2].accuracy=101,d=>d.history[2].rank='<b>',d=>d.history[0].extra=0,
  d=>d.checkins.bad=1,d=>d.totals.sessions=1,d=>d.history[0].score=123]){
  const copy=structuredClone(data);corrupt(copy)
  assert.throws(()=>parseBackup(JSON.stringify(copy),today))
 }
})
async function pageFor(t,plugin=false){
 const b=await chromium.launch({channel:'chrome'})
 t.after(()=>b.close())
 const p=await b.newPage({locale:'zh-CN',offline:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 t.after(()=>assert.deepEqual(errors,[]))
 p.setDefaultTimeout(8000)
 if(plugin)await p.addInitScript(()=>{
  let listener
  window.clock=new Date(2027,0,2,10).getTime()
  Date.now=()=>clock
  window.orca={on(_,fn){listener=fn},host:{async call(method,{key,value}){
   if(method==='agents.list')return {agents:[]}
   if(method==='storage.get')return {value:JSON.parse(localStorage.getItem(key))}
   if(method==='storage.set')return localStorage.setItem(key,JSON.stringify(value))
   throw Error(method)
  }}}
  window.eventAt=(ms,state='working')=>{clock+=ms;listener({state,paneKey:'a',receivedAt:clock})}
 })
 await p.goto(pathToFileURL(plugin?'release/plugin/panel.html':'release/index.html').href)
 await p.evaluate(()=>beat.ready)
 return p
}
const reload=async p=>{await p.reload();await p.evaluate(()=>beat.ready)}
async function complete(p,start='#start'){
 await p.click(start);await p.waitForFunction(()=>beat.state.view==='play')
 await p.evaluate(async()=>{
  const old=beat.sound.displayTime
  beat.sound.displayTime=()=>beat.state.c.stop
  await new Promise(requestAnimationFrame)
  beat.sound.displayTime=old
 })
 await p.waitForSelector('#poster')
 await p.click('#home')
}
test('Stats · complete both modes, omit practice, reload, JSON validation, cancel, reset and restore',async t=>{
 const p=await pageFor(t)
 await p.click('#practice');await complete(p,'#repeat')
 assert.equal(await p.evaluate(()=>beat.p.history.length),0)
 await complete(p);await p.click('#mode');await complete(p)
 await reload(p)
 const data=await p.evaluate(()=>beat.p)
 assert.deepEqual(data.history.map(r=>r.mode),['workout','rhythm'])
 assert.equal(data.totals.sessions,2)
 assert.equal(data.totals.seconds,data.history.reduce((n,r)=>n+r.seconds,0))
 await p.click('#statsQuick')
 assert.equal(await p.locator('.heat button').count(),28)
 assert.equal(await p.locator('.bar div').first().evaluate(n=>n.style.width),'100%')
 await p.locator('.heat button').last().click()
 assert.match(await p.innerText('#dayTip'),/2 局/)
 const [download]=await Promise.all([p.waitForEvent('download'),p.click('#exportStats')])
 assert.equal(download.suggestedFilename(),'breaking-beat-history-'+dateString()+'.json')
 const file=fs.readFileSync(await download.path())
 const upload=buffer=>p.setInputFiles('#backupFile',{name:'test.json',mimeType:'application/json',buffer})
 for(const bad of ['{',file.toString().replace('"zoneId":0','"zoneId":10')]){
  await upload(Buffer.from(bad))
  await p.waitForFunction(()=>document.querySelector('#backupStatus').innerText.includes('有误'))
  assert.deepEqual(await p.evaluate(()=>beat.p),data)
 }
 await upload(file);await p.click('#cancelImport')
 await p.click('#close');await p.click('#config');await p.click('#reset');await p.click('#confirmReset')
 await reload(p)
 assert.deepEqual(await p.evaluate(()=>[beat.p.totals,beat.p.history,beat.p.checkins]),[emptyStats().totals,[],{}])
 await p.click('#stats');assert.ok(await p.isVisible('#start'))
 await upload(file);await p.click('#confirmImport')
 await p.waitForFunction(()=>document.querySelectorAll('.stats li').length===2)
 await reload(p)
 assert.deepEqual(await p.evaluate(()=>beat.p.history),data.history)
})
test('Agent · sustained work, cooldown choices, disabled legacy switch and daily cap',async t=>{
 const p=await pageFor(t,true)
 const step=async(ms,expected,state)=>{await p.evaluate(([ms,state])=>eventAt(ms,state),[ms,state]);assert.equal(await p.isVisible('#invite'),expected)}
 assert.equal(await p.evaluate(()=>beat.p.cooldown),30)
 await step(0,false);await step(15000,false,'done')
 await step(0,false);await step(19999,false);await step(1,true)
 for(const n of [30,15,60]){
  await p.click('#config');await p.click('[data-k=cooldown][value="'+n+'"]');await p.click('#close')
  if(n===60){await step(45*60000-1,false);await step(1,true)}
  await p.click('#later');await step(n*60000-1,false);await step(1,true)
 }
 await p.click('#config');await p.click('[data-k=cooldown][value="0"]');await p.click('#close')
 await step(86400000,false)
 await p.evaluate(k=>localStorage.setItem(k,JSON.stringify({invite:false,history:{'2027-1-1':1,'2027-1-2':1},best:{1:75},suit:2})),key)
 await reload(p);await step(0,false);await step(30000,false)
 assert.deepEqual(await p.evaluate(()=>[beat.p.cooldown,beat.p.totals.sessions,beat.p.totals.bestStreak,beat.p.suit,beat.p.best[1]]),[0,2,2,2,75])
 await p.click('#config');await p.click('[data-k=cooldown][value="15"]');await p.click('#close')
 await complete(p);await step(899999,false);await step(1,true)
 await p.click('#mode');await complete(p);await step(901000,false)
 await step(86400000,true)
})
test('Stats · bilingual layout, mobile and desktop, empty and populated',async t=>{
 const p=await pageFor(t)
 const stats=emptyStats()
 for(let i=0;i<24;i++)record(stats,i,75,{})
 await p.evaluate(s=>Object.assign(beat.p,s),stats)
 for(const lang of ['en','zh']){
  await p.click('#config');await p.click('[data-k=lang][value='+lang+']');await p.click('#close')
  for(const [width,height] of [[1280,800],[360,760],[390,844]]){
   await p.setViewportSize({width,height})
   await p.click('#stats')
   assert.equal(await p.innerText('.stats h2'),lang==='en'?'Stats':'记录')
   const issues=await p.evaluate(()=>[...document.querySelectorAll('header,.panel,.stats button,.summary>div,.zone,.stats li')].filter(e=>{
    const r=e.getBoundingClientRect()
    return r.x<0||r.right>innerWidth+1||(!e.closest('ul')&&(r.top<0||r.bottom>innerHeight+1))||e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1
   }).map(e=>e.outerHTML.slice(0,75)))
   assert.deepEqual(issues,[],lang+width+JSON.stringify(issues))
   await p.click('#close')
  }
 }
})
test('Version, branding and metadata across build targets and README files',()=>{
 assert.equal(brand.zhName,'粉碎节拍')
 assert.equal(brand.taglineZh,'跟上节拍，打破久坐')
 for(const path of ['release/plugin/orca-plugin.json','release/plugin/panel.html','release/web/index.html','release/index.html','release/安装并打开.command','README.md','README.zh-CN.md']){
  const content=fs.readFileSync(path,'utf8').replace(/\\u([a-f0-9]{4})/gi,(_,n)=>String.fromCharCode(parseInt(n,16)))
  assert.ok(content.includes(brand.version),path)
  assert.ok(!content.includes(['续','命'].join(''))&&!content.includes(['跟着节拍','动一分钟'].join('')),path)
  if(path.endsWith('orca-plugin.json'))assert.doesNotMatch(content,/\p{Script=Han}/u)
  else if(path==='README.md')assert.doesNotMatch(content.slice(content.indexOf('\n')),/[\u4e00-\u9fff]/)
  else assert.ok(content.includes(brand.zhName)&&content.includes(brand.taglineZh),path)
 }
})
