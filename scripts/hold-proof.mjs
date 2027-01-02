import {chromium} from 'playwright'
import sharp from 'sharp'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const folder='proof/v1.1.0/'
fs.mkdirSync(folder,{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
const tiles=[],errors=[]
try{
 const p=await b.newPage({offline:true,locale:'zh-CN',viewport:{width:1280,height:800},deviceScaleFactor:2})
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(pathToFileURL('release/index.html').href)
 await p.evaluate(()=>beat.ready)
 const choose=(k,v)=>p.click('[data-k='+k+'][value="'+v+'"]')
 for(const [part,tier,game,position] of [[0,1,0,4.59],[1,1,1,20.64],[2,2,1,18.64],[3,1,0,58.59]]){
  if(part===2){await p.click('#coach');await choose('male',1);await p.click('#close')}
  await choose('track',part);await choose('tier',tier)
  if(await p.evaluate(()=>beat.p.game)!==game)await p.click('#mode')
  await p.evaluate(()=>{beat.sound.displayTime=()=>0})
  await p.click('#start')
  await p.waitForFunction(()=>beat.state.view==='play')
  await p.evaluate(position=>{
   const {c,round}=beat.state
   beat.sound.displayTime=()=>c.when(position)
   const fb=round.feedback
   round.feedback=null
   for(const n of c.notes)if(n.beat<=position)round.input(n.t,n.type!=='end',n.key)
   round.feedback=fb
  },position)
  await p.waitForTimeout(740)
  assert.equal(await p.innerText('#verb'),game?'按住':'保持')
  assert.ok(await p.evaluate(()=>!!beat.probe().bones&&(!beat.p.game||!!beat.state.round.held)))
  tiles.push({left:16+(part%2)*1616,top:16+Math.floor(part/2)*1016,input:await sharp(await p.screenshot()).resize(1600).png().toBuffer()})
  await p.click('#pause');await p.click('#home')
 }
 assert.deepEqual(errors,[])
 await sharp({create:{width:3248,height:2048,channels:3,background:'#161127'}}).composite(tiles).png().toFile(folder+'06-hold-vs-tap-audit.png')
}finally{await b.close()}
