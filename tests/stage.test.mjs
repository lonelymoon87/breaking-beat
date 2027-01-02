import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {chromium} from 'playwright'
import {portalHtml} from '../scripts/portal.mjs'

const root='release/web/',html=fs.readFileSync(root+'index.html','utf8')
const readAssets=s=>JSON.parse(s.match(/const ASSETS=(\{.*?\});/)[1])
test('Coach assets · web and portal fingerprints match bytes, offline and plugin stay embedded',()=>{
 for(const s of [html,portalHtml(html)]){
  const a=readAssets(s)
  for(const file of [...a.portraits,...a.images,...a.models,...a.songs,a.lobby]){
   const [name,v]=file.split('?v=')
   const data=fs.readFileSync(root+name)
   assert.equal(v,createHash('sha256').update(data).digest('hex').slice(0,24),file)
   if(a.models.includes(file))assert.equal(data.length,a.modelBytes[a.models.indexOf(file)])
  }
 }
 for(const name of ['index.html','plugin/panel.html']){
  const a=readAssets(fs.readFileSync('release/'+name,'utf8'))
  for(const [i,model] of a.models.entries())assert.deepEqual(Buffer.from(model,'base64'),fs.readFileSync(root+['luna.glb','alto.glb'][i]))
  for(const file of [...a.portraits,...a.images])assert.match(file,/^data:image\/webp;base64,/)
 }
})
async function scene(t,mode,intercept,portal=false){
 const args=['--autoplay-policy=document-user-activation-required']
 if(mode==='swift')args.push('--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader')
 const b=await chromium.launch({channel:'chrome',args})
 t.after(()=>b.close())
 const p=await b.newPage({viewport:{width:390,height:780},hasTouch:true,locale:'zh-CN'})
 p.setDefaultTimeout(12000)
 const errors=[]
 p.on('pageerror',err=>errors.push(err.message))
 p.on('console',msg=>{if(/INVALID_OPERATION|INVALID_VALUE|GL_INVALID/.test(msg.text()))errors.push(msg.text())})
 t.after(()=>assert.deepEqual(errors,[]))
 await p.addInitScript(mode=>{
  window.flat=false;window.network=[]
  const rawFetch=window.fetch
  window.fetch=(url,opts)=>{
   if(String(url).includes('.mp3')||String(url).includes('.glb'))window.network.push([String(url).split('?')[0].split('/').at(-1),!!window.beat?.probe()?.bones])
   return rawFetch(url,opts)
  }
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(k,...opts){
   if(this.id==='world'&&k==='2d'){window.flat=true;throw Error('Main stage requested 2D')}
   if(mode==='none'&&k.startsWith('webgl')||mode==='webgl1'&&k==='webgl2')return null
   return get.call(this,k,...opts)
  }
  if(mode==='limited'){
   const proto=WebGL2RenderingContext.prototype,read=proto.getParameter
   proto.getParameter=function(k){return k===this.MAX_VERTEX_TEXTURE_IMAGE_UNITS?0:read.call(this,k)}
  }
  if(mode==='stall'){
   // Advance only the stream watchdog, without touching game or audio time.
   const timer=window.setTimeout,fetch=window.fetch
   window.setTimeout=(fn,ms,...args)=>timer(fn,ms===20000?350:ms,...args)
   window.fetch=(url,opts)=>{
    if(String(url).includes('luna.glb')&&!String(url).includes('retry=')){
     return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>{
      window.aborted=true;reject(opts.signal.reason)
     }))
    }
    return fetch(url,opts)
   }
  }
  if(mode==='wasm')window.WebAssembly=undefined
  if(mode==='shader'){
   const shader=WebGL2RenderingContext.prototype.shaderSource
   WebGL2RenderingContext.prototype.shaderSource=function(s,code){
    if(code.includes('dotMask')){window.injected=true;code+='\nBAD_SHADER'}
    shader.call(this,s,code)
   }
  }
 },mode)
 await p.route('https://test.local/**',async r=>{
  const url=new URL(r.request().url()),f=url.pathname.split('/').at(-1)
  if(!f)return r.fulfill({body:portal?portalHtml(html):html,contentType:'text/html'})
  const path=root+(url.pathname.includes('/audio/')?'audio/':'')+f
  if(intercept&&f.endsWith('.glb')&&await intercept(r,url,path))return
  return r.fulfill({path})
 })
 await p.goto('https://test.local/embed/game/',{waitUntil:'domcontentloaded'})
 return p
}
async function check(p,expected='cel'){
 await p.waitForFunction(()=>window.beat?.state.stageReady&&beat.probe()?.bones)
 const row=await p.evaluate(()=>{
  const canvas=document.getElementById('world'),gl=canvas.getContext('webgl2')||canvas.getContext('webgl')
  return [canvas.dataset.renderer,gl.getError(),window.flat,!!beat.probe().bones.Head]
 })
 assert.deepEqual(row,[expected,0,false,true])
}
test('Cold start · delayed active GLB stays covered beyond 5s, missing secondary cannot suppress it',async t=>{
 let release
 const wait=new Promise(resolve=>release=resolve)
 const p=await scene(t,'slow',async(r,u)=>{
  if(u.pathname.endsWith('luna.glb')){await wait;return false}
  await r.fulfill({status:503});return true
 },true)
 await p.waitForTimeout(5600)
 assert.ok(await p.isVisible('#intro[open] #stageStatus'))
 assert.equal(await p.isVisible('#enterSound'),false)
 assert.deepEqual(await p.evaluate(()=>[window.flat,beat.state.stageReady]),[false,false])
 assert.deepEqual(await p.evaluate(()=>window.network),[['luna.glb',false]])
 release();await check(p)
 await p.tap('#enterSound')
 await p.waitForSelector('#intro',{state:'detached'})
 await check(p)
 assert.deepEqual(await p.evaluate(()=>window.network),[['luna.glb',false],['lobby-bgm.mp3',false]])
})
test('GLB integrity · corrupt, truncated and offline responses require fresh URLs, manual retry works',async t=>{
 const urls=[]
 const p=await scene(t,'bad',async(r,u,path)=>{
  if(!u.pathname.endsWith('luna.glb'))return false
  urls.push(u.href)
  if(urls.length>3)return false
  const data=fs.readFileSync(path);data[234]^=1
  await r.fulfill(urls.length===3?{status:503}:{body:urls.length===1?data:data.subarray(0,50)})
  return true
 })
 await p.waitForSelector('#stageRetry')
 assert.equal(await p.isVisible('#enterSound'),false)
 assert.ok(await p.isHidden('#stageTip'))
 await p.tap('#stageRetry');await check(p)
 assert.equal(new Set(urls).size,4)
 assert.ok(urls.slice(1).every(s=>s.includes('&retry=')))
})
for(const mode of ['webgl1','limited','shader','swift','wasm','stall','none'])test('3D compatibility · '+mode,async t=>{
 const p=await scene(t,mode)
 if(mode==='none'){
  await p.waitForSelector('#stageRetry')
  assert.ok((await p.innerText('#stageStatus')).includes('WebGL'))
  assert.equal(await p.evaluate(()=>window.flat),false)
  return
 }
 const renderer=['webgl1','limited'].includes(mode)?'basic':mode==='shader'?'lambert':'cel'
 await check(p,renderer)
 if(mode==='stall')assert.ok(await p.evaluate(()=>window.aborted))
 if(mode==='shader')assert.ok(await p.evaluate(()=>window.injected))
 await p.tap('#enterSound');await p.waitForSelector('#intro',{state:'detached'})
 await p.tap('#coach');await p.tap('[data-k=male][value="1"]')
 await p.waitForTimeout(300);await check(p,renderer)
})
test('Context loss · pause on loss, restore GLB from memory on restore or foreground',async t=>{
 let loads=0
 const p=await scene(t,'loss',()=>{loads++;return false})
 await check(p);await p.tap('#enterSound');await p.waitForSelector('#intro',{state:'detached'})
 await p.tap('#start');await p.waitForFunction(()=>beat.state.view==='play')
 for(const restore of [true,false]){
  await p.evaluate(()=>{window.prev=document.querySelector('#world');window.ext=prev.getContext('webgl2').getExtension('WEBGL_lose_context');ext.loseContext()})
  await p.waitForFunction(()=>!beat.state.stageReady&&beat.state.view==='pause')
  await p.evaluate(restore=>restore?ext.restoreContext():window.dispatchEvent(new Event('pageshow')),restore)
  await check(p);assert.ok(await p.evaluate(()=>prev!==document.querySelector('#world')))
 }
 assert.equal(loads,1)
})

test('Main canvas has no flat renderer. A stale GLB with a good header cannot pass as Cindy',async t=>{
 const code=['stage','basic3d','app'].map(name=>fs.readFileSync('src/'+name+'.js','utf8')).join('\n')
 assert.doesNotMatch(code,/safeStage|fallback\(canvas|getContext\(['"]2d|#12b6a7/)
 const requests=[]
 const p=await scene(t,'stale',async(r,u)=>{
  requests.push(u.href)
  if(requests.length>1)return false
  // Stand in for an older cache entry with a fully valid, different rig.
  await r.fulfill({path:root+'alto.glb'})
  return true
 })
 await check(p)
 assert.equal(requests.length,2)
 assert.match(requests[1],/luna\.glb\?v=[a-f0-9]{24}&retry=/)
})

test('Pages · revalidate documents, fingerprint icons and bound backdrop size',()=>{
 const headers=fs.readFileSync(root+'_headers','utf8')
 const rules=Object.fromEntries(headers.trim().split('\n\n').map(entry=>{
  const lines=entry.split('\n')
  return [lines[0],lines.at(-1).trim()]
 }))
 for(const key of ['/','/index.html'])assert.equal(rules[key],'Cache-Control: public, max-age=0, must-revalidate')
 assert.equal(rules['/manifest.webmanifest'],'Cache-Control: public, max-age=3600')
 for(const key of ['/*.glb','/*.webp','/*.mp3','/*.png','/audio/*.mp3'])assert.equal(rules[key],'Cache-Control: public, max-age=31536000, immutable')
 assert.ok(!fs.existsSync('release/plugin/_headers'))
 const {icons}=JSON.parse(fs.readFileSync(root+'manifest.webmanifest'))
 for(const {src} of icons){
  const [name,version]=src.split('?v=')
  assert.equal(version,createHash('sha256').update(fs.readFileSync(root+name)).digest('hex').slice(0,24))
 }
 assert.ok(html.includes('href="'+icons[0].src+'"'))
 for(const src of readAssets(html).images)assert.ok(fs.statSync(root+src.split('?')[0]).size<=80000)
})
