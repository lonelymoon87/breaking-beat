import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {TRACKS} from '../src/catalog.js'
const grid=JSON.parse(fs.readFileSync('charts/beats.json'))
const button=id=>'[data-preview="'+id+'"]'
async function open(t,offline=false){
 const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
 t.after(()=>browser.close())
 const p=await browser.newPage({locale:'zh-CN',offline:true,viewport:{width:360,height:760}})
 p.setDefaultTimeout(6000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 t.after(()=>assert.deepEqual(errors,[]))
 await p.addInitScript(()=>{
  // Record audio-clock intervals on the actual Web Audio sources. Observe
  // the preview's post-envelope volume independently of the UI controls.
  window.sources=[]
  const edges=new WeakMap(),connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(dest,...args){
   edges.set(this,dest)
   return connect.call(this,dest,...args)
  }
  const ramps=new WeakMap()
  for(const method of ['linearRampToValueAtTime','setValueAtTime']){
   const original=AudioParam.prototype[method]
   AudioParam.prototype[method]=function(value,at){
    if(!ramps.has(this))ramps.set(this,[])
    ramps.get(this).push([method,value,at])
    return original.call(this,value,at)
   }
  }
  const proto=AudioBufferSourceNode.prototype,start=proto.start,stop=proto.stop
  const log=new WeakMap()
  proto.start=function(at,offset,duration){
   if(this.buffer?.length===1)return start.call(this)
   const row={loop:this.loop,at,offset,duration}
   log.set(this,row);sources.push(row)
   if(duration===12){
    row.envelope=ramps.get(edges.get(this).gain)
    window.clipVolume=edges.get(edges.get(this)).gain
    window.clipClock=this.context
   }
   if(this.loop)row.fade=ramps.get(edges.get(edges.get(edges.get(this))).gain)?.[1]?.[2]-at
   this.addEventListener('ended',()=>row.ended=this.context.currentTime)
   return start.call(this,at,offset,duration)
  }
  proto.stop=function(end){
   const row=log.get(this)
   if(row&&!row.ended)Object.assign(row,{stop:this.context.currentTime,end:end??this.context.currentTime})
   return stop.call(this,end)
  }
 })
 await p.goto(pathToFileURL(offline?'release/index.html':'release/plugin/panel.html').href)
 await p.evaluate(()=>beat.ready)
 await lobby(p)
 return p
}
const lobby=p=>p.waitForFunction(()=>beat.sound.lobby.live&&!beat.sound.preview.live)
async function preview(p,id){
 await p.click(button(id))
 await p.waitForFunction(id=>beat.sound.preview.id===id&&beat.sound.preview.live&&!beat.sound.lobby.live,id)
}
test('试听布局 · 双语三种尺寸逐曲检查完整曲名、整数拍速、独立按钮与点击区域',async t=>{
 const p=await open(t)
 for(const lang of ['zh','en']){
  await p.click('#config');await p.click('[data-k=lang][value='+lang+']');await p.click('#close')
  for(const [width,height] of [[1280,800],[360,760],[390,844]]){
   await p.setViewportSize({width,height})
   const rows=await p.evaluate(()=>{
    const rows=[]
    for(let i=0;i<12;i++){
     for(const [key,v] of [['track',Math.floor(i/3)],['tier',i%3]])document.querySelector('[data-k='+key+'][value="'+v+'"]').click()
     for(const song of document.querySelectorAll('[data-k=song]')){
      const b=song.nextElementSibling,r=b.getBoundingClientRect(),box=song.getBoundingClientRect()
      const title=song.firstChild,meta=song.lastChild
      const fits=[title,meta].every(el=>{
       const text=document.createRange()
       text.selectNodeContents(el)
       const rect=text.getBoundingClientRect()
       return text.getClientRects().length===1&&rect.left>=box.left&&rect.right<=r.left&&rect.top>=box.top&&rect.bottom<=box.bottom
      })
      const visible=box.left>=0&&box.right<=innerWidth&&box.bottom<=innerHeight&&r.right<=box.right&&r.top>=box.top&&r.bottom<=box.bottom&&r.width>=34
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b
      rows.push([+song.value,+b.dataset.preview,title.textContent,meta.textContent,b.textContent,b.title,b.getAttribute('aria-label'),fits,visible,hit])
     }
    }
    return rows.sort((a,b)=>a[0]-b[0])
   })
   const hint=lang==='zh'?'试听':'Preview'
   assert.deepEqual(rows,TRACKS.map(({id,zh,en,styleZh,styleEn})=>{
    const title=lang==='zh'?zh:en
    return [id,id,title,(lang==='zh'?styleZh:styleEn)+' · '+Math.round(grid[id].bpm)+' BPM','▶',hint,hint+' '+title,true,true,true]
   }),lang+' '+width)
  }
 }
})
test('试听播放 · 插件 A/B 切换、真实拍点及频谱、静音增益、手停与自然结束恢复',async t=>{
 const p=await open(t)
 await p.click('#mute')
 await preview(p,1)
 assert.equal(await p.getAttribute('#mute','aria-pressed'),'false')
 await preview(p,13)
 assert.equal(await p.innerText(button(13)),'■')
 assert.equal(await p.innerText(button(1)),'▶')
 assert.equal(await p.getAttribute('[data-k=song][value="13"]','aria-pressed'),'true')
 await p.waitForFunction(()=>beat.sound.preview.sample().progress>.04)
 const sample=await p.evaluate(()=>{
  const {beat:phase,bins}=beat.sound.preview.sample()
  const button=document.querySelector('[data-preview="13"]'),arc=button.querySelector('.sweep')
  return {phase,pose:beat.probe().beat,peak:Math.max(...bins),time:clipClock.currentTime-sources.at(-1).at,
   progress:arc?1-arc.getAttribute('stroke-dashoffset')/100:button.style.getPropertyValue('--progress')}
 })
 assert.ok(Math.abs(sample.phase-16-sample.time*grid[13].bpm/60)<.01&&Math.abs(sample.pose-sample.phase)<.1)
 assert.ok(sample.peak>0&&parseFloat(sample.progress)>0)
 await p.keyboard.press('m')
 assert.equal(await p.evaluate(()=>clipVolume.value),0)
 await p.click('#mute');await p.click('#mix')
 await p.locator('[data-level=volume]').press('End')
 assert.ok(Math.abs(await p.evaluate(()=>clipVolume.value)-.74)<.0001)
 await p.click('#mix')
 await p.click(button(13));await lobby(p)
 await preview(p,13)
 await p.waitForFunction(()=>beat.sound.lobby.live&&beat.sound.preview.id===null,null,{timeout:15000})
 assert.equal(await p.innerText(button(13)),'▶')
 const events=await p.evaluate(()=>sources)
 assert.deepEqual(events.map(e=>e.loop),[true,false,false,true,false,true])
 for(const [i,id] of [[1,1],[2,13],[4,13]]){
  const e=events[i]
  assert.ok(Math.abs(e.offset-grid[id].phase-16*60/grid[id].bpm)<1e-6)
  assert.equal(e.duration,12)
  assert.deepEqual(e.envelope.map(([m,v,t])=>[m,v,Math.round((t-e.at)*1000)]),[
   ['setValueAtTime',0,0],['linearRampToValueAtTime',1,180],
   ['setValueAtTime',1,11650],['linearRampToValueAtTime',0,12000]
  ])
 }
 for(const i of [0,3])assert.ok(events[i].end-events[i].stop<=.2&&events[i].end>events[i].stop)
 for(let i=0;i<5;i++)assert.ok(events[i+1].at>=(events[i].end??events[i].at+12)-.001,JSON.stringify(events))
 assert.ok(events[3].at-events[2].stop+events[3].fade<.5&&events[5].at-events[4].at+events[5].fade<12.5)
 assert.ok(events[4].ended>=events[4].at+11.99)
 fs.writeFileSync('proof/preview-audio.json',JSON.stringify({sample,events},null,2)+'\n')
})
test('试听中断 · 离线版延迟解码乱序、曲速部位与页面切换、隐藏、开练互斥',async t=>{
 const p=await open(t,true)
 await p.evaluate(()=>{
  const decode=AudioContext.prototype.decodeAudioData
  AudioContext.prototype.decodeAudioData=async function(...args){
   AudioContext.prototype.decodeAudioData=decode
   const buffer=await decode.apply(this,args)
   return new Promise(resolve=>window.releaseFirst=()=>resolve(buffer))
  }
 })
 await p.click(button(1))
 await p.waitForFunction(()=>window.releaseFirst!==undefined)
 await preview(p,13)
 await p.evaluate(()=>releaseFirst())
 await p.waitForTimeout(250)
 assert.deepEqual(await p.evaluate(()=>[sources.length,beat.sound.preview.id]),[2,13])
 for(const key of ['tier','track','coach']){
  if(key==='coach'){
   await p.click('#coach');await lobby(p)
   await p.click('[data-k=male][value="1"]');await p.click('#close')
  }else{
   await p.click('[data-k='+key+'][value="2"]');await lobby(p)
   await p.click('[data-k='+key+'][value="'+(key==='tier'?1:0)+'"]')
  }
  await preview(p,13)
 }
 await p.evaluate(()=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:true})
  document.dispatchEvent(new Event('visibilitychange'))
 })
 assert.deepEqual(await p.evaluate(()=>[beat.sound.preview.id,!!beat.sound.lobby.live,!!sources.at(-1).stop]),[null,false,true])
 await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))})
 await lobby(p)
 await preview(p,13)
 await p.click('#start');await p.waitForFunction(()=>beat.sound.live)
 const [clip,training]=await p.evaluate(()=>sources.slice(-2))
 assert.ok(clip.duration===12&&clip.end<=training.at&&training.offset===0&&!training.loop)
 assert.deepEqual(await p.evaluate(()=>[beat.state.c.info.id,beat.state.c.info.bpm,beat.sound.preview.id,!!beat.sound.lobby.live]),[13,grid[13].bpm,null,false])
})
