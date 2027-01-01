// Live file:// capture. Copy the game's master bus and the browser compositor.
// A frame number in the last eight scanlines identifies its own rAF sample.
// Cut PCM and pictures on the same timeline. No resynthesis, seeking or retiming.
import {chromium} from 'playwright'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import sharp from 'sharp'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const fps=60,fsHz=44100,dir='.tmp/capture'
fs.mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
async function capture(track){
 const lobby=track==='lobby'
 const name=lobby?'lobby-bgm-sway':track?'arm-fast-groove':'neck-ui-readability',prefix='proof/verify-'+name
 const ranges=lobby?[[-4,-.65]]:track?[[-.45,3.55],[13.5,19.5],[44.5,51.5],[111.5,119.5]]:
 [[-.5,3.5],[12.5,28.5]]
 const page=await browser.newPage({viewport:{width:1280,height:808},offline:true})
 const errors=[],shots=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
  window.wave=[]
  window.focusLog=[]
  document.addEventListener('click',event=>{
   const button=event.target.closest('[data-k=track]')
   if(button&&window.ctx)focusLog.push({track:+button.value,time:ctx.currentTime})
  })
  const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start,connect=AudioNode.prototype.connect
  AudioContext.prototype.resume=async function(){
   await resume.call(this)
   window.ctx=this
   return window.captureReady??=meter(this)
  }
  async function meter(ctx){
   const url='data:text/javascript;charset=utf-8,'+encodeURIComponent(`class Meter extends AudioWorkletProcessor{
    process([input]){
     if(input.length)this.port.postMessage([currentFrame,...input])
     return true
    }
   } registerProcessor('meter',Meter)`)
   await ctx.audioWorklet.addModule(url).catch(e=>{window.fault=String(e);throw e});URL.revokeObjectURL(url)
   window.tap=new AudioWorkletNode(ctx,'meter')
   tap.port.onmessage=e=>wave.push(e.data)
   tap.connect(ctx.destination)
  }
  AudioNode.prototype.connect=function(dest,...rest){
   if(this instanceof GainNode&&dest===this.context.destination)connect.call(this,tap)
   return connect.call(this,dest,...rest)
  }
  AudioBufferSourceNode.prototype.start=function(t,offset,...rest){
   if(this.loop){
    window.lobbyStart={t,offset,lead:this.loopStart,end:this.loopEnd}
    const stop=this.stop.bind(this)
    this.stop=when=>{lobbyStart.fade=this.context.currentTime;lobbyStart.stop=when;stop(when)}
   }else window.epoch=t-offset
   return start.call(this,t,offset,...rest)
  }
 })
 await page.goto(pathToFileURL('release/index.html').href);await page.evaluate(()=>beat.ready)
 await page.evaluate(()=>{
  const strip=document.createElement('canvas')
  strip.width=128;strip.height=8;strip.style.cssText='position:fixed;bottom:0;left:0;z-index:9999'
  document.body.append(strip)
  const g=strip.getContext('2d')
  window.log=[]
  requestAnimationFrame(function tick(ms){
   const p=beat.probe(),id=log.length
   if(p){
    const playing=beat.state.view==='play'
    log.push({ms,clock:window.ctx?.currentTime,track:beat.p.track,t:playing?beat.state.c.when(p.beat):null,b:playing?p.beat:null,n:document.getElementById('number')?.textContent})
    for(let i=0;i<16;i++){g.fillStyle=(id>>i)&1?'white':'black';g.fillRect(8*i,0,8,8)}
   }
   requestAnimationFrame(tick)
  })
 })
 const cdp=await page.context().newCDPSession(page)
 cdp.on('Page.screencastFrame',({sessionId,data})=>{
  cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
  shots.push(Buffer.from(data,'base64'))
 })
 const start=()=>cdp.send('Page.startScreencast',{format:'jpeg',quality:94,everyNthFrame:1})
 const stop=()=>cdp.send('Page.stopScreencast')
 const at=b=>page.waitForFunction(n=>beat.probe()?.beat>=n&&beat.state.view==='play',b,{timeout:45000})
 await start()
 await page.waitForTimeout(600)
 if(lobby){
  if(!await page.evaluate(()=>beat.sound.lobby.live))await page.click('#title')
  await page.waitForFunction(()=>beat.sound.lobby.live)
  await page.waitForTimeout(3200)
  for(let i=0;i<4;i++){
   await page.click('[data-k=track][value="'+i+'"]')
   await page.waitForTimeout(1860)
  }
 }else{
 await page.click('[data-k=track][value="'+track+'"]')
 for(const v of track?[0,1,2]:[1]){
  await page.click('[data-k=tier][value="'+v+'"]')
  await page.waitForTimeout(track?605:1230)
 }
 }
 const homeEnd=await page.evaluate(()=>log.at(-1).ms)
 await page.click('#start')
 await page.waitForFunction(()=>beat.state.view==='play')
 console.log(await page.evaluate(()=>[beat.sound.mode,window.epoch,window.fault,typeof window.tap]))
 if(!await page.evaluate(()=>window.epoch))throw Error('No Web Audio master')
 for(const [i,[a,b]] of ranges.entries()){
  if(i){await at(a-.33);await start()}
  await at(b+.34);await stop()
 }
 const config=await page.evaluate(()=>({epoch,log,focusLog,lobbyStart:window.lobbyStart,step:beat.state.c.step,zero:beat.state.c.start,live:beat.sound.live,blocks:wave.length,mode:beat.sound.mode}))
 const {epoch,log,step,zero,blocks}=config
 assert.ok(config.live&&blocks&&epoch,JSON.stringify([blocks,epoch,errors,config.mode]))
 console.log(name,shots.length,log.length,blocks)
 const pcm=Buffer.alloc(Math.ceil((epoch+zero+step*(ranges.at(-1)[1]+1))*fsHz)*8)
 for(let pos=0;pos<blocks;pos+=1024){
  const [offset,base64]=await page.evaluate(pos=>{
   const part=wave.slice(pos,pos+1024),start=part[0][0],buf=new Float32Array(2*(part.at(-1)[0]+128-start))
   for(const [frame,l,r=l] of part)for(let j=0;j<l.length;j++){
    const index=(frame-start+j)*2
    buf[index]=l[j];buf[index+1]=r[j]
   }
   const bytes=new Uint8Array(buf.buffer)
   let b=''
   for(let i=0;i<bytes.length;i+=16384)b+=String.fromCharCode(...bytes.subarray(i,i+16384))
   return [start,btoa(b)]
  },pos)
  Buffer.from(base64,'base64').copy(pcm,offset*8)
 }
 await page.close()
 assert.deepEqual(errors,[])
 const ids=new Map()
 for(let j=0;j<shots.length;j+=20)await Promise.all(shots.slice(j,j+20).map(async shot=>{
  const pixels=await sharp(shot).extract({left:0,top:800,width:128,height:8}).greyscale().raw().toBuffer()
  let id=0
  for(let i=0;i<16;i++)if(pixels[512+i*8+4]>127)id+=1<<i
  if(log[id])ids.set(id,shot)
 }))
 const frames=[...ids.keys()].sort((a,b)=>a-b).map(id=>({...log[id],id}))
 const home=frames.filter(v=>v.t===null&&v.ms<=homeEnd),live=frames.filter(v=>v.t!==null)
 const edits=[],samples=[],deltas=[],used=new Set()
 function clip(a,b,homeScene=false){
  const count=Math.round((b-a)*fps),from=Math.round((epoch+a)*fsHz)*8
  const length=count*fsHz/fps*8
  const audio=homeScene?Buffer.alloc(length):Buffer.from(pcm.subarray(from,from+length))
  // Suppress sub-millisecond splice clicks at the hard cuts.
  if(!homeScene)for(let i=0;i<88;i++)for(const k of [i*4,audio.length-4-i*4])audio.writeFloatLE(audio.readFloatLE(k)*i/88,k)
  samples.push(audio)
  const segment={frame:deltas.length,frames:count,source:homeScene?'home':a,offsetMs:[]}
  edits.push(segment)
  const list=homeScene?home:live
  for(let i=0;i<count;i++){
   // Select the live sample near the leading PTS with a sub-frame display allowance.
   // Keep proof offsets relative to the leading PTS, independent of that allowance.
   const t=a+i/fps,err=v=>Math.abs((homeScene?v.ms/1000:v.t)-t-(track?.25:.5)/fps)
   const frame=list.reduce((u,v)=>err(u)<=err(v)?u:v)
   used.add(frame.id)
   fs.writeFileSync(dir+'/'+String(deltas.length).padStart(4,'0')+'.jpg',ids.get(frame.id))
   const delta=((homeScene?frame.ms/1000:frame.t)-t)*1000
   segment.offsetMs.push(+delta.toFixed(8));deltas.push(Math.abs(delta))
  }
 }
 if(lobby){
  // One uninterrupted take. Map the pre-unlock frames to negative audio
  // time, then use AudioContext time through the entire countdown.
  const first=frames.find(v=>v.clock>0)
  const before=.45
  for(const v of frames)v.t=(v.clock??(first.clock+(v.ms-first.ms)/1000))-epoch
  const n=Math.round((epoch+zero-step*.65+before)*fps)
  const sound=Buffer.alloc(n*8*fsHz/fps)
  pcm.copy(sound,Math.round(before*fsHz)*8)
  for(let i=0;i<882;i++)sound.writeFloatLE(sound.readFloatLE(sound.length-4-4*i)*i/882,sound.length-4-4*i)
  samples.push(sound)
  edits.push({before,...config.lobbyStart,blocks,focus:config.focusLog.map(({track,time})=>({track,at:time+before}))})
  for(let i=0;i<n;i++){
   const t=i/fps-before-epoch
   const frame=frames.reduce((u,v)=>Math.abs(u.t-t)<=Math.abs(v.t-t)?u:v)
   used.add(frame.id)
   deltas.push(Math.abs(frame.t-t)*1000)
   fs.writeFileSync(dir+'/'+String(i).padStart(4,'0')+'.jpg',ids.get(frame.id))
  }
 }else{
 const end=home.at(-1).ms/1000+1/fps
 clip(Math.max(home[0].ms/1000,end-(track?2.45:1.8)),end,true)
 for(const [a,b] of ranges)clip(zero+step*a,zero+step*b)
 }
 fs.writeFileSync(dir+'/master.f32',Buffer.concat(samples))
 const sorted=deltas.toSorted((a,b)=>a-b)
 const summary={fps,frames:sorted.length,seconds:sorted.length/fps,unique:used.size,meanMs:sorted.reduce((a,b)=>a+b)/sorted.length,p95Ms:sorted[Math.floor(sorted.length*.95)],maxMs:sorted.at(-1),epoch,step,zero,errors}
 console.log(name,summary)
 fs.writeFileSync(prefix+'.json',JSON.stringify({...summary,edits},null,1))
 execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','60','-i',dir+'/%04d.jpg','-f','f32le','-ar','44100','-ac','2','-i',dir+'/master.f32','-vf','crop=1280:800:0:0,scale=in_range=pc:out_range=tv,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','16','-c:a','aac','-b:a','192k','-t',String(summary.seconds),'-movflags','+faststart',prefix+'.mp4'])
}
try{for(const i of process.argv.length>2?process.argv.slice(2).map(x=>x==='lobby'?x:Number(x)):[2,0])await capture(i)}finally{await browser.close()}
