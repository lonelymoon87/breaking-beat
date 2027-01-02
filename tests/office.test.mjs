import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {brand} from '../src/brand.js'
import {movements,systemLanguage} from '../src/locale.js'

const file=pathToFileURL('release/plugin/panel.html').href
const json=p=>JSON.parse(fs.readFileSync(p))
const key=brand.pluginId+'.preferences'
const obsolete=/\b(?:luna|alto|lobby (?:bgm|music))\b|等待音乐/i
test('语言回退 · 首选语言优先，仅中文用 zh，缺失或未知时用 en',()=>{
 for(const language of ['',undefined,null,'en','fr-FR','ja-JP','unknown','zhxyz']){
  assert.equal(systemLanguage({language}),'en')
 }
 for(const language of ['zh','zh-CN','zh-TW','zh-HK','ZH-Hans']){
  assert.equal(systemLanguage({languages:[language],language:'en-US'}),'zh')
  assert.equal(systemLanguage({languages:[],language}),'zh')
 }
 assert.equal(systemLanguage({languages:['fr','zh-CN'],language:'zh-TW'}),'en')
 assert.equal(systemLanguage({languages:[''],language:'zh-HK'}),'zh')
 assert.equal(systemLanguage({}),'en')
 assert.equal(systemLanguage(null),'en')
})
async function chrome(t){
 const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
 t.after(()=>browser.close())
 return browser
}
async function panel(b,locale,width,height){
 const page=await b.newPage({locale,viewport:{width,height},offline:true})
 page.setDefaultTimeout(9000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 await page.addInitScript(()=>{
  window.painted=[]
  const proto=CanvasRenderingContext2D.prototype,fill=proto.fillText
  proto.fillText=function(str,...args){
   if(this.canvas.id==='poster')painted.push(str)
   return fill.call(this,str,...args)
  }
 })
 await page.goto(file);await page.evaluate(()=>beat.ready)
 return {page,errors}
}
test('正式品牌 · 三端文案、安装器、许可、商店图片及沙箱权限',async()=>{
 const dir='release/plugin/',manifest=json(dir+'orca-plugin.json'),inspection=json('proof/inspect.json').result
 for(const path of ['src/orca-plugin.template.json',dir+'orca-plugin.json','README.md']){
  const text=fs.readFileSync(path,'utf8')
  assert.match(text,/Cindy/);assert.match(text,/James/);assert.doesNotMatch(text,obsolete)
 }
 assert.match(manifest.cover.alt,/Cindy/)
 assert.match(manifest.screenshots.find(s=>s.path.endsWith('shot-home.jpg')).alt,/Cindy/)
 assert.match(manifest.screenshots.find(s=>s.path.endsWith('shot-rhythm.jpg')).alt,/James/)
 assert.doesNotMatch(JSON.stringify(manifest),/\p{Script=Han}/u)
 assert.equal(manifest.name,'Breaking Beat')
 assert.equal(manifest.description,'Break bad posture. Hit the beat. Quick 3D desk workouts to the beat while your agents work. Stretch your neck, arms, core, and legs right from your chair.')
 assert.equal(Object.hasOwn(manifest.contributes.panels[0],'whenHidden'),false)
 assert.equal(manifest.id,'breaking-beat');assert.equal(manifest.version,brand.version)
 // The Orca indexer must only find the published plugin directory.
 assert.equal(fs.readdirSync('src',{recursive:true}).some(name=>name.split('/').pop()==='orca-plugin.json'),false)
 assert.equal(manifest.description,brand.description);assert.equal(manifest.repository,brand.repoUrl)
 assert.equal(manifest.contributes.panels[0].title,brand.enName)
 assert.equal(manifest.license,'MIT')
 assert.deepEqual(fs.readFileSync(dir+'LICENSE'),fs.readFileSync('LICENSE'))
 assert.equal(inspection.plugin.pluginKey,'local.breaking-beat')
 assert.equal(inspection.plugin.grants.execution,'sandboxed-ui')
 assert.deepEqual(inspection.plugin.grants.capabilities.map(c=>c.kind).sort(),['agent:read','storage:own'])
 assert.ok(inspection.totalBytes<50*2**20&&fs.statSync(dir+'panel.html').size<10*2**20)
 assert.deepEqual(inspection.errors,[])
 assert.deepEqual(json('proof/validate.json').result.warnings??[],[])
 assert.equal(manifest.screenshots.length,4)
 for(const [name,w,h,kb] of [[manifest.icon,512,512,256],[manifest.cover.path,1600,1000,1024],...manifest.screenshots.map(s=>{
  assert.ok(s.alt&&s.caption)
  return [s.path,1280,800,1536]
 })]){
  const data=fs.readFileSync(dir+name),meta=await sharp(data).metadata()
  assert.deepEqual([meta.width,meta.height],[w,h]);assert.ok(data.length<=kb*1000)
 }
 for(const path of fs.readdirSync('release',{recursive:true})){
  assert.doesNotMatch(path,/^plugin\/.*(?:\.mp3|\.glb|\.DS_Store)$/i)
  if(!/\.(?:html|command|js|webmanifest|json)$/.test(path))continue
  const content=fs.readFileSync('release/'+path,'utf8').replace(/\\u([a-f0-9]{4})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
  for(const old of [['工位','节拍'],['Desk',' Beat'],['desk','-beat-v3']])assert.equal(content.toLowerCase().includes(old.join('').toLowerCase()),false,path)
  if(path.endsWith('html')){
   for(const label of ['Cindy','James','Background Music','Quick volume','Muted','背景音乐'])assert.ok(content.includes(label),path+' '+label)
   // Lowercase model keys remain private for compatibility with saved preferences.
   assert.equal(/\b(?:Luna|Alto|LUNA|ALTO|Lobby BGM|Lobby Music)\b|等待音乐/.test(content),false,path)
  }
  if(path.endsWith('html')||path.endsWith('.command'))assert.ok(content.includes(brand.enName)&&content.includes(brand.zhName),path)
 }
})
test('旧教练偏好 · 保留历史、纪录与手动语言，自动语言继续跟随系统',async t=>{
 const b=await chrome(t),{page:p,errors}=await panel(b,'en-US',1280,800)
 const records={history:{'2026-12-31':2},best:{8:918},reviews:{8:{score:918,worst:['Punch',2]}}}
 for(const [pref,male] of [[{male:'alto'},1],[{coach:'luna'},0],[{coachId:'alto'},1],[{male:'luna'},0],[{male:1},1]]){
  await p.evaluate(([key,data])=>localStorage.setItem(key,JSON.stringify(data)),[key,{...records,...pref,lang:'zh'}])
  await p.reload();await p.evaluate(()=>beat.ready)
  assert.equal(await p.innerText('.tag b'),male?'JAMES':'CINDY')
  assert.equal(await p.getAttribute('html','lang'),'zh')
  const saved=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),key)
  assert.equal(saved.male,male)
  for(const [k,value] of Object.entries(records))assert.deepEqual(saved[k==='history'?'checkins':k],value)
 }
 await p.click('#config');await p.click('#reset');await p.click('#confirmReset')
 await p.click('#coach');await p.click('[data-k=male][value="1"]')
 await p.addInitScript(()=>Object.defineProperty(navigator,'languages',{value:['zh-TW']}))
 await p.reload();await p.evaluate(()=>beat.ready)
 assert.equal(await p.getAttribute('html','lang'),'zh')
 assert.equal(await p.innerText('.tag b'),'JAMES')
 await p.click('#config');await p.click('[data-k=lang][value=en]')
 await p.reload();await p.evaluate(()=>beat.ready)
 assert.equal(await p.getAttribute('html','lang'),'en')
 assert.deepEqual(errors,[])
})
test('中英文 · 首次引导、首页、衣橱、设置、练习、动作卡、海报和宽窄布局',async t=>{
 const b=await chrome(t),report=[]
 const routines=json('docs/choreo-blueprint.json').routines
 for(const {code} of routines.flatMap(r=>r.segments))assert.ok(movements[code]?.[1],code)
 for(const locale of ['en-US','zh-CN'])for(const [width,height] of [[360,760],[390,844],[1280,800]]){
  const {page:p,errors}=await panel(b,locale,width,height)
  const en=locale==='en-US'
  assert.equal(await p.getAttribute('html','lang'),en?'en':'zh')
  assert.equal(await p.locator('.suggested').count(),1);assert.equal(await p.locator('#start.first').count(),1)
  assert.match(await p.innerText('h1'),en?/Break bad posture/:/打破久坐/)
  const check=async name=>{
   assert.doesNotMatch(await p.innerText('body'),obsolete)
   const issues=await p.evaluate(en=>{
    const problems=[]
    if(en&&/[\u4e00-\u9fff]/.test(document.body.innerText.replace('语言 / Language','').replace('中文','')))problems.push(document.body.innerText)
    for(const node of document.querySelectorAll('html,header,.brand,#title,.panel,.grid,.tags,button,h1,h2,.result,.cards,.next,.now,#action,#next,#counter,#change,#warning,.status')){
     const r=node.getBoundingClientRect()
     if(!r.width)continue
     if(r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||r.top<-.5||node.scrollWidth>node.clientWidth+1||node.scrollHeight>node.clientHeight+1)problems.push([node.id||node.className||node.tagName,r.x,r.y,r.width,r.height,node.scrollWidth,node.scrollHeight])
    }
    return problems
   },en)
   assert.deepEqual(issues,[],locale+' '+width+' '+name+' '+JSON.stringify(issues))
  }
  await check('home')
  assert.equal(await p.locator('.tag b').textContent(),'CINDY')
  await p.click('#mix');await check('mixer')
  assert.equal(await p.innerText('#musicLabel'),en?'Background Music':'背景音乐')
  assert.match(await p.getAttribute('#lobby','aria-label'),en?/Background Music/:/背景音乐/)
  assert.equal(await p.locator('#musicLabel').evaluate(el=>{
   const range=document.createRange();range.selectNodeContents(el)
   return range.getClientRects().length
  }),1)
  await p.click('#config');await check('config')
  assert.match(await p.innerText('#toggleLobby'),en?/Background Music/:/背景音乐/)
  await p.keyboard.press('Escape');await p.click('#practice');await check('practice');await p.keyboard.press('Escape')
  for(const mode of [0,1]){
   const male=width===360?mode:1-mode,coach=male?'JAMES':'CINDY'
   await p.click('#dress');await check('dress');await p.click('#close');await p.click('#coach');await check('coach')
   assert.deepEqual(await p.locator('[data-k=male] b').allInnerTexts(),['Cindy','James'])
   await p.click('[data-k=male][value="'+male+'"]');await p.keyboard.press('Escape')
   assert.equal(await p.locator('.tag b').textContent(),coach)
   if(mode)await p.click('#mode')
   await p.click('[data-k=track][value="2"]');await p.click('[data-k=tier][value="2"]')
   await p.click('#start');await p.waitForFunction(()=>beat.state.view==='play')
   await p.evaluate(()=>{window.realFrame=beat.sound.displayTime;beat.sound.displayTime=()=>beat.state.c.when(14.25)})
   await p.waitForSelector('#change')
   assert.match(await p.innerText('#warning'),en?/Next Up · Elbows in/:/马上换 · 收肘回正/)
   await p.waitForTimeout(180);await check('workout '+mode)
   const layout=await p.evaluate(async moves=>{
    const frame=()=>new Promise(requestAnimationFrame)
    const collision=(a,b)=>a.bottom>b.top&&a.top<b.bottom&&a.right>b.left&&a.left<b.right
    const $=id=>document.getElementById(id),rect=id=>$(id).getBoundingClientRect()
    const errors=[]
    for(const [title] of moves){
     for(const id of ['action','next','warning'])$(id).textContent=(id==='warning'?'Next Up · ':'')+title
     if(collision(rect('action'),rect('dial'))||rect('next').right>document.querySelector('.next').getBoundingClientRect().right||rect('change').left<0||rect('change').right>innerWidth)errors.push(title)
    }
    await frame()
    return errors
   },en?Object.values(movements):[])
   assert.deepEqual(layout,[],locale+' '+width+' '+JSON.stringify(layout))
   await p.evaluate(()=>{painted.length=0;beat.sound.displayTime=()=>beat.state.c.stop})
   await p.waitForSelector('#poster');await check('result '+mode)
   const poster=await p.evaluate(()=>{beat.sound.displayTime=realFrame;return painted.join(' ')})
   assert.ok(poster.includes(en?mode?'Rhythm challenge':'Workout recap':mode?'节拍挑战':'跟练打卡'),poster)
   assert.doesNotMatch(poster,obsolete)
   assert.ok(poster.includes(coach),poster)
   assert.deepEqual(await p.locator('#poster').evaluate(c=>[c.width,c.height]),[1080,1080])
   if(en)assert.doesNotMatch(poster,/[\u4e00-\u9fff]/)
   await p.click('#home')
  }
  assert.deepEqual(errors,[]);report.push({locale,width,height,errors})
  await p.close()
 }
 fs.writeFileSync('proof/languages.json',JSON.stringify(report,null,2))
})
test('办公室 · 静音、独立音量、切屏暂停、恢复、双语持久化及二次确认重置',async t=>{
 const b=await chrome(t),{page:p,errors}=await panel(b,'fr-FR',360,760)
 assert.equal(await p.getAttribute('html','lang'),'en')
 const live=()=>p.waitForFunction(()=>beat.sound.lobby.live)
 const playing=()=>p.waitForFunction(()=>beat.state.view==='play'&&beat.sound.live)
 await live()
 await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
 assert.equal(await p.evaluate(()=>beat.sound.lobby.live),false)
 await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')))
 await live()
 await p.keyboard.press('m');assert.match(await p.innerText('#toast'),/Muted/)
 await p.keyboard.press('m');await live()
 await p.click('#config');await p.click('[data-k=lang][value=zh]')
 await p.locator('[data-range=click]').press('Home')
 await p.locator('[data-range=volume]').press('End')
 await p.keyboard.press('m')
 assert.equal(await p.evaluate(()=>beat.p.muted),false)
 await p.click('#toggleLobby');await p.reload();await p.evaluate(()=>beat.ready)
 assert.deepEqual(await p.evaluate(()=>[beat.p.lang,beat.p.lobby,beat.p.volume,beat.p.click]),['zh',false,100,0])
 await p.evaluate(()=>{
  window.gains=[]
  const create=AudioContext.prototype.createGain
  AudioContext.prototype.createGain=function(){const g=create.call(this);gains.push(g);return g}
 })
 await p.click('#start');await playing()
 const levels=()=>p.evaluate(()=>gains.slice(0,3).map(g=>+g.gain.value.toFixed(3)))
 assert.deepEqual(await levels(),[1,0,.74])
 await p.keyboard.press('m');await p.waitForTimeout(140);assert.equal((await levels())[0],0)
 await p.keyboard.press('m');await p.waitForTimeout(140);assert.equal((await levels())[0],1)
 await p.keyboard.press('Escape');await p.waitForSelector('#resume')
 await p.click('#config');await p.locator('[data-range=volume]').press('Home');await p.locator('[data-range=click]').press('End')
 await p.keyboard.press('Escape');await p.evaluate(()=>gains.length=0)
 await p.keyboard.press('Escape');await playing();assert.deepEqual(await levels(),[1,1.471,0])
 for(const event of ['visibilitychange','pagehide']){
  await p.evaluate(event=>{
   if(event==='pagehide')window.dispatchEvent(new PageTransitionEvent('pagehide'))
   else{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event(event))}
  },event)
  const stopped=await p.evaluate(()=>[beat.state.view,beat.sound.mode,beat.sound.now()])
  assert.deepEqual(stopped.slice(0,2),['pause','idle'])
  await p.waitForTimeout(120)
  assert.equal(await p.evaluate(()=>beat.sound.now()),stopped[2])
  await p.evaluate(()=>{delete document.hidden;window.dispatchEvent(new PageTransitionEvent('pageshow'))})
  await p.keyboard.press('Escape');await playing()
 }
 await p.keyboard.press('Escape');await p.click('#home')
 await p.evaluate(()=>{beat.p.best[1]=123;beat.p.checkins.today=2})
 await p.click('#config');await p.click('#reset');await p.click('#cancelReset')
 assert.equal(await p.evaluate(()=>beat.p.best[1]),123)
 await p.click('#reset');await p.click('#confirmReset')
 await p.waitForSelector('#daily')
 const saved=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),key)
 assert.deepEqual([saved.best,saved.reviews,saved.history,saved.lang,saved.volume,saved.click,saved.lobby],[{},{},[],'en',78,68,true])
 assert.deepEqual(errors,[])
})
