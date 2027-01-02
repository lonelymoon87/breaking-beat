// Run the built game in an isolated Chrome profile, advancing its clock by cue.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {TRACKS} from '../src/catalog.js'
const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
const rows=[],errors=[]
try{
 const page=await browser.newPage({offline:true,locale:'zh-CN'})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
 await page.goto(pathToFileURL('release/index.html').href)
 await page.evaluate(()=>beat.ready)
 for(const [index,{id,slot}] of TRACKS.entries()){
  const width=index<12?1280:390
  await page.setViewportSize({width,height:width===1280?800:844})
  for(const game of [0,1]){
   await page.evaluate(({slot,id,game})=>{
    const pick=(k,v)=>document.querySelector('[data-k='+k+'][value="'+v+'"]').click()
    pick('track',Math.floor(slot/3));pick('tier',slot%3);pick('song',id)
    if(beat.p.game!==game)document.getElementById('mode').click()
    beat.sound.now=beat.sound.displayTime=()=>0
    document.getElementById('start').click()
   },{slot,id,game})
   await page.waitForFunction(()=>beat.state.view==='play')
   const row=await page.evaluate(async()=>{
    const {c,round}=beat.state,keys={left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',center:'Space'}
    let time=0,holds=0
    beat.sound.now=beat.sound.displayTime=()=>time
    const frame=()=>new Promise(requestAnimationFrame)
    for(const s of c.segments){
     for(const n of c.notes.filter(n=>n.s===s&&n.type!=='end')){
      time=n.t
      window.dispatchEvent(new KeyboardEvent('keydown',{code:keys[n.key]}))
      if(n.type==='tap')window.dispatchEvent(new KeyboardEvent('keyup',{code:keys[n.key]}))
     }
     time=Math.max(time,s.time+s.duration/2)
     await frame()
     const held=s.kind==='hold',verb=document.getElementById('verb').textContent
     const pad=document.querySelector('#pads .holding')?.dataset.pad
     if(!beat.probe()?.bones||held!==(verb===(c.game?'按住':'保持'))||!!pad!==!!(held&&c.game)||pad!==round.held?.key)
      throw Error([c.info.id,s.code,s.startBeat,verb,pad,round.index].join(' '))
     if(held){
      holds++
      time=s.end
      if(c.game)window.dispatchEvent(new KeyboardEvent('keyup',{code:keys[c.notes[round.index].key]}))
     }
    }
    round.tick(c.stop)
    if(round.held||round.queued||round.breaks||round.counts.PERFECT!==c.notes.length)throw Error(JSON.stringify(round.result()))
    return {id:c.info.id,game:!!c.game,width:innerWidth,cards:c.segments.length,holds,perfect:round.counts.PERFECT,breaks:round.breaks}
   })
   assert.equal(row.id,id);assert.equal(row.game,!!game)
   rows.push(row)
   await page.evaluate(()=>{document.getElementById('pause').click();document.getElementById('home').click()})
  }
 }
 assert.deepEqual(errors,[])
 fs.mkdirSync('proof/v1.1.1',{recursive:true})
 fs.writeFileSync('proof/v1.1.1/hold-replay.json',JSON.stringify({rows,errors},null,2)+'\n')
 console.log(rows.length,'runs',rows.reduce((a,r)=>a+r.cards,0),'cards',rows.reduce((a,r)=>a+r.perfect,0),'perfect')
}finally{await browser.close()}
