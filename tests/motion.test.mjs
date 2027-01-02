import {chromium} from 'playwright'
import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import {Quaternion,Vector3} from 'three'
import {avatar} from '../src/avatar.js'
import {motion,lead} from '../src/motion.js'
const json=p=>JSON.parse(fs.readFileSync(p))
const {routines}=json('docs/choreo-blueprint.json'),data=json('charts/beats.json')
const results={rig:[],clocks:[],errors:[]}
test('双 GLB · 正拍 ±35 ms、单侧分离、连续保持与静坐',async()=>{
 for(const name of ['luna','alto']){
  const model=await avatar(fs.readFileSync('assets/'+name+'.glb').buffer)
  function sample(id,t,home=false){
   const r=routines[id],s=r.segments.find(s=>s.startBeat+s.beats>t)
   const track=Math.floor(id/3)
   model.pose({track,skin:0,suit:0,head:1,hands:1},t,s,t-s.startBeat,{motion:motion(r,t,home),home})
   model.group.updateMatrixWorld(true)
   const pos=k=>model.bones[k].getWorldPosition(new Vector3())
   const angle=k=>model.bones[k].getWorldQuaternion(new Quaternion()).multiply(model.bones[k].q.clone().invert())
   return {pos,angle}
  }
  const height=v=>v.pos('RightUpperArm').y-v.pos('Spine').y
  const span=v=>v.pos('LeftUpperArm').x-v.pos('RightUpperArm').x
  const v=sample(0,0,true),hand=v.pos('RightHand'),head=v.angle('Head')
  for(let t=0;t<8;t+=.2){
   const idle=sample(0,t,true)
   assert.ok(idle.pos('RightHand').distanceTo(hand)<.015&&hand.y<2.5&&idle.angle('Head').angleTo(head)<.04)
  }
  const shrug=sample(2,0),up=height(shrug),wide=span(shrug)
  const drop=sample(2,2),shrugRise=up-height(drop),spanChange=wide-span(drop)
  assert.ok(shrugRise>.18&&Math.abs(spanChange)<.05,JSON.stringify({shrugRise,spanChange}))
  const tilt=sample(0,4),tiltHead=tilt.angle('Head')
  assert.ok(tiltHead.angleTo(head)>.38&&tilt.angle('Neck').angleTo(new Quaternion())>.13)
  assert.ok(tiltHead.angleTo(sample(0,9).angle('Head'))<.014)
  const foot=sample(9,4).angle('RightFoot')
  assert.ok(foot.angleTo(sample(9,7).angle('RightFoot'))<.001)
  const measures=[]
  const axes={armsUp:v=>v.pos('LeftHand').y-v.pos('Spine').y,armsForward:v=>v.pos('RightHand').z,
   armsWideW:v=>v.pos('LeftHand').x-v.pos('RightHand').x,prayerPress:v=>v.pos('LeftHand').x-v.pos('RightHand').x,
   shrug_up:height,shrug_drop:height,tuck:v=>v.angle('Neck').x,chestOpen:v=>v.pos('RightHand').z,q_squeeze:v=>v.pos('Spine').y,
   dorsi:v=>v.angle('RightFoot').x,plantar:v=>v.angle('RightFoot').x,wristUp:v=>v.angle('RightHand').x,wristDown:v=>v.angle('RightHand').x}
  for(const [d,side] of [['L','Right'],['R','Left']]){
   axes['shrug'+d]=v=>v.pos(side+'UpperArm').y-v.pos('Spine').y
   axes['look'+d]=v=>v.angle('Head').y
   axes['punch'+d]=v=>v.pos(side+'Hand').z
   axes['armUp'+d]=v=>v.pos(side+'Hand').y-v.pos('Spine').y
   axes['pedal'+d]=v=>v.angle(side+'Foot').x
   axes['march'+d]=v=>v.pos(side+'Foot').y
   axes['altHand'+d]=v=>v.angle('RightIndexIntermediate').x
  }
  for(const [code,read] of Object.entries(axes)){
   const id=[2,5,8,11,7,6].find(i=>routines[i].segments.some(s=>s.code===code))
   const {startBeat:beat}=routines[id].segments.find(s=>s.code===code)
   const vals=Array.from({length:141},(_,i)=>read(sample(id,beat+(i-100)/200)))
   const range=Math.abs(vals[100]-vals[0])
   const arrival=vals.findIndex(v=>Math.abs(v-vals[100])<range*.001)
   const maxMs=Math.abs(arrival-100)/200*60000/data[id].bpm
   measures.push({id,code,beat,maxMs,range})
   assert.ok(maxMs<=35&&range>.025,JSON.stringify(measures.at(-1)))
   assert.ok(Math.abs(vals[100-Math.round(lead*100)]-vals[0])>range*.08,code)
   assert.ok(vals.slice(100).every(v=>Math.abs(v-vals[100])<.006),code)
   const f=sample(id,beat)
   if(code.startsWith('look'))assert.ok(Math.abs(f.angle('Neck').y/f.angle('Head').y-.35)<.01)
   if(code.startsWith('march'))assert.ok(read(f)>.81&&f.pos('Hips').y<2)
   if(code.startsWith('pedal'))assert.ok(f.angle('RightFoot').x*f.angle('LeftFoot').x<-.04)
  }
  results.rig.push({name,shrugRise,spanChange,measures})
 }
})
test('file:// · 正常时钟推进，拒绝授权或停钟必须阻止开局', {timeout:30000},async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  for(const fault of ['normal','clock','denied']){
   const page=await b.newPage({offline:true})
   page.on('pageerror',e=>results.errors.push(e.message))
   await page.addInitScript(f=>{
    if(f==='clock')Object.defineProperty(AudioContext.prototype,'currentTime',{get:()=>0})
    if(f==='denied'){
     AudioContext.prototype.resume=()=>Promise.reject(Error('denied'))
     Object.defineProperty(AudioContext.prototype,'state',{get:()=> 'suspended'})
    }
   },fault)
   await page.goto(pathToFileURL('release/index.html').href);await page.evaluate(()=>beat.ready)
   await page.click('#start')
   if(fault!=='normal'){
    await page.waitForSelector('#audioRetry',{timeout:4000})
    assert.deepEqual(await page.evaluate(()=>[beat.state.view,beat.sound.mode]),['home','idle'])
    await page.click('#audioCancel')
    assert.ok(await page.isHidden('#loading'))
    await page.close()
    continue
   }
   await page.waitForFunction(()=>beat.state.view==='play')
   const stats=await page.evaluate(async()=>{
    const a=[],numbers=[]
    for(let j=0;j<95;j++){
     const ms=await new Promise(requestAnimationFrame)
     const t=beat.probe().beat
     a.push({t,ms})
     if(j&&Math.floor(t)>Math.floor(a[j-1].t))numbers.push({b:Math.floor(t),n:+document.querySelector('#number').textContent,ms:(t-Math.floor(t))*beat.state.c.step*1000})
    }
    return {mode:beat.sound.mode,progress:(a.at(-1).t-a[0].t)*beat.state.c.step,numbers,backward:a.some((v,i)=>i&&v.t<a[i-1].t-.00001)}
   })
   results.clocks.push({fault,...stats})
   assert.equal(stats.mode,'audio')
   assert.ok(stats.progress>1&&!stats.backward,JSON.stringify(stats))
   if(fault==='normal')assert.ok(stats.numbers.length>=2&&stats.numbers.every(v=>v.ms<35&&v.n===(v.b+8)%4+1))
   await page.close()
  }
  assert.deepEqual(results.errors,[])
 }finally{await b.close();fs.writeFileSync('proof/motion.json',JSON.stringify(results,null,2))}
})

test('双角色 · 实际蒙皮顶点检查抬臂净空、合掌间距及椅面边界',async()=>{
 const audit=[]
 for(const name of ['luna','alto']){
  const model=await avatar(fs.readFileSync('assets/'+name+'.glb').buffer)
  const {mesh,bones}=model,attr=mesh.geometry.attributes
  const arms=[],hands=[],feet=[]
  for(let i=0;i<attr.position.count;i++){
   const key=mesh.skeleton.bones[attr.skinIndex.getX(i)].name
   if(/Hand|Index|Middle|Ring|Little|Thumb/.test(key))hands.push([i,key.startsWith('Right')?-1:1])
   if(/UpperArm|LowerArm|Hand|Index|Middle|Ring|Little|Thumb/.test(key))arms.push(i)
   if(/Foot|Toe/.test(key))feet.push(i)
  }
  assert.ok(arms.length>6000&&hands.length>3000&&feet.length>100)
  const pt=new Vector3(),head=new Vector3()
  let ear=Infinity,skull=Infinity,palms=Infinity,seat=Infinity,chair=Infinity
  const seen=new Set()
  for(const id of [6,7,8,9,10,11]){
   const r=routines[id]
   for(const [i,s] of r.segments.entries()){
    const pair=(r.segments[i-1]?.code||'')+'-'+s.code
    if(seen.has(pair))continue
    seen.add(pair)
    const window=s.beats<=2||r.segments[i-1]?.beats<=2?lead:id%3===0?.78:.46
    // Include the whole return and approach arcs as well as the lead window.
    const times=new Set(Array.from({length:11},(_,j)=>s.startBeat-(1-j/10)*window))
    for(let j=-10;j<=10;j++)times.add(s.startBeat+j/10)
    for(const t of times){
     const peak=t===s.startBeat
     const m=motion(r,t)
     model.pose({track:Math.floor(id/3),skin:0,suit:0,head:1,hands:1},t,s,0,{motion:m})
     model.group.updateMatrixWorld(true)
     if(id<9){
      bones.Head.getWorldPosition(head)
      for(const index of arms){
       mesh.getVertexPosition(index,pt)
       const x=Math.abs(pt.x-head.x),y=pt.y-head.y-.43,z=pt.z-head.z
       ear=Math.min(ear,Math.max(x-.94,Math.hypot(y,z-.03)-.27))
       skull=Math.min(skull,Math.hypot(x,y,z)-.74)
      }
      for(const [index,d] of hands){
       mesh.getVertexPosition(index,pt)
       chair=Math.min(chair,pt.y-1.605)
       if(s.code==='prayerPress'&&peak)palms=Math.min(palms,(pt.x-.012*Math.sin(t*.64))*d)
      }
      if(peak)for(const [side,arm] of [['Right',m.arms[0]],['Left',m.arms[1]]]){
       const hand=bones[side+'Hand'].getWorldPosition(new Vector3())
       const elbow=bones[side+'LowerArm'].getWorldPosition(new Vector3())
       const upper=bones[side+'UpperArm'].getWorldPosition(new Vector3())
       if(s.code==='armsUp'||s.code===(side==='Right'?'armUpL':'armUpR'))
        assert.ok(arm.up===1&&hand.y>5.3&&Math.abs(hand.x)>1.35)
       if(s.code==='armsWideW')assert.ok(arm.w===1&&Math.abs(upper.y-elbow.y)<.26&&hand.y-elbow.y>.8)
       if(arm.punch||arm.push)assert.ok(hand.z>1.55)
      }
     }else for(const index of feet){
      mesh.getVertexPosition(index,pt)
      seat=Math.min(seat,pt.z-.615)
     }
    }
   }
  }
  const row={name,ear,skull,palms,chair,seat,pairs:seen.size}
  audit.push(row)
  assert.ok(ear>0&&skull>0&&palms>0&&palms<.04&&chair>0&&seat>0,JSON.stringify(row))
 }
 fs.writeFileSync('proof/arm-clearance.json',JSON.stringify(audit,null,2))
})
