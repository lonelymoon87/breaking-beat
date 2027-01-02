import {storeMedia} from './store.mjs'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
import sharp from 'sharp'
import {TRACKS,STUDIOS} from '../src/catalog.js'
import {brand,coaches} from '../src/brand.js'

import {restoreAssets} from './restore-assets.mjs'
restoreAssets()
const read=p=>fs.readFileSync(p,'utf8'),base=p=>fs.readFileSync('assets/'+p).toString('base64')
const webOnly=process.argv.includes('--web-only')
// Keep private npm metadata consistent with the name and version shown by Orca.
if(!webOnly)for(const path of ['package.json','package-lock.json']){
 const pkg=JSON.parse(read(path))
 for(const root of [pkg,pkg.packages?.['']].filter(Boolean)){
  root.name=brand.pluginId;root.version=brand.version
 }
 const json=JSON.stringify(pkg,null,2)+'\n'
 if(json!==read(path))fs.writeFileSync(path,json)
}
const dir='release/plugin',web='release/web'
for(const path of webOnly?[web]:[dir,web,'proof'])fs.mkdirSync(path,{recursive:true})
const template=(s,escape)=>s.replace(/{{(\w+)}}/g,(_,k)=>escape(brand[k]))
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const page=template(read('src/index.html'),escape).replace('/*STYLE*/',()=>read('src/style.css'))
const raw=(await build({entryPoints:['src/app.js'],bundle:true,minify:true,write:false,plugins:[{
 name:'runtime-beats',setup(b){
  b.onLoad({filter:/beats\.json$/},({path})=>{
   const measured=JSON.parse(read(path))
   if(measured.length!==TRACKS.length||TRACKS.some(({id,source,slot},i)=>id!==i||measured[i].id!==i||source!==measured[i].name||!Number.isInteger(slot)||slot<0||slot>=12))throw Error('Track registration / beat mismatch')
   // Leave audit-only per-beat arrays in the source tree.
   return {loader:'json',contents:JSON.stringify(measured.map(({id,bpm,phase,duration})=>({id,bpm,phase,duration})))}
  })
 }
}]})).outputFiles[0].text
const license='<!--'+read('node_modules/three/LICENSE')+read('node_modules/meshoptimizer/LICENSE.md')+'-->'
const domain='beat.lonelymoon.app',url='https://'+domain+'/'
const title=brand.enName+' · '+brand.zhName+' '+brand.version
const description=brand.taglineZh+'。 '+brand.taglineEn+' Free 3D desk workout & 5-key rhythm game with coaches Cindy & James, 24 original tracks, desktop & mobile support, zero tracking.'
const social={title,description,image:url+'og-cover.jpg','image:alt':'Breaking Beat 3D desk rhythm workout cover'}
function tags(attribute,prefix,values){
 return Object.entries(values).map(([key,value])=>`<meta ${attribute}="${prefix}${key}" content="${escape(value)}" />`).join('\n')
}
const webHead=[
 '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><meta name="theme-color" content="#191431">',
 `<link rel="canonical" href="${url}" />`,
 tags('name','',{description}),
 tags('property','og:',{type:'website',site_name:'Breaking Beat',url,...social,'image:width':'1600','image:height':'1000'}),
 tags('name','twitter:',{card:'summary_large_image',...social})
].join('\n')
// Run before the main bundle arrives. Resolve saved choices first to avoid
// fetching the default model and studio when the player selected others.
function preload(models,images){
 let p
 try{p=JSON.parse(localStorage.getItem('breaking-beat.preferences'))}catch{}
 const id=p?.male??p?.coach??p?.coachId
 const coach=Number([1,'1',true,'alto'].includes(id))
 const bg=Number.isInteger(p?.bg)&&images[p.bg]?p.bg:[1,2,0][p?.tier]??2
 function link(as,href,priority){
  const el=document.createElement('link')
  el.rel='preload';el.as=as;el.href=href;el.fetchPriority=priority
  if(as==='fetch')el.crossOrigin='anonymous'
  document.head.append(el)
 }
 // WebKit issues another transfer for fetch() while a fetch preload is
 // in flight. Hand its response stream to the loader instead.
 if(navigator.vendor==='Apple Computer, Inc.'){
  const url=new URL(models[coach],document.baseURI).href
  const controller=new AbortController()
  const response=fetch(url,{signal:controller.signal,priority:'high'})
  response.catch(()=>{}) // the loader handles a rejection after the bundle arrives
  window.beatCoachRequest={url,response,controller}
 }else link('fetch',models[coach],'high')
 link('image',images[bg],'low')
}
function html(assets){
 const hints=assets.web?`<script>(${preload})(${JSON.stringify(assets.models)},${JSON.stringify(assets.images)})</script>`:''

 const doc=assets.web?page.replace('<!--INTRO-->',template(read('src/intro.html'),escape)).replace(/<meta name="description"[^>]*><!--WEB-->/,()=>hints+webHead.replace('icon-192.png',icons[0].src)):page.replace('<!--WEB-->','').replace('<!--INTRO-->','')
 return doc.replace('/*CODE*/',()=>('const ASSETS='+JSON.stringify(assets)+';'+raw).replace(/<\/script/gi,'<\\/script'))+license
}
const backgrounds=STUDIOS.map(({asset})=>'stage-'+asset+'.webp')
const shared={portraits:coaches.map(({modelKey})=>'data:image/webp;base64,'+base('coach-'+modelKey+'.webp')),models:coaches.map(({modelKey})=>base(modelKey+'.glb')),images:backgrounds.map(n=>'data:image/webp;base64,'+base(n))}
const files=TRACKS.map(({id})=>id+'.mp3')
if(!webOnly){
 const songs=files.map(base),lobby=base('lobby-bgm.mp3')
 fs.writeFileSync('release/index.html',html({...shared,lobby,songs}))
 fs.writeFileSync(dir+'/panel.html',html({...shared,lobby:'',songs:[]}))
 fs.writeFileSync(dir+'/lobby-bgm.js','ASSETS.lobby='+JSON.stringify(lobby))
 songs.forEach((b,i)=>fs.writeFileSync(dir+'/track-'+i+'.js','ASSETS.songs['+i+']="'+b+'"'))
}
fs.mkdirSync(web+'/audio',{recursive:true})
for(const file of files){
 fs.copyFileSync('assets/'+file,web+'/audio/'+file)
 fs.rmSync(web+'/'+file,{force:true})
}
// Binary web models keep both coaches in the first-load budget without base64 overhead.
const models=coaches.map(({modelKey})=>modelKey+'.glb')
for(const file of models)fs.copyFileSync('assets/'+file,web+'/'+file)
const portraits=coaches.map(({modelKey})=>'coach-'+modelKey+'.webp')
for(const file of [...backgrounds,...portraits,'lobby-bgm.mp3'])fs.copyFileSync('assets/'+file,web+'/'+file)
const fingerprint=name=>name+'?v='+createHash('sha256').update(fs.readFileSync(web+'/'+name)).digest('hex').slice(0,24)
if(!webOnly){
 fs.copyFileSync('LICENSE',dir+'/LICENSE')
 // A patch release can reuse the approved screenshots instead of resampling animation frames.
 if(process.env.RELEASE_ARTWORK_DIR){
  fs.mkdirSync(dir+'/assets',{recursive:true})
  for(const name of ['cover.jpg','icon.png','shot-home.jpg','shot-workout-en.jpg','shot-workout-zh.jpg','shot-rhythm.jpg']){
   fs.copyFileSync(process.env.RELEASE_ARTWORK_DIR+'/'+name,dir+'/assets/'+name)
  }
 }else await storeMedia(dir)
}
// Detach the broad MP3 rule before setting the nested audio rule:
// Cloudflare joins values for overlapping paths.
const immutable='public, max-age=31536000, immutable'
const headers=['/','/index.html','/manifest.webmanifest','/*.glb','/*.webp','/*.mp3','/*.png','/audio/*.mp3'].map(path=>{
 const value=path==='/'||path==='/index.html'?'public, max-age=0, must-revalidate':
  path==='/manifest.webmanifest'?'public, max-age=3600':immutable
 return path+'\n'+(path.startsWith('/audio/')?'  ! Cache-Control\n':'')+'  Cache-Control: '+value+'\n'
})
fs.writeFileSync(web+'/_headers',headers.join('\n'))
fs.writeFileSync(web+'/CNAME',domain+'\n')
fs.writeFileSync(web+'/.nojekyll','')
// Chrome captures animated scenes. Prefer the frozen release artwork when available.
const artwork=(webOnly&&fs.existsSync('plugin/assets')?'plugin':dir)+'/assets/'
fs.copyFileSync(artwork+'cover.jpg',web+'/og-cover.jpg')
const icons=[]
for(const size of [192,512]){
 const src='icon-'+size+'.png'
 await sharp(artwork+'icon.png').resize(size).png({palette:true}).toFile(web+'/'+src)
 icons.push({src:fingerprint(src),sizes:size+'x'+size,type:'image/png'})
}
fs.writeFileSync(web+'/index.html',html({web:true,site:{author:'@lonelymoon87'},
 portraits:portraits.map(fingerprint),models:models.map(fingerprint),modelBytes:models.map(n=>fs.statSync(web+'/'+n).size),
 images:backgrounds.map(fingerprint),songs:files.map(f=>fingerprint('audio/'+f)),lobby:fingerprint('lobby-bgm.mp3')}))
const {zhName,enName,taglineZh,taglineEn,pluginId}=brand
const manifest={id:'./',name:enName+' · '+zhName,short_name:enName,description:taglineZh+' '+taglineEn,lang:'en',start_url:'./',scope:'./',display:'standalone',theme_color:'#191431',background_color:'#191431',icons}
fs.writeFileSync(web+'/manifest.webmanifest',JSON.stringify(manifest,null,2))
if(!webOnly){
 const plugin=JSON.parse(template(read('src/orca-plugin.template.json'),s=>JSON.stringify(s).slice(1,-1)))
 fs.writeFileSync(dir+'/orca-plugin.json',JSON.stringify(plugin,null,2))
 for(const op of ['validate','inspect']){
  const reply=execFileSync('orca',['plugin',op,dir,'--json'],{encoding:'utf8'})
  fs.writeFileSync('proof/'+op+'.json',reply)
  const {result}=JSON.parse(reply)
  if(!result.valid||result.errors.length)throw Error(JSON.stringify(result.errors))
  if(op==='inspect'){
   const {execution,capabilities}=result.plugin.grants
   if(execution!=='sandboxed-ui'||capabilities.map(c=>c.kind).sort().join()!=='agent:read,storage:own')throw Error('unexpected grants')
   if(result.plugin.pluginKey!=='local.'+pluginId||!result.contentHash?.match(/^[0-9a-f]{64}$/))throw Error('plugin key/hash')
   const sha=execFileSync('/usr/bin/shasum',['-a','256',...fs.readdirSync(dir,{recursive:true}).filter(n=>fs.statSync(dir+'/'+n).isFile()).sort()],{cwd:dir,encoding:'utf8'})
   const installer=template(read('scripts/installer.zsh'),s=>s.replaceAll("'","'\\''"))
   fs.writeFileSync('release/安装并打开.command',installer.replaceAll('HASH_VALUE',result.contentHash).replace('SHA_TABLE',sha.trim()),{mode:0o755})
   console.log(result.contentHash,result.totalBytes)
  }
 }
}
