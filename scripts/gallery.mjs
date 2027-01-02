// Run after npm run build. Isolated offline pages, sample stats and mock Orca status.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {brand} from '../src/brand.js'
import {emptyStats,record} from '../src/stats.js'

const dir='docs/media/'
fs.mkdirSync(dir,{recursive:true})
fs.mkdirSync('.tmp',{recursive:true})
const frames=fs.mkdtempSync('.tmp/gallery-')
const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
const errors=[]
const desktop={width:1280,height:800},phone={width:390,height:844}
const sample=emptyStats()
for(let i=27;i>=0;i--){
 for(let j=0;j<[2,0,1,3,1,2,0,2,3,1,1][i%11];j++){
  const d=new Date()
  d.setDate(d.getDate()-i);d.setHours(9+j*3,15+i,0,0)
  sample.game=(i+j)%2
  record(sample,(i*5+j*7)%24,[57,71,80,74][(i+j)%4],sample.game?{score:45250,accuracy:90.5,rank:'A'}:{},d)
 }
}
delete sample.game
try{
 for(const zh of [true,false]){
  const locale=zh?'zh-CN':'en-US',suffix=zh?'':'-en',lang=zh?'zh':'en'
  const page=await browser.newPage({locale,offline:true,viewport:desktop})
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  const load=async()=>{
   await page.goto(pathToFileURL('release/plugin/panel.html').href)
   await page.evaluate(()=>beat.ready)
   await page.waitForFunction(()=>beat.probe()?.bones!=null)
  }
  const choose=(k,n)=>page.click('[data-k="'+k+'"][value="'+n+'"]')
  const shot=async(name,small=false)=>{
   await page.waitForTimeout(300)
   if(!zh)assert.doesNotMatch(await page.innerText('body'),/[\u4e00-\u9fff]/)
   let image=await page.screenshot()
   if(small){
    // Keep the entire narrow viewport visible under the release caption.
    const caption=await page.evaluate(({zh,brand})=>{
     const c=document.createElement('canvas');c.width=390;c.height=38
     const g=c.getContext('2d')
     g.fillStyle='#211939';g.fillRect(0,0,c.width,c.height)
     g.fillStyle='#d5ff65';g.font='bold 14px system-ui'
     g.fillText((zh?brand.zhName:brand.enName)+'  '+brand.version,12,24)
     g.fillStyle='white';g.textAlign='right';g.font='600 12px system-ui'
     g.fillText(zh?brand.taglineZh:brand.taglineEn,378,24)
     return c.toDataURL().split(',')[1]
    },{zh,brand})
    image=await sharp(image).extend({top:38,bottom:0,left:0,right:0}).composite([{input:Buffer.from(caption,'base64'),top:0,left:0}]).png().toBuffer()
   }
   await sharp(image).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toFile(dir+name+'.jpg')
   console.log(name)
  }
  await load()
  if(zh){
   await page.setViewportSize({width:1600,height:1000})
   const style=await page.addStyleTag({content:`
    header,main{display:none}
    #shade{background:linear-gradient(90deg,#19112ef5 0%,#28124dbb 32%,transparent 65%)}
    #cover{position:absolute;left:7%;top:25%;font:950 170px/1.03 system-ui;letter-spacing:-7px;font-style:italic;text-shadow:0 8px 24px #21133355}
    #cover div{color:#d5ff65}
    #cover p{font:800 43px/1.3 system-ui;letter-spacing:2px;margin-top:40px}
    #cover i{display:block;font:900 23px system-ui;letter-spacing:5px;color:#82ffe4;margin-bottom:28px}
   `})
   await page.evaluate(b=>{
    const section=document.createElement('section');section.id='cover'
    section.innerHTML='<i>坐姿律动　/　'+b.version+'</i>'+b.zhName.slice(0,2)+'<div>'+b.zhName.slice(2)+'</div><p>'+b.taglineZh+'</p>'
    document.body.append(section)
   },brand)
   await shot('cover-zh')
   await style.evaluate(e=>e.remove());await page.evaluate(()=>document.querySelector('#cover').remove())
   await page.setViewportSize(desktop)
  }
  await choose('track',2)
  if(zh){
   await page.click('[data-preview="19"]')
   await page.waitForFunction(()=>beat.sound.preview.sample()?.progress>.25)
   await shot('shot-home-zh')
  }
  await page.click('#dress');await choose('suit',2);await choose('bg',1);await choose('head',3)
  await shot('shot-coach-style'+suffix)
  await choose('suit',1);await choose('bg',2);await choose('head',1);await page.click('#close')
  await page.evaluate(s=>Object.assign(beat.p,s),sample)
  await page.click('#stats')
  await page.locator('.heat button').last().click()
  await shot('shot-stats-'+lang)
  await page.click('#close')
  const start=async()=>{
   await page.evaluate(()=>{beat.sound.displayTime=()=>0})
   await page.click('#start')
   await page.waitForFunction(()=>beat.state.view==='play')
  }
  const seek=async beatNumber=>page.evaluate(async n=>{
   const {c,round}=beat.state
   const time=c.when(n)
   if(c.game){
    const feedback=round.feedback
    round.feedback=null
    while(round.index<c.notes.length&&c.notes[round.index].t<=time){
     const note=c.notes[round.index]
     round.input(note.t,note.type!=='end',note.key)
    }
    round.feedback=feedback
   }
   beat.sound.displayTime=()=>time
   await new Promise(requestAnimationFrame)
  },beatNumber)
  for(const game of [false,true]){
   if(game){
    await page.click('#mode');await choose('tier',2)
    await page.click('#coach');await choose('male',1);await page.click('#close')
    await page.click('#dress');await choose('suit',3);await choose('bg',3);await page.click('#close')
   }
   await start()
   const step=await page.evaluate(()=>beat.state.c.step)
   for(let frame=0;frame<48;frame++){
    await seek((game?34:8)+frame/12/step)
    await page.screenshot({path:frames+'/'+frame+'.jpg',quality:94})
   }
   const file=dir+'demo-'+(game?'rhythm':'workout')+(zh?'-zh':'')+'.gif'
   execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','12','-i',frames+'/%d.jpg','-filter_complex','scale=800:500:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle','-loop','0',file])
   console.log(file)
   if(game){
    await seek(50.48)
    if(zh)await shot('shot-rhythm-zh')
    await page.setViewportSize(phone)
    await seek(74.47)
    await shot('shot-mobile-rhythm'+suffix,true)
    await page.setViewportSize(desktop)
   }
   await seek(150)
   await page.waitForSelector('#poster')
   const png=await page.evaluate(()=>document.querySelector('#poster').toDataURL().split(',')[1])
   await sharp(Buffer.from(png,'base64')).png({palette:true,colours:256}).toFile(dir+'poster-'+(game?zh?'zh':'rhythm-en':zh?'workout-zh':'en')+'.png')
   await page.click('#home')
  }
  await page.evaluate(()=>localStorage.clear())
  await page.setViewportSize(phone)
  await page.addInitScript(()=>{
   window.orca={on(){},host:{call:async method=>method==='agents.list'?{agents:[{terminalId:'example',state:'working',stateStartedAt:Date.now()-32000}]}:{}}}
  })
  await load()
  await page.waitForSelector('#invite')
  await shot('shot-orca-wait'+suffix,true)
  await page.close()
 }
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
 fs.rmSync(frames,{recursive:true})
}
// Pair the original recap canvases into a single gallery image.
for(const lang of ['en','zh']){
 const names=lang==='en'?['en','rhythm-en']:['workout-zh','zh']
 const cards=await Promise.all(names.map(async(name,i)=>({
  input:await sharp(dir+'poster-'+name+'.png').resize(736).png().toBuffer(),top:112,left:48+i*768
 })))
 await sharp({create:{width:1600,height:960,channels:3,background:'#211939'}}).composite(cards)
  .jpeg({quality:94,chromaSubsampling:'4:4:4'}).toFile(dir+'shot-recaps-'+lang+'.jpg')
}
