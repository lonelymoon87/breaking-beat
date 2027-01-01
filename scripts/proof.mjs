import sharp from 'sharp'
import {chromium} from 'playwright'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',headless:true})
const logs={},errors=[],network=[]
const postersOnly=process.argv.includes('--posters-only')
async function page(small=false,plugin=false){
 const p=await b.newPage({locale:'zh-CN',viewport:small?{width:360,height:760}:{width:1280,height:800},deviceScaleFactor:2,offline:true})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',e=>{if(['warning','error'].includes(e.type())&&!e.text().includes('AudioContext was not allowed'))errors.push(e.text().slice(0,250))})
 p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
 await p.goto(pathToFileURL(plugin?'release/plugin/panel.html':'release/index.html').href)
 await p.evaluate(()=>beat.ready)
 return p
}
async function pick(p,values){
 for(const [key,v] of Object.entries(values))await p.locator('[data-k="'+key+'"][value="'+v+'"]').click()
}
async function shot(p,name){
 if(postersOnly&&!/^(11|12)-/.test(name))return
 await p.waitForTimeout(postersOnly?600:165)
 const overflow=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight])
 assert.deepEqual(overflow,[0,0])
 await p.screenshot({path:'proof/'+name+'.png'})
 console.log('shot',name)
}
async function at(p,n){await p.waitForFunction(b=>beat.sound.now()>=beat.state.c.when(b),n,{timeout:130000})}
async function game(id){
 const p=await page(id==='narrow',id==='narrow')
 try{

  const track={fast:2,arms:2,ankle:3,narrow:3,rhythm:3,standard:2,neck:0,core:1}[id],game=id==='rhythm'
  const garment={fast:{hands:2,bg:0},arms:{hands:2,bg:1},ankle:{suit:1,shoes:1,bg:2},narrow:{suit:1,shoes:1,bg:2},rhythm:{male:1,head:2,hands:2,shoes:1,halo:1,skin:1,bg:0},standard:{bg:0},neck:{suit:2,head:0,bg:1},core:{male:1,suit:3,head:3,hands:1,bg:0}}[id]
  await pick(p,{track,tier:id==='arms'?0:['standard','neck','core'].includes(id)?1:2})
  if(game)await p.click('#mode')
  if('male' in garment){await p.click('#coach');await pick(p,{male:garment.male});await p.click('#close');delete garment.male}
  await p.click('#dress');await pick(p,garment)
  await p.click('#close');await p.click('#start')
  await p.waitForFunction(()=>beat.state.view==='play')
  await p.evaluate(game=>{
   window.samples=[];window.hudLog=[]
   const tick=ms=>{
    const {view,c,round,quality}=beat.state
    if(view!=='play')return
    const t=beat.sound.now(),s=c.segments.find(s=>s.end>t),n=c.notes[round.index]
    if(game&&n&&t>=n.t-.018){
     const code={left:'KeyA',up:'KeyW',right:'KeyD',down:'KeyS',center:'Space'}[n.key]
     if(n.type!=='end')window.dispatchEvent(new KeyboardEvent('keydown',{code}))
     if(n.type!=='hold')window.dispatchEvent(new KeyboardEvent('keyup',{code}))
    }
    samples.push([ms,quality])
    if(document.documentElement.scrollWidth>innerWidth||document.documentElement.scrollHeight>innerHeight)hudLog.push(t)
    if(!game&&/combo|perfect|miss|hit zone|分数/i.test(document.body.innerText))hudLog.push(t)
    requestAnimationFrame(tick)
   }
   requestAnimationFrame(tick)
  },game)
  let partial=false
  if(id==='arms'){await at(p,5);await shot(p,'08-arms-high-stretch')}
  if(id==='fast'){
   await at(p,14);await shot(p,'09-arm-fast-punch')
   await at(p,46);await shot(p,'09-arm-fast-alt-hands');partial=true
  }
  if(id==='ankle'){await at(p,8);await shot(p,'05-workout-rhythm-rail-ankle');await at(p,80);await shot(p,'05-ankle-march')}
  if(id==='narrow'){await at(p,22);await shot(p,'07-narrow-360-workout-rail')}
  if(id==='rhythm'&&!postersOnly){await at(p,17);await shot(p,'06-rhythm-mode-bottom-rail')}
  if(id==='neck'){await at(p,14);await shot(p,'04-workout-rhythm-rail-neck');partial=true}
  if(id==='core'){await at(p,1);await shot(p,'10-core-hold-pure');partial=true}
  if(!partial)await p.waitForFunction(()=>beat.state.view==='result',null,{timeout:130000})
  const out=await p.evaluate(()=>{
   const {round}=beat.state,frames=samples.length
   const active=samples.slice(25)
   return {frames,fps:(active.length-1)*1000/(active.at(-1)[0]-active[0][0]),quality:[...new Set(active.map(x=>x[1]))],hudViolations:hudLog.length,events:beat.sound.events,result:round.resultData,viewport:[innerWidth,innerHeight,devicePixelRatio],state:beat.state.view}
  })
  logs[id]=out;console.log(id,out.fps,out.result)
  if(id==='arms'||id==='rhythm'){
   const check=id==='arms'
   await shot(p,check?'11-poster-workout-checkin':'12-poster-rhythm-rank')
   const down=p.waitForEvent('download')
   await p.click('#save')
   await (await down).saveAs('proof/exports/'+(check?'checkin':'rhythm')+'.png')
   {
    const box=await p.locator('.result').boundingBox()
    assert.ok(box.x+box.width<640)
    await p.setViewportSize({width:360,height:760})
    const narrow=await p.locator('.result').boundingBox()
    assert.ok(Math.abs(narrow.x+narrow.width/2-180)<1)
    out.layout={wide:box,narrow}
    if(check)assert.equal(out.result.segments,29)
   }
  }
  assert.equal(out.hudViolations,0);assert.ok(out.fps>=55)
  if(id==='rhythm')assert.ok(out.result.max>=12)
  if(postersOnly&&id==='rhythm')assert.equal(out.result.counts.MISS,0)
 }finally{await p.close()}
}
try{
 const ids=process.argv.slice(2).filter(id=>id!=='--posters-only')
 if(postersOnly&&!ids.length)ids.push('arms','rhythm')
 const settled=[]
 for(let j=0;j<ids.length;j+=2)settled.push(...await Promise.allSettled(ids.slice(j,j+2).map(game)))
 console.log(errors.slice(0,4),network)
 for(const r of settled)if(r.status==='rejected'){console.log(r.reason);process.exitCode=1}
 assert.ok(!errors.length&&!network.length)
}finally{
 await b.close()
 fs.writeFileSync(postersOnly?'proof/posters.json':'proof/run-'+process.argv[2]+'.json',JSON.stringify({logs,errors,network},null,2))
}
