import {brand} from '../src/brand.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {chart,Round,display,checkin} from '../src/engine.js'
import {motion} from '../src/motion.js'
const bp=JSON.parse(fs.readFileSync('docs/choreo-blueprint.json')),data=JSON.parse(fs.readFileSync('charts/beats.json'))
import {TRACKS} from '../src/catalog.js'
const entries=data.map((d,i)=>chart(bp.routines[TRACKS[i].slot],d,true))
const run=(name,fn)=>test(name,()=>{for(const c of entries)fn(c,c.segments,c.r.id)})
run('二十四首 · 整数拍连续，四拍倒数与两拍尾声，实际音频容量、相位和响度',(c,a)=>{
 assert.equal(entries.length,24)
 const {id,bpm,phase,duration,tp,lufs,mae,p95}=c.info
 assert.equal(c.r.id,bp.tracks[TRACKS[id].slot].routine);assert.equal(c.r.tier,bp.tracks[TRACKS[id].slot].tier)
 assert.ok(Math.abs(bpm-bp.tracks[TRACKS[id].slot].bpm)<=.5&&tp<=-1&&Math.abs(lufs+14)<1&&mae<=15&&p95<=25)
 assert.ok(Math.abs(c.when(-4)-phase)<1e-6&&Math.abs(c.end+2*c.step-duration)<.005)
 let end=0
 for(const s of a){
  assert.ok(Number.isInteger(s.beats)&&s.beats>0&&s.startBeat===end)
  assert.ok(Math.abs(+display(s.duration)-60*s.beats/bpm)<=.050001)
  end+=s.beats
 }
 assert.equal(end,c.r.chartBeats)
 assert.ok(c.notes.every((n,i)=>Number.isInteger(n.beat)&&(!i||n.beat>c.notes[i-1].beat||n.beat===c.notes[i-1].beat&&c.notes[i-1].type==='end'&&n.type!=='end')))
})
run('无拆卡 · 邻段不能同动作或同姿态，保持只占一张完整卡',(c,a)=>{
 const base=k=>k.replace(/_(in|hold|enter|start)$/,'')
 for(const [i,s] of a.entries()){
  if(s.kind==='hold')assert.ok(s.beats>=2)
  if(s.code!=='k_hold')assert.doesNotMatch(s.name,/保持|静力/)
  if(!i)continue
  const prev=a[i-1],msg=c.info.id+' '+s.startBeat+' '+prev.code+' '+s.code
  assert.notEqual(base(prev.code),base(s.code),msg)
  if(![prev,s].some(v=>v.kind==='pulse')){
   const pose=v=>motion(c.r,v.startBeat+.15)
   assert.notDeepEqual(pose(prev),pose(s),msg)
  }
 }
})
test('四部位 · 三档动作集差异至少 20%，每分钟切换严格递增，快档以一至两拍为主',()=>{
 for(let j=0;j<12;j+=3){
  const group=entries.slice(j,j+3)
  const density=group.map(c=>(c.segments.length-1)*c.info.bpm/c.r.chartBeats)
  assert.ok(density[0]<density[1]&&density[1]<density[2])
  assert.equal(new Set(group.map(c=>c.r.style)).size,3)
  const ranges=[[12,18],[26,36],j===3?[36,52]:[52,72]]
  density.forEach((v,i)=>assert.ok(v>=ranges[i][0]&&v<=ranges[i][1]))
  assert.ok(group[1].segments.every(s=>s.beats>=2))
  let burst=0
  for(const s of group[2].segments){
   burst=s.beats===1?burst+1:0
   assert.ok(burst<=8)
  }
  if(j===3){
   for(const {segments} of group){
    for(const [i,s] of segments.entries()){
     assert.match(s.code,/^(k_hold|k_relax|q_squeeze|release|inhale|exhale)$/)
     if(s.code==='k_hold'){
      assert.equal(s.kind,'hold')
      assert.equal(segments[i+1].code,'k_relax')
      assert.equal(segments[i+1].beats,s.beats)
     }
     if(s.code==='q_squeeze'){
      assert.equal(segments[i+1].code,'release')
      assert.equal(segments[i+1].beats,2)
     }
    }
   }
   const durations=(id,k)=>[...new Set(group[id].segments.filter(s=>s.code===k).map(s=>s.beats))].sort()
   assert.deepEqual(durations(0,'k_hold'),[6,8])
   assert.deepEqual(durations(1,'k_hold'),[4,6])
   assert.deepEqual(durations(2,'k_hold'),[4,6])
   assert.deepEqual(durations(0,'q_squeeze'),[])
   assert.deepEqual(durations(1,'q_squeeze'),[2])
   assert.deepEqual(durations(2,'q_squeeze'),[1,2])
   continue
  }
  const sets=group.map(c=>new Set(c.segments.map(s=>s.code)))
  for(const [a,b] of [[0,1],[1,2],[0,2]]){
   const union=new Set([...sets[a],...sets[b]])
   assert.ok([...union].filter(k=>sets[a].has(k)!==sets[b].has(k)).length/union.size>=.20)
  }
  const fast=group[2]
  assert.ok(fast.segments.reduce((n,s)=>n+(s.beats<=2?s.beats:0),0)/fast.r.chartBeats>=.85)
  assert.ok(fast.notes.length>group[1].notes.length)
  const last=fast.segments.slice(-8).map(s=>s.code)
  assert.deepEqual(last,Array(2).fill(last.slice(0,4)).flat())
 }
})
run('安全动作边界与核心呼吸提示',(c,a,id)=>{
 for(const s of a){
  assert.doesNotMatch(s.code+s.name+s.cue,/neck_roll|head_roll|extend_neck|后仰|绕头/)
  if(['k_hold','q_squeeze'].includes(s.code))assert.match(s.cue,/不憋气/)
 }
 if(id==='arms')assert.equal(c.r.chartBeats,120)
})
run('锻炼模式全程无评分',(c)=>{
 const r=new Round(chart(c.r,c.info,false));assert.equal(r.c.notes.length,0)
 for(let t=0;t<c.stop;t+=.033){r.tick(t);r.input(t,true)}
 assert.ok(!r.last&&!r.index&&!r.combo&&!r.score&&!('score' in r.result()))
})
run('所有音游谱面支持全连',(c)=>{
 const game=new Round(c)
 for(const n of c.notes)game.input(n.t,n.type!=='end',n.key)
 assert.equal(game.index,c.notes.length);assert.equal(game.result().rank,'S')
})
test('跨年打卡',()=>{
 const h={};checkin(h,new Date(2026,11,31));checkin(h,new Date(2027,0,1))
 assert.deepEqual(checkin(h,new Date(2027,0,1)),{key:'2027-1-1',count:2,streak:2})
})
test('双端无调速代码或界面 · 首页、设置、HUD、暂停与两种实绘海报',async()=>{
 const banned=/0\.75×|0\.85×|1\.15×|1\.0×|不变调倍速|\bWSOLA\b|preservesPitch|playbackRate|data-k="rate"/i
 const b=await chromium.launch({channel:'chrome'})
 try{
  for(const file of ['release/index.html','release/plugin/panel.html']){
   const html=fs.readFileSync(file,'utf8')
   assert.equal(banned.test(html),false)
   assert.equal(/new Worker|postMessage|stretch/.test(fs.readFileSync('src/audio.js','utf8')),false)
   const p=await b.newPage({locale:'zh-CN',offline:true,viewport:{width:360,height:760}}),errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.addInitScript(key=>{
    localStorage.setItem(key,JSON.stringify({rate:.75}))
    window.printed=[];window.workers=0
    const draw=CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText=function(s,...a){
     if(this.canvas.id==='poster')printed.push(String(s))
     return draw.call(this,s,...a)
    }
    window.Worker=class{constructor(){workers++;throw Error('unexpected worker')}}
   },brand.pluginId+'.preferences')
   await p.goto(pathToFileURL(file).href);await p.evaluate(()=>beat.ready)
   const clean=async()=>{
    assert.doesNotMatch(await p.locator('body').innerHTML(),banned)
    assert.deepEqual(await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,'rate' in beat.p,workers]),[0,false,0])
   }
   const styles=new Set()
   for(let j=0;j<3;j++){
    await p.click('[data-k=tier][value="'+j+'"]');await clean()
    styles.add(await p.locator('.preview').innerText())
    assert.equal(await p.locator('.tags span').count(),3)
   }
   assert.equal(styles.size,3)
   await p.click('#config');await clean();await p.click('#close')
   for(const game of [false,true]){
    if(game)await p.click('#mode')
    await p.click('#start');await p.waitForFunction(()=>beat.state.view==='play')
    await clean();await p.click('#pause');await clean();await p.click('#resume')
    await p.waitForFunction(()=>beat.state.view==='play')
    // Drive only the UI finish branch. Full-length runs are recorded by npm run proof.
    await p.evaluate(()=>{printed.length=0;window.original=beat.sound.displayTime;beat.sound.displayTime=()=>beat.state.c.stop})
    await p.waitForSelector('#poster');await clean()
    const poster=await p.evaluate(()=>{beat.sound.displayTime=original;return printed.join(' ')})
    assert.match(poster,game?/节拍挑战/:/跟练打卡/);assert.doesNotMatch(poster,banned)
    await p.click('#home')
   }
   assert.equal(await p.evaluate(key=>'rate' in JSON.parse(localStorage.getItem(key)),brand.pluginId+'.preferences'),false)
   assert.deepEqual(errors,[]);await p.close()
  }
 }finally{await b.close()}
})
test('各曲主段 · 长保持合卡、快切组数、末段顺序',()=>{
 const phrase=(id,beat,pattern,repeat=1)=>{
  const a=entries[id].segments.filter(s=>s.startBeat>=beat)
  assert.equal(a[0].startBeat,beat)
  const expected=Array(repeat).fill(pattern).join(' ').split(' ')
  assert.deepEqual(a.slice(0,expected.length).map(s=>s.code+s.beats+(s.kind==='hold'?'!':'')),expected)
 }
 phrase(0,4,'tilt_L6! center2 tilt_R6! center2 tuck4! center2 shrug_up4! shrug_drop4 chestOpen4! roll_back8')
 phrase(1,0,'shrug_up2! shrug_drop2',4)
 phrase(1,16,'tilt_L4! center2 tilt_R4! center2')
 phrase(2,16,'shrugL1 shrugR1',3)
 phrase(3,8,'k_hold8! k_relax8')
 phrase(4,20,'q_squeeze2! release2',4)
 phrase(5,8,'q_squeeze1 release2',4)
 phrase(6,4,'armsUp6! armsRest2 armsForward6! prayerPress6! openHand4! hookFist4! fullFist4! tableHand4! flatFist4! wristRoll4! wristReverse4! elbowsIn2 armsWide6!')
 phrase(7,0,'armsUp2! armsRest2',4)
 phrase(7,24,'armsWideW2! elbowsIn2',4)
 phrase(7,48,'openHand2! hookFist2! fullFist2! turnHand2!',2)
 phrase(8,0,'punchL2 punchR2',4)
 phrase(8,16,'elbowsIn2 armUpL2! elbowsIn2 armUpR2!',2)
 phrase(8,40,'altHandL1 altHandR1',4)
 phrase(8,112,'punchL1 punchR1 openHand1 fullFist1',2)
 phrase(9,46,'plantFeet2 knee_L6! circle_L_cw4! circle_L_ccw4!')
 phrase(10,24,'pedalL2! pedalR2!',4)
 phrase(11,24,'pedalL1 pedalR1',4)
 phrase(11,104,'marchL2! plantFeet2 marchR2! plantFeet2')
})
