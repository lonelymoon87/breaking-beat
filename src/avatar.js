import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
import {clamp} from './engine.js'
const {sin,cos,PI}=Math,V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion()
const palettes=[['7448ed','54ebee','292458','e2ff5b'],['ff705f','fff3db','7c3544','ffcf57'],['67ac93','f8eacd','25494a','ffbd83'],['242330','f7bb42','121529','2fffd9']]
function paint(){
 return new T.ShaderMaterial({vertexColors:true,uniforms:{neon:{value:0},suit:{value:0},beat:{value:0},hands:{value:0},pal:{value:palettes[0].map(()=>new T.Color())}},
 vertexShader:'varying vec3 bind;\n'+T.ShaderLib.toon.vertexShader.replace('#include <begin_vertex>',`
 #include <begin_vertex>
 bind=position;
 `),
 fragmentShader:`
 varying vec3 vNormal, vViewPosition,bind;
 varying vec4 vColor;
 uniform float neon,beat,hands,suit;
 uniform vec3 pal[4];
 void main(){
  vec3 n=normalize(vNormal),v=normalize(vViewPosition),c=vColor.rgb;
  float id=floor(vColor.a*255.+.5),edge=1.-smoothstep(.01,.17,dot(n,v)),rim=1.-smoothstep(.05,.42,dot(n,v));
  bool glove=id==24.||id==25.;
  if(id==4.||id==16.)c=pal[0];
  if(id==5.||id==17.)c=pal[1];
  if(id==6.||id==51.)c=pal[2];
  if(id==8.||id==20.)c=pal[3];
  if(id==57.)c=suit==3.?pal[3]:vec3(.98);
  if(suit==2.&&(id==51.||id==57.||id==5.))c=pal[0];
  if(suit==1.&&id==51.)c=pal[1];
  if(suit==3.&&id==4.&&fract((bind.y+abs(bind.x)*.5)*13.)<.065)c=pal[3];
  if(suit==1.&&id==4.&&fract(bind.y*9.)<.28)c=pal[1];
  if(id==26.&&hands<.5)c=vec3(1.,.49,.315);
  if(neon>.5&&(id==0.||id==9.||glove||id==26.))c=vec3(1.);
  if(glove&&hands>1.5)c=(id==24.?vec3(.015,1.,.88):vec3(1.,.036,.42))*(1.+beat*.35);
  float d=dot(n,normalize(vec3(-.4,.8,.59)));
  vec3 rgb=c*(vec3(.51,.43,.64)+vec3(.4,.43,.32)*smoothstep(-.1,-.04,d)+.13*smoothstep(.5,.54,d));
  rgb+=.062*smoothstep(.91,.95,d)+rim*vec3(.08,.11,.17);
  rgb=mix(rgb,vec3(.036,.019,.071),edge*.54);
  if(neon>.5)rgb=c*(.77+.25*smoothstep(-.06,.01,d))+mix(vec3(.03,.91,1.),vec3(1.,.05,.42),smoothstep(-.7,.7,n.x))*rim+.22*edge;
  gl_FragColor=vec4(rgb,1.);
  #include <colorspace_fragment>
 }`})
}
export async function avatar(data){
 const group=(await loader.parseAsync(data,'')).scene
 let mesh;group.traverse(o=>{if(o.isSkinnedMesh)mesh=o})
 mesh.material=paint();mesh.frustumCulled=false
 group.updateMatrixWorld(true)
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
  let foot=attach(d<0?'RightFoot':'LeftFoot')
  let glow=ring(foot,.314,.022,d<0?aqua:pink,0,-.17,.24)
  glow.rotation.x=PI/2;glow.scale.y=1.93;shoes.push(glow)
 }
 box(items[2],1.39,.345,.185,0x1c1137,0,.43,.628)
 box(items[2],1.21,.063,.026,aqua,0,.44,.73).rotation.z=.072
 let band=make(items[3],new T.CylinderGeometry(.774,.77,.149,48),0xfaa249,0,.762,.052)
 band.scale.z=.947
 ring(items[3],.777,.021,0xfffbd0,0,.754,.05).rotation.x=PI/2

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
 function pose(p,t,s,age,q){
  const m=q.motion,{shrug,scap,tilt,tuck,roll,core,ready,yaw}=m
  const home=q.home
  const wave=sin(t*PI/4),breath=wave
  const pulse=home?0:Math.exp(-6*(t-Math.floor(t)))
  const u=mesh.material.uniforms
  u.neon.value=p.skin;u.beat.value=pulse;u.hands.value=s.code.startsWith('altHand')&&!home?2:p.hands;u.suit.value=p.suit
  palettes[p.suit].forEach((hex,i)=>u.pal.value[i].set('#'+hex))
  items.slice(1).forEach((o,i)=>o.visible=i+1===p.head)
  shoes.forEach(o=>{o.visible=!!p.shoes;o.scale.x=1+.08*pulse;o.scale.y=1.93+.08*pulse})
  const dx=m.sway!=null?.028*m.sway:p.track===1?0:.012*sin(t*.64),dy=.019*breath-.038*m.settle+.048*m.inhale+.067*core
  const translate=(b,x,y,z)=>b.position.copy(b.orig).add(V(x,y,z).applyQuaternion(b.parent.q.clone().invert()))
  translate(B.Spine,dx,dy,0)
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
  turn('Ponytail',.033*wave,.55*yaw,.32*tilt+.032*sin(t*.91))
  const blink=clamp(1-Math.abs((t+64)%6.7-3.4)*6)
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
   const elevation=.169*lift+.067*(1-cos(roll))-(home?0:.052*Math.max(0,d*tilt))+stretch-.022*core
   const retract=.114*scap+.102*sin(roll)+stretch
   translate(B[side+'Shoulder'],d*.27*up,elevation+.10*up+.05*w,-retract+.18*punch+.09*push+.28*up)
   turn(side+'Shoulder',0,d*(scap*.21+.15*sin(roll)-.17*punch),d*(.138*lift+.096*(1-cos(roll))+.29*up+.07*w))
   const point=V((.57+.29*scap+.15*knee)*d+(home?0:dx*.3),2.43+(home?0:.057*lift)+.04*(1-cos(roll))+.9*rise+.63*march+.13*knee+.11*scap,.785-.36*scap-.08*march)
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
