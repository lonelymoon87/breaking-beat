import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {daily,Round} from '../src/engine.js'
import {brand} from '../src/brand.js'

let rhythmShot
const proof=process.env.LAUNCH_PROOF==='1'
const launch=async(t,options={})=>{
 const browser=await chromium.launch({channel:'chrome',...options})
 t.after(()=>browser.close())
 return browser
}
const open=async(browser,width=390,height=844,native=false,url)=>{
 const page=await browser.newPage({locale:'zh-CN',viewport:{width,height},deviceScaleFactor:2,offline:!url})
 page.setDefaultTimeout(9000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
 page.on('request',r=>{if(r.url().startsWith('http')&&(!url||!r.url().startsWith(url)))errors.push(r.url())})
 if(native)await page.addInitScript(()=>{
  // Test-only Orca frame. Storage is scoped to this isolated browser context.
  const listeners={},clock=Date.now
  window.advance=0
  Date.now=()=>clock()+advance
  window.orca={
   on(event,fn){listeners[event]=fn},
   host:{async call(method,{key,value}){
    if(method==='agents.list')return {agents:[]}
    if(method==='storage.get')return {value:JSON.parse(localStorage.getItem(key))}
    if(method==='storage.set')return localStorage.setItem(key,JSON.stringify(value))
    throw Error(method)
   }}
  }
  window.statusEvent=(state,paneKey='a')=>listeners['agent.status.changed']({workspaceId:'mock',paneKey,state,receivedAt:Date.now()-32000})
 })
 await page.goto(url?url+'index.html':pathToFileURL(native?'release/plugin/panel.html':'release/index.html').href)
 await page.evaluate(()=>beat.ready)
 return {page,errors}
}
const play=p=>p.waitForFunction(()=>beat.state.view==='play'&&beat.sound.live)
async function finish(p){
 // Render the last segment boundary and then the real finish branch without a minute of waiting.
 await p.evaluate(async()=>{
  const frame=()=>new Promise(requestAnimationFrame)
  const old=beat.sound.displayTime
  beat.sound.displayTime=()=>beat.state.c.end+.01
  await frame()
  beat.sound.displayTime=()=>beat.state.c.stop
  await frame()
  beat.sound.displayTime=old
 })
 await p.waitForSelector('#poster')
}
async function pair(name,left,right){
 const [a,b]=await Promise.all([sharp(left).metadata(),sharp(right).metadata()])
 const height=Math.max(a.height,b.height)
 await sharp({create:{width:a.width+b.width+24,height,channels:3,background:'#14112a'}})
  .composite([{input:left,left:0,top:(height-a.height)/2},{input:right,left:a.width+24,top:(height-b.height)/2}]).png().toFile('proof/'+name+'.png')
}
test('Orca · 多面板邀请、直开、不中断、冷却及关闭持久化',async t=>{
 const b=await launch(t),{page:p,errors}=await open(b,390,844,true)
 await p.evaluate(()=>{statusEvent('working');statusEvent('working','b');statusEvent('working')})
 assert.match(await p.innerText('#elapsed'),/^2 个 Agent · 3\d 秒/)
 await p.waitForSelector('#invite')
 for(const [width,height] of [[360,760],[390,844]]){
  await p.setViewportSize({width,height})
  assert.deepEqual(await overflow(p),[])
  assert.ok(await p.locator('.panel').evaluate(e=>e.scrollHeight<=e.clientHeight+1))
 }
 if(proof){await p.waitForTimeout(350);await p.screenshot({path:'proof/13-orca-agent-trigger.png'})}
 await p.click('[data-k=track][value="2"]')
 await p.click('#accept');await play(p)
 assert.equal(await p.evaluate(()=>beat.state.c.info.id),7)
 await p.evaluate(()=>statusEvent('waiting','b'))
 assert.equal(await p.isVisible('#agentDone'),false)
 await p.evaluate(()=>statusEvent('done'))
 assert.deepEqual(await p.evaluate(()=>[beat.state.view,beat.sound.live]),['play',true])
 assert.match(await p.innerText('#agentDone'),/Agent 有新状态 · 练完再看/)
 await finish(p);assert.match(await p.innerText('.result'),/Agent 有新状态/)
 await p.click('#home')
 await p.evaluate(()=>statusEvent('working'))
 assert.equal(await p.isVisible('#invite'),false)
 await p.evaluate(()=>{advance=901000;statusEvent('working')})
 assert.equal(await p.isVisible('#invite'),true)
 await p.evaluate(()=>statusEvent('blocked'))
 assert.equal(await p.isVisible('#invite'),false)
 await p.evaluate(()=>{advance+=901000;statusEvent('working')})
 await p.click('#later');await p.evaluate(()=>statusEvent('working'))
 assert.equal(await p.isVisible('#invite'),false)
 await p.reload();await p.evaluate(()=>beat.ready)
 await p.evaluate(()=>{advance=1802000;statusEvent('working')})
 assert.equal(await p.isVisible('#invite'),false)
 await p.click('#config');await p.click('#toggleInvite')
 await p.reload();await p.evaluate(()=>beat.ready)
 await p.evaluate(()=>{advance=4000000;statusEvent('working')})
 assert.equal(await p.isVisible('#invite'),false)
 await p.click('#config');assert.equal(await p.getAttribute('#toggleInvite','aria-checked'),'false')
 assert.deepEqual(errors,[])
})
test('五键判定 · 左右方向块、键盘、精准点击、窗口边界、断连回顾及个人最佳',async t=>{
 for(const [ms,grade] of [[50,'PERFECT'],[51,'GREAT'],[95,'GREAT'],[96,'GOOD'],[135,'GOOD'],[136,'MISS']]){
  const r=new Round({game:true,notes:[{t:1,key:'left',dir:-1,type:'tap',s:{name:'左出拳'}}]})
  r.input(1+ms/1000,true,'left');assert.equal(r.last.grade,grade)
 }
 const b=await launch(t),{page:p,errors}=await open(b)
 assert.equal(await p.locator('#invite').count(),0)
 await p.click('#config');assert.equal(await p.locator('#toggleInvite').count(),0);await p.click('#close')
 await p.click('[data-k=track][value="2"]');await p.click('[data-k=tier][value="2"]')
 await p.click('#mode');await p.click('#start');await play(p)
 await p.evaluate(()=>{
  window.realNow=beat.sound.now
  beat.sound.now=()=>beat.state.c.notes[beat.state.round.index].t
 })
 await p.mouse.click(145,350)
 assert.equal(await p.evaluate(()=>beat.state.round.index),0)
 for(const k of ['a','d',null,null,'ArrowLeft','ArrowRight','a','d']){
  if(k)await p.keyboard.press(k)
  else await p.click('[data-pad='+await p.evaluate(()=>beat.state.c.notes[beat.state.round.index].key)+']')
 }
 assert.deepEqual(await p.evaluate(()=>[...beat.state.c.notes.slice(0,4).map(n=>n.dir),beat.state.round.combo]),[-1,1,-1,1,8])
 const missed=await p.evaluate(()=>{
  beat.sound.now=realNow
  const {round,c}=beat.state
  const skip=c.notes.slice(round.index).find(n=>n.dir===-1).s.name
  let count=0
  for(const n of c.notes.slice(round.index)){
   if(n.s.name===skip&&count<3){count++;round.tick(n.t+.21)}
   else round.input(n.t+(round.index%7===0?.11:0),n.type!=='end',n.key)
  }
  return skip
 })
 await finish(p)
 const label=await p.getAttribute('#poster','aria-label')
 assert.ok(label.includes('新纪录')&&label.includes('漏拍最多 '+missed+' × 3'),label)
 const pb=await p.evaluate(()=>beat.state.round.score)
 assert.ok(pb>0)
 assert.deepEqual(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).reviews[8],brand.pluginId+'.preferences'),{score:pb,worst:[missed,3]})
 if(proof)rhythmShot=await p.screenshot()
 await p.click('#restart');await play(p)
 await finish(p)
 assert.ok((await p.getAttribute('#poster','aria-label')).startsWith('个人最佳 '+pb+' · 漏拍最多'))
 await p.reload();await p.evaluate(()=>beat.ready)
 assert.equal(await p.evaluate(()=>beat.p.best[8]),pb)
 await p.click('#start');await play(p)
 await p.evaluate(()=>{const {round,c}=beat.state;for(const n of c.notes)round.input(n.t,n.type!=='end',n.key)})
 await finish(p)
 assert.match(await p.getAttribute('#poster','aria-label'),/全连达成！/)
 assert.deepEqual(errors,[])
})
test('每日一练 · 本地日期轮转全曲库、当日星标、下一部位与无计分',async t=>{
 const combos=new Set()
 for(let i=1;i<=24;i++){
  const d=daily(new Date(2026,11,26+i))
  assert.deepEqual(d,daily(new Date(2026,11,26+i,23,59)))
  combos.add(d.id)
 }
 assert.equal(combos.size,24)
 const b=await launch(t),{page:p,errors}=await open(b)
 const d=daily()
 await p.click('#daily');await play(p)
 assert.deepEqual(await p.evaluate(()=>[beat.p.track,beat.p.tier,beat.p.game]),[d.track,d.tier,0])
 await finish(p)
 assert.match(await p.getAttribute('#poster','aria-label'),/今日打卡 1 · 连续 1 天 ★ 今日推荐已完成/)
 assert.equal(await p.evaluate(()=>'score' in beat.state.round.resultData),false)
 if(rhythmShot)await pair('14-rhythm-pb-and-review',rhythmShot,await p.screenshot())
 await p.click('#nextTrack');await play(p)
 assert.deepEqual(await p.evaluate(()=>[beat.p.track,beat.p.tier]),[(d.track+1)%4,d.tier])
 await p.reload();await p.evaluate(()=>beat.ready)
 assert.match(await p.innerText('#daily'),/★ 今日完成/)
 assert.deepEqual(errors,[])
})
async function fps(p){
 return p.evaluate(async()=>{
  const frame=()=>new Promise(requestAnimationFrame)
  await new Promise(resolve=>setTimeout(resolve,400))
  const start=await frame()
  let end
  for(let j=0;j<120;j++)end=await frame()
  return +(120000/(end-start)).toFixed(2)
 })
}
async function overflow(p){
 return p.evaluate(()=>[...document.querySelectorAll('html,header,.panel,button,.cards,.status,#rail')].filter(el=>{
  const r=el.getBoundingClientRect()
  return r.width&&(r.left<-.5||r.right>innerWidth+.5||el.scrollWidth>el.clientWidth+1)
 }).map(el=>el.id||el.className||el.tagName))
}
async function webServer(requests){
 const mime={html:'text/html',mp3:'audio/mpeg',webp:'image/webp',png:'image/png',webmanifest:'application/manifest+json'}
 const server=http.createServer((req,res)=>{
  const file=req.url.slice(1)
  if(!/^(?:audio\/)?[\w.-]+$/.test(file)||!fs.existsSync('release/web/'+file)){res.writeHead(404).end();return}
  const data=fs.readFileSync('release/web/'+file)
  requests.push({file,bytes:data.length})
  res.writeHead(200,{'Content-Type':mime[file.split('.').pop()],'Content-Length':data.length})
  res.end(data)
 })
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port+'/'
 return {url,server}
}
test('Web 试听 · 冷启动不加载曲目，B 面试听与开练共用唯一请求',async t=>{
 const b=await launch(t,{args:['--autoplay-policy=no-user-gesture-required']})
 const requests=[],{server,url}=await webServer(requests)
 t.after(async()=>{
  const closed=once(server,'close')
  server.close();server.closeAllConnections();await closed
 })
 const {page:p,errors}=await open(b,390,844,false,url)
 await p.waitForFunction(()=>beat.sound.lobby.live)
 await p.waitForLoadState('networkidle')
 const first=requests.slice(),bytes=first.reduce((n,r)=>n+r.bytes,0)
 const transfer=await p.evaluate(()=>[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].reduce((n,r)=>n+r.transferSize,0))
 assert.ok(transfer>0&&transfer<3000000&&bytes<3000000)
 const songs=()=>requests.filter(r=>r.file.startsWith('audio/')).map(r=>r.file)
 assert.deepEqual(songs(),[])
 await p.click('[data-preview="13"]')
 await p.waitForFunction(()=>beat.sound.preview.live)
 assert.deepEqual(songs(),['audio/13.mp3'])
 await p.click('#start');await play(p)
 assert.equal(await p.evaluate(()=>beat.state.c.info.id),13)
 assert.deepEqual(songs(),['audio/13.mp3'])
 assert.deepEqual(errors,[])
 fs.writeFileSync('proof/preview-web.json',JSON.stringify({first,bytes,transfer,songs:songs()},null,2)+'\n')
})
test('静态 Web · 首屏流量、单曲按需加载、手机与桌面帧率和布局',async t=>{
 const b=await launch(t,{args:['--autoplay-policy=no-user-gesture-required']})
 const requests=[],rows=[],shots=[]
 const {server,url}=await webServer(requests)
 try{
  const manifest=JSON.parse(fs.readFileSync('release/web/manifest.webmanifest'))
  assert.equal(manifest.short_name,brand.enName)
  for(const i of manifest.icons)assert.ok(fs.existsSync('release/web/'+i.src))
  for(const [width,height] of [[390,844],[1280,800]]){
   requests.length=0
   const {page:p,errors}=await open(b,width,height,false,url)
   await p.waitForFunction(()=>beat.sound.lobby.live)
   assert.equal(await p.locator('#invite').count(),0)
   const homeFPS=await fps(p),first=requests.slice(),bytes=first.reduce((n,r)=>n+r.bytes,0)
   const transfer=await p.evaluate(()=>[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].reduce((n,r)=>n+r.transferSize,0))
   assert.ok(transfer>0&&transfer<3000000&&bytes<3000000)
   assert.deepEqual(first.map(r=>r.file).filter(n=>n.endsWith('.mp3')),['lobby-bgm.mp3'])
   assert.deepEqual(await overflow(p),[])
   if(proof)shots.push(await p.screenshot())
   await p.click('[data-k=track][value="3"]')
   const song=width===390?22:10
   await p.click('[data-k=song][value="'+song+'"]')
   assert.equal(requests.filter(r=>/^audio\/\d+\.mp3/.test(r.file)).length,0)
   await p.click('#start');await play(p)
   const playFPS=await fps(p)
   assert.deepEqual(requests.filter(r=>/^audio\/\d+\.mp3/.test(r.file)).map(r=>r.file),['audio/'+song+'.mp3'])
   assert.deepEqual(await overflow(p),[])
   assert.deepEqual(errors,[])
   rows.push({width,height,homeFPS,playFPS,bytes,transfer,first,song:requests.find(r=>r.file==='audio/'+song+'.mp3'),errors})
   assert.ok(homeFPS>54&&playFPS>54,JSON.stringify(rows))
   if(width===390){
    await p.setViewportSize({width:844,height:390})
    assert.deepEqual(await overflow(p),[])
    await p.click('#pause');await p.click('#home')
    assert.deepEqual(await overflow(p),[])
   }
   await p.close()
  }
 }finally{
  const closed=once(server,'close')
  server.close();server.closeAllConnections();await closed
 }
 assert.equal(server.listening,false)
 if(proof)await pair('15-web-mobile-pwa',...shots)
 fs.writeFileSync('proof/web-performance.json',JSON.stringify({rows,serverClosed:!server.listening},null,2))
})
