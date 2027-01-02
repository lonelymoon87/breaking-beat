import * as T from 'three'
export function paint(mesh){
 const g=mesh.geometry,c=g.attributes.color
 const parts=Array.from({length:5},()=>[])
 const ids=Array.from({length:c.count},(_,i)=>Math.round(c.getW(i)*255))
 const src=g.index.array
 for(let j=0;j<src.length;j+=3){
  const k=Math.floor(ids[src[j]]/40)
  if(!parts[k])throw Error('Invalid costume ID')
  parts[k].push(src[j],src[j+1],src[j+2])
 }
 if(parts.some(part=>!part.length))throw Error('Missing costume')
 const sets=parts.slice(1).map(x=>new T.Uint32BufferAttribute(parts[0].concat(x),1))
 const counts=sets.map(x=>new Set(x.array).size)
 const rest=mesh.skeleton.bones[0].matrixWorld.clone().multiply(mesh.skeleton.boneInverses[0])
 const uniforms={rest:{value:rest},style:{value:0},beat:{value:0},line:{value:1},blink:{value:0},hands:{value:0}}
 const vertexShader=`uniform mat4 rest; varying vec3 bind;
 `+T.ShaderLib.toon.vertexShader.replace('#include <begin_vertex>',`
 #include <begin_vertex>
 bind=(rest*vec4(position,1.)).xyz;
 `)
 const mat=new T.ShaderMaterial({vertexColors:true,uniforms,vertexShader,side:T.DoubleSide,fragmentShader:`
 varying vec3 vNormal,vViewPosition,bind;
 varying vec4 vColor;
 uniform float style,beat,blink,hands;
 void main(){
  vec3 n=normalize(vNormal)*(gl_FrontFacing?1.:-1.),v=normalize(vViewPosition);
  float code=floor(255.*vColor.a+.5),id=mod(code,40.);
  bool skin=id==0.||id==21.,hair=id==2.||id==3.,cloth=code>=40.&&!skin;
  float light=dot(n,normalize(vec3(-.44,.65,.69)));
  float rim=1.-smoothstep(.025,.39,max(dot(n,v),0.));
  vec3 c=vColor.rgb;
  if(code<40.&&skin&&bind.y>4.&&bind.z>.035){
   vec2 uv=(vec2(abs(bind.x),bind.y)-vec2(.397,4.279))/vec2(.126,.065);
   c=mix(c,vec3(1.,.15,.145),.51*exp(-dot(uv,uv)));
  }
  if(id==21.&&hands>.5){
    c=abs(bind.y-3.165)<.025?vec3(1.,.95,.78):vec3(.076,.042,.19);
    skin=false;
  }
  if(hands>1.5&&(id==21.||(skin&&abs(bind.x)>.82&&bind.y>3.16&&bind.z>.59)))
    c=mix(vec3(.02,.78,.75),vec3(.94,.05,.28),step(0.,bind.x))*(1.+beat*.35);
  float lo=smoothstep(-.18,-.115,light),hi=smoothstep(.385,.45,light);
  vec3 shadow=skin?vec3(.91,.57,.58):vec3(.54,.44,.68);
  vec3 color=c*mix(shadow,mix(vec3(.935,.835,.93),vec3(1.048,1.02,1.),hi),lo);
  if(style>1.5){
   color=c*mix(skin?vec3(.95,.68,.66):vec3(.7,.62,.82),vec3(1.09,1.046,1.016),smoothstep(-.72,.78,light));
   color=mix(color,vec3(1.,.74,.79),.044+.092*rim);
  }else if(style>.5){
   if(cloth||hair){
    color*=mix(vec3(.72,.65,.94),vec3(1.08,1.,1.08),smoothstep(.24,.28,light));
   }
   if((cloth||hair)&&light<.12){
    vec2 p=mat2(.866,.5,-.5,.866)*gl_FragCoord.xy/9.;
    float dotMask=1.-smoothstep(.19,.31,length(fract(p)-.5));
    color*=1.-.78*dotMask*smoothstep(-.12,.23,-light);
   }
   if(cloth||hair)color+=rim*beat*vec3(.55,.4,.16);
  }
  if(hair){
    float y=bind.y-.19*abs(bind.x)+.033*sin(bind.x*29.);
    float streak=(1.-smoothstep(.022,.062,abs(y-4.923)))*smoothstep(.04,.7,n.y+.34);
    color+=vec3(.118,.066,.16)*streak*(.44+.36*cos(52.*bind.x));
    color+=vec3(.018,.011,.028)*hi;
  }
  if(code<40.&&!skin&&!hair){
   color=c;
   if(id==7.&&bind.y>4.32)color=vec3(1.);
   if(blink>.55&&bind.y>4.30&&bind.y<4.59)color=mix(color,vec3(.012,.006,.022),smoothstep(.55,.89,blink));
  }else{
   color+=rim*(skin?vec3(.064,.036,.017):vec3(.122,.07,.049))*smoothstep(-.5,.73,n.y+.25*n.x);
  }
  if(id==16.)color=c*(.66+.9*beat)+vec3(.025,.12,.1)*beat;
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
 }`})
 mesh.material=mat
 const edge=new T.SkinnedMesh(g,new T.ShaderMaterial({uniforms,vertexColors:true,side:T.BackSide,
 vertexShader:'uniform float style,line;\n'+vertexShader.replace('#include <project_vertex>',`
 #include <project_vertex>
 float code=floor(vColor.a*255.+.5);
 float w=mod(code,40.)==0.?(bind.y>4.?.47:.29):(code<40.&&code!=2.&&code!=3.?0.:1.);
 if(code==0.&&abs(bind.x)<.07&&bind.y>4.26&&bind.y<4.39)w=0.;
 gl_Position.xy-=normalize(transformedNormal.xy+vec2(.00001))*vec2(projectionMatrix[0][0],projectionMatrix[1][1])*line*w*(style>.5?.024:.009);
 gl_Position.z+=.000018*gl_Position.w;
 `),fragmentShader:'void main(){gl_FragColor=vec4(.144,.086,.205,1.);}' }))
 edge.bind(mesh.skeleton,mesh.bindMatrix)
 edge.morphTargetInfluences=mesh.morphTargetInfluences
 edge.frustumCulled=false;mesh.add(edge)
 mesh.userData.counts=counts
 let plain
 mesh.userData.simplify=()=>{
  plain??=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  mesh.material=plain
  edge.visible=false
 }
 return function(p,pulse,blink,hands,seconds){
  const look=p.suit||0
  g.index=sets[look]
  uniforms.style.value=p.skin||0
  uniforms.line.value=p.outline??1
  uniforms.beat.value=.21+.17*Math.sin(2*Math.PI*seconds)+.62*pulse
  uniforms.blink.value=blink
  uniforms.hands.value=hands
  edge.visible=mesh.material===mat&&p.skin!==2&&uniforms.line.value>0
 }
}
