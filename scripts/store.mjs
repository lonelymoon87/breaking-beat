import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {brand} from '../src/brand.js'

// Render first-party store media from the same sandbox page that ships.
export async function storeMedia(dir){
 const assets=dir+'/assets/',errors=[]
 fs.mkdirSync(assets,{recursive:true})
 const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
 try{
  const page=await browser.newPage({offline:true,locale:'en-US',viewport:{width:1280,height:800},deviceScaleFactor:2})
  page.setDefaultTimeout(8000)
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  const load=async()=>{
   await page.goto(pathToFileURL(dir+'/panel.html').href)
   await page.evaluate(()=>beat.ready)
   await page.waitForFunction(()=>beat.probe()?.bones!=null)
  }
  const shot=async name=>{
   await page.waitForTimeout(300)
   const png=await page.screenshot()
   await sharp(png).resize(1280,800).jpeg({quality:92,chromaSubsampling:'4:4:4'}).toFile(assets+'shot-'+name+'.jpg')
   return png
  }
  const select=(k,v)=>page.click('[data-k="'+k+'"][value="'+v+'"]')
  const play=async beatNumber=>{
   await page.evaluate(()=>{beat.sound.displayTime=beat.sound.now})
   await page.click('#start');await page.waitForFunction(()=>beat.state.view==='play')
   await page.evaluate(n=>{
    const {c,round}=beat.state
    if(c.game){
     const feedback=round.feedback
     round.feedback=null
     for(const note of c.notes)if(note.beat<Math.floor(n))round.input(note.t,note.type!=='end',note.key)
     round.feedback=feedback
    }
    if(c.game){
     const note=c.notes[round.index]
     const code={left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',center:'Space'}[note.key]
     const now=beat.sound.now
     beat.sound.now=()=>note.t
     window.dispatchEvent(new KeyboardEvent('keydown',{code}))
     beat.sound.now=now
    }
    beat.sound.displayTime=()=>c.when(n)
   },beatNumber)
  }
  const exit=async()=>{await page.click('#pause');await page.click('#home')}
  await load()
  await select('track',2)
  assert.equal(await page.innerText('.tag b'),'CINDY')
  assert.equal(await page.innerText('#mute span'),'Sound')
  await page.click('[data-preview="19"]')
  await page.waitForFunction(()=>beat.sound.preview.sample()?.progress>.24)
  await shot('home')
  await select('tier',2)
  await play(14.28)
  await page.waitForSelector('#change')
  const workout=await shot('workout-en')
  await exit()
  await page.click('#mode')
  await page.click('#coach');await select('male',1);await page.click('#close')
  assert.equal(await page.innerText('.tag b'),'JAMES')
  await page.click('#dress');await select('suit',3);await select('bg',3);await page.click('#close')
  await play(26.65)
  fs.writeFileSync('proof/17-rhythm-5key-desktop.png',await shot('rhythm'))
  await exit()
  await page.click('#mode')
  await page.click('#coach');await select('male',0);await page.click('#close')
  await page.click('#config');await select('lang','zh');await page.click('#close')
  await select('tier',1)
  await page.click('#dress');await select('suit',1);await page.click('#close')
  await play(48.3)
  await page.waitForSelector('#detail')
  await shot('workout-zh')
  await exit()

  await page.setViewportSize({width:390,height:844})
  await select('tier',2);await page.click('#mode')
  await play(96.04)
  await page.waitForTimeout(300)
  await page.screenshot({path:'proof/18-rhythm-mobile-touchpads.png'})
  await exit()
  await page.click('#mode');await select('tier',1)
  await page.click('#dress');await select('suit',0);await page.click('#close')
  await page.setViewportSize({width:1600,height:1000})
  await page.addStyleTag({content:`
   header,main{display:none}
   #shade{background:linear-gradient(90deg,#19112ef5 0%,#28124dbb 32%,transparent 65%)}
   #cover{position:absolute;left:6%;top:28%;font:900 145px/.95 system-ui;letter-spacing:-8px;font-style:italic;text-shadow:0 8px 24px #21133355}
   #cover div{color:#d5ff65}
   #cover p{font:700 37px/1.3 system-ui;letter-spacing:-1px;margin-top:44px}
   #cover i{display:block;font:900 20px system-ui;letter-spacing:6px;color:#82ffe4;margin-bottom:30px}
  `})
  await page.evaluate(brand=>{
   const tag=document.createElement('section');tag.id='cover'
   const words=brand.enName.split(' ')
   for(const [node,text] of [['i','SEATED RHYTHM  /  '+brand.version],['span',words.shift()],['div',words.join(' ')],['p',brand.taglineEn]]){
    const el=document.createElement(node);el.textContent=text;tag.append(el)
   }
   document.body.append(tag)
  },brand)
  await page.waitForTimeout(1500)
  const cover=await page.screenshot()
  await sharp(cover).resize(1600,1000).jpeg({quality:93,chromaSubsampling:'4:4:4'}).toFile(assets+'cover.jpg')
  await sharp(cover).extract({left:1778,top:90,width:900,height:900}).resize(512,512).png({palette:true,colours:192}).toFile(assets+'icon.png')
  const coverSmall=await sharp(cover).resize(2560,1600).png().toBuffer()
  await sharp({create:{width:5144,height:1600,channels:3,background:'#17142a'}})
   .composite([{input:workout,left:0,top:0},{input:coverSmall,left:2584,top:0}]).png().toFile('proof/16-english-ui-and-cover.png')
  if(errors.length)throw Error(errors.join('\n'))
 }finally{await browser.close()}
}
