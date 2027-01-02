import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import {once} from 'node:events'
import {chromium} from 'playwright'
import {portalHtml} from '../scripts/portal.mjs'
import {brand} from '../src/brand.js'

test('HTML5 package uses relative media, without external links',()=>{
 const html=portalHtml(fs.readFileSync('release/web/index.html','utf8'))
 assert.equal(html.match(/<style>(.*?)<\/style>/s)[1],fs.readFileSync('src/style.css','utf8'))
 assert.doesNotMatch(html,/@lonelymoon87|github\.com\/lonelymoon87|beat\.lonelymoon\.app|href="https?:|property="og:|name="twitter:/)
 const assets=JSON.parse(html.match(/const ASSETS=(\{.*?\});/)[1])
 assert.equal(assets.site,false)
 for(const name of [...assets.models,...assets.songs,...assets.portraits,...assets.images,assets.lobby])assert.match(name,/^\.\//)
})

async function openWeb(t,portal=false){
 const server=http.createServer((req,res)=>{
  const file=req.url.split('?')[0].split('/').at(-1)
  if(!/^[\w.-]+$/.test(file)||file.startsWith('.'))return res.writeHead(404).end()
  const path='release/web/'+(file.match(/^\d+\.mp3$/)?'audio/':'')+file
  if(!fs.existsSync(path))return res.writeHead(404).end()
  const data=fs.readFileSync(path)
  res.end(portal&&file==='index.html'?portalHtml(data.toString()):data)
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>{server.close();server.closeAllConnections()})
 const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=document-user-activation-required']})
 t.after(()=>browser.close())
 const page=await browser.newPage({locale:'zh-CN',hasTouch:true,viewport:{width:390,height:844}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 t.after(()=>assert.deepEqual(errors,[]))
 page.setDefaultTimeout(6000)
 return {page,url:'http://127.0.0.1:'+server.address().port+'/embed/game/index.html'}
}
for(const portal of [false,true])test((portal?'Portal':'Website')+' · GitHub link policy in both languages',async t=>{
 const {page:p,url}=await openWeb(t,portal)
 await p.goto(url)
 await p.tap('#enterSound')
 await p.waitForSelector('#intro',{state:'detached'})
 assert.equal(await p.locator('a').count(),0)
 await p.tap('#config')
 for(const lang of ['zh','en']){
  await p.tap('[data-k=lang][value='+lang+']')
  const links=p.locator('a')
  assert.equal(await links.count(),portal?0:1)
  if(!portal){
   assert.deepEqual(await links.evaluate(a=>[a.textContent,a.href,a.target,a.rel]),
    [(lang==='zh'?'开源项目':'Open Source')+' · MIT · GitHub @lonelymoon87',brand.repoUrl,'_blank','noopener noreferrer'])
   assert.ok(await links.isVisible())
  }
 }
})

test('Web · delayed MP3, cancellation, full 12-second sweep, shared buffers',async t=>{
 const {page:p,url}=await openWeb(t)
 await p.addInitScript(()=>{
  const fetch=window.fetch,decode=AudioContext.prototype.decodeAudioData
  window.requests=[];window.decoded=0
  window.fetch=(url,opts)=>{
   if(url.startsWith('audio/'))requests.push({url,signal:opts.signal})
   return fetch(url,opts)
  }
  AudioContext.prototype.decodeAudioData=function(...args){decoded++;return decode.apply(this,args)}
 })
 await p.route('**/audio/*.mp3*',async route=>{
  await new Promise(resolve=>setTimeout(resolve,550))
  await route.continue()
 })
 await p.goto(url)
 await p.tap('#enterSound')
 await p.waitForSelector('#intro',{state:'detached'})
 const first=p.locator('[data-preview="1"]'),second=p.locator('[data-preview="13"]')
 const state=(b,v)=>b.evaluate((el,v)=>el.dataset.state===v,v)
 for(const b of [first,second]){
  const {width,height}=await b.boundingBox()
  assert.ok(width>=40&&height>=40)
 }
 await first.tap()
 assert.ok(await state(first,'loading'))
 assert.equal(await first.locator('svg').evaluate(el=>getComputedStyle(el).animationName),'spin')
 await first.tap()
 assert.ok(await state(first,'idle'))
 await first.tap()
 await second.tap()
 assert.ok(await state(first,'idle')&&await state(second,'loading'))
 assert.deepEqual(await p.evaluate(()=>requests.map(r=>r.signal.aborted)),[true,true,false])
 await p.waitForSelector('[data-state=playing]')
 const offsets=await p.evaluate(async()=>{
  const button=document.querySelector('[data-state=playing]'),arc=button.querySelector('.sweep')
  const values=[]
  while(button.dataset.state==='playing'){
   values.push([+arc.getAttribute('stroke-dashoffset'),beat.sound.preview.sample().progress])
   await new Promise(requestAnimationFrame)
  }
  return values
 })
 assert.ok(offsets.length>60&&offsets[0][0]>95&&offsets.at(-1)[0]<3)
 assert.ok(offsets.every(([v,t],i)=>Math.abs(v-100*(1-t))<2&&(!i||v<=offsets[i-1][0])))
 assert.ok(await state(second,'idle'))
 assert.equal(await second.locator('.sweep').getAttribute('stroke-dashoffset'),'100')
 await first.tap();await p.waitForSelector('[data-state=playing]')
 await second.tap()
 await p.waitForSelector('[data-preview="13"][data-state=playing]',{timeout:350})
 assert.equal(await p.locator('[data-state=playing]').count(),1)
 await p.tap('#start')
 await p.waitForFunction(()=>beat.sound.live)
 assert.deepEqual(await p.evaluate(()=>[requests.length,decoded,beat.sound.preview.id,beat.state.c.info.id]),[4,3,null,13])
})

test('Web · a stalled lobby download cannot trap the player',async t=>{
 const {page:p,url}=await openWeb(t)
 await p.addInitScript(()=>{
  const fetch=window.fetch
  window.fetch=(url,opts)=>url.split('?')[0].endsWith('lobby-bgm.mp3')?new Promise((_,reject)=>{
   opts.signal.addEventListener('abort',()=>{window.aborted=true;reject(opts.signal.reason)})
  }):fetch(url,opts)
 })
 await p.goto(url)
 await p.waitForSelector('#intro[open] #introStatus')
 await p.waitForSelector('#enterMuted',{timeout:14000})
 await p.tap('#enterMuted')
 assert.equal(await p.evaluate(()=>window.aborted),true)
 await p.waitForSelector('#intro',{state:'detached'})
 assert.equal(await p.getAttribute('#mute','aria-pressed'),'true')
})

test('Web · switching sections or starting retires delayed previews',async t=>{
 const {page:p,url}=await openWeb(t)
 await p.addInitScript(()=>{
  const fetch=window.fetch
  window.calls=[]
  window.fetch=(url,opts)=>{
   if(!url.startsWith('audio/'))return fetch(url,opts)
   calls.push(opts.signal)
   if(calls.length===4)return fetch(url,opts)
   return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(opts.signal.reason)))
  }
 })
 await p.goto(url)
 await p.tap('#enterSound')
 for(const next of ['[data-k=tier][value="2"]','[data-k=track][value="1"]','#start']){
  await p.locator('[data-preview]').first().tap()
  await p.waitForSelector('[data-preview][data-state=loading]')
  await p.tap(next)
  assert.equal(await p.locator('[data-preview][data-state=loading]').count(),0)
 }
 await p.waitForFunction(()=>beat.sound.live)
 assert.deepEqual(await p.evaluate(()=>[beat.sound.preview.id,...calls.map(c=>c.aborted)]),[null,true,true,true,false])
})

test('Web · no silent countdown after stalled downloads or bad codec, retry is actionable',async t=>{
 const {page:p,url}=await openWeb(t)
 await p.addInitScript(()=>{
  const fetch=window.fetch
  window.attempts=[]
  window.fetch=(url,opts)=>{
   if(!url.startsWith('audio/'))return fetch(url,opts)
   attempts.push(url)
   if(attempts.length===1)return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(opts.signal.reason)))
   if(attempts.length<4)return Promise.resolve(new Response('invalid'))
   return fetch(url,opts)
  }
  const timer=window.setTimeout
  window.setTimeout=(fn,ms,...args)=>timer(fn,ms===12000?350:ms,...args)
 })
 await p.goto(url);await p.tap('#enterSound')
 await p.tap('#start');await p.waitForSelector('#audioRetry')
 assert.deepEqual(await p.evaluate(()=>[beat.state.view,beat.sound.mode,new Set(attempts).size]),['home','idle',3])
 assert.equal(await p.locator('#rail').count(),0)
 assert.ok(await p.isHidden('#trackTip'))
 await p.tap('#audioRetry');await p.waitForFunction(()=>beat.sound.live&&beat.state.view==='play')
})

test('Web · interrupted lobby transfer retries without reloading the model or muting the user',async t=>{
 const {page:p,url}=await openWeb(t)
 await p.addInitScript(()=>{
  const fetch=window.fetch
  window.log=[]
  window.fetch=(url,opts)=>{
   if(url.includes('.glb')||url.includes('.mp3'))log.push(url)
   if(url.startsWith('lobby-bgm')&&!url.includes('retry='))return Promise.reject(Error('offline'))
   return fetch(url,opts)
  }
 })
 await p.goto(url)
 await p.tap('#enterSound')
 await p.waitForFunction(()=>beat.sound.lobby.live&&document.querySelector('#lobby').dataset.state==='on')
 const urls=await p.evaluate(()=>log)
 assert.equal(urls.length,3)
 assert.match(urls[0],/luna\.glb/)
 assert.match(urls[2],/lobby-bgm\.mp3\?v=.+&retry=/)
})

test('Web · the previous 6s timeout cannot bypass studio decode or music readiness',async t=>{
 const {page:p,url}=await openWeb(t)
 await p.addInitScript(()=>{
  const decode=HTMLImageElement.prototype.decode
  HTMLImageElement.prototype.decode=function(){
   return new Promise(resolve=>{window.finishStudio=()=>resolve(decode.call(this))})
  }
 })
 await p.goto(url)
 await p.waitForTimeout(6700)
 assert.ok(await p.isVisible('#intro[open]'))
 assert.ok(await p.isHidden('#enterSound'))
 assert.ok(await p.isHidden('#enterMuted'))
 await p.tap('#introTitle')
 assert.ok(await p.isVisible('#intro[open]'))
 await p.evaluate(()=>finishStudio())
 await p.tap('#enterSound')
 await p.waitForSelector('#intro',{state:'detached'})
 assert.ok(await p.evaluate(()=>beat.probe()?.bones&&beat.sound.lobby.live))
})

test('Web · music failure keeps the curtain up. Retry reuses the decoded coach and studio',async t=>{
 const {page:p,url}=await openWeb(t)
 await p.addInitScript(()=>{
  const fetch=window.fetch
  window.assetsLoaded=[]
  window.fetch=(url,opts)=>{
   if(url.includes('.glb')||url.includes('.mp3'))assetsLoaded.push(url)
   if(url.includes('lobby-bgm')&&assetsLoaded.length<=4)return Promise.reject(Error('offline'))
   return fetch(url,opts)
  }
 })
 await p.goto(url)
 await p.waitForSelector('#introRetry')
 assert.ok(await p.isHidden('#introTip'))
 assert.ok(await p.isHidden('#enterSound'))
 assert.ok(await p.isVisible('#enterMuted'))
 await p.tap('#introTitle')
 assert.ok(await p.isVisible('#intro'))
 await p.tap('#introRetry')
 await p.tap('#enterSound')
 await p.waitForSelector('#intro',{state:'detached'})
 assert.deepEqual(await p.evaluate(()=>[assetsLoaded.filter(v=>v.includes('.glb')).length,assetsLoaded.length,beat.sound.lobby.live]),[1,5,true])
})

for(const lang of ['zh','en'])test('Web · four loading phases, exact tips and independent status · '+lang,async t=>{
 const {page:p,url}=await openWeb(t)
 await p.addInitScript(lang=>{
  localStorage.setItem('breaking-beat.preferences',JSON.stringify({lang,manualLanguage:true}))
  const fetch=window.fetch,interval=window.setInterval,decode=HTMLImageElement.prototype.decode
  window.setInterval=(fn,ms,...args)=>interval(fn,ms===4000?250:ms,...args)
  const wait=phase=>new Promise(resolve=>window[phase]=resolve)
  window.fetch=async(url,opts)=>{
   if(url.includes('.glb'))await wait('coachReady')
   if(url.includes('lobby-bgm'))await wait('musicReady')
   if(url.includes('audio/'))await wait('trackReady')
   return fetch(url,opts)
  }
  HTMLImageElement.prototype.decode=async function(){
   await wait('studioReady')
   return decode.call(this)
  }
 },lang)
 const pairs=lang==='zh'?[['教练正在热身','先把肩膀放松'],['挪开手边水杯','椅子稍往后挪'],['正在挑选歌单','工位记得戴耳机'],['坐直，深呼吸','准备跟上节拍']]:
  [['Coach is warming up','Drop your shoulders'],['Move your cup aside','Scoot your chair back'],['Picking the playlist','Pop your earbuds in'],['Sit tall, deep breath','Ready for the beat']]
 async function check(i,id,status,ready){
  for(const line of pairs[i])await p.waitForFunction(([id,line])=>{
   const el=document.getElementById(id)
   return el?.offsetWidth&&el.textContent===line
  },[id,line])
  assert.ok(await p.isVisible('#'+status))
  assert.ok(await p.isHidden('#enterSound'))
  assert.ok(await p.isHidden('#rail'))
  await p.evaluate(k=>window[k](),ready)
 }
 await p.goto(url,{waitUntil:'domcontentloaded'})
 await check(0,'stageTip','stageStatus','coachReady')
 await check(1,'introTip','introStatus','studioReady')
 await check(2,'introTip','introStatus','musicReady')
 await p.tap('#enterSound')
 await p.waitForSelector('#intro',{state:'detached'})
 await p.tap('#start')
 await check(3,'trackTip','audioStatus','trackReady')
 await p.waitForFunction(()=>beat.sound.live&&beat.state.view==='play')
})
