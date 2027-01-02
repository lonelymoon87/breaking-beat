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
  const file=req.url.split('/').at(-1)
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
 await p.route('**/audio/*.mp3',async route=>{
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
  window.fetch=(url,opts)=>url.endsWith('lobby-bgm.mp3')?new Promise((_,reject)=>{
   opts.signal.addEventListener('abort',()=>{window.aborted=true;reject(opts.signal.reason)})
  }):fetch(url,opts)
 })
 await p.goto(url)
 await p.waitForSelector('#intro[open] #introStatus')
 await p.waitForSelector('#enterMuted',{timeout:14000})
 assert.equal(await p.evaluate(()=>window.aborted),true)
 await p.tap('#enterMuted')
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
