// A pose is sampled directly from the song clock, including on seek or resume.
import {clamp,direction} from './engine.js'
export const ease=x=>clamp(x)**2*(3-2*clamp(x))
export const lead=.30
const tau=2*Math.PI
const open=[0,0,0],forms={hookFist:[0,1.22,.92],fullFist:[1.12,1.19,.77],tableHand:[1.36,0,0],flatFist:[1.24,1.17,0]}
function rest(){
 return {tuck:0,tilt:0,shrug:0,solo:[0,0],scap:0,roll:0,core:0,inhale:0,yaw:0,
  arms:[0,1].map(()=>({up:0,punch:0,guard:0,show:0,wide:0,w:0,press:0,push:0})),
  wrist:0,flip:0,spread:0,turn:0,curls:[[.04,.06,.04],[.04,.06,.04]],ready:0,
  settle:0,legs:[0,1].map(()=>({pitch:0,knee:0,march:0,orbit:0,turn:0}))}
}
function pose(r,s,t){
 const m=rest()
 if(!s)return m
 const k=s.code,n=s.beats,x=clamp((t-s.startBeat)/n)*n,d=direction(k)
 // L/R are the player's directions, mirrored by the coach.
 switch(k){
  case 'tilt_L':case 'tilt_R':m.tilt=-d;break
  case 'lookL':case 'lookR':m.yaw=d;break
  case 'tuck':m.tuck=1;break
  case 'shrug_up':m.shrug=1;break
  case 'shrug_drop':m.shrug=-.13;break
  case 'shrugL':case 'shrugR':m.solo[d<0?0:1]=1;break
  case 'chestOpen':m.scap=1;break
  case 'roll_back':m.roll=tau*x/s.cycle;break
  case 'k_hold':case 'q_squeeze':m.core=1;break
  case 'inhale':m.inhale=1;break
  case 'exhale':m.inhale=-.5;break
  case 'wristUp':m.flip=-.43;break
  case 'wristDown':m.flip=1.54;break
  case 'turnHand':m.turn=1;break
  case 'wristRoll':case 'wristReverse':m.wrist=tau*x/n*(k==='wristRoll'?1:-1);break
 }
 for(const [i,arm] of m.arms.entries()){
  const active=d===i*2-1
  if(k==='armsUp'||k.startsWith('armUp')&&active)arm.up=1
  else if(k==='armsForward')arm.push=1
  else if(k==='armsWideW')arm.w=1
  else if(k==='armsWide')arm.wide=1
  else if(k==='prayerPress')arm.press=1
  else if(k.startsWith('punch')&&active){
   // A two-beat jab leaves recovery time, not a frozen extended arm.
   arm.punch=1-ease((x-.22)/.46)
   arm.guard=1-arm.punch
  }
  else if(/^(elbowsIn|punch|armUp)/.test(k))arm.guard=1
  else if(s.handsBusy)arm.show=1
  else continue
  const fist=arm.punch||arm.guard||k.startsWith('altHand')&&!active
  m.curls[i]=fist?forms.fullFist:forms[k]||open
  m.spread=Number(k==='openHand'||k.startsWith('altHand'))
 }
 for(const [i,leg] of m.legs.entries()){
  const active=d===i*2-1
  if(k.startsWith('pedal'))leg.pitch=active?-.51:.43
  if(k==='dorsi')leg.pitch=-.51
  if(k==='plantar')leg.pitch=.40
  if(k==='raise')leg.pitch=.63
  if(!active)continue
  if(k.startsWith('march'))leg.march=r.tier==='energetic'?1:.78
  if(k.startsWith('knee'))leg.knee=1
  if(k.startsWith('circle')){
   leg.orbit=1
   leg.turn=tau*x/n*(k.endsWith('ccw')?-1:1)
  }
 }
 return m
}
function blend(a,b,f){
 if(typeof a==='number')return a+(b-a)*f
 if(Array.isArray(a))return a.map((v,i)=>blend(v,b[i],f))
 for(const k in a)a[k]=blend(a[k],b[k],f)
 return a
}
export function motion(r,t,home=false,focus=0){
 if(home)return {...rest(),ready:focus}
 const i=r.segments.findIndex(s=>s.startBeat>t)
 const index=i<0?r.segments.length-1:i-1
 const current=r.segments[index],next=r.segments[i],prev=r.segments[index-1]
 const m=pose(r,current,t)
 if(t<0)m.settle=(1-(t-Math.floor(t)))**3
 // Use the recovery card itself for long limb travel. Start releasing at
 // the normal lead, settle at neutral, then reach the next peak on its beat.
 const travel=s=>s&&['overhead','wide','liftL','liftR'].includes(s.zone)
 const restCard=s=>s&&['armsRest','elbowsIn','plantFeet','sit'].includes(s.code)
 if(restCard(current)&&travel(prev)&&t-current.startBeat<.72){
  const f=ease((t-current.startBeat+lead)/(.72+lead))
  const release=pose(r,prev,current.startBeat)
  for(const [i,leg] of release.legs.entries())m.legs[i].turn=leg.turn
  return blend(release,m,f)
 }
 if(!next)return m
 const window=next.beats<=2||current?.beats<=2?lead:r.tier==='slow'?.78:.46
 const approach=restCard(current)&&travel(next)?1:window
 const x=1+(t-next.startBeat)/approach
 if(x<=0)return m
 const target=pose(r,next,next.startBeat)
 // A full turn is the same resting angle. Never rewind a circle during a cut.
 if(m.roll)target.roll=tau*Math.ceil(m.roll/tau)
 if(m.wrist)target.wrist=Math.round(m.wrist/tau)*tau
 for(let j=0;j<2;j++)if(m.legs[j].orbit)target.legs[j].turn=Math.sign(m.legs[j].turn)*tau
 if(travel(current)&&restCard(next)){
  const release=ease((t-next.startBeat+lead)/(.72+lead))
  return blend(m,target,release)
 }
 return blend(m,target,ease(x))
}

// Keep wrists at the seated IK targets. One soft nod per beat, two beats
// to each side, one breath over eight beats. Feet settle on the beat.
export function lobbyMotion(t,focus,feet){
 const m=rest(),pulse=Math.cos(tau*t),sway=Math.sin(tau*t/4)
 m.ready=focus
 m.nod=.026*(1+pulse)
 m.tilt=.15*sway
 m.shrug=-.058*pulse
 m.settle=.31*pulse
 m.sway=sway
 for(const [i,leg] of m.legs.entries())leg.pitch=-.032*feet*(1-pulse)*.5*(.65+(i?1:-1)*.35*Math.sin(Math.PI*t))
 return m
}
