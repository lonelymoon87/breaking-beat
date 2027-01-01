import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const log=[]
const b=await chromium.launch({channel:'chrome'})
try{
 for(const locale of ['en-US','zh-CN']){
 const p=await b.newPage({locale,offline:true})
 await p.addInitScript(()=>{
  const NativeDate=Date
  window.d=0
  window.Date=class extends NativeDate {constructor(...args){super(...(args.length?args:[2027,0,1+d]))}}
  window.orca={on(){},host:{async call(m){if(m==='agents.list')return {agents:[]};return {}}}}
 })
 await p.goto(pathToFileURL('release/plugin/panel.html').href);await p.evaluate(()=>beat.ready)
 for(const [width,height] of [[360,760],[390,844],[1280,800],[844,390]]){
  await p.setViewportSize({width,height})
  for(const invite of [false,true]){
   const issues=await p.evaluate(invite=>{
    const issues=new Set()
    for(let i=0;i<24;i++){
     window.d=i
     for(const [k,v] of [['track',Math.floor(i%12/3)],['tier',i%3],['song',i]])document.querySelector('[data-k='+k+'][value="'+v+'"]').click()
     if(invite){document.querySelector('#invite').hidden=false;document.querySelector('#elapsed').textContent='1 Agent · 120s'}
     for(const e of document.querySelectorAll('.panel,button,header,.tags')){
      if((innerHeight>440&&e.scrollHeight>e.clientHeight+1)||e.scrollWidth>e.clientWidth+1)issues.add((e.id||e.className)+' '+(e.scrollHeight-e.clientHeight)+' '+(e.scrollWidth-e.clientWidth))
     }
    }
    return [...issues]
   },invite)
   log.push([locale,width,invite,JSON.stringify(issues)].join(' '))
   assert.deepEqual(issues,[],locale+' '+width+' '+invite)
  }
 }
 await p.close()
 }
}finally{
 await b.close()
 fs.writeFileSync('proof/catalog-layout.txt',log.join('\n')+'\n')
}
