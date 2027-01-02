import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import {once} from 'node:events'
import {gzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import {observeAudio} from './audio-probe.js'

// Throttle the actual HTTP streams (including the HTML), not a delay
// inserted after an instantaneous localhost fetch.
test('Mobile cold start · 15–150 KB/s, no autoplay, real post-gain audio and interruption recovery',async t=>{
 const html=gzipSync(fs.readFileSync('release/web/index.html'))
 const server=http.createServer((req,res)=>{
  const name=req.url.slice(1).split('?')[0]
  if(!name)return res.writeHead(200,{'Content-Encoding':'gzip','Content-Type':'text/html'}).end(html)
  if(!/^(audio\/)?[\w-]+\.\w+$/.test(name)||!fs.existsSync('release/web/'+name))return res.writeHead(404).end()
  res.end(fs.readFileSync('release/web/'+name))
 })
 server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>{server.close();server.closeAllConnections()})
 const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=document-user-activation-required','--disable-features=PreloadMediaEngagementData,MediaEngagementBypassAutoplayPolicies']})
 t.after(()=>browser.close())
 const rows=[]
 await Promise.all([[15000,'workout'],[50000,'lobby'],[50000,'preview'],[50000,'workout'],[100000,'workout'],[150000,'lobby']].map(async ([speed,mode])=>{
  const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:780}})
  const row={speed,mode,latency:speed===50000?1500:500,events:[],errors:[]}
  rows.push(row)
  const c=await p.context().newCDPSession(p)
  await c.send('Network.enable')
  await c.send('Network.emulateNetworkConditions',{offline:false,latency:row.latency,downloadThroughput:speed,uploadThroughput:speed,connectionType:'cellular3g'})
  const zero=Date.now(),log=s=>row.events.push([Date.now()-zero,s])
  p.on('pageerror',e=>row.errors.push(e.message))
  for(const event of ['request','requestfinished','requestfailed'])p.on(event,r=>{
   const name=new URL(r.url()).pathname
   if(/\.(mp3|glb)$/.test(name))log(event+' '+name)
  })
  p.setDefaultTimeout(180000)
  await p.addInitScript(observeAudio,false)
  await p.addInitScript(()=>{
   const ctx=HTMLCanvasElement.prototype.getContext
   window.flat=false;window.badStart=false
   HTMLCanvasElement.prototype.getContext=function(type,...opts){
    if(this.id==='world'&&type==='2d')window.flat=true
    return ctx.call(this,type,...opts)
   }
   new MutationObserver(()=>{
    if(document.querySelector('#rail')&&(!window.beat?.sound.live||!beat.probe()?.bones))window.badStart=true
   }).observe(document,{childList:true,subtree:true})
  })
  // Do not evaluate anything in the page before the first trusted tap.
  const first=p.waitForEvent('console',m=>m.text().startsWith('initial-audio '))
  await p.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded'})
  row.initial=JSON.parse((await first).text().slice(14))
  assert.equal(row.initial.activated,false)
  assert.ok(row.initial.gate&&row.initial.rms===0)
  assert.equal(row.initial.decoded,1)
  assert.ok(row.events.some(([,event])=>event==='requestfinished /lobby-bgm.mp3'))
  await p.tap('#enterSound');log('tap')
  await p.waitForSelector('#intro',{state:'detached'})
  row.home=await p.evaluate(()=>audioProbe())
  assert.ok(row.home.rms>.00001&&row.home.state==='running'&&row.home.loops===1)
  if(mode!=='lobby'){
   assert.equal(await p.getAttribute('#lobby','data-state'),'on')
   await p.tap(mode==='preview'?'[data-preview="1"]':'#start');log('select')
   assert.equal(await p.evaluate(()=>beat.state.view),'home')
   assert.ok(await p.isVisible(mode==='preview'?'[data-preview="1"][data-state=loading]':'#audioStatus'))
  }
  const audible=()=>p.waitForFunction(mode=>{
   const a=audioProbe()
   const live=mode==='lobby'?a.ui==='on'&&beat.sound.lobby.live:mode==='preview'?beat.sound.preview.live:beat.state.view==='play'&&beat.sound.live
   return live&&a.state==='running'&&a.count===1&&a.rms>.00001&&a
  },mode)
  row.output=await (await audible()).jsonValue();log('audible')
  assert.deepEqual(await p.evaluate(()=>[window.activation,flat,badStart,!!beat.probe().bones]),[true,false,false,true])
  const requests=row.events.filter(([,event])=>event.startsWith('request ')).map(([,event])=>event)
  assert.deepEqual(requests.slice(0,2),['request /luna.glb','request /lobby-bgm.mp3'])
  assert.equal(requests.filter(n=>n.endsWith('.glb')).length,1)
  assert.equal(row.events[1][1],'requestfinished /luna.glb')
  if(mode==='lobby'){
   await p.evaluate(()=>suspendAudio())
   await p.waitForFunction(()=>audioProbe().state==='suspended')
   await p.tap('#config')
   row.restored=await (await audible()).jsonValue()
  }
  assert.deepEqual(row.errors,[])
  t.diagnostic(JSON.stringify(row))
  await p.close()
 }))
 fs.writeFileSync('proof/weak-audio.json',JSON.stringify(rows,null,2))
})
