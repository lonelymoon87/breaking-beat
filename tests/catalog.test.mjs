import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import test from 'node:test'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {COACHES,OUTFITS,STUDIOS,ACCESSORIES,TRACK_GROUPS,TRACKS,available,selectedId} from '../src/catalog.js'
import {chart,Round,daily} from '../src/engine.js'

const json=path=>JSON.parse(fs.readFileSync(path))
const data=json('charts/beats.json'),bp=json('docs/choreo-blueprint.json')
const key='breaking-beat.preferences'
const pageFor=async t=>{
 const browser=await chromium.launch({channel:'chrome'})
 t.after(()=>browser.close())
 const page=await browser.newPage({offline:true,locale:'zh-CN',viewport:{width:360,height:760}})
 page.setDefaultTimeout(8000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 t.after(()=>assert.deepEqual(errors,[]))
 await page.goto(pathToFileURL('release/plugin/panel.html').href)
 await page.evaluate(()=>beat.ready)
 return page
}
test('内容注册表与每日一练 · 24 首轮转、槽位回退与未开放内容过滤',()=>{
 assert.deepEqual([COACHES,OUTFITS,ACCESSORIES,STUDIOS].map(list=>list.length),[2,4,4,3])
 for(const item of [...COACHES,...OUTFITS,...ACCESSORIES,...STUDIOS]){
  assert.ok(available(item)&&item.unlocked===true&&item.unlockRule===null)
 }
 assert.equal(available({unlocked:false}),false)
 assert.equal(available({unlockRule:{quest:1}}),false)
 assert.ok(available({}))
 assert.equal(TRACK_GROUPS.flat().length,12)
 for(const [slot,ids] of TRACK_GROUPS.flat().entries()){
  assert.deepEqual(ids,[slot,slot+12])
  const prefs={track:Math.floor(slot/3),tier:slot%3,tracksBySlot:{[slot]:99}}
  assert.equal(selectedId(prefs),slot)
  prefs.tracksBySlot[slot]=ids[1]
  assert.equal(selectedId(prefs),ids[1])
 }
 const days=TRACKS.map(({id})=>daily(new Date(2026,11,19+id)))
 assert.equal(new Set(days.map(d=>d.id)).size,24)
 for(const d of days)assert.equal(TRACKS[d.id].slot,d.track*3+d.tier)
})
test('独立教练和装扮 · 两种语言、两种手机宽度、旧偏好和每位教练的穿搭',async t=>{
 const p=await pageFor(t)
 await p.evaluate(k=>localStorage.setItem(k,JSON.stringify({male:'alto',suit:2,history:{'2026-1-1':2},best:{8:500},reviews:{8:{score:500}}})),key)
 await p.reload();await p.evaluate(()=>beat.ready)
 const saved=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
 for(const field of ['unlocks','quests','tracksBySlot'])assert.deepEqual(saved[field],{})
 assert.deepEqual([saved.male,saved.suit,saved.checkins['2026-1-1'],saved.best[8],saved.reviews[8].score],[1,2,2,500,500])
 const check=async()=>{
  assert.doesNotMatch(await p.innerText('body'),/敬请期待|locked|coming soon|🔒|🔐/i)
  assert.equal(await p.locator('.panel button:disabled').count(),0)
  const issues=await p.evaluate(()=>[...document.querySelectorAll('header,.top,.panel,button')].filter(e=>{
   const r=e.getBoundingClientRect()
   return r.width&&(r.x<0||r.right>innerWidth+1||r.bottom>innerHeight+1||e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)
  }).map(e=>[e.className,e.id,e.scrollHeight,e.clientHeight]))
  assert.deepEqual(issues,[])
 }
 for(const lang of ['zh','en']){
  await p.click('#config');await p.click('[data-k=lang][value='+lang+']');await p.click('#close')
  for(const [width,height] of [[360,760],[390,844],[1280,800]]){
   await p.setViewportSize({width,height})
   await check()
   assert.equal(await p.locator('.songs button[data-k=song]').count(),2)
   assert.ok(await p.evaluate(()=>{
    const rects=[...document.querySelectorAll('.top>button:not([hidden]),#mute,#mix')].map(e=>e.getBoundingClientRect())
    const mid=rects[0].y+rects[0].height/2
    return rects.length===7&&rects.every((r,i)=>r.top<mid&&r.bottom>mid&&(!i||r.left>=rects[i-1].right-.5))
   }))
   await p.click(width===360?'#coaches':'#coach');await check()
   assert.equal(await p.locator('[data-k=male] small').count(),2)
   assert.equal(await p.locator('[data-k=suit]').count(),0)
   await p.click('[data-k=male][value="0"]');await p.click('#close')
   await p.click(width===360?'#styles':'#dress');await check()
   assert.equal(await p.locator('[data-k=male]').count(),0)
   assert.equal(await p.locator('[data-k=suit]').count(),4)
   assert.equal(await p.locator('.backdrops button').count(),3)
   await p.click('[data-k=suit][value="1"]');await p.click('#close')
   await p.click('#coach');await p.click('[data-k=male][value="1"]')
   assert.equal(await p.evaluate(()=>beat.p.suit),2)
   await p.click('#close')
  }
 }
})
test('24 首音频 · 成品解码、实测 BPM / 相位、整数拍、响度和尾部母带核对',()=>{
 if(!fs.existsSync('assets/raw')){
  // Public clones have the release encodes, but no production masters.
  for(const {id} of TRACKS){
   const file='assets/'+id+'.mp3'
   const pcm=execFileSync('ffmpeg',['-v','error','-i',file,'-ar','44100','-ac','1','-f','s16le','-'],{maxBuffer:12<<20})
   assert.ok(Math.abs(pcm.length/88200-data[id].duration)<.001)
   assert.deepEqual(fs.readFileSync(file),fs.readFileSync('release/web/audio/'+id+'.mp3'))
   assert.equal(fs.readFileSync('plugin/track-'+id+'.js','utf8'),'ASSETS.songs['+id+']="'+fs.readFileSync(file).toString('base64')+'"')
  }
  return
 }
 const python=fs.existsSync('.tmp/venv/bin/python')?'.tmp/venv/bin/python':'python3'
 execFileSync(python,['scripts/audit-audio.py'])
 const audit=json('proof/audio-audit.json')
 assert.equal(audit.length,24)
 for(const row of audit){
  assert.ok(row.duration<112&&row.startSeconds+row.duration<112&&row.minTailCorrelation>.9)
  assert.ok(row.masterMatch>.95&&row.outputMatch<.25&&row.watermarkMarginSeconds>0,'语音水印残留 '+row.id)
  assert.ok(Math.abs(row.medianPhaseErrorMs)<10&&Math.abs(row.bpm-data[row.id].bpm)<.01)
 }
})
test('24 谱 · 双模式同一时钟、五键全连与扫键断连',()=>{
 for(const {id,slot} of TRACKS){
  const c=chart(bp.routines[slot],data[id],true)
  const workout=chart(bp.routines[slot],data[id],false)
  assert.deepEqual(c.segments,workout.segments)
  assert.ok(!workout.notes.length&&workout.stop===c.stop)
  const clean=new Round(c),mash=new Round(c)
  for(const note of c.notes){
   assert.ok(Math.abs(note.t-data[id].beats[note.beat+4])<.000001)
   clean.input(note.t,note.type!=='end',note.key)
  }
  assert.ok(clean.result().full&&clean.combo===c.notes.length&&clean.accuracy===100)
  for(let t=c.start;t<c.stop;t+=.04)for(const k of ['left','up','center','down','right']){
   mash.input(t,true,k);mash.input(t,false,k)
  }
  assert.ok(!mash.result().full&&mash.max<=1&&mash.counts.BAD>100)
 }
})
test('24 首实机面板 · 选曲、HUD、海报、逐曲 PB 和漏拍回顾刷新后独立保留',async t=>{
 const p=await pageFor(t)
 await p.click('#mode')
 const results={}
 for(const {id,slot,zh} of TRACKS){
  await p.evaluate(({id,slot})=>{
   for(const [k,v] of [['track',Math.floor(slot/3)],['tier',slot%3],['song',id]])
    document.querySelector('[data-k='+k+'][value="'+v+'"]').click()
   document.querySelector('#start').click()
  },{id,slot})
  await p.waitForFunction(()=>beat.state.view==='play'&&beat.sound.live)
  assert.ok((await p.innerText('.status')).includes(zh))
  results[id]=await p.evaluate(async id=>{
   const {round,c}=beat.state
   if(c.info.id!==id)throw Error('wrong recording')
   for(const n of c.notes.slice(0,id%8+1))round.input(n.t,n.type!=='end',n.key)
   const old=beat.sound.displayTime
   beat.sound.displayTime=()=>c.stop
   await new Promise(requestAnimationFrame)
   beat.sound.displayTime=old
   return {score:round.score,worst:round.result().worst}
  },id)
  assert.ok(results[id].worst)
  assert.ok((await p.getAttribute('#poster','aria-label')).includes(zh))
  await p.evaluate(()=>document.querySelector('#home').click())
 }
 await p.reload();await p.evaluate(()=>beat.ready)
 const prefs=await p.evaluate(()=>beat.p)
 assert.deepEqual(prefs.reviews,results)
 for(const {id,slot} of TRACKS){
  assert.equal(prefs.best[id],results[id].score)
  assert.equal(prefs.tracksBySlot[slot],slot+12)
 }
})
test('三端交付 · 音频一致、Orca 校验、白名单文件和 36 MiB 预算',()=>{
 const root='release/plugin/'
 const {result}=JSON.parse(execFileSync('orca',['plugin','validate',root,'--json']))
 assert.ok(result.valid)
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings??[],[])
 let bytes=0
 for(const name of fs.readdirSync(root,{recursive:true})){
  const stat=fs.statSync(root+name)
  if(!stat.isFile())continue
  assert.match(name,/^(?:LICENSE|panel\.html|orca-plugin\.json|track-\d+\.js|lobby-bgm\.js|assets\/[\w-]+\.(?:jpg|png))$/)
  bytes+=stat.size
 }
 assert.ok(bytes<36*2**20&&fs.statSync(root+'panel.html').size<10*2**20)
 const offline=fs.readFileSync('release/index.html','utf8')
 for(const {id} of TRACKS){
  const b64=fs.readFileSync('release/web/audio/'+id+'.mp3').toString('base64')
  assert.ok(offline.includes(b64))
  assert.equal(fs.readFileSync(root+'track-'+id+'.js','utf8'),'ASSETS.songs['+id+']="'+b64+'"')
 }
})
