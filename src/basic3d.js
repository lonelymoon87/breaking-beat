import * as T from 'three'

// WebGL 1 lacks the texture arrays used by Three's morph renderer. Skin
// only the selected outfit on CPU and upload compact 16-bit triangles.
// No float textures, vertex texture reads or derivative extensions required.
export function basic3d(gl){
 const program=gl.createProgram()
 function shader(type,code){
  const s=gl.createShader(type)
  gl.shaderSource(s,code);gl.compileShader(s)
  gl.attachShader(program,s);gl.deleteShader(s)
 }
 shader(gl.VERTEX_SHADER,`
  attribute vec3 point,tint;
  uniform mat4 transform;
  varying mediump vec3 col;
  void main(){col=tint;gl_Position=transform*vec4(point,1.);}
 `)
 shader(gl.FRAGMENT_SHADER,`
  precision mediump float;
  varying mediump vec3 col;
  void main(){gl_FragColor=vec4(col,1.);}
 `)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Basic 3D shader unavailable')
 const point=gl.getAttribLocation(program,'point'),tint=gl.getAttribLocation(program,'tint')
 const transform=gl.getUniformLocation(program,'transform'),cache=new WeakMap()
 const vertex=new T.Vector3(),view=new T.Matrix4(),matrix=new T.Matrix4()
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST)
 gl.enableVertexAttribArray(point);gl.enableVertexAttribArray(tint)
 function buffers(o){
  const g=o.geometry,{color,normal,position}=g.attributes
  const indices=g.index?.array??Uint32Array.from({length:position.count},(_,i)=>i)
  const map=new Map(),order=Uint16Array.from(indices,i=>{
   if(!map.has(i))map.set(i,map.size)
   return map.get(i)
  })
  if(map.size>65535)throw Error('Coach exceeds 16-bit draw limit')
  const ids=[...map.keys()],xyz=new Float32Array(ids.length*3),rgb=new Float32Array(xyz.length)
  const c=new T.Color()
  ids.forEach((id,i)=>{
   if(color)c.fromBufferAttribute(color,id)
   else c.copy(o.material.color)
   const light=normal?-.4*normal.getX(id)+.6*normal.getY(id)+.65*normal.getZ(id):1
   c.multiplyScalar(.59+.5*Math.max(0,light)).convertLinearToSRGB().toArray(rgb,3*i)
   if(!o.isSkinnedMesh)vertex.fromBufferAttribute(position,id).toArray(xyz,3*i)
  })
  function buffer(target,data){
   const b=gl.createBuffer()
   gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b
  }
  const record={ids,xyz,count:order.length,colors:buffer(gl.ARRAY_BUFFER,rgb),
   positions:buffer(gl.ARRAY_BUFFER,xyz),elements:buffer(gl.ELEMENT_ARRAY_BUFFER,order)}
  cache.set(g.index||g,record)
  return record
 }
 return (actors,camera)=>{
  actors.updateMatrixWorld(true);camera.updateMatrixWorld()
  view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  actors.traverseVisible(o=>{
   if(!o.isMesh||o.material.side===T.BackSide)return
   const data=cache.get(o.geometry.index||o.geometry)||buffers(o)
   gl.bindBuffer(gl.ARRAY_BUFFER,data.positions)
   if(o.isSkinnedMesh){
    for(let i=0;i<data.ids.length;i++)o.getVertexPosition(data.ids[i],vertex).toArray(data.xyz,3*i)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,data.xyz)
   }
   gl.vertexAttribPointer(point,3,gl.FLOAT,false,0,0)
   gl.bindBuffer(gl.ARRAY_BUFFER,data.colors);gl.vertexAttribPointer(tint,3,gl.FLOAT,false,0,0)
   gl.uniformMatrix4fv(transform,false,matrix.multiplyMatrices(view,o.matrixWorld).elements)
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,data.elements)
   gl.drawElements(gl.TRIANGLES,data.count,gl.UNSIGNED_SHORT,0)
  })
 }
}
