import {t as tr,english,action,movements} from './locale.js'
import {shortName} from './cues.js'
import {clamp,direction,lanes,lane} from './engine.js'
const mint='#62ffe0',pink='#ff799f',gold='#ffda69',ink='#1b1534',white='#fffaf1',tau=2*Math.PI
const $=id=>document.getElementById(id)
export function symbol(s){
 if(!s)return '✓'
 const k=s.code
 if(/ccw|Reverse/.test(k))return '↺'
 if(/roll|circle|wristRoll/.test(k))return '↻'
 if(direction(k))return direction(k)<0?'←':'→'
 if(/drop|plantFeet|lower|close|Down|Rest|plantar|release|relax|exhale|Press|tuck/.test(k))return '↓'
 if(/Wide|Open|openHand|inhale|turnHand/.test(k))return '↔'
 if(/Fist|elbowsIn/.test(k))return '◆'
 return '↑'
}
export const color=s=>direction(s.code)<0?mint:direction(s.code)>0?pink:s.kind==='rest'||s.kind==='reset'?'#c3b9fb':s.kind==='breath'?'#89d9ff':gold
const caps=Object.fromEntries(lanes.map(([key,icon,letter,col])=>[key,{icon,letter,col}]))
const gradeColors={PERFECT:'#ffde64',GREAT:'#66ffe6',GOOD:'#a6dfff',BAD:'#ff8b50',MISS:'#ff637b',WRONG:'#ff5263',EARLY:'#ff5263'}
function context(canvas,w,h){
 const d=Math.min(devicePixelRatio,2)
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
 }
 const g=canvas.getContext('2d')
 g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h)
 return g
}
export function rail(canvas,r,t,bins,start,change,loop){
 const w=canvas.clientWidth,h=canvas.clientHeight,g=context(canvas,w,h)
 const c=r.c,b=(t-c.start)/c.step,small=w<=760,step=Math.min(178,w/(small?4.65:8.1)),x=w*(small?.185:.22),y=h*.516
 const at=n=>x+(n-b)*step,rad=Math.min(step*.325,h*.187),kick=(1-b+Math.floor(b))**3
 const box=(l,v,a,d,fill,edge,radius=10)=>{
  g.beginPath();g.roundRect(l,v,a,d,radius);g.fillStyle=fill;g.fill()
  if(edge){g.strokeStyle=edge;g.lineWidth=2;g.stroke()}
 }
 const text=(s,l,v,f,col,max=w)=>{
  g.font='900 '+f+'px Arial,"PingFang SC",sans-serif';g.fillStyle=col;g.fillText(s,l,v,max)
 }
 g.textBaseline='middle';g.textAlign='center'
 for(let j=0;j<w;j+=small?6:9){
  let v=bins[Math.floor(Math.abs(j/w-.5)*182)]/255
  g.fillStyle=j<w/2?'#50ffe7c9':'#ff8c92d1'
  g.fillRect(j,h*.196,small?4:6,-h*(.021+(.127+.048*kick)*v*v))
 }
 const bg=g.createLinearGradient(0,h*.2,0,h)
 bg.addColorStop(0,'#433371');bg.addColorStop(.45,'#151031');bg.addColorStop(.82,'#291f4d');bg.addColorStop(.83,'#100e25')
 box(-3,h*.19,w+6,h,bg,'#bb9eff',0)
 box(0,y,w,2,'#ffffff42',null,0)
 for(let n=Math.max(-4,Math.floor(b)-7);at(n)<=w+12&&n<c.r.chartBeats+2;n++){
  const u=at(n)
  g.fillStyle=n%4?'#ffffff33':'#efddff80';g.fillRect(u,h*.2,n%4?1:3,h*.59)
  if(u>7&&u<w-7&&!c.segments.some(s=>s.kind==='hold'&&s.startBeat+s.beats===n))text(1+(n+4)%4,u,h*.754,h*.097,n%4?'#dbcff8':white)
 }
 const active=c.game,zone=active?tr('判定区','HIT ZONE'):tr('节拍','BEAT')
 const tw=Math.min(step-7,small?88:122),th=Math.min(h*.328,56),font=small?16:22
 g.shadowColor=mint;g.shadowBlur=14
 box(x-2,h*.17,4,h*.66,mint)
 box(x-tw/2-3,y-th/2-4,tw+6,th+8,'#5dfbdf30',white)
 g.shadowBlur=0
 function tile(u,s,first=true){
  if(u < -tw/2||u>w+tw/2)return
  const cap=active&&caps[lane(s.code)],col=active?cap.col:color(s),hot=kick*clamp(1-Math.abs(x-u)/step)
  g.shadowBlur=6+11*hot;g.shadowColor=col
  box(u-tw/2,y-th/2,tw,th,col,white,11);g.shadowBlur=0
  const label=active?
   (cap.letter==='SPACE'?(small?tr('● 拍','SPACE'):tr('空格','SPACE')):cap.icon+' '+cap.letter):
   symbol(s)+' '+(english?movements[s.code][1]:shortName(s))
  // Workout labels appear when the full tile enters the viewport.
  if(active||u>=tw/2&&u<=w-tw/2)text(label,u,y+1,active?Math.min(th*.63,small?22:30)+hot:font+hot,ink,tw-6)
  if(!active&&change===s&&first){
   const w=small?42:52
   box(u-w/2,y-th/2-21,w,21,white,ink,6)
   text(tr('换招','Next'),u,y-th/2-10,small?13:15,ink)
  }
 }
 const tokens=active?c.notes:c.cues
 let sustain
 const markers=[]
 for(const token of tokens){
  const s=token.s
  if(token.type==='end'||s.time<start-.001||loop>=0&&s.i!==loop)continue
  const u=at(token.beat),z=at(token.beat+(token.type==='hold'?s.beats:0))
  if(z<-tw||u>w+tw)continue
  if(token.type==='hold'){
   const held=active&&r.held?.note===token
   if(active&&!held&&token.t<(c.notes[r.index]?.t??Infinity))continue
   const end=token.tail,col=active?caps[token.key].col:color(s)
   const crossing=t>=token.t&&t<end,lit=held||(!active&&crossing)
   const progress=clamp((t-token.t)/(end-token.t))
   // Keep the full span underneath the head and the next tile. The lower
   // marker stays visible even when release and press share a beat.
   g.shadowColor=col;g.shadowBlur=lit?17:7
   box(u,y-th*.32,z-u,th*.64,col+(lit?'b5':'65'),col,8)
   g.shadowBlur=0
   if(lit){
    box(u,y-th*.32,(z-u)*progress,th*.64,col,null,8)
    box(x-2,y-th*.39,4,th*.78,white)
   }
   for(let j=u+step*.68;j<z-tw/2;j+=step*.5)if(j>10&&j<w-10)text('❯',j,y,16,white)
   if(crossing)sustain={s,end,progress,col,lit}
   markers.push({z,col,token})
  }
  tile(u,s,token.beat===s.startBeat)
 }
 for(const {z,col,token} of markers){
  const width=Math.min(step-4,active?small?66:92:small?47:68)
  if(z<width/2||z>w-width/2)continue
  const label=active?caps[token.key].icon+' '+tr('松开','Release'):tr('结束','End')
  const endY=h*.749,hh=Math.min(20,h*.13)
  box(z-2,y+th*.44,4,endY-y-th*.44,col)
  box(z-width/2,endY-hh/2,width,hh,col,ink,5)
  text(label,z,endY+.5,Math.min(14,hh*.8),ink,width-4)
 }
 const a=small?64:98
 box(x-a/2,h*.063,a,h*.135,mint,null,6);text(zone,x,h*.134,small?11:14,ink)
 if(active&&r.last&&t-r.last.t<.57){
  const grade=r.last.grade
  const col=gradeColors[grade],age=clamp((t-r.last.t)/.57)
  const name=english?grade:({PERFECT:'完美',GREAT:'优秀',GOOD:'不错',MISS:'漏拍',BAD:'空敲',EARLY:'早松',WRONG:'错键'})[grade]||grade
  const label=(r.last.release?'✦ ':'')+name
  const size=Math.min(h*.155,small?18:25)
  const cx=x+Math.min(136,w*.25)
  g.shadowColor=col;g.shadowBlur=13*(1-age)
  box(cx-size*3,h*.09-size*.63,size*6,size*1.28,ink,col,8)
  text(label,cx,h*.09+1,size,col,size*5.6)
  g.shadowBlur=0
  if(age<.6){
   if(r.last.release){
    for(let i=0;i<14;i++){
     const a=tau*i/14,d=th*(.48+age*1.6)
     box(x+Math.cos(a)*d,y+Math.sin(a)*d,5,5,col)
    }
   }
   g.globalAlpha=1-age/.6
   g.strokeStyle=col;g.lineWidth=5
   g.beginPath();g.roundRect(x-tw/2-4,y-th/2-5,tw+8,th+10,12);g.stroke()
   g.globalAlpha=1
  }
 }
 if(sustain){
  const {s,end,progress,col,lit}=sustain
  const label=action(s)+' · '+(end-t).toFixed(1)+'s'
  const width=Math.min(w-16,small?264:350),left=(w-width)/2
  box(left,h*.82,width,h*.17,ink,col,9)
  const prefix=active?tr('按住','HOLD'):tr('保持','HOLD')
  text(prefix,left+width*.14,h*.9,small?13:16,col,width*.23)
  text(label,left+width*.61,h*.9,small?15:20,white,width*.7)
  box(left+9,h*.96,width-18,3,col+'55')
  if(lit)box(left+9,h*.96,(width-18)*progress,3,col)
 }else{
  const hint=active?tr('长条按住，尾标过线松手','Hold until the end marker reaches the line'):tr('长条保持到结束，短块跟拍','Hold through the bar. Follow short cues on the beat.')
  text(hint,w*.5,h*.913,small?12:14,'#e0d7ff',w-14)
 }
}
export function effects(q,p,t,s){
 const wave=q.home?.08:(1-(t-Math.floor(t)))**3,small=innerWidth<=760
 const halo=$('halo'),size=Math.min(q.height*.87,innerWidth*.88)
 halo.hidden=!p.halo
 if(p.halo){
  halo.style.width=size+'px'
  halo.style.transform='translate3d('+q.x+'px,'+(q.y-q.height*.025)+'px,0) translate(-50%,-50%) scale('+(1+wave*.065)+') rotate('+t*4+'deg)'
  halo.style.opacity=q.home?.32:.76+wave*.24
 }
 const el=$('fx');el.hidden=q.home&&!q.focus
 if(el.hidden)return
 const pos=q.joints,g=context(el,innerWidth,innerHeight),k=s.code,u=q.height/510
 g.lineCap='round';g.lineJoin='round'
 const line=(pts,col,w=4)=>{
  g.beginPath();for(const point of pts)g.lineTo(...point)
  g.strokeStyle=ink;g.lineWidth=w+3;g.stroke();g.strokeStyle=col;g.lineWidth=w;g.stroke()
 }
 function arc(x,y,r,a,b,col){
  const pts=Array.from({length:33},(_,i)=>[x+r*Math.cos(a+(b-a)*i/32),y+r*Math.sin(a+(b-a)*i/32)])
  line(pts,col);const [l,v]=pts[32],theta=b+Math.sign(b-a)*Math.PI/2
  const tip=d=>[l-13*Math.cos(theta+d),v-13*Math.sin(theta+d)]
  line([tip(-.67),[l,v],tip(.67)],col)
 }
 function ring(x,y,r,h,c){
  g.beginPath();g.ellipse(x,y,r,h,0,0,tau);g.lineWidth=3;g.strokeStyle=c;g.stroke()
 }
 const [hx,hy]=pos.Head
 if(q.home){
  const r=u*(1+.035*Math.sin(t*1.3))
  function glow(x,y,w,h){
   g.save();g.translate(x,y);g.scale(w*r,h*r)
   const grad=g.createRadialGradient(0,0,.46,0,0,1.33)
   grad.addColorStop(0,'#fffda500');grad.addColorStop(.65,'#fffa8b55');grad.addColorStop(1,'#fffeac00')
   g.fillStyle=grad;g.fillRect(-1.4,-1.4,2.8,2.8)
   g.restore();g.globalAlpha=.88;ring(x,y,w*r,h*r,'#fff5ab');g.globalAlpha=1
  }
  for(const side of ['Left','Right']){
   const [x,y]=pos[side+'UpperArm'],[ax,ay]=pos[side+'Hand'],[fx,fy]=pos[side+'Foot']
   if(p.track===0)glow(x,y,44,36)
   if(p.track===2){
    const [ex,ey]=pos[side+'LowerArm']||[x,y]
    glow((ex+ax*2)/3,(ey+ay*2)/3,41,32)
   }
   if(p.track===3)glow(fx,fy+8*r,43,21)
  }
  if(p.track===1)glow(pos.Spine[0],pos.Spine[1]-39*r,80,41)
  return
 }
 if(q.pre){$('detail').hidden=true;return}
 if(p.track===0&&k.startsWith('tuck')){
  const d=k.endsWith('out')?-1:1,y=hy-30*u,x=hx-133*u
  line([[x-d*17*u,y],[x+d*17*u,y]],mint)
  line([[x+d*6*u,y-10*u],[x+d*17*u,y],[x+d*6*u,y+10*u]],mint)
 }
 if(p.track===0&&k.startsWith('tilt')){
  const d=direction(k)>0?1:-1,c=d>0?pink:mint
  let a=-Math.PI/2+d*.23,b=a+d*(1.12+wave*.19)
  if(/back|out/.test(k))[a,b]=[b,a]
  arc(hx,hy-32*u,150*u,a,b,c)
 }
 for(const [d,side,col] of [[-1,'Right',mint],[1,'Left',pink]]){
  const [x,y]=pos[side+'UpperArm'],[fx,fy]=pos[side+'Foot'],[ax,ay]=pos[side+'Hand']
  const active=direction(k)===d
  if(p.track===3){
   ring(fx,q.y+.438*q.height,(41+8*wave)*u,8*u,col)
   if(active&&k.startsWith('circle')){
    const a=t*.96*(k.endsWith('ccw')?-1:1)
    arc(fx,fy+7*u,51*u,a,a+(k.endsWith('ccw')?-4.7:4.7),col)
   }else if(!/circle|rest/.test(k)&&(active||!direction(k)||k.startsWith('pedal'))){
    const sign=/lower|plantar|down/.test(k)||k.startsWith('pedal')&&!active?1:-1
    const l=fx+d*54*u,v=fy+sign*(12+wave*9)
    line([[l-8,v-8*sign],[l,v],[l+8,v-8*sign]],col)
   }
  }
  if(k.startsWith('look')&&active){
   const X=hx+d*(139+10*wave)*u,Y=hy-32*u
   line([[X-d*14*u,Y-15*u],[X,Y],[X-d*14*u,Y+15*u]],col)
  }
  if(p.track===0&&!/tilt|tuck|look/.test(k)&&(!direction(k)||active)){
   if(k==='roll_back'){arc(x+47*d*u,y,29*u,t*1.57*d,t*1.57*d+d*4.57,col);continue}
   const dir=/drop|out|cool|prep/.test(k)?1:-1,l=x+48*u*d
   for(let j=0;j<2;j++){
    const v=y+dir*(8+wave*14-j*14)
    if(k==='chestOpen')line([[l-d*j*14,v-13],[l+11*d-d*j*14,v],[l-d*j*14,v+13]],col)
    else line([[l-11,v-dir*10],[l,v],[l+11,v-dir*10]],col)
   }
   if(k==='shrug_drop')ring(x,y,28*u+wave*13,10*u,col)
  }
  if(/^wrist(Up|Down)/.test(k)){const sign=k==='wristUp'?-1:1;line([[ax+d*39,ay-33],[ax+d*50,ay-33+sign*11],[ax+d*61,ay-33]],col)}
  if(/^wrist(Roll|Reverse)/.test(k))arc(ax,ay-28*u,64*u,q.motion.wrist,q.motion.wrist+(k.endsWith('Reverse')?-4.6:4.6),col)
 }
 if(p.track===1){
  const [x,y]=pos.Spine||[q.x,q.y+40*u],power=/k_hold|squeeze/.test(k)
  ring(x,y-42*u,(power?81+16*wave:56+5*wave)*u,(power?22:14)*u,power?gold:mint)
 }
 const inset=$('detail'),hand=p.track===2
 inset.hidden=!(p.track===3||hand&&s.handsBusy)
 if(!inset.hidden){
  const side=direction(k)>0?'Left':'Right'
  const [x,y]=pos[side+(hand?'Hand':'Foot')],world=$('world'),z=world.width/innerWidth
  const pairFeet=!hand&&!/^(march|circle|knee)/.test(k)
  const r=u*(hand?48:78),cx=k==='prayerPress'?q.x:x-(hand?0:9)*u,cy=y-(hand?20:-6)*u
  const target=inset.firstElementChild,h=target.clientWidth,ctx=context(target,h,h)
  if(pairFeet){
   // Use a single optical centre for both feet so a raised toe never appears twice.
   const [a,b]=pos.RightFoot,[c,d]=pos.LeftFoot,radius=95*u
   ctx.drawImage(world,((a+c)/2-10*u-radius)*z,((b+d)/2+4*u-radius)*z,radius*2*z,radius*2*z,0,0,h,h)
  }else if(k.startsWith('altHand')){
   for(const [i,key] of ['Right','Left'].entries()){
    const [a,b]=pos[key+'Hand']
    const scale=u*77
    ctx.drawImage(world,(a-scale*.5)*z,(b-26*u-scale)*z,scale*z,scale*2*z,i*h/2,0,h/2,h)
   }
   ctx.fillStyle='#ffffff61';ctx.fillRect(h/2,0,1,h)
  }else{
  ctx.drawImage(world,(cx-r)*z,(cy-r)*z,r*z*2,r*z*2,0,0,h,h)
  ctx.drawImage(el,(cx-r)*el.width/innerWidth,(cy-r)*el.height/innerHeight,2*r*el.width/innerWidth,2*r*el.height/innerHeight,0,0,h,h)
  }
  inset.lastElementChild.textContent=hand?tr('手腕特写','Wrists'):tr('脚踝特写','Ankles')
 }
}
