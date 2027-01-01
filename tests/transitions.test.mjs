import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {motion,lead} from '../src/motion.js'
import {shortName} from '../src/cues.js'
const {routines}=JSON.parse(fs.readFileSync('docs/choreo-blueprint.json'))
const songs=JSON.parse(fs.readFileSync('charts/beats.json'))
const stiff=/双耸|双肩上提|弹耸弹沉|脆沉|双举|双臂举|左举|右举|[左右]侧?屈|提踵|弹踵|单肩连顶|肩顶|弹沉|落踵|顶拍|踝泵|桌掌|前合收肘/
const head=/^(tilt|turn|chin)/,lift=/^lift/,large=/^(wide|overhead)$/
test('十二套相邻动作 · 跨区回位至少两拍且不少于一秒，检查中文主标题和短名',()=>{
 const audit=[]
 assert.equal(lead,.30)
 assert.equal(routines.length,12)
 for(const [id,r] of routines.entries()){
  const list=r.segments,step=60/songs[id].bpm
  const row={id,part:r.id,tier:r.tier,boundaries:list.length-1,recoveries:[]}
  assert.doesNotMatch(JSON.stringify([r.style,r.tags]),stiff)
  for(const [j,s] of list.entries()){
   const prev=list[j-1],next=list[j+1],at=id+' / '+s.startBeat+' '+s.code
   assert.ok(s.zone,at)
   assert.doesNotMatch([s.name,shortName(s),s.cue].join(' '),stiff,at)
   const buffer=(card,allowed)=>{
    assert.ok(card&&allowed.includes(card.code)&&card.beats>=2&&card.beats*step>=1,at)
    if(!row.recoveries.some(v=>v.at===card.startBeat))
     row.recoveries.push({at:card.startBeat,name:card.name,beats:card.beats,seconds:+(card.beats*step).toFixed(4)})
   }
   if(r.id==='core')assert.equal(s.zone,'seated')
   if(r.id==='neck'){
    if(head.test(s.zone)){
     buffer(next,['center'])
     if(prev)buffer(prev,['center','shrug_drop','sit','roll_back','close','chestOpen'])
    }
    if(s.zone==='shoulder'&&head.test(next?.zone))assert.fail(at)
   }
   if(r.id==='arms'&&large.test(s.zone)){
    assert.ok(s.beats>=2,at)
    if(prev)buffer(prev,['armsRest','elbowsIn','sit'])
    buffer(next,['armsRest','elbowsIn'])
   }
   if(r.id==='ankle'&&lift.test(s.zone)){
    assert.ok(s.beats>=2&&s.beats*step>=1,at)
    assert.equal(s.zone,/_L|L$/.test(s.code)?'liftL':'liftR',at)
    for(const n of [prev,next])if(n?.zone!==s.zone||s.code.startsWith('march')||n.code.startsWith('march'))buffer(n,['plantFeet'])
   }
   // Sample the settled midpoint, including the arm/leg return trajectory.
   if(['plantFeet','armsRest','center','elbowsIn'].includes(s.code)){
    const m=motion(r,s.startBeat+s.beats/2)
    if(s.code==='center')assert.equal(Math.abs(m.tilt)+Math.abs(m.yaw)+Math.abs(m.tuck),0,at)
    if(s.code==='plantFeet')assert.ok(m.legs.every(l=>!l.pitch&&!l.knee&&!l.march&&!l.orbit),at)
    if(r.id==='arms')assert.ok(m.arms.every(a=>!a.up&&!a.w&&!a.wide&&!a.punch&&a.guard===Number(s.code==='elbowsIn')),at)
   }
  }
  if(r.id!=='core')assert.ok(row.recoveries.length>0)
  audit.push(row)
 }
 for(const file of ['scripts/choreo.mjs','src/cues.js','src/app.js','src/rhythm.js'])assert.doesNotMatch(fs.readFileSync(file,'utf8'),stiff)
 fs.writeFileSync('proof/transitions.json',JSON.stringify(audit,null,2))
})
