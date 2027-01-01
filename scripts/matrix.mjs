import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
const b=await chromium.launch({channel:'chrome'})
const result={audio:[],fps:[],errors:[],network:[],files:[],host:[]},db=new Map()
try{
 const p=await b.newPage({viewport:{width:360,height:760},offline:true,deviceScaleFactor:2})
 p.on('pageerror',e=>result.errors.push(e.message))
 p.on('request',r=>{if(/^https?:/.test(r.url()))result.network.push(r.url());if(r.url().endsWith('.js'))result.files.push(r.url().split('/').pop())})
 p.on('console',e=>{if(e.type()==='warning'&&e.text().includes('AudioContext was not allowed')){result.autoplay='gesture required';return}if(e.type()==='error'||e.type()==='warning')result.errors.push(e.text().slice(0,400))})
 p.on('dialog',async d=>{result.errors.push(d.message());await d.dismiss()})
 await p.exposeFunction('storageMock',async(method,{key,value})=>{
  result.host.push(method)
  if(method==='storage.get')return {value:db.get(key)}
  assert.equal(method,'storage.set');db.set(key,value);return {}
 })
 await p.addInitScript(()=>window.orca={host:{call:window.storageMock}})
 await p.goto(pathToFileURL('release/plugin/panel.html').href)
 const ready=()=>p.evaluate(()=>beat.ready)
 await ready()
 const click=id=>p.evaluate(id=>document.getElementById(id).click(),id)
 const set=async values=>p.evaluate(o=>{for(let [k,v] of Object.entries(o))document.querySelector('[data-k="'+k+'"][value="'+v+'"]').click()},values)
 const playing=()=>p.waitForFunction(()=>beat.state.view==='play'&&beat.sound.live&&beat.sound.now()>.12,null,{timeout:6500})
 const live=async()=>{await click('start');await playing()}
 const stop=async()=>{await click('pause');await click('home')}
 await click('coach');await set({male:1});await click('close');await click('dress')
 const chosen={skin:1,suit:3,head:2,hands:2,shoes:1,halo:1,bg:2}
 await set(chosen);await click('close');await click('config')
 await p.locator('[data-range=offset]').press('End')
 await click('close');await click('mode')
 await p.waitForTimeout(300);await p.reload();await ready()
 result.stored=await p.evaluate(()=>beat.p)
 for(let [k,v] of Object.entries({...chosen,male:1,game:1,offset:150}))assert.equal(result.stored[k],v)
 await click('mode')
 for(let id=0;id<24;id++){
  await set({track:Math.floor(id%12/3),tier:id%3,song:id})
  await live()
  const sample=await p.evaluate(()=>({id:beat.state.c.info.id,t:beat.sound.now(),active:beat.sound.live,overflow:document.body.scrollWidth-innerWidth}))
  assert.ok(sample.id===id&&sample.active&&!sample.overflow)
  result.audio.push(sample);await stop()
  console.log(id,result.audio.length)
 }
 await set({track:0,tier:1})
 await live();await p.waitForTimeout(5750)
 const before=await p.evaluate(()=>beat.sound.now())
 await click('mode');await p.waitForTimeout(165)
 const after=await p.evaluate(()=>[beat.sound.now(),beat.state.c.game,beat.state.round.index])
 await click('mode');await p.waitForTimeout(235)
 result.hotSwitch={before,after,back:await p.evaluate(()=>[beat.sound.now(),beat.state.round.score,beat.p.game])}
 assert.ok(after[0]>before&&after[1]&&after[2]===0&&result.hotSwitch.back[0]>after[0]&&!result.hotSwitch.back[1]&&!result.hotSwitch.back[2])
 await click('pause')
 const resumeBeat=await p.evaluate(()=>beat.state.c.segments[+document.querySelector('#pick').value].startBeat)
 await click('coach');await set({male:0});await click('close');await click('resume')
 await playing()
 result.resume=await p.evaluate(n=>({clock:beat.sound.now(),expected:beat.state.c.when(n-2),male:beat.p.male}),resumeBeat)
 assert.ok(!result.resume.male&&Math.abs(result.resume.clock-result.resume.expected)<.6)
 await stop()
 await click('practice')
 await p.selectOption('#pick','1');await click('loop');await playing()
 const loopTime=await p.evaluate(()=>beat.sound.now());await p.waitForFunction(()=>beat.sound.now()>beat.state.c.segments[1].time+.15);await p.waitForFunction(()=>beat.sound.now()<beat.state.c.segments[1].time-.5);result.loop=await p.evaluate(()=>({loop:beat.state.loop,live:beat.sound.live}))
 assert.equal(result.loop.loop,1);result.loop.start=loopTime;result.loop.after=await p.evaluate(()=>beat.sound.now());assert.ok(result.loop.after-loopTime<1);await stop()
 for(const [width,height] of [[360,760],[1280,800]]){
  await p.setViewportSize({width,height})
  for(let bg=0;bg<3;bg++){
   await click('dress');await set({bg});await click('close');await live()
   const perf=await p.evaluate(async()=>{
    const samples=[]
    for(let i=0;i<165;i++){const ts=await new Promise(requestAnimationFrame);if(i>=20)samples.push(ts)}
    const delta=samples.slice(1).map((t,j)=>t-samples[j]).sort((a,b)=>a-b)
    return {fps:144000/(samples.at(-1)-samples[0]),p95:delta[136],quality:beat.state.quality,overflow:[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]}
   })
   result.fps.push({width,height,bg,...perf});console.log(perf);await stop()
  }
 }
 assert.ok(!result.errors.length&&!result.network.length&&result.files.length===26&&result.files.filter(n=>n==='lobby-bgm.js').length===2&&new Set(result.files).size===25)
}finally{await b.close();fs.writeFileSync('proof/matrix.json',JSON.stringify(result,null,2))}
