import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {motion} from '../src/motion.js'
import {chart,Round,hitWindow} from '../src/engine.js'
import {rail} from '../src/rhythm.js'
import {TRACKS} from '../src/catalog.js'

const {routines}=JSON.parse(fs.readFileSync('docs/choreo-blueprint.json'))
const music=JSON.parse(fs.readFileSync('charts/beats.json'))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)
// Identify the actual working joint, independently of the card/score flags.
function engaged(k,m){
 const side=/R$|_R/.test(k)?1:0,a=m.arms[side],l=m.legs[side]
 if(k.startsWith('circle'))return l.orbit
 if(k.startsWith('knee'))return l.knee
 if(k.startsWith('march'))return l.march
 if(k.startsWith('pedal'))return -l.pitch
 if(k.startsWith('punch'))return a.punch
 if(k.startsWith('altHand'))return a.show*m.spread
 const values={
  shrug_up:m.shrug,shrugL:m.solo[0],shrugR:m.solo[1],tilt_L:m.tilt,tilt_R:-m.tilt,
  lookL:-m.yaw,lookR:m.yaw,tuck:m.tuck,chestOpen:m.scap,k_hold:m.core,q_squeeze:m.core,
  armsUp:a.up,armUpL:a.up,armUpR:a.up,armsWideW:a.w,armsWide:a.wide,armsForward:a.push,prayerPress:a.press,
  wristUp:-m.flip,wristDown:m.flip,wristRoll:a.show,wristReverse:a.show,turnHand:m.turn,
  openHand:m.spread,fullFist:m.curls[0][2],hookFist:m.curls[0][1],flatFist:m.curls[0][0],tableHand:m.curls[0][0],
  dorsi:-l.pitch,plantar:l.pitch,raise:l.pitch
 }
 if(k in values)return values[k]
 assert.match(k,/^(sit|roll_back|center|shrug_drop|close|inhale|exhale|k_relax|release|armsRest|elbowsIn|lower|plantFeet)$/)
 return 0
}

// Observe actual canvas commands, including the time-to-pixel conversion.
function draw(round,t,width){
 const boxes=[],labels=[],noop=()=>{},height=150
 const ctx={setTransform:noop,clearRect:noop,beginPath:noop,fill:noop,stroke:noop,fillRect:noop,
  roundRect:(...args)=>boxes.push(args),fillText:(...args)=>labels.push(args),createLinearGradient:()=>({addColorStop:noop})}
 const canvas={clientWidth:width,clientHeight:height,getContext:()=>ctx}
 rail(canvas,round,t,new Uint8Array(128),round.c.start,null,-1)
 const small=width<=760,x=width*(small?.185:.22),step=Math.min(178,width/(small?4.65:8.1))
 const th=height*.328
 return {x,step,labels,heads:boxes.filter(b=>b[3]===th&&b[4]===11),
  bars:boxes.filter(b=>b[3]===th*.64),fills:boxes.filter(b=>b[3]===3&&b[1]===height*.96)}
}
test('All 24 tracks · working poses, canvas spans, release markers, early releases and perfect play',()=>{
 globalThis.devicePixelRatio=1
 const report=[]
 for(const {id,slot} of TRACKS){
  const r=routines[slot],c=chart(r,music[id],true),w=chart(r,music[id],false)
  const game=new Round(c),workout=new Round(w)
  let holds=0,short=0,rest=0
  for(const s of c.segments){
   const key=id+' @ '+s.startBeat+' '+s.code
   const pose=age=>motion(r,s.startBeat+age)
   // Every beat must actually exhibit the target, including the final beat.
   // The fraction before the next downbeat is the existing easing transition.
   const beats=Array.from({length:s.beats},(_,j)=>engaged(s.code,pose(j)))
   const held=beats.filter(x=>x>.3).length>=2
   assert.equal(s.kind==='hold',held,key)
   if(held){
    holds++
    assert.ok(beats.every(x=>x>.3),key)
    for(let j=0;j<=16*(s.beats-1);j++)assert.ok(engaged(s.code,pose(j/16))>.3,key)
   }else if(s.code==='sit')rest++
   else short+=s.cycle?s.beats/s.cycle:1
   if(s.code.startsWith('punch'))assert.ok(beats[0]===1&&engaged(s.code,pose(.69))===0,key)
   const notes=c.notes.filter(n=>n.s===s)
   const count=s.cycle?s.beats/s.cycle:1
   assert.deepEqual(notes.map(n=>n.type),held?['hold','end']:s.code==='sit'?[]:Array(count).fill('tap'),key)
   if(held){
    const [head,end]=notes
    near(head.tail,s.end);near(end.t,s.end);near(end.t-head.t,s.beats*c.step)
    assert.equal(end.beat,s.startBeat+s.beats)
    const early=new Round({...c,notes})
    early.input(head.t,true,head.key);early.input(end.t-hitWindow-.001,false,head.key)
    assert.ok(!early.held&&early.combo===0&&early.breaks===1&&early.counts.EARLY===1,key)
   }
   for(let j=0;j<count;j++){
    const t=c.when(s.startBeat+j*(s.cycle||0))
    if(notes.length){const n=notes[j];near(n.t,t);game.input(t,true,n.key)}
    for(const round of [game,workout])for(const width of [390,1280]){
     const {x,step,heads,bars}=draw(round,t,width)
     const onLine=heads.filter(([u,,w])=>Math.abs(u+w/2-x)<.001)
     assert.equal(onLine.length,Number(round!==game||notes.length>0),key)
     const spans=bars.filter(([u,,w])=>Math.abs(u-x)<.001&&w>.001)
     assert.equal(spans.length,Number(held),key)
     if(held){
      near(spans[0][2],step*s.beats)
      const mid=draw(round,t+s.duration*.5,width)
      near(mid.fills[1][2],mid.fills[0][2]/2)
      const tail=draw(round,s.end-.25*c.step,width)
      const marker=tail.labels.find(([label,u])=>String(label).endsWith(round===game?'松开':'结束')&&Math.abs(u-x-step*.25)<.001)
      assert.ok(marker,key)
     }
    }
    if(held)game.input(s.end,false,notes[1].key)
   }
  }
  game.tick(c.stop)
  assert.equal(game.held,null)
  assert.equal(game.index,c.notes.length)
  assert.equal(game.counts.PERFECT,c.notes.length)
  assert.equal(game.score,c.notes.length*1000)
  assert.equal(game.breaks,0)
  report.push({id,slot,cards:c.segments.length,holds,short,rest,judgments:game.index,accuracy:game.accuracy,breaks:game.breaks})
 }
 fs.mkdirSync('proof/v1.1.1',{recursive:true})
 fs.writeFileSync('proof/v1.1.1/hold-audit.json',JSON.stringify(report,null,2)+'\n')
})
test('Shared beat · new key before old release, same-key lift and re-press, no phantom tail',()=>{
 for(const {slot,id} of TRACKS){
  const c=chart(routines[slot],music[id],true)
  for(const [i,n] of c.notes.entries()){
   if(n.type!=='end'||c.notes[i+1]?.t!==n.t)continue
   const [first,end,next,last]=c.notes.slice(i-1,i+3)
   const round=new Round({...c,notes:c.notes.slice(i-1,i+(next.type==='hold'?3:2))})
   round.input(first.t,true,first.key)
   if(next.key!==end.key)round.input(next.t-.02,true,next.key)
   round.input(end.t,false,end.key)
   if(next.key===end.key)round.input(next.t+.02,true,next.key)
   if(next.type==='hold')round.input(last.t,false,next.key)
   assert.equal(round.counts.PERFECT,round.c.notes.length)
   assert.ok(!round.held&&!round.queued&&!round.breaks)
  }
 }
})
