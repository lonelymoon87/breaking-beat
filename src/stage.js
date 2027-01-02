import {ease} from './motion.js'
import * as T from 'three'
import {chair} from './avatar.js'
import {basic3d} from './basic3d.js'
const {sin,cos,PI}=Math
const colors=[[0x5cfff3,0xff57b1],[0xffce85,0xfff8c8],[0xff9271,0xffc77c]]
export function stage(canvas,models,level=0){
 const options={alpha:true,antialias:!level}
 const context=name=>canvas.getContext(name,options)||canvas.getContext(name,{alpha:true,antialias:false})
 const gl2=context('webgl2')
 const gl=gl2||context('webgl')
 if(!gl)throw Error('WebGL unavailable')
 const basic=(!gl2||level>=2||gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)<2)?basic3d(gl):null
 const renderer=basic?null:new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:!level})
 if(renderer)renderer.debug.onShaderError=(context,program)=>{
  throw Error('3D shader failed: '+context.getProgramInfoLog(program))
 }
 canvas.dataset.renderer=basic?'basic':level?'lambert':'cel'
 const scene=new T.Scene(),actors=new T.Group(),stage=new T.Group()
 scene.add(actors,stage,new T.HemisphereLight(0xfff5ef,0xa5adff,1.8))
 const light=new T.DirectionalLight(0xffe3d7,2)
 light.position.set(-4,7,2);scene.add(light)
 actors.add(chair())
 const cam=new T.PerspectiveCamera(29,1,.1,70),mirror=cam.clone(),rt=new T.WebGLRenderTarget(512,320)
 const u={tex:{value:rt.texture},res:{value:new T.Vector2()},a:{value:new T.Color()},b:{value:new T.Color()},neon:{value:0},pulse:{value:0},time:{value:0},reflect:{value:1}}
 function plane(w,h,frag){
  const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,vertexShader:`varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,fragmentShader:`varying vec3 p;uniform sampler2D tex;uniform vec2 res;uniform vec3 a,b;uniform float neon,pulse,time,reflect;
  void main(){vec3 hue=mix(a,b,smoothstep(-2.,2.,p.x));`+frag+`
  #include <colorspace_fragment>
  }`}))
  stage.add(o);return o
 }
 const floor=plane(30,30,`
 float r=length(p.xz),band=abs(r-2.91),shine=exp(-band*6.);
 vec2 uv=gl_FragCoord.xy/res;uv.y=1.-uv.y;
 vec2 pad=vec2(.002,.005)*max(1.,p.z);
 vec4 ref=(texture2D(tex,uv)+texture2D(tex,uv-pad)+texture2D(tex,uv+pad))/3.;
 float line=1.-smoothstep(.015,.033,band);
 float shadow=.52*(1.-smoothstep(.3,2.11,r));
 gl_FragColor=vec4(mix(vec3(.012,.008,.039),hue,line+.22*shine)+ref.rgb*.42*reflect,clamp(shadow+reflect*.38*ref.a+shine*(.12+.27*pulse)+line*.65,0.,.96));`)
 floor.rotation.x=-PI/2
 const beam=plane(22,9,`
 vec3 ray=(cameraPosition-p)/(cameraPosition.z-p.z);float glow=0.;
 for(int i=0;i<10;i++){
  vec3 q=p-ray*float(i)*.35;
  float t=clamp((7.-q.y)/7.,0.,1.);
  float x=mix(q.x+4.9-t*4.,abs(q.x)-4.2+t*(1.8+.53*sin(time)),neon);
  float d=length(vec2(x,q.z+3.1-t));
  glow+=(1.-smoothstep(.1,.3+1.38*t,d))*.078*smoothstep(0.,1.,q.y);
 }
 gl_FragColor=vec4(hue,glow*(.48+.41*pulse));`)
 beam.position.set(0,4.5,-1.35);beam.material.blending=T.AdditiveBlending
 const bars=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({transparent:true,opacity:.73}),44)
 bars.frustumCulled=false;stage.add(bars)
 const tmp=new T.Object3D()
 const dust=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(Array.from({length:360},(_,i)=>sin(i*173.92)*[7,4,3][i%3]),3)),new T.PointsMaterial({size:.034,transparent:true,opacity:.66,color:0xffedc5}))
 stage.add(dust)
 let quality=level||basic?0:3,stalls=0,frames=0,prev=0,zoom=0,yaw=.12,cy=2.74,shot,from,changed
 if(level||basic)stage.visible=false
 function draw(p,t,s,age,q){
  if(gl.isContextLost())throw Error('WebGL context lost')
  const now=performance.now(),ms=now-prev;prev=now
  if(ms<100&&ms>23)stalls++
  if(++frames>150){if(stalls>23&&quality>0)quality--;frames=stalls=0}
  const W=innerWidth,H=innerHeight,dpr=Math.min(devicePixelRatio,quality?2:1.5,Math.sqrt(4096000/(W*H)))
  if(canvas.width!==Math.floor(W*dpr)||canvas.height!==Math.floor(H*dpr)){
   if(basic){canvas.width=Math.floor(W*dpr);canvas.height=Math.floor(H*dpr)}
   else{renderer.setPixelRatio(dpr);renderer.setSize(W,H,false);renderer.getDrawingBufferSize(u.res.value)}
  }
  const m=models[p.male]
  if(m.group.parent!==actors)actors.add(m.group)
  if(level||basic)m.mesh.userData.simplify()
  models.forEach(o=>o.group.visible=o===m)
  m.pose(p,t,s,age,q)
  const target=q.home?(q.focus?[[.87,.12,3.73],[.48,-.25,3.05],[.79,.07,3.49],[0,.57,2.71]][p.track]:[0,.12,2.74]):
   [[.81,.14,3.71],[.42,-.16,3.09],[.45,.065,3.89],[0,.38,2.69]][p.track]
  if(shot!==target.join()){
   shot=target.join();from=[zoom,yaw,cy];changed=q.ms
  }
  const blend=ease((q.ms-changed)/(q.home?680:530))
  ;[zoom,yaw,cy]=target.map((x,i)=>from[i]+(x-from[i])*blend)
  const span=Math.max(H/q.height*(6.55-zoom*2.68),!q.home&&p.track===2?H/W*7.35:0),dist=span/(2*Math.tan(cam.fov*PI/360))
  const center=new T.Vector3(0,cy,.26)
  cam.position.set(sin(yaw),.14-.1*zoom,cos(yaw));cam.position.normalize().multiplyScalar(dist).add(center)
  cam.lookAt(center);cam.setViewOffset(W,H,W/2-q.x,q.mirror?0:H/2-q.y,W,H)
  if(basic)basic(actors,cam)
  else{
   const theme=q.theme,pulse=q.home?.15:Math.exp(-4*(t-Math.floor(t)))
   u.pulse.value=pulse;u.neon.value=+(theme===0);u.a.value.setHex(colors[theme][0]);u.b.value.setHex(colors[theme][1]);u.time.value=t*.64
   light.color.copy(u.b.value);light.intensity=1.43+pulse
   bars.visible=q.home||!theme;bars.material.opacity=q.home?.32:.73;dust.visible=!!theme;beam.visible=quality>=2
   dust.position.set(.71*sin(.21*t),3+.39*sin(t*.26),-2.14);dust.rotation.z=.06*t
   if(bars.visible)for(let i=0;i<44;i++){
    let j=i%22,d=i<22?-1:1,h=.24+(.88+.59*pulse)*(1+.71*sin(t*2.1+d*j*.55))
    if(q.home){
     const energy=q.bins?(q.bins[1+2*j]/255)**2:.18+.08*cos(2*PI*t-.28*j)
     h=.12+.75*energy
    }
    tmp.position.set(d*(2.68+j*.27),.18+h/2,-3.24);tmp.scale.set(.093,h,.135);tmp.updateMatrix()
    bars.setMatrixAt(i,tmp.matrix);bars.setColorAt(i,d<0?u.a.value:u.b.value)
   }
   bars.instanceMatrix.needsUpdate=true;if(bars.instanceColor)bars.instanceColor.needsUpdate=true
   u.reflect.value=quality===3?theme===1?.45:1:0
   if(quality===3){
    mirror.copy(cam);mirror.position.y*=-1;mirror.lookAt(0,-center.y,center.z)
    mirror.setViewOffset(W,H,W/2-q.x,q.y-H/2,W,H)
    stage.visible=false;renderer.setRenderTarget(rt);renderer.render(scene,mirror);renderer.setRenderTarget(null);stage.visible=true
   }
   renderer.render(scene,cam)
  }
  if(gl.isContextLost())throw Error('WebGL context lost')
  q.joints={}
  for(const name of ['Head','Spine','LeftUpperArm','RightUpperArm','RightLowerArm','LeftLowerArm','LeftHand','RightHand','LeftFoot','RightFoot']){
   const pt=m.bones[name].getWorldPosition(new T.Vector3()).project(cam)
   q.joints[name]=[(1+pt.x)*W/2,(1-pt.y)*H/2]
  }
  q.sample=()=>Object.fromEntries(['Head','Spine','LeftShoulder','RightShoulder','LeftUpperArm','RightUpperArm','RightLowerArm','LeftLowerArm','LeftHand','RightHand','LeftFoot','RightFoot'].map(n=>[n,m.bones[n].quaternion.toArray()]))
  return quality
 }
 draw.lost=()=>gl.isContextLost()
 draw.dispose=()=>{
  scene.traverse(o=>{
   o.geometry?.dispose()
   o.material?.dispose()
   o.skeleton?.dispose()
  })
  rt.dispose()
  renderer?.dispose()
  if(!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext()
 }
 return draw
}
