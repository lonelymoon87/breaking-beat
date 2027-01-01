import {chromium} from 'playwright'
import sharp from 'sharp'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:1280,height:800},deviceScaleFactor:2,offline:true})
 const errors=[],network=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
 await p.goto(pathToFileURL('release/index.html').href)
 await p.evaluate(()=>beat.ready)
 const tiles=[],poses=[]
 const sheet=(width,height,tiles,n)=>sharp({create:{width,height,channels:3,background:'#151027'}}).composite(tiles).png().toFile('proof/'+n+'.png')
 const at=t=>p.waitForFunction(t=>beat.state.view==='play'&&beat.sound.now()>=beat.state.c.when(t)&&beat.probe().beat>=t,t)
 const label=(width,text)=>Buffer.from(`<svg width="${width}" height="136"><text x="${width/2}" y="88" text-anchor="middle" font-family="PingFang SC" font-size="54" font-weight="bold" fill="#edff8f">${text}</text></svg>`)
 for(const [tier,beat] of [4,24,14].entries()){
  await p.click('[data-k=track][value="2"]')
  await p.click('[data-k=tier][value="'+tier+'"]')
  await p.waitForTimeout(830)
  if(tier===2)await p.screenshot({path:'proof/01-home-arms-and-tiers.png'})
  const title=await p.locator('[data-k=tier].active').innerText()+'　'+await p.locator('.preview em').innerText()+'　'+await p.locator('.preview small').innerText()
  await p.click('#start');await p.waitForFunction(()=>beat.state.view==='play')
  await at(beat+.22)
  tiles.push({input:label(2560,title),left:tier*2576,top:0},{input:await p.screenshot(),left:tier*2576,top:136})
  if(tier===2){
   // Capture the same live two-beat window at both CSS viewport sizes.
   poses.push({input:tiles.at(-1).input,left:0,top:0})
   assert.equal(await p.locator('#change').isVisible(),true)
   await p.click('#pause');await p.click('#home')
   await p.setViewportSize({width:360,height:760})
   await p.click('#start');await p.waitForFunction(()=>beat.state.view==='play')
   await at(beat+.22)
   assert.equal(await p.locator('#change').isVisible(),true)
   poses.push({input:await p.screenshot(),left:2580,top:40})
   assert.equal(await p.locator('#change').isVisible(),true)
  }
  await p.click('#pause');await p.click('#home')
 }
 await sheet(7712,1736,tiles,'03-arm-three-tiers-compare')
 await sheet(3300,1600,poses,'02-ui-big-cue-wide-and-narrow')
 assert.deepEqual(errors,[]);assert.deepEqual(network,[])
}finally{await b.close()}
