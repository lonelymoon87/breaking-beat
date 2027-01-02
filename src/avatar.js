import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {MeshoptDecoder as jsDecoder} from '../node_modules/meshoptimizer/meshopt_decoder_reference.js'
// Keep the normal WASM fast path. Sandboxed browsers may reject instantiation.
const decoder=MeshoptDecoder.supported?MeshoptDecoder.ready.then(()=>MeshoptDecoder,()=>jsDecoder):Promise.resolve(jsDecoder)
import {clamp} from './engine.js'
const {sin,cos,PI}=Math,V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion()
import {paint} from './paint.js'
function eyelids(t){
 const sec=((t%20)+20)%20
 let v=0
 for(const at of [1.84,5.62,10.12,10.39,14.1,18.27]){
  const x=sec-at
  const f=clamp(1-Math.abs(x)/(x<0?.078:.127))
  v=Math.max(v,f*f*(3-2*f))
 }
 return v
}
export async function avatar(data){
 const loader=new GLTFLoader().setMeshoptDecoder(await decoder)
 const group=(await loader.parseAsync(data,'')).scene
 let mesh;group.traverse(o=>{if(o.isSkinnedMesh)mesh=o})
 if(!mesh||mesh.geometry.attributes.color?.itemSize!==4||!mesh.geometry.index||
    !['Blink','Smile','Focus'].every((k,i)=>mesh.morphTargetDictionary?.[k]===i))
  throw Error('Incompatible coach rig')
 mesh.frustumCulled=false
 group.updateMatrixWorld(true)
 const shade=paint(mesh)
 const B=Object.fromEntries(mesh.skeleton.bones.map(b=>[b.name,b]))
 for(const b of Object.values(B)){
  b.q=b.getWorldQuaternion(Q());b.p=b.getWorldPosition(V());b.orig=b.position.clone()
 }
 const world=(b,q)=>b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(q).multiply(b.q))
 const turn=(name,x,y=0,z=0)=>{
  let b=B[name];if(!b)return
  world(b,Q().setFromEuler(new T.Euler(x,y,z)))
 }
 function attach(key){
  let b=B[key],g=new T.Group()
  b.add(g);g.quaternion.copy(b.q).invert()
  return g
 }
 const head=attach('Head'),items=[null,...Array.from({length:3},()=>new T.Group())]
 head.add(...items.slice(1))
 const make=(g,geo,color,x,y,z)=>{
  let m=new T.Mesh(geo,new T.MeshBasicMaterial({color}));g.add(m);m.position.set(x,y,z);return m
 }
 const ring=(g,r,w,c,x,y,z)=>make(g,new T.TorusGeometry(r,w,8,64),c,x,y,z)
 const box=(g,w,h,d,c,x,y,z)=>make(g,new RoundedBoxGeometry(w,h,d,3,.06),c,x,y,z)
 const aqua=0x56ffe0,pink=0xff579e
 const shoes=[],lotus=new T.Group(),petals=[]
 group.add(lotus);lotus.position.set(0,2.71,.36)
 for(let j=-2;j<=2;j++){
  const stem=new T.Group();lotus.add(stem);petals.push(stem)
  make(stem,new T.SphereGeometry(1,12,10),j%2?0xff9965:0xffed77,0,.19,0).scale.set(.102,.275,.069)
 }
 for(let d of [-1,1]){
  for(let [x,r,c] of [[.71,.266,0x231c47],[.8,.22,aqua],[.86,.14,0x5245b7]]){
   let m=make(items[1],new T.CylinderGeometry(r,r,.16,28),c,d*x,.43,.03);m.rotation.z=PI/2
  }
  box(items[2],.072,.103,.53,0x1c1137,d*.661,.445,.336)
  let foot=attach(d<0?'RightFoot':'LeftFoot')
  let glow=ring(foot,.374,.017,d<0?aqua:pink,0,-.17,.24)
  glow.rotation.x=PI/2;glow.scale.y=1.76;shoes.push(glow)
 }
 box(items[2],1.41,.286,.154,0x1c1137,0,.451,.73)
 box(items[2],1.21,.063,.026,aqua,0,.454,.815).rotation.z=.072
 // A rounded rectangular cross-section clears both coaches' sweeping bangs.
 for(const [radius,h,color] of [[.813,.141,0xf79838],[.817,.032,0xfffbd0]]){
  const g=new T.CylinderGeometry(radius,radius,h,80,1,true)
  const pos=g.attributes.position
  const curve=x=>radius*Math.sign(x)*Math.abs(x/radius)**.66
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,curve(pos.getX(i)),pos.getY(i),curve(pos.getZ(i))*1.045)
  const strip=make(items[3],g,color,0,.762,0)
  strip.material.side=T.DoubleSide
 }
 function solve(side,d,target,palm,arm){
  const a=B[side+'UpperArm'],b=B[side+'LowerArm'],c=B[side+'Hand']
  const start=a.getWorldPosition(V()),axis=target.clone().sub(start)
  const u=b.p.clone().sub(a.p),v=c.p.clone().sub(b.p),l=u.length(),m=v.length()
  const distance=Math.min(l+m-.001,axis.length()),along=(distance*distance+l*l-m*m)/(2*distance)
  axis.normalize()
  const pole=V(d*(.28+1.8*arm.w+2*arm.up+arm.press),-1+.66*arm.press,-.58+.61*arm.w+.91*arm.up);pole.addScaledVector(axis,-axis.dot(pole)).normalize()
  const elbow=axis.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)))
  world(a,Q().setFromUnitVectors(u.normalize(),elbow.clone().normalize()))
  world(b,Q().setFromUnitVectors(v.normalize(),axis.multiplyScalar(distance).sub(elbow).normalize()))
  world(c,palm)
 }
 const chain=['Ponytail','Ponytail02','Ponytail03','Fringe'].filter(k=>B[k]).map(k=>({b:B[k],rest:B[k].quaternion.clone(),v:V(),x:V()}))
 let last
 function follow(time,m,force){
  let dt=time-last
  last=time
  if(!(dt>=0&&dt<.2)){
   for(const joint of chain){joint.v.setScalar(0);joint.x.setScalar(0)}
   dt=1/60
  }
  const drive=V(.18*m.shrug+.38*(m.nod||0)+.19*force,.41*m.yaw,.33*m.tilt+.164*force+.09*sin(time*3))
  const steps=Math.ceil(dt*120)
  for(let j=0;j<steps;j++){
   const h=dt/steps
   let a=drive
   for(const joint of chain){
    const {v,x}=joint
    v.addScaledVector(a,196*h).addScaledVector(x,-196*h).multiplyScalar(Math.exp(-14*h))
    x.addScaledVector(v,h)
    a=x
   }
  }
  chain.forEach(({b,rest,x},i)=>{
   const k=B.Fringe?.32:i===0?1:.53
   const rot=Q().setFromEuler(new T.Euler(k*x.x,-k*x.y,k*x.z))
   b.quaternion.copy(rest).multiply(b.q.clone().invert()).multiply(rot).multiply(b.q)
  })
 }
 function pose(p,t,s,age,q){
  const m=q.motion,{shrug,scap,tilt,tuck,roll,core,ready,yaw}=m
  const home=q.home
  const seconds=p.seconds??(q.ms!=null?q.ms/1000:t*60/(p.bpm||116))
  const wave=sin(t*PI/4),breath=sin(seconds*1.69)
  const force=Math.max(...m.arms.map(a=>a.punch+.75*a.up),...m.legs.map(l=>l.march))
  const blink=eyelids(seconds)
  const pulse=home?0:Math.exp(-6*(t-Math.floor(t)))
  shade(p,pulse,blink,s.code.startsWith('altHand')&&!home?2:p.hands||0,seconds)
  items.slice(1).forEach((o,i)=>o.visible=i+1===p.head)
  shoes.forEach(o=>{o.visible=!!p.shoes;o.scale.x=1+.08*pulse;o.scale.y=1.76+.08*pulse})
  const dx=m.sway!=null?.028*m.sway:p.track===1?0:.012*sin(t*.64),dy=.034*breath-.038*m.settle+.048*m.inhale+.067*core
  const translate=(b,x,y,z)=>b.position.copy(b.orig).add(V(x,y,z).applyQuaternion(b.parent.q.clone().invert()))
  translate(B.Spine,dx,dy,.021+.012*breath+.018*core)
  translate(B.Chest,0,.012*breath,.019+.014*breath)
  turn('Spine',-.018-.052*core-.025*m.inhale-.018*breath*(1-core)-.073*scap+.012*m.settle,p.track===1?0:.008*wave)
  turn('Chest',-.018-.052*core-.025*m.inhale-.018*breath*(1-core)-.073*scap,p.track===1?0:.008*wave)
  lotus.visible=p.track===1
  lotus.scale.setScalar(.65+.42*core+.055*wave+.09*ready)
  lotus.position.set(dx,2.55+dy,.31-.046*core)
  petals.forEach((o,i)=>{
   o.rotation.z=(i-2)*(.38+.25*core+.03*wave)
   o.children[0].material.color.setHex(i%2?0xff9965:0xffed77).multiplyScalar(1+(core)*(.65+pulse))
  })
  // turn() takes absolute world rotations. Neck takes 36% of lateral flexion.
  turn('Neck',.4*(m.nod||0)-.31*tuck,.35*.61*yaw,.157*tilt)
  translate(B.Head,0,.102-.028*tuck-.038*shrug,-.054*tuck)
  turn('Head',.024+(m.nod||0)+.073*tuck+.006*breath,home?.044+.017*wave:.61*yaw,.435*tilt)
  follow(seconds,m,force*(.44+.56*pulse))
  mesh.morphTargetInfluences[2]=q.fever?1:.84*force
  mesh.morphTargetInfluences[0]=blink
  mesh.morphTargetInfluences[1]=.57+.12*wave
  for(const [i,side] of ['Right','Left'].entries()){
   const d=i*2-1,{pitch,knee,march,orbit,turn:a}=m.legs[i]
   const flex=pitch
   // Pivot about the rear tread for toe lifts and the ball for heel raises.
   // Solve femur and shin rotations from the displaced ankle, including slip in Z.
   const pivot=flex<0?-.308:.80
   const rise=pivot*sin(flex)+.297*(cos(flex)-1)
   const slide=pivot*(1-cos(flex))+.297*sin(flex)
   let shin=0,thigh=0
   for(let j=0;j<4;j++){
    thigh=Math.asin((rise-1.63*(1-cos(shin)))/1.44)
    shin=Math.asin((slide+1.44*(1-cos(thigh)))/1.63)
   }
   turn(side+'UpperLeg',-thigh-.39*march-.086*knee,.064*d)
   turn(side+'LowerLeg',-shin-.075*march-1.47*knee-.81*orbit,.064*d)
   turn(side+'Foot',flex-.09*march-1.66*knee+orbit*(-.52+.35*sin(a)),.064*d+.45*orbit*cos(a),.2*orbit*sin(a))
   const arm=m.arms[i],{up,wide,w,punch,push,guard,press,show}=arm
   const stretch=p.track===0?.052*ready:0
   const lift=shrug+m.solo[i]
   const elevation=.145*lift+.016*breath+.067*(1-cos(roll))-(home?0:.052*Math.max(0,d*tilt))+stretch-.022*core
   const retract=.114*scap+.102*sin(roll)+stretch
   translate(B[side+'Shoulder'],d*.27*up,elevation+.10*up+.05*w,-retract+.18*punch+.09*push+.28*up)
   turn(side+'Shoulder',0,d*(scap*.21+.15*sin(roll)-.17*punch),d*(.138*lift+.096*(1-cos(roll))+.29*up+.07*w))
   const point=V((.57+.29*scap+.15*knee)*d+(home?0:dx*.3),2.492+(B.Ponytail&&p.suit===2?.143:0)+(home?0:.057*lift)+.04*(1-cos(roll))+.9*rise+.667*march+.13*knee+.11*scap,.785-.36*scap-.08*march)
   const palm=Q().setFromEuler(new T.Euler(1.57,-.06*d,.087*d))
   // Blend endpoints in world space before solving the two links. The outer
   // elbow pole and a forward arc keep the lift clear of headphones in transit.
   let weight=1-up-wide-w-punch-push-guard-press-show
   point.multiplyScalar(weight)
   function target(f,x,y,z,rx=0,ry=0,rz=0){
    if(!f)return
    point.addScaledVector(V(d*x+dx,y+dy,z),f)
    weight+=f
    palm.slerp(Q().setFromEuler(new T.Euler(rx,d*ry,d*rz)),f/weight)
   }
   const spin=m.wrist
   target(up,1.71,5.67,.67,.03,-.31,.045)
   target(wide,2.92,3.48,.02,0,0,-1.57)
   target(w,1.89,4.44,.08,0,-.25,-.10)
   target(punch,.56,3.54,2.04,1.19,-.06,.07)
   target(push,.68,3.43,1.89,-.07)
   target(guard,.44,3.25,.80,.31,-1.05,.25)
   target(press,.126,2.86,.89,0,-1.57,.056)
   target(show,.76+.075*sin(spin),3.35+.052*(1-cos(spin)),.96,m.flip+.55*(1-cos(spin)),-.13-2.56*m.turn,.63*sin(spin)-.05)
   point.z+=1.85*up*(1-up)
   point.x+=d*.45*press*(1-press)
   solve(side,d,point,palm,arm)
   for(const [j,label] of ['Index','Middle','Ring','Little','Thumb'].entries()){
    for(const [n,part] of ['Proximal','Intermediate','Distal'].entries()){
     const angle=j===4?.018-.30*press:m.curls[i][n],spread=j<4?.085*d*(1.5-j)*m.spread*(1-Math.min(1,m.curls[i][0])):0
     const b=B[side+label+part],q=b.q
     b.quaternion.copy(b.origRot??=b.quaternion.clone()).multiply(q.clone().invert()).multiply(Q().setFromEuler(new T.Euler(angle,0,n?0:spread))).multiply(q)
    }
   }
  }
 }
 return {group,pose,mesh,bones:B}
}
export function chair(){
 const group=new T.Group()
 function add(geo,color,x,y,z){
  const o=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.45,metalness:.23}))
  group.add(o);o.position.set(x,y,z);return o
 }
 const box=(x,y,z,w,h,d,r,col)=>add(new RoundedBoxGeometry(w,h,d,3,r),col,x,y,z)
 box(0,1.48,-.2,1.99,.25,1.63,.125,0x49417d)
 box(0,1.377,-.2,1.92,.094,1.55,.045,0x15162f)
 box(0,2.487,-.907,1.862,2,.33,.2,0x564987).rotation.x=-.14
 box(0,2.54,-.977,1.883,2.024,.305,.191,0x81f9df).rotation.x=-.14
 add(new T.CylinderGeometry(.118,.16,1.07,24),0x929ccc,0,.87,-.4)
 for(let i=0;i<5;i++){
   const a=i*PI*.4
   box(.506*sin(a),.31,.506*cos(a)-.4,.171,.147,1.08,.073,0x5e6392).rotation.y=a
   add(new T.CylinderGeometry(.132,.132,.127,24),0x171a3c,sin(a),.139,cos(a)-.4).rotation.set(0,a,PI/2)
 }
 return group
}
