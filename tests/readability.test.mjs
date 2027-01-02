import {chromium} from 'playwright'
import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import {shortName,badge} from '../src/cues.js'

const {routines}=JSON.parse(fs.readFileSync('docs/choreo-blueprint.json'))
const obsolete=new RegExp(['护 眼','温 敷','眨 眼','远 眺','追 光','闭 眼','眼 球','静 敷','eye hand','palm ing','eyes Closed','gaze _'].map(s=>s.replace(' ','')).join('|'))
test('交付包、蓝图与文案只含现行训练项目',()=>{
 for(const path of fs.readdirSync('.',{recursive:true}).filter(n=>!/^([.]tmp|node_modules)\//.test(n)&&/\.(html|js|css|md|json|mjs|txt|command|py)$/.test(n))){
  const text=fs.readFileSync(path,'utf8')
  assert.equal(obsolete.test(text),false,path)
  if(/^release\/.*html$/.test(path))assert.equal(obsolete.test(text.replace(/\\u([0-9a-f]{4})/gi,(_,n)=>String.fromCharCode(parseInt(n,16)))),false,path)
 }
 assert.ok(routines.slice(6,9).every(r=>r.id==='arms'))
 for(const s of routines.flatMap(r=>r.segments)){
  assert.match(shortName(s),/^.{2,3}$/u)
  assert.notEqual(badge(s),badge(null),s.code)
  assert.ok(s.name.length>=2&&s.name.length<=4)
 }
})

test('宽窄双端 · 实绘动作卡、短标签、两拍换组与保持读数',{timeout:120000},async()=>{
 const b=await chromium.launch({channel:'chrome'})
 const stats=[],errors=[]
 try{
  for(const [width,height,file] of [[1280,800,'index.html'],[360,760,'plugin/panel.html']]){
   const page=await b.newPage({locale:'zh-CN',viewport:{width,height},offline:true})
   page.on('pageerror',e=>errors.push(e.message))
   page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
   await page.addInitScript(()=>{
    const proto=CanvasRenderingContext2D.prototype,fill=proto.fillText,clear=proto.clearRect
    proto.clearRect=function(...args){if(this.canvas.id==='rail')window.texts=[];return clear.apply(this,args)}
    proto.fillText=function(t,x,y,...rest){
     if(this.canvas.id==='rail')texts.push({t:String(t),x,y,w:Math.min(this.measureText(t).width,rest[0]??Infinity)})
     return fill.call(this,t,x,y,...rest)
    }
   })
   await page.goto(pathToFileURL('release/'+file).href);await page.evaluate(()=>beat.ready)
   const row=await page.evaluate(async()=>{
    const $=id=>document.getElementById(id),frame=()=>new Promise(requestAnimationFrame)
    const check=(ok,label)=>{if(!ok)throw Error(innerWidth+' '+label)}
    const rect=el=>el.getBoundingClientRect()
    const disjoint=(a,b)=>a.right<=b.left||a.left>=b.right||a.bottom<=b.top||b.bottom<=a.top
    const titles=[...document.querySelectorAll('.track span')].map(el=>el.firstChild.textContent)
    const original=beat.sound.displayTime;const stats={width:innerWidth,titles,actions:0,changes:0}
    for(let id=0;id<12;id++){
     for(const [k,v] of [['track',Math.floor(id/3)],['tier',id%3]])document.querySelector('[data-k="'+k+'"][value="'+v+'"]').click()
     $('start').click()
     for(let j=0;beat.state.view!=='play';j++){check(j<240,'play timeout');await frame()}
     const c=beat.state.c
     const draw=async n=>{beat.sound.displayTime=()=>c.when(n);await frame()}
     if(id===8){
      await draw(13.99);check($('change').hidden,'early')
      await draw(14);check($('warning').textContent==='马上换 · 收肘回正'&&$('ticks').textContent==='2'&&!$('change').hidden,'two beats')
      await draw(15.01);check($('ticks').textContent==='1','one beat')
      await draw(16);check($('change').hidden,'late')
     }
     for(const s of c.segments){
      await draw(s.startBeat+.07)
      stats.actions++
      check($('action').textContent===s.name,s.name)
      check(($('verb').textContent==='保持')===(s.kind==='hold'),'hold dial '+s.code)
      check(Math.abs(parseFloat($('time').textContent)-(s.beats-.07)*c.step)<.051,'duration '+s.code)
      check(s.beats>=4?/^.{4,6}$/.test($('cue').textContent):!$('cue').textContent,'breath')
      stats.now=parseFloat(getComputedStyle($('action')).fontSize)
      stats.next=parseFloat(getComputedStyle($('next')).fontSize)
      stats.badge=parseFloat(getComputedStyle($('icon')).width)
      check(texts.some(({t,x})=>Math.abs(x-innerWidth*(innerWidth<760?.185:.22))<18&&/^. [\u4e00-\u9fff]{2,3}$/u.test(t)),'rail '+s.code)
      if(s.kind==='hold')check(texts.some(({t})=>t.startsWith(s.name+' · ')&&t.includes('s')),'hold')
      if(s.change){
       await draw(s.startBeat-1.93)
       check(!$('change').hidden&&$('warning').textContent.endsWith(s.name)&&texts.some(a=>a.t==='换招'),'phrase '+s.code)
       stats.changes++
      }
      const nodes=['action','cue','icon','next','nextIcon','dial','change','detail','rail'].map($).filter(n=>!n.hidden&&n.offsetHeight)
      for(const [i,node] of nodes.entries()){
       const a=rect(node)
       check(a.left>=-.5&&a.right<=innerWidth+.5&&a.bottom<=innerHeight+.5&&node.scrollWidth<=node.clientWidth+1,'overflow '+node.id)
       for(const other of nodes.slice(i+1))check(disjoint(a,rect(other)),'collision '+node.id+' '+other.id)
      }
      check(document.documentElement.scrollWidth===innerWidth&&document.documentElement.scrollHeight===innerHeight,'viewport')
      for(const {t,x,w} of texts)check(x>=w/2-.5&&x+w/2<=innerWidth+.5,'clipped '+t)
     }
     beat.sound.displayTime=original;$('pause').click();$('home').click()
    }
    return stats
   })
   assert.deepEqual(row.titles,['肩颈','核心与盆底肌','手臂与手腕','腿部与脚踝'])
   assert.ok(row.now>=(width===360?22:32)&&row.next>=(width===360?16:20)&&row.badge>=48)
   stats.push(row);await page.close()
  }
  assert.deepEqual(errors,[])
 }finally{await b.close();fs.writeFileSync('proof/readability.json',JSON.stringify({stats,errors},null,2))}
})
