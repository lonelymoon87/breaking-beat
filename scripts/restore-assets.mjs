// The checked-in Orca panel contains all release media. Parse data only,
// without executing any part of the panel or its song scripts.
import fs from 'node:fs'
import {COACHES,STUDIOS,TRACKS} from '../src/catalog.js'

export function restoreAssets(){
 if(!fs.existsSync('plugin/panel.html'))return
 const read=name=>fs.readFileSync('plugin/'+name,'utf8')
 const shared=JSON.parse(read('panel.html').match(/const ASSETS=(\{.*?\});/s)[1])
 fs.mkdirSync('assets',{recursive:true})
 function save(name,data){
  const path='assets/'+name
  if(!fs.existsSync(path))fs.writeFileSync(path,Buffer.from(data.replace(/^data:image\/webp;base64,/,''),'base64'),{flag:'wx'})
 }
 for(const [i,{modelKey}] of COACHES.entries()){
  save(modelKey+'.glb',shared.models[i])
  save('coach-'+modelKey+'.webp',shared.portraits[i])
 }
 for(const [i,{asset}] of STUDIOS.entries())save('stage-'+asset+'.webp',shared.images[i])
 const audio=name=>{
  const script=read(name+'.js')
  return JSON.parse(script.slice(script.indexOf('=')+1))
 }
 for(const {id} of TRACKS)save(id+'.mp3',audio('track-'+id))
 save('lobby-bgm.mp3',audio('lobby-bgm'))
}
