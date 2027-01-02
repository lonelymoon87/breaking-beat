import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {Euler,Quaternion,Vector3} from 'three'
import {avatar} from '../src/avatar.js'
import {lobbyMotion} from '../src/motion.js'
const grid=JSON.parse(fs.readFileSync('charts/lobby.json'))

test('背景音乐 · 全段回对安全源区、整小节与解码接缝',()=>{
 const file='assets/lobby-bgm.mp3',mp3=fs.readFileSync(file)
 assert.equal(createHash('sha256').update(mp3).digest('hex'),grid.sha256)
 for(const path of ['release/index.html','release/plugin/lobby-bgm.js'])assert.ok(fs.readFileSync(path,'utf8').includes(mp3.toString('base64')))
 const {start,end,fade,samples,rate,pad,offset,bpm,phase,beats}=grid
 assert.ok(mp3.length>=140000&&mp3.length<=190000&&samples/rate>=16&&samples/rate<=24)
 assert.ok(start>fade&&end<=56.5*rate&&end-start===samples&&beats===28)
 assert.ok(Math.abs(samples*bpm/60/rate-beats)<1e-6&&Math.abs(grid.measuredBpm-bpm)<.01)
 assert.ok(Math.abs((start+offset-pad)/rate+phase-grid.sourcePhase-16*60/bpm)<.005)
 assert.ok(grid.peak< -1&&Math.abs(grid.lufs+15)<.5)
 const decode=file=>{
  const b=execFileSync('ffmpeg',['-v','error','-i',file,'-t','56.5','-ar','44100','-ac','2','-f','f32le','-'],{maxBuffer:24<<20})
  return new Float32Array(b.buffer,b.byteOffset,b.length/4)
 }
 const out=decode(file)
 assert.equal(out.length,2*(samples+2*pad))
 for(let c=0;c<2;c++)assert.ok(Math.abs(out[2*offset+c]-out[2*(offset+samples-1)+c])<.005)
 // Only the production workspace includes the source master.
 if(!fs.existsSync('assets/raw'))return
 const src=decode('assets/raw/lobby-bgm.mp3')
 // Compare every 250 ms block, including both circular handles, to the
 // decoded master. Rebuild the fade using only samples before end.
 for(let i=0;i<out.length/2;i+=rate/4){
  let xx=0,xy=0,yy=0
  for(let j=i;j<Math.min(i+rate/4,out.length/2);j++){
   const n=(j-pad+samples)%samples,a=Math.max(0,n+fade-samples)*Math.PI/(2*(fade-1))
   const x=src[2*(start+n)]*Math.cos(a)+(a?src[2*(start+n-samples)]*Math.sin(a):0)
   const y=out[2*j]
   xx+=x*x;xy+=x*y;yy+=y*y
  }
  assert.ok(xy/Math.sqrt(xx*yy)>.96,'master mismatch at '+i/rate)
 }
})

test('Cindy 与 James · 每拍点头、双拍歪头、肩脊微动、手低位贴膝',async()=>{
 for(const name of ['luna','alto']){
  const m=await avatar(fs.readFileSync('assets/'+name+'.glb').buffer)
  const pos=k=>m.bones[k].getWorldPosition(new Vector3())
  const rotation=k=>new Euler().setFromQuaternion(m.bones[k].getWorldQuaternion(new Quaternion()).multiply(m.bones[k].q.clone().invert()))
  const rows=[]
  for(let j=0;j<=256;j++){
   const seconds=grid.phase+j*60/grid.bpm/32,t=(seconds-grid.phase)*grid.bpm/60
   const track=Math.floor(j/64)%4
   // Hold the breathing phase fixed to measure only the beat-driven motion.
   m.pose({seconds:0,track,skin:0,suit:0,head:1,hands:1},t,{code:''},0,{home:true,motion:lobbyMotion(t,.5,track===3?1:0)})
   m.group.updateMatrixWorld(true)
   const left=pos('LeftShoulder'),right=pos('RightShoulder')
   for(const side of ['Left','Right']){
    const h=pos(side+'Hand')
    assert.ok(Math.abs(h.y-2.492)<.01&&Math.abs(Math.abs(h.x)-.57)<.01&&Math.abs(h.z-.785)<.01,JSON.stringify(h))
    assert.ok(Math.abs(rotation(side+'Foot').x)<.034)
   }
   rows.push({head:rotation('Head'),width:left.distanceTo(right),spine:pos('Spine').y,shoulder:left.y})
  }
  assert.ok(rows.every(v=>Math.abs(v.width-rows[0].width)<.001))
  for(let j=0;j<256;j+=32){
   const a=rows[j],b=rows[j+16],nod=a.head.x-b.head.x
   assert.ok(nod>.035&&nod<.07&&b.spine-a.spine>.014&&b.shoulder-a.shoulder>.015)
   if(j%64===32)assert.ok(Math.abs(a.head.z)>.052&&Math.abs(a.head.z)<.088&&(j===32||a.head.z*rows[j-64].head.z<0))
  }
 }
})

test('双端 · 自动播放与首次解锁、相位连续、静音持久化、切换无叠音及恢复',{timeout:40000},async()=>{
 for(const auto of [false,true]){
  const browser=await chromium.launch({channel:'chrome',args:[auto?'--autoplay-policy=no-user-gesture-required':'--autoplay-policy=document-user-activation-required']})
  try{
   const page=await browser.newPage({offline:true})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
   await page.addInitScript(()=>{
    window.starts=[]
    const proto=AudioBufferSourceNode.prototype,start=proto.start,stop=proto.stop
    proto.start=function(at,offset,...args){
     if(this.buffer?.length===1)return start.call(this)
     const row={loop:this.loop,at,offset,from:this.loopStart,to:this.loopEnd}
     starts.push(row)
     if(this.loop)window.loopSource=this
     this.addEventListener('ended',()=>row.ended=true)
     return start.call(this,at,offset,...args)
    }
    proto.stop=function(end){
     if(this.loop)Object.assign(starts.at(-1),{end,stopAt:this.context.currentTime})
     return stop.call(this,end)
    }
   })
   const ready=()=>page.evaluate(()=>beat.ready),live=()=>page.waitForFunction(()=>beat.sound.lobby.live)
   await page.goto(pathToFileURL(auto?'release/plugin/panel.html':'release/index.html').href);await ready()
   if(!auto){
    assert.equal(await page.getAttribute('#lobby','data-state'),'unlock')
    await page.evaluate(()=>{window.trace=[];requestAnimationFrame(function monitor(ms){trace.push([ms,beat.probe().beat]);if(trace.length<70)requestAnimationFrame(monitor)})})
    await page.click('#config');await live();await page.click('#close')
    const trace=await page.evaluate(()=>trace)
    for(let i=1;i<trace.length;i++)assert.ok(Math.abs((trace[i][1]-trace[i-1][1])*60/grid.bpm-(trace[i][0]-trace[i-1][0])/1000)<.05)
   }
   await live()
   await page.click('[data-k=track][value="2"]')
   await page.waitForTimeout(720)
   const [row,delta]=await page.evaluate(g=>{
    const r=starts[0],t=loopSource.context.currentTime-r.at+r.offset-r.from
    return [r,Math.abs(t-g.phase-beat.probe().beat*60/g.bpm)]
   },grid)
   assert.ok(delta<.05&&row.loop&&Math.abs(row.to-row.from-grid.samples/grid.rate)<1e-6)
   await page.click('#start');await page.waitForFunction(()=>beat.sound.live)
   const events=await page.evaluate(()=>starts)
   const [l,s]=events
   assert.ok(events.length===2&&l.ended&&!s.loop&&s.at>=l.end&&l.end-l.stopAt<=.25&&l.end-l.stopAt>.18,JSON.stringify(events))
   await page.click('#pause');await page.click('#home');await live()
   await page.click('#mix');await page.click('#lobby');await page.reload();await ready()
   assert.equal(await page.getAttribute('#lobby','data-state'),'off')
   await page.click('#dress');await page.click('#close')
   assert.equal(await page.evaluate(()=>starts.length),0)
   await page.click('#mix');await page.click('#lobby');await live()
   await page.click('#config');await page.locator('[data-range=volume]').press('Home')
   assert.equal(await page.getAttribute('#lobby','data-state'),'mute')
   await page.locator('[data-range=volume]').press('End');await live()
   await page.click('#close');await page.click('#start');await page.waitForFunction(()=>beat.sound.live)
   await page.evaluate(()=>beat.sound.displayTime=()=>beat.state.c.stop)
   await page.waitForSelector('#poster');await live()
   assert.deepEqual(errors,[])
  }finally{await browser.close()}
 }
})

test('Short groove · 8 gapless passes through real Web Audio without beat drift',async t=>{
 const engine=process.env.WEBKIT_AUDIO?(await import('playwright')).webkit:chromium
 const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{})
 t.after(()=>browser.close())
 const page=await browser.newPage()
 const result=await page.evaluate(async({mp3,g})=>{
  const ctx=new OfflineAudioContext(2,g.samples*8,g.rate)
  const data=await ctx.decodeAudioData(Uint8Array.from(atob(mp3),c=>c.charCodeAt(0)).buffer)
  const src=ctx.createBufferSource()
  src.buffer=data;src.loop=true
  src.loopStart=g.offset/g.rate;src.loopEnd=(g.offset+g.samples)/g.rate
  src.connect(ctx.destination);src.start(0,src.loopStart)
  const audio=await ctx.startRendering()
  let seam=0,error=0,peak=0
  for(let c=0;c<2;c++){
   const channel=audio.getChannelData(c)
   for(let i=g.samples;i<channel.length;i++){
    if(i%g.samples===0)seam=Math.max(seam,Math.abs(channel[i]-channel[i-1]))
    error=Math.max(error,Math.abs(channel[i]-channel[i%g.samples]))
    peak=Math.max(peak,Math.abs(channel[i]))
   }
  }
  return {rate:data.sampleRate,length:data.length,rendered:audio.length,peak,seam,error}
 },{mp3:fs.readFileSync('assets/lobby-bgm.mp3','base64'),g:grid})
 t.diagnostic(JSON.stringify(result))
 assert.equal(result.rate,grid.rate)
 assert.equal(result.length,grid.samples+2*grid.pad)
 assert.equal(result.rendered,grid.samples*8)
 assert.ok(result.seam<.005&&result.error<.0001&&result.peak>.1&&result.peak<1)
})
