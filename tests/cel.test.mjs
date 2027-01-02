import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {avatar} from '../src/avatar.js'
import {lobbyMotion} from '../src/motion.js'
import {Vector3} from 'three'

test('Cel rigs · separate cuts, blink, smile, effort, FEVER, breathing and hair springs',async()=>{
 for(const name of ['luna','alto']){
  const {mesh,group,bones,pose}=await avatar(fs.readFileSync('assets/'+name+'.glb').buffer)
  const hair=name==='luna'?['Ponytail','Ponytail02','Ponytail03']:['Fringe']
  const m=lobbyMotion(0,0,0)
  const draw=(ms,suit=0,fever=false)=>{
   pose({skin:0,suit,track:0},0,{code:'sit'},0,{motion:m,ms,fever})
   group.updateMatrixWorld(true)
   return bones.Chest.getWorldPosition(new Vector3()).y
  }
  const sets=new Set()
  for(let i=0;i<4;i++){
   draw(0,i)
   sets.add(mesh.geometry.index.count)
   const parts=new Set(Array.from(mesh.geometry.index.array,j=>Math.floor(Math.round(mesh.geometry.attributes.color.getW(j)*255)/40)))
   assert.deepEqual(parts,new Set([0,i+1]))
  }
  assert.equal(sets.size,4)
  const rest=hair.map(k=>bones[k].quaternion.clone())
  const lo=draw(0)
  assert.ok(draw(930)-lo>.04)
  assert.ok(mesh.morphTargetInfluences[1]>.5)
  draw(1840);assert.equal(mesh.morphTargetInfluences[0],1)
  m.arms[0].punch=1
  for(let i=1;i<=15;i++)draw(1840+16*i)
  assert.equal(mesh.morphTargetInfluences[0],0)
  assert.ok(mesh.morphTargetInfluences[2]>.8)
  for(const [i,k] of hair.entries())assert.ok(bones[k].quaternion.angleTo(rest[i])>.01)
  m.arms[0].punch=0
  draw(2100,0,true);assert.equal(mesh.morphTargetInfluences[2],1)
 }
})

test('Cel panel · style migration, all coaches, outfits and accessory options',async t=>{
 const browser=await chromium.launch({channel:'chrome'})
 t.after(()=>browser.close())
 const page=await browser.newPage({offline:true,locale:'en-US',viewport:{width:390,height:844}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.goto(pathToFileURL('release/plugin/panel.html').href)
 const key='breaking-beat.preferences'
 for(const skin of [0,1,2,3,-1,1.2]){
  await page.evaluate(([key,skin])=>localStorage.setItem(key,JSON.stringify({skin,looks:{1:{skin:88,suit:3}}})),[key,skin])
  await page.reload();await page.evaluate(()=>beat.ready)
  assert.deepEqual(await page.evaluate(()=>[beat.p.skin,beat.p.looks[1].skin]),[[0,1,2].includes(skin)?skin:0,0])
 }
 await page.waitForFunction(()=>beat.probe()?.bones)
 const rows=await page.evaluate(async()=>{
  const click=id=>document.getElementById(id).click()
  const choose=(key,v)=>document.querySelector('[data-k='+key+'][value="'+v+'"]').click()
  const rows=[]
  for(let male=0;male<2;male++){
   click('coach');choose('male',male);click('close');click('dress')
   for(let suit=0;suit<4;suit++){
    choose('suit',suit)
    for(let head=0;head<4;head++){
     const skin=head%3,hands=(head+1)%3,shoes=head%2,halo=1-shoes
     const selection={skin,head,hands,shoes,halo}
     for(const [key,v] of Object.entries(selection))choose(key,v)
     await new Promise(requestAnimationFrame)
     const expected={male,suit,...selection}
     if(Object.entries(expected).some(([key,v])=>beat.p[key]!==v))throw Error('Selection mismatch')
     if(!beat.probe().bones||document.querySelector('#halo').hidden===!!halo||document.querySelector('#world').getContext('webgl2').getError())throw Error('Stage mismatch')
     rows.push(expected)
    }
   }
   click('close')
  }
  return rows
 })
 assert.equal(rows.length,32)
 assert.deepEqual(errors,[])
})
