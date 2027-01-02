import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {Round,chart,lane} from '../src/engine.js'
import {brand} from '../src/brand.js'
const json=file=>JSON.parse(fs.readFileSync(file))
const info=json('charts/beats.json')
const tracks=json('docs/choreo-blueprint.json').routines.map((r,i)=>chart(r,info[i],true))
const arms=tracks[8]
test('映射与全连 · 每一拍只认本键，全曲含按住与松手',()=>{
 for(const [key,codes] of Object.entries({
  left:'shrugL tilt_L lookL punchL armUpL altHandL marchL pedalL knee_L',
  right:'shrugR tilt_R lookR punchR armUpR altHandR marchR pedalR knee_R',
  up:'shrug_up armsUp dorsi raise k_hold q_squeeze wristUp inhale',
  down:'shrug_drop armsRest plantar lower k_relax release wristDown exhale close',
  center:'chestOpen armsWideW elbowsIn armsForward prayerPress openHand fullFist hookFist roll_back wristRoll circle_L_cw circle_R_ccw plantFeet center'
 }))for(const code of codes.split(' '))assert.equal(lane(code),key,code)
 for(const c of tracks){
  const r=new Round(c)
  for(const n of c.notes){
   assert.equal(n.key,lane(n.s.code))
   r.input(n.t,n.type!=='end',n.key)
  }
  assert.deepEqual([r.combo,r.accuracy,r.counts.PERFECT,r.result().full],[c.notes.length,100,c.notes.length,true])
 }
})
test('反乱按 · 左拍错按右键或空格立即消耗，空拍两次断连，整曲扫键无法连击',()=>{
 for(const wrong of ['right','center']){
  const r=new Round(arms)
  for(const n of arms.notes.slice(0,2))r.input(n.t,true,n.key)
  const n=arms.notes[2]
  assert.equal(n.key,'left')
  r.input(n.t,true,wrong)
  assert.deepEqual([r.last.grade,r.combo,r.fever,r.result().worst],['WRONG',0,0,[n.s.name,1]])
  r.input(n.t,true,'left')
  assert.deepEqual([r.index,r.score],[3,2000])
 }
 const r=new Round(arms)
 for(const n of arms.notes.slice(0,12))r.input(n.t,n.type!=='end',n.key)
 const next=arms.notes[12].t
 assert.equal(r.fever,12)
 for(const [i,dt] of [.5,.35].entries()){
  r.input(next-dt,true,'up')
  assert.deepEqual([r.last.grade,r.fever,r.combo,r.counts.BAD],['BAD',9-i*3,i?0:12,i+1])
 }
 r.input(next-.165,true,'up');assert.equal(r.counts.BAD,2)
 r.input(next-.135,true,arms.notes[12].key);assert.equal(r.last.grade,'GOOD');assert.equal(r.score,12600)
 const mash=new Round(arms)
 for(let t=arms.start;t<arms.stop;t+=.04){
  for(const k of ['left','up','center','down','right']){mash.input(t,true,k);mash.input(t,false,k)}
 }
 assert.ok(mash.max<=1&&mash.counts.BAD>100&&mash.counts.WRONG>20&&!mash.result().full)
})
test('长条 · 同键独立触点、早松、松键窗口、超时与最易漏拍',()=>{
 const c=tracks[0],[head,tail]=c.notes
 for(const [ms,grade] of [[-136,'EARLY'],[-135,'GREAT'],[-61,'GREAT'],[-60,'PERFECT'],[60,'PERFECT'],[61,'GREAT'],[135,'GREAT'],[136,'MISS']]){
  const r=new Round(c)
  r.input(head.t,true,head.key,3)
  r.input(head.t+.2,true,head.key,4);r.input(head.t+.3,false,head.key,4)
  assert.ok(r.held&&r.combo===1&&!r.counts.BAD)
  r.input(tail.t+ms/1000,false,tail.key,3)
  assert.equal(r.last.grade,grade);assert.equal(r.held,null)
  if(['EARLY','MISS'].includes(grade))assert.deepEqual([r.combo,r.fever,r.result().worst],[0,0,[head.s.name,1]])
  else assert.ok(r.combo===2&&r.last.release&&r.score>=1750)
 }
 const r=new Round(c)
 r.input(head.t,true,'center');r.tick(tail.t)
 assert.equal(c.notes[r.index].type,'tap') // The next cue owns this beat too.
 assert.deepEqual([r.index,r.counts.WRONG,r.counts.MISS],[2,1,0])
})
async function setup(t,viewport,hasTouch=false){
 const b=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
 t.after(()=>b.close())
 const p=await b.newPage({viewport,hasTouch,isMobile:hasTouch,deviceScaleFactor:2,offline:true,locale:'zh-CN'})
 p.setDefaultTimeout(9000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 t.after(()=>assert.deepEqual(errors,[]))
 await p.addInitScript(()=>{
  window.outputs=[]
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(to,...args){
   if(this instanceof GainNode&&to===this.context.destination)outputs.push(this)
   if(this instanceof GainNode&&to instanceof GainNode)to.cue=this
   if(this instanceof GainNode&&to instanceof AnalyserNode)window.trackGain=this
   return connect.call(this,to,...args)
  }
 })
 await p.goto(pathToFileURL('release/index.html').href)
 await p.evaluate(()=>beat.ready)
 return p
}
async function play(p){
 await p.click('#start')
 await p.waitForFunction(()=>beat.state.view==='play'&&beat.sound.live&&beat.probe()?.bones)
}
test('Chrome 键盘 · 箭头 / WASD / Space 实际按下和抬起全连',async t=>{
 const p=await setup(t,{width:1280,height:800})
 await p.click('#mode');await play(p)
 const notes=await p.evaluate(()=>{
  beat.sound.displayTime=()=>0
  beat.sound.now=()=>beat.state.c.notes[beat.state.round.index]?.t??beat.state.c.end
  return beat.state.c.notes.map(({type,key})=>({type,key}))
 })
 const keys={up:['w','ArrowUp'],down:['s','ArrowDown'],left:['a','ArrowLeft'],right:['d','ArrowRight'],center:['Space']}
 const used=new Set()
 let physical
 for(const n of notes){
  if(n.type!=='end'){
   const a=keys[n.key];physical=a.shift();a.push(physical);used.add(physical)
   await p.keyboard.down(physical)
  }
  if(n.type!=='hold')await p.keyboard.up(physical)
 }
 assert.equal(used.size,9)
 assert.deepEqual(await p.evaluate(()=>[beat.state.round.combo,beat.state.round.accuracy,document.querySelectorAll('.pressed').length]),[notes.length,100,0])
})
test('触控 · 双视口实测双指、独立松手、错键、长按与取消、60 Hz 帧率及边界',async t=>{
 const p=await setup(t,{width:390,height:844},true)
 const cdp=await p.context().newCDPSession(p),rows=[]
 const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 const at=i=>p.evaluate(i=>{beat.sound.now=()=>beat.state.c.notes[i].t},i)
 for(const [width,height,minimum] of [[390,844,60],[844,390,48]]){
  await p.setViewportSize({width,height})
  await p.click('[data-k=track][value="2"]');await p.click('[data-k=tier][value="2"]')
  if(!rows.length)await p.click('#mode')
  await play(p)
  await p.waitForTimeout(450)
  const row=await p.evaluate(async()=>{
   const get=s=>document.querySelector(s).getBoundingClientRect()
   const pads=[...document.querySelectorAll('[data-pad]')].map((el,id)=>{
    const {x,y,width,height}=el.getBoundingClientRect()
    return {id:id+1,x:x+width/2,y:y+height/2,width,height,touch:getComputedStyle(el).touchAction}
   })
   const rects=['header','.status','.cards','#rail','#deck'].map(get)
   const frames=[]
   for(let i=0;i<=120;i++)frames.push(await new Promise(requestAnimationFrame))
   return {width:innerWidth,height:innerHeight,pads,fps:120000/(frames.at(-1)-frames[0]),
    webgl:!!beat.probe().bones,fit:rects.every(r=>r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight)&&
      rects[2].bottom<=rects[3].top+.1&&rects[3].bottom<=rects[4].top+.1&&
      document.documentElement.scrollWidth===innerWidth&&document.documentElement.scrollHeight===innerHeight}
  })
  rows.push(row)
  assert.ok(row.fit&&row.webgl&&row.fps>=59&&row.pads.length===5,JSON.stringify(row))
  for(const pad of row.pads)assert.ok(pad.width>=minimum&&pad.height>=minimum&&pad.touch==='none'&&pad.y+pad.height/2<=height)
  await p.click('#pause');await p.click('#restart');await p.waitForFunction(()=>beat.state.view==='play')
  await p.evaluate(()=>{beat.sound.displayTime=()=>0})
  const [left,up,,,right]=row.pads.map(({x,y,id})=>({x,y,id}))
  await at(0);await send('touchStart',left);await at(1);await send('touchStart',left,right)
  assert.deepEqual(await p.evaluate(()=>[beat.state.round.combo,document.querySelectorAll('.pressed').length]),[2,2])
  await send('touchEnd',right)
  assert.equal(await p.locator('.pressed').count(),1)
  await send('touchEnd')
  await at(2);await send('touchStart',right);await send('touchEnd')
  assert.deepEqual(await p.evaluate(()=>[beat.state.round.last.grade,beat.state.round.combo]),['WRONG',0])
  await p.click('#pause');await p.click('#home')
  await p.click('[data-k=tier][value="0"]');await play(p)
  await at(0);await send('touchStart',up);await send('touchStart',up,left)
  await send('touchEnd',left)
  assert.equal(await p.evaluate(()=>beat.state.round.held.key),'up')
  await at(1);await send('touchEnd')
  assert.deepEqual(await p.evaluate(()=>[beat.state.round.combo,beat.state.round.last.release]),[2,true])
  await at(2);await send('touchStart',left);await send('touchCancel')
  assert.equal(await p.locator('.pressed').count(),0)
  await p.click('#pause');await p.click('#home')
  await p.reload();await p.evaluate(()=>beat.ready)
 }
 fs.writeFileSync('proof/touchpads.json',JSON.stringify(rows,null,2))
})
test('声音 · 顶栏覆盖六个画面、实时静音、双路增益及跨界面存档',async t=>{
 const p=await setup(t,{width:360,height:760})
 const visible=async view=>{
  assert.equal(await p.evaluate(()=>beat.state.view),view)
  assert.ok(await p.isVisible('#mute')&&await p.isVisible('#mix'))
  assert.ok(await p.evaluate(()=>{const r=document.querySelector('#mute').getBoundingClientRect()
   return r.top>=0&&r.bottom<70&&r.right<=innerWidth&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2).closest('#mute')!=null}))
 }
 const gain=()=>p.evaluate(()=>outputs.at(-1).gain.value)
 const saved=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),brand.pluginId+'.preferences')
 await visible('home');await p.waitForFunction(()=>beat.sound.lobby.live)
 await p.click('#mute');assert.equal(await gain(),0);assert.equal((await saved()).muted,true)
 await p.keyboard.press('m');assert.equal(await gain(),1)
 await play(p);await visible('play')
 assert.equal(await p.locator('#deck,#arcade').count(),0)
 await p.waitForSelector('#count:not([hidden])')
 await p.click('#mute');assert.equal(await gain(),0)
 await p.waitForFunction(()=>beat.sound.now()>beat.state.c.start+.05)
 await visible('play')
 await p.keyboard.press('m');assert.equal(await gain(),1)
 await p.click('#mode');await visible('play')
 assert.equal((await p.locator('[data-pad]').first().boundingBox()).height,46)
 const before=await p.evaluate(()=>beat.sound.now())
 await p.click('#mute');assert.equal(await gain(),0)
 await p.click('#mix')
 for(const [width,height] of [[1280,800],[390,844],[360,760]]){
  await p.setViewportSize({width,height})
  const r=await p.locator('#quick').boundingBox(),rail=await p.locator('#rail').boundingBox()
  assert.ok(r.x>=0&&r.x+r.width<=width&&r.y+r.height<rail.y)
 }
 await p.keyboard.press('m');assert.equal(await gain(),1)
 for(const [k,fraction] of [['volume',.33],['click',.74]]){
  const r=await p.locator('[data-level='+k+']').boundingBox()
  await p.mouse.move(r.x+r.width*.5,r.y+r.height/2);await p.mouse.down()
  await p.mouse.move(r.x+r.width*fraction,r.y+r.height/2,{steps:4});await p.mouse.up()
 }
 const state=await saved()
 assert.ok(state.volume>25&&state.volume<40&&state.click>70&&state.click<82)
 const [vol,cue]=await p.evaluate(()=>[trackGain.gain.value,outputs.at(-1).cue.gain.value])
 assert.ok(Math.abs(vol-.74*state.volume/100)<1e-6&&Math.abs(cue-state.click/68)<1e-6)
 await p.click('#lobby');await p.keyboard.press('Escape')
 assert.equal(await p.isVisible('#quick'),false)
 await visible('play')
 assert.ok(await p.evaluate(t=>beat.sound.live&&beat.sound.now()>t+.1,before))
 await p.click('#mix');await p.mouse.click(30,330)
 assert.equal(await p.isVisible('#quick'),false)
 await p.click('#pause');await visible('pause')
 await p.click('#config')
 assert.equal(await p.inputValue('[data-range=volume]'),String(state.volume))
 assert.equal(await p.inputValue('[data-range=click]'),String(state.click))
 assert.equal(await p.getAttribute('#toggleLobby','aria-checked'),'false')
 await p.click('#toggleMute');assert.equal(await p.getAttribute('#mute','aria-pressed'),'true')
 await p.keyboard.press('m');assert.equal(await p.getAttribute('#toggleMute','aria-checked'),'false')
 await p.click('#close');await p.click('#resume');await p.waitForFunction(()=>beat.state.view==='play')
 await p.evaluate(()=>beat.sound.displayTime=()=>beat.state.c.stop)
 await p.waitForSelector('#poster');await visible('result')
 await p.click('#mute');await p.reload();await p.evaluate(()=>beat.ready)
 assert.deepEqual(await p.evaluate(()=>[beat.p.muted,beat.p.volume,beat.p.click,beat.p.lobby]),[true,state.volume,state.click,false])
})
