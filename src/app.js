import {loadingTips} from './loading.js'
import {t as tr,english,artStyles,setLanguage,systemLanguage,action,summaries} from './locale.js'
import {OUTFITS,ACCESSORIES,STUDIOS,TRACKS,TRACK_GROUPS,selectedId,available} from './catalog.js'
import {brand,coaches} from './brand.js'
import {observeAgents} from './agents.js'
import {motion,lobbyMotion,ease} from './motion.js'
import {stage} from './stage.js'
import {coachLoader} from './coaches.js'
import {audio} from './audio.js'
import {emptyStats,migrate,record,statsPanel,backup,parseBackup,dateString} from './stats.js'
import {daily,lanes,bindings,hitWindow,display,chart,locate,Round,clamp} from './engine.js'
import bp from '../docs/choreo-blueprint.json'
import data from '../charts/beats.json'
import {badge} from './cues.js'
import {rail,effects,color} from './rhythm.js'
import {deadline} from './deadline.js'
import {poster} from './graphics.js'
const $=id=>document.getElementById(id),host=window.orca?.host,key=brand.pluginId+'.preferences'
const defaults=()=>({lang:systemLanguage(),manualLanguage:false,muted:false,track:0,tier:1,game:0,male:0,skin:0,suit:0,head:1,hands:1,shoes:0,halo:1,beatStyle:1,bg:3,lobby:true,volume:78,click:68,offset:0,tracksBySlot:{},unlocks:{},quests:{},looks:{},...emptyStats(),cooldown:30,best:{},reviews:{},starDay:'',invite:true,lastInvite:0})
const p=defaults()
let pose,focusAt=-Infinity
let queue=Promise.resolve(),storageReady=false
const save=(data=p)=>{
 const value=structuredClone(data)
 const write=queue.then(()=>{
  if(!storageReady)throw Error('Unreadable preferences')
  return host?host.call('storage.set',{key,value}):localStorage.setItem(key,JSON.stringify(value))
 })
 queue=write.catch(()=>{
  $('toast').textContent=tr('无法保存，请检查本机存储空间。','Could not save. Check local storage.')
  $('toast').hidden=false
 })
 return write
}
const sound=audio(ASSETS),routines=bp.routines
let tiers,names
const catalogLabel=item=>tr(item.zh,item.en)
const songTitle=id=>catalogLabel(TRACKS[id])
const slot=()=>p.track*3+p.tier
const pressed=new Map()
function mixer(open){
 $('quick').hidden=!open
 $('mix').setAttribute('aria-expanded',String(open))
 if(open)$('toast').hidden=true
}
function levels(){
 const muted=p.muted,mute=$('mute')
 mute.setAttribute('aria-pressed',String(muted))
 mute.lastChild.textContent=muted?tr('已静音','Muted'):tr('声音','Sound')
 mute.title=(muted?tr('取消静音','Unmute'):tr('静音','Mute'))+' · M'
 mute.setAttribute('aria-label',mute.title)
 for(const el of $('quick').querySelectorAll('input')){
  const k=el.dataset.level
  el.parentNode.firstChild.textContent=k==='volume'?tr('音乐音量','Music'):tr('提示音音量','Beat Cue')
  el.previousElementSibling.value=p[k]+'%'
  el.value=p[k]
  if($('v'+k)){
   $('v'+k).textContent=p[k]
   document.querySelector('[data-range='+k+']').value=p[k]
  }
 }
 for(const [id,on] of [['toggleLobby',p.lobby],['toggleMute',muted]]){
  const el=$(id)
  if(el){el.setAttribute('aria-checked',String(on));el.lastChild.textContent=on?tr('已开启','On'):tr('已关闭','Off')}
 }
 sound.mute(p)
}
function toggleMute(){
 p.muted=!p.muted;levels();lobby();save()
 $('toast').textContent=p.muted?tr('已静音 · M 恢复','Muted · M to unmute'):tr('已恢复声音','Sound on')
 $('toast').hidden=!$('quick').hidden;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,1200)
}
function waitingRoom(){return !paused&&!preparing&&view!=='play'&&view!=='pause'}
function language(){
 setLanguage(p.lang)
 tiers=tr(['慢速舒展','标准跟练','快速挑战'],['Easy Stretch','Steady Groove','Power Beat'])
 names=tr(['肩颈','核心与盆底肌','手臂与手腕','腿部与脚踝'],['Neck & Shoulders','Core & Pelvic Floor','Arms & Wrists','Legs & Ankles'])
 $('coach').textContent=tr('教练','Coach')
 $('title').textContent=tr(brand.zhName,brand.enName)
 $('musicLabel').textContent=tr('背景音乐','Background Music')
 $('dress').textContent=tr('装扮','Style')
 $('tagline').textContent=tr(brand.taglineZh,brand.taglineEn)
 $('stats').textContent=tr('记录','Stats')
 $('config').textContent=tr('设置','Settings')
 $('pause').textContent=tr('暂停 Ⅱ','Pause Ⅱ')
 $('lobby').dataset.state=''
}
const icons=['M16 5a5 5 0 1 0 0 10 5 5 0 1 0 0-10 M13 16v4l-9 3v5 M19 16v4l9 3v5 M8 6l-4 4 4 4','M16 26C-11 10 10 0 16 12 22 0 43 10 16 26 M6 17h6l2-4 4 8 2-4h6','M6 29l1-7-3-9q1-3 4 0l3 3V6q2-4 4 0v6-9q2-3 4 0v9-7q2-3 4 0v9-5q2-3 4 0v9l-6 6v5M8 23h13M8 27h13','M9 4l1 14-4 5q-1 4 4 4h16q4-4-3-5l-6-5 3-13 M10 14h7 M21 11l4 4 4-4']
let view='home',draw,round,c,paused,loop=-1,lastQuality,actual,completed,started,phase=0,sessionStart=0,selection=-1
const theme=()=>p.bg===3?[1,2,0][p.tier]:p.bg
const info=()=>data[selectedId(p)],routine=()=>routines[slot()]
const label=(a,b='')=>'<div class="label">'+a+'<em>'+b+'</em></div>'
const btn=(id,name,cls='')=>'<button id="'+id+'" class="'+cls+'">'+name+'</button>'
const choices=(k,list,values=list.map((_,i)=>i),extra='')=>'<div class="choices '+extra+'">'+list.map((n,i)=>'<button data-k="'+k+'" value="'+values[i]+'" class="'+(p[k]===values[i]?'active':'')+'" '+(extra?' style="background-image:url('+ASSETS.images[values[i]]+')!important"':'')+'>'+n+'</button>').join('')+'</div>'
const intro=$('intro')
const listen=sound.preview
const listenLabel=on=>on?tr('停止试听','Stop preview'):tr('试听','Preview')
function songPicker(){
 const ids=TRACK_GROUPS[p.track][p.tier]
 return '<div class="songs">'+ids.map(id=>{
  const track=TRACKS[id],title=catalogLabel(track),hint=listenLabel(false)
  return `<div class="song">
   <button data-k="song" value="${id}" aria-pressed="${info().id===id}"><b>${title}</b><small>${tr(track.styleZh,track.styleEn)} · ${Math.round(data[id].bpm)} BPM</small></button>
   <button data-preview="${id}" aria-label="${hint} ${title}" title="${hint}" aria-pressed="false" data-state="idle"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/><circle class="sweep" cx="20" cy="20" r="18" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg><span>▶</span></button>
  </div>`
 }).join('')+'</div>'
}
function listenButtons(){
 for(const button of document.querySelectorAll('[data-preview]')){
  const id=+button.dataset.preview,on=listen.id===id
  const loading=on&&!listen.live
  button.dataset.state=loading?'loading':on?'playing':'idle'
  button.title=loading?tr('取消加载','Cancel loading'):listenLabel(on)
  button.setAttribute('aria-label',button.title+' '+songTitle(id))
  button.setAttribute('aria-pressed',String(on))
  button.lastChild.textContent=loading?'×':on?'■':'▶'
  button.querySelector('.sweep').setAttribute('stroke-dashoffset',loading?68:100)
 }
}
function endPreview(failed=false){
 listen.stop()
 listenButtons()
 lobby(.4)
 if(failed){
  $('toast').textContent=tr('试听加载失败，请重试','Preview unavailable. Try again.')
  $('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2000)
 }
}
function togglePreview(id){
 if(view!=='home'||away||document.hidden)return
 if(listen.id===id)return endPreview()
 p.tracksBySlot[slot()]=id
 $('toast').hidden=true
 listen.start(info(),p,endPreview,listenButtons)
 p.muted=false
 levels();save();musicButton()
 for(const el of document.querySelectorAll('[data-k=song]'))el.setAttribute('aria-pressed',String(+el.value===id))
 $('duration').textContent=durationLabel()
 document.querySelector('.preview').outerHTML=preview()
 listenButtons()
}
const durationLabel=()=>Math.round(info().duration)+tr(' 秒','s')
function drawer(title){
 return '<div class="split"><h2>'+title+'</h2>'+btn('close',tr('完成 ✓','Done ✓'),'active')+'</div>'
}
function coachPanel(){
 return drawer(tr('教练','Coach'))+'<div class="grid trainers">'+coaches.filter(available).map(c=>
  '<button data-k="male" value="'+c.id+'" aria-pressed="'+(p.male===c.id)+'"><img src="'+ASSETS.portraits[c.id]+'" alt="" width="56" height="56"><b>'+c.name+'</b><small>'+tr(c.bioZh,c.bioEn)+'</small></button>'
 ).join('')+'</div>'
}
function stylePanel(){
 const studios=STUDIOS.filter(available)
 const accessory=a=>'<div>'+label(catalogLabel(a))+choices(a.key,a.options.map(pair=>tr(...pair)))+'</div>'
 return drawer(tr('装扮','Style')+' · '+coaches[p.male].name)+
  label(tr('画风','Art style'))+choices('skin',artStyles.map(pair=>tr(...pair)))+
  label(tr('服装','Outfits'))+'<div class="grid">'+OUTFITS.filter(available).map(o=>
   '<button data-k="suit" value="'+o.id+'" class="'+(p.suit===o.id?'active':'')+'"><i class="swatch" style="background:linear-gradient(125deg,'+o.colors+')"></i>'+catalogLabel(o)+'</button>'
  ).join('')+'</div><div class="accessories">'+ACCESSORIES.filter(available).map(accessory).join('')+'</div>'+
  label(tr('场景','Studios'),p.bg===3?tr('自动匹配','Auto'):tr('手动选择','Manual'))+
  choices('bg',studios.map(o=>tr(...o.short)),studios.map(o=>o.id),'backdrops')+
  '<div class="links">'+choices('bg',[tr('跟随曲速切换场景','Match studio to tempo')],[3])+'</div>'
}
function preview(){
 const {chartBeats,segments}=routine()
 const [style,...tags]=english?summaries[slot()]:[routine().style,...routine().tags]
 const bpm=info().bpm,density=Math.round((segments.length-1)*bpm/chartBeats)
 return `<div class="preview" aria-live="polite"><div class="split"><em>${style}</em><small>${tr('约 '+density+' 次换招 / 分',density+' moves/min')}</small></div>
 <div class="tags">${tags.map(t=>'<span>'+t+'</span>').join('')}</div></div>`
}
function musicButton(){
 const el=$('lobby')
 const idle=waitingRoom()&&listen.id===null&&!document.hidden&&!away
 const state=!p.lobby?'off':(!p.volume||p.muted)?'mute':!idle?'paused':
  sound.lobby.live?'on':sound.lobby.loading?'loading':'unlock'
 const mix=$('mix')
 const progress=state==='loading'?sound.lobby.progress:0
 if(el.dataset.state===state&&mix.dataset.muted===String(p.muted)&&mix.dataset.progress===String(progress))return
 mix.dataset.progress=String(progress)
 mix.dataset.muted=String(p.muted)
 const pending=state==='unlock'||state==='loading'
 $('mute').firstChild.textContent=p.muted?'🔇':pending?'🔈':'🔊'
 mix.classList.toggle('unlock',pending)
 mix.dataset.hint=state==='unlock'?(sound.lobby.failed?tr('重试音乐','Retry audio'):tr('▶ 轻点播放','▶ Tap to play')):tr('音乐加载中','Loading audio')+(progress?' '+progress+'%':'…')
 mix.title=state==='unlock'?tr('轻点页面播放背景音乐','Tap anywhere to play background music'):tr('音量调节','Quick volume')
 mix.setAttribute('aria-label',mix.title)
 el.lastChild.textContent=state==='unlock'?tr('点击播放','Play'):state==='loading'?'…':state==='paused'?tr('暂停','Paused'):p.lobby?tr('开','On'):tr('关','Off')
 el.dataset.state=state
 el.firstChild.textContent={off:'×',mute:'−',on:'♫',paused:'Ⅱ',loading:'…',unlock:'▶'}[state]
 el.setAttribute('aria-pressed',String(p.lobby))
 el.title={off:tr('开启背景音乐','Enable Background Music'),mute:tr('背景音乐已静音','Background Music muted'),on:tr('关闭背景音乐','Disable Background Music'),paused:tr('背景音乐已暂停','Background Music paused'),loading:tr('背景音乐加载中','Loading Background Music'),unlock:tr('点击播放背景音乐','Play Background Music')}[state]
 el.setAttribute('aria-label',el.title)
}
function lobby(fade){
 if(!stageReady||intro?.isConnected)return
 if(listen.id!==null||!waitingRoom()||document.hidden||away||!p.lobby||!p.volume||p.muted&&!sound.lobby.live)sound.lobby.stop()
 else sound.lobby.start(p.volume,fade)
 musicButton()
}
const native=typeof window.orca?.on==='function'
let wholeRound=false
let preparing=false,busy=0,busySince=0,inviting=false,finishedAgent=false
function syncInvite(){
 if(!native)return
 const now=Date.now()
 const active=p.invite&&busy>0&&now-busySince>=20000&&!(p.checkins[daily(new Date(now)).key]>=3)
 if(!active||view==='play')inviting=false
 const banner=$('invite')
 if(!banner||document.hidden||away||!$('loading').hidden)return
 if(active&&!inviting&&(!p.lastInvite||now-p.lastInvite>=p.cooldown*60000||now<p.lastInvite)){
  inviting=true
 }
 banner.hidden=!inviting
 if(inviting)$('elapsed').textContent=busy+tr(' 个 Agent · ',busy===1?' agent · ':' agents · ')+Math.max(0,Math.floor((now-busySince)/1000))+tr(' 秒','s')
}
function agentsChanged(count,since){
 if(busy&&!count&&p.invite&&(view==='play'||paused||preparing)){
  finishedAgent=true
  if($('agentDone'))$('agentDone').hidden=false
 }
 busy=count;busySince=since;syncInvite()
}
function todayButton(){
 const d=daily()
 return '<button id="daily" data-day="'+d.key+'"><b>'+(p.starDay===d.key?tr('★ 今日完成','★ Done today'):tr('☆ 今日推荐','☆ Daily pick'))+'</b>'+names[d.track]+' · '+songTitle(d.id)+' ↗</button>'
}
function startTrack(track,tier){
 Object.assign(p,{track,tier});save();start()
}
const reminder=()=>tr('Agent 有新状态 · 练完再看','Agent update · Check after this round')
function setBackground(){
 $('background').style.backgroundImage='url('+ASSETS.images[theme()]+')'
}
function render(next=view){
 const listening=listen.id!==null
 if(listening)listen.stop()
 language()
 view=next;document.body.className=p.game&&view==='play'?'gaming':''
 if(stageReady||!ASSETS.web)setBackground()
 $('mode').textContent=p.game?tr('♫ 音游模式','♫ Rhythm'):tr('◉ 锻炼模式','◉ Workout')
 $('mode').hidden=view!=='home'&&(view!=='play'||loop>=0);$('dress').hidden=!['home','pause'].includes(view);$('coach').hidden=$('config').hidden=$('dress').hidden
 $('stats').hidden=view!=='home'
 $('pause').hidden=view!=='play'
 pressed.clear();mixer(false);levels()
 lobby(listening?.4:undefined)
 let content=''
 if(view==='home'){
  const invite=native?'<div id="invite" hidden><strong>'+tr('趁 Agent 在忙，来动一分钟吧','Agent busy? Take a minute to move.')+'</strong><div><small id="elapsed"></small>'+btn('later',tr('稍后再说','Later'))+btn('accept',tr('开始','Start now'),'active')+'</div></div>':''
  const fresh=!Object.keys(p.checkins).length&&!Object.keys(p.best).length
  const pick=daily().track
  content='<div class="eyebrow"></div><h1></h1>'+todayButton()+invite+'<div class="grid">'+names.map((n,i)=>`<button class="track ${fresh&&pick===i?'suggested':''} ${p.track===i?'active':''}" data-k="track" value="${i}"><i class="glyph" style="--chip:${['#c9b0ff','#ffa7a0','#9cf3e2','#ffda84'][i]}"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[i]}"/></svg></i><span>${n}<small>0${i+1}　${routines[i*3+p.tier].chartBeats} ${tr('拍','beats')}</small></span></button>`).join('')+'</div>'+
   label(tr('选择节奏 · 共 '+TRACKS.length+' 首','Tempo · '+TRACKS.length+' tracks'),'<span id="duration">'+durationLabel()+'</span>')+choices('tier',tiers)+songPicker()+preview()+btn('start',p.game?tr('开始挑战　↗','Start challenge ↗'):tr('开始跟练　↗','Start workout ↗'),fresh?'primary first':'primary')+
   '<div class="links">'+btn('coaches',tr('教练','Coach'))+btn('styles',tr('装扮','Style'))+btn('statsQuick',tr('记录','Stats'))+btn('practice',p.game?tr('操作说明','How to play'):tr('分段练习','Practice'))+'</div>'
 }else if(view==='stats'){
  content=statsPanel(p,names,songTitle)
 }else if(view==='coach'){
  content=coachPanel()
 }else if(view==='wardrobe'){
  content=stylePanel()
 }else if(view==='settings'){
  const toggle=(id,title,on)=>'<button class="toggle" id="'+id+'" role="switch" aria-checked="'+on+'">'+title+'<em>'+ (on?tr('已开启','On'):tr('已关闭','Off'))+'</em></button>'
  const feedback=ASSETS.site&&brand.feedbackUrl.startsWith('https://')?'<a id="feedback" target="_blank" rel="noopener noreferrer">'+tr('移动端 / 微信群体验反馈 ↗','Mobile / WeChat feedback ↗')+'</a>':''
  content='<div class="split"><strong>语言 / Language</strong>'+choices('lang',['中文','English'],['zh','en'])+'</div>'+
   ['volume','click','offset'].map((k,i)=>label([tr('音乐音量','Music Volume'),tr('节拍提示音','Beat Cue Volume'),tr('按键延迟补偿（毫秒）','Input offset · ms')][i],'<span id="v'+k+'">'+p[k]+'</span>'+(i<2?'%':''))+`<input type="range" aria-label="${k}" data-range="${k}" min="${i===2?-150:0}" max="${i===2?150:100}" value="${p[k]}">`).join('')+
   toggle('toggleMute',tr('全局静音','Mute all'),p.muted)+toggle('toggleLobby',tr('背景音乐','Background Music'),p.lobby)+(native?label(tr('Agent 提醒间隔','Agent reminder interval'))+choices('cooldown',tr(['15 分钟','30 分钟','60 分钟','关闭'],['15 min','30 min','60 min','Off']),[15,30,60,0])+'<small class="quiet">'+tr('忙碌满 20 秒提醒，当日满 3 局自动静音','After 20 seconds of work. Silent after 3 sessions today.')+'</small>':'')+feedback+
   '<p class="metric">'+tr('量力而行，感到不适请停下。记录只保存在本机。','Move at your own pace. Stop if it hurts. Your data stays on this device.')+'</p>'+
   '<div class="links">'+btn('reset',tr('清空本地记录','Reset Local Data'))+btn('close',tr('完成','Done'),'active')+'</div>'+
   (ASSETS.site?'<a id="openSource" href="'+brand.repoUrl+'" target="_blank" rel="noopener noreferrer">'+tr('开源项目','Open Source')+' · MIT · GitHub '+ASSETS.site.author+'</a>':'')
 }else if(view==='confirm'){
  content='<h2>'+tr('清空本地记录？','Reset local data?')+'</h2><p class="metric">'+tr('锻炼历史、统计、打卡记录、个人最佳成绩和设置都会被清除，无法恢复。','This permanently deletes your history, stats, check-ins, scores and settings.')+'</p><div class="links">'+btn('cancelReset',tr('取消','Cancel'))+btn('confirmReset',tr('确认清空','Reset now'))+'</div>'
 }else if(view==='practice'||view==='pause'){
  const choose=paused?.i??0
  content='<h2>'+(paused?tr('已暂停 · ','Paused · ')+action(paused):p.game?tr('操作说明','How to play'):tr('选择练习段落','Practice a section'))+'</h2>'+preview()+
   (p.game?'<p class="metric">'+tr('方向键或 WASD 对应箭头，● 按空格。也可轻点打击垫。长条按到尾标过线再松手。下一块同拍时，松开再按。按错、提前松手或连续空敲两次都会断连。攒满 12 格 PERFECT 能量即可进入 FEVER。','Use the arrow keys or WASD and press Space for ●. On mobile, tap the pads. Release at the end marker. If another block starts there, release and press on that beat. A wrong key, an early release or two stray taps in a row break your combo. Each PERFECT fills one of 12 bars. Fill them all for FEVER!')+'</p>':label(tr('选个动作 · 两拍后开始','Pick a move · 2-beat count-in'))+'<select id="pick">'+routine().segments.map((s,i)=>`<option value="${i}" ${choose===i?'selected':''}>${tr((s.startBeat+1)+' 拍','Beat '+(s.startBeat+1))}　${action(s)}</option>`).join('')+'</select>')+
   '<div class="links">'+(!p.game?btn('loop',tr('循环所选段','Loop'))+btn('repeat',tr('重练本段','Practice')):btn('restart',tr('整首重开','Restart')))+'</div><br>'+btn('resume',paused?tr('继续','Resume'):tr('返回','Back'),'primary')+(paused?'<div class="links">'+btn('home',tr('退出本局','Exit'))+'</div>':'')
 }else if(view==='play'){
  content=`<div class="status"><div class="split"><span>${names[p.track]} · ${songTitle(info().id)}</span><em id="percent"></em></div><div class="strip">${c.segments.map(s=>`<i style="flex:${s.duration};--col:${{move:'#ac97ff',reset:'#a1b4e9',breath:'#68cbe8',rest:'#7de6dd',hold:'#d3ff6b',pulse:'#ffae79'}[s.kind]}"></i>`).join('')}</div><small id="counter"></small></div>
   <div id="pulse"><span>${tr('节拍','BEAT')}</span><b id="number"></b><div id="dots"><i></i><i></i><i></i><i></i></div></div>
   <div id="detail" hidden><canvas></canvas><strong></strong></div>
   <div id="count" hidden></div>
   <div class="cards">
    <div class="now"><aside id="change" hidden><i id="upcoming"></i><b id="warning"></b><strong id="ticks"></strong></aside><i id="icon"></i><div><small>${tr('当前动作','NOW')}</small><h2 id="action"></h2><p id="cue"></p></div>
    <div class="dial" id="dial"><div><span id="verb"></span><b id="time"></b></div></div></div>
    <div class="next"><i id="nextIcon"></i><div><small>${tr('下一招','NEXT')}</small><b id="next"></b></div></div>
   </div>
   ${p.game?'<div id="arcade"><span id="combo"></span><b id="score"></b><small id="rank"></small></div>':''}
   <canvas id="rail"></canvas>
   ${p.game?`<div id="deck"><div id="pads">${lanes.map(([key,icon,letter,col],i)=>
    `<button data-pad="${key}" style="--key:${col}" aria-label="${icon} ${letter}"><b>${icon}</b><strong>${letter==='SPACE'?tr('空格',letter):letter}</strong><small>${tr(['左','上','拍','下','右'],['Left','Up','Tap','Down','Right'])[i]}</small></button>`).join('')}</div>
    <div id="padHint">${tr('方向键或 WASD · ● 按空格','Arrows or WASD · Space for ●')}</div></div>`:''}
   ${native?'<small id="agentDone" '+(finishedAgent?'':'hidden')+'>' +reminder()+'</small>':''}`
 }else if(view==='result'){
  const r=round.resultData
  const review=english?(p.game?'Personal best '+r.pb+(r.record?' · New record':'')+' · '+(r.worst?'Most misses '+r.worst[0]+' × '+r.worst[1]:r.full?'Full combo!':'Combo broken'):'Today '+(r.count||0)+' · Streak '+(r.streak||0)):p.game?'个人最佳 '+r.pb+(r.record?' · 新纪录':'')+' · '+(r.worst?'漏拍最多 '+r.worst[0]+' × '+r.worst[1]:r.full?'全连达成！':'连击中断'):'今日打卡 '+(r.count||0)+' · 连续 '+(r.streak||0)+' 天'
  content='<div class="result"><canvas id="poster" width="1080" height="1080" aria-label="'+review+(r.star?tr(' ★ 今日推荐已完成',' ★ Daily pick complete'):'')+' · '+coaches[p.male].name+' · '+songTitle(info().id)+'"></canvas><p>'+(finishedAgent?tr('<em>Agent 有新状态 · 去看看吧</em>','<em>Agent update · Ready to check in?</em>'):tr('每小时起身走动一次，让身体换个姿势。','Stand up and move around every hour.'))+'</p><div class="links">'+btn('home',tr('返回','Back'))+btn('save',tr('保存战报','Save recap'))+btn('restart',tr('再来一局','Play again'),p.game?'active':'')+(!p.game?btn('nextTrack',tr('换个部位','Next area'),'active'):'')+'</div></div>'
 }
 $('ui').innerHTML=['play','result'].includes(view)?content:'<section class="panel '+(view==='wardrobe'?'cloth':view==='stats'?'stats':'')+'">'+content+'</section><div class="tag"><b>'+coaches[p.male].name.toUpperCase()+'</b><small>'+catalogLabel(STUDIOS[theme()])+'　/　'+catalogLabel(OUTFITS[p.suit])+'</small></div>'
 if(view==='home'){
  document.querySelector('.eyebrow').textContent=tr(brand.zhName,brand.enName.toUpperCase())+'　/　'+brand.version
  const h=document.querySelector('h1'),tagline=tr(brand.taglineZh,brand.taglineEn),cut=tagline.indexOf(tr('，','.'))+1
  h.textContent=tagline.slice(0,cut)
  const em=document.createElement('em');em.textContent=tagline.slice(cut);h.append(em)
 }
 if(view==='stats')bindStats()
 if($('feedback'))$('feedback').href=brand.feedbackUrl
 syncInvite()
}
function choose(k,value){
 if(k==='track')focusAt=performance.now()
 if(k==='cooldown'){p.invite=value!==0;inviting=false;if(!value)finishedAgent=false}
 if(k==='lang')p.manualLanguage=true
 if(k==='song')p.tracksBySlot[slot()]=value
 else if(k==='male'){
  const keys=['suit','skin',...ACCESSORIES.map(a=>a.key)]
  p.looks[p.male]=Object.fromEntries(keys.map(key=>[key,p[key]]))
  const look=p.looks[value]??{...defaults(),suit:coaches[value].defaultOutfit}
  for(const key of keys)p[key]=look[key]??defaults()[key]
  p.male=value
  if(!coaches3d.models[value]){
   sound.lobby.defer()
   prepareStage().then(()=>lobby())
  }
 }else p[k]=value
 save();render()
}
async function start(from=-1,cycling=-1,reuse=false){
 if(!$('loading').hidden||!stageReady)return
 if(!paused)finishedAgent=false
 if(view==='home')inviting=false
 preparing=true
 if(listen.id!==null){listen.stop();listenButtons()}
 const loading=$('loading'),transfer=new AbortController()
 loading.hidden=false
 loading.innerHTML='<div class="loadingTip" id="trackTip" hidden></div><span id="audioStatus" role="status"></span><div>'+btn('audioRetry',tr('重试加载','Retry audio'))+btn('audioCancel',tr('取消','Cancel'))+'</div>'
 const retry=$('audioRetry'),cancel=$('audioCancel')
 const tip=loadingTips($('trackTip'))
 tip('track')
 const progress=(value,attempt)=>{
  if(transfer.signal.aborted)return
  $('audioStatus').textContent=(attempt?tr('重试加载','Retrying')+' '+attempt+'/2 · ':'')+tr('正在加载音频…','Loading audio…')+(value?' '+value+'%':'')
 }
 retry.hidden=true;progress(0,0)
 let failed=false
 cancel.onclick=()=>{
  tip();transfer.abort();preparing=false;loading.hidden=true;loading.replaceChildren()
  if(view==='play')home()
  else lobby()
 }
 try{
  c=chart(routine(),info(),p.game)
  const buffer=await sound.prepare(c,transfer,progress)
  if(transfer.signal.aborted)return
  if(!buffer||!stageReady)throw Error('Audio or stage unavailable')
  if(!reuse&&from>=0)c.notes=c.notes.filter(n=>n.s.i>=from&&(cycling<0||n.s.i===cycling))
  if(!reuse){wholeRound=from<0&&cycling<0;round=new Round(c);round.feedback=feedback;actual=0;completed=new Map()}
  else{c.notes=round.c.notes;round.c=c;round.last=null}
  paused=null;loop=cycling
  selection=from
  sessionStart=from<0?c.start:c.segments[from].time
  const offset=from<0?0:Math.max(0,sessionStart-c.step*(p.game?4:2))
  if(!sound.play(c,buffer,offset,p,cycling<0?c.stop:c.segments[cycling].end))throw Error('Audio unavailable')
  render('play')
  started=offset
  if(away||document.hidden||!stageReady)pause()
 }catch{
  failed=true
  sound.stop()
  $('audioStatus').textContent=tr('音乐未就绪，请检查网络与声音权限','Check your connection and audio permissions.')
  retry.hidden=false
  retry.onclick=()=>{
   if(!stageReady)return
   loading.hidden=true
   start(from,cycling,reuse)
  }
 }finally{
  tip()
  if(!failed&&!transfer.signal.aborted){preparing=false;loading.hidden=true;loading.replaceChildren()}
 }
}
function switchMode(){
 if(view!=='play')return choose('game',1-p.game)
 const now=sound.now()
 p.game=1-p.game
 c=chart(routine(),info(),p.game)
 // Do not judge past beats or an orphaned release after joining midway.
 c.notes=c.notes.filter(n=>n.s.time>=Math.max(now,sessionStart)-.001)
 round=new Round(c)
 round.feedback=feedback
 sound.switchChart(c,p)
 save();render('play')
}
function pause(){
 if(view!=='play')return
 const t=sound.now()
 actual+=Math.max(0,t-Math.max(started,sessionStart))
 // Resume rewinds to this phrase. Replay an interrupted hold from its head.
 paused=round.held?.note.s??locate(c,Math.max(sessionStart,t))
 if(round.held)round.restartHold()
 sound.stop();render('pause')
}
function home(){finishedAgent=false;focusAt=-Infinity;sound.stop();paused=null;round=null;loop=-1;render('home')}
function finish(){
 sound.stop();actual+=Math.max(0,c.end-Math.max(started,sessionStart))
 // Include the tail even if the last animation frame skipped past the final boundary.
 for(const segment of c.segments)if(segment.time>=sessionStart-.001)completed.set(segment.i,segment)
 round.tick(c.stop)
 const result=round.result(),today=daily()
 if(english&&result.worst){const segment=c.segments.find(v=>v.name===result.worst[0]);result.worst=[action(segment),result.worst[1]]}
 if(wholeRound&&completed.size===c.segments.length&&today.id===c.info.id){
  p.starDay=today.key;result.star=true
 }
 if(p.game){
  const id=info().id,previous=p.best[id]||0
  result.record=result.score>previous
  result.pb=p.best[id]=Math.max(previous,result.score)
  p.reviews[id]={score:result.score,worst:result.worst??null}
 }else{
  result.segments=completed.size
  result.holds=[...completed.values()].filter(s=>s.kind==='hold').length
  result.contractions=[...completed.values()].filter(s=>['k_hold','q_squeeze'].includes(s.code)).length
  result.switches=Math.max(0,completed.size-1)
 }
 if(wholeRound&&loop<0&&completed.size===c.segments.length){
  Object.assign(result,record(p,c.info.id,actual,result,new Date(Date.now())))
  if(native)p.lastInvite=Date.now()
 }
 save()
 result.seconds=actual;round.resultData=result
 render('result');poster($('poster'),p,result,names[p.track],tiers[p.tier],songTitle(c.info.id))
}
function bindStats(){
 const status=$('backupStatus'),file=$('backupFile')
 for(const cell of document.querySelectorAll('[data-tip]')){
  cell.onmouseenter=cell.onfocus=cell.onclick=()=>{
   $('dayTip').textContent=cell.dataset.tip
   for(const node of cell.parentNode.children)node.classList.toggle('selected',node===cell)
  }
 }
 $('exportStats').onclick=async()=>{
  try{
   const blob=new Blob([JSON.stringify(backup(p))],{type:'application/json'})
   await download(blob,'breaking-beat-history-'+dateString()+'.json')
  }catch{status.textContent=tr('导出失败，请重试。','Export failed. Please retry.')}
 }
 $('importStats').onclick=()=>{file.value='';file.click()}
 file.onchange=async()=>{
  const source=file.files[0]
  if(!source)return
  try{
   if(source.size>5*1024*1024)throw Error('size')
   const data=parseBackup(await source.text())
   if(!status.isConnected)return
   status.innerHTML=tr('用备份中的 '+data.totals.sessions+' 局覆盖本机记录和统计？','Replace local history and stats with '+data.totals.sessions+' sessions?')+
    '<div class="links">'+btn('cancelImport',tr('取消','Cancel'))+btn('confirmImport',tr('确认覆盖','Replace'),'active')+'</div>'
   $('cancelImport').onclick=()=>{status.textContent=''}
   $('confirmImport').onclick=async()=>{
    $('loading').textContent=tr('导入中…','Importing…');$('loading').hidden=false
    try{
     await save({...p,...data})
     Object.assign(p,data);render('stats')
     $('backupStatus').textContent=tr('已导入记录。','History imported.')
    }catch{status.textContent=tr('保存失败，原记录未变。','Save failed. History unchanged.')}
    finally{$('loading').hidden=true}
   }
   status.scrollIntoView({block:'nearest'})
  }catch{status.textContent=tr('备份格式或数据有误，原记录未变。','Invalid backup. History unchanged.')}
 }
}
async function exportPoster(){
 const blob=await new Promise(resolve=>$('poster').toBlob(resolve))
 const suggestedName=tr(brand.zhName,brand.enName)+'-'+(p.game?tr('音游','Rhythm'):tr('打卡','Workout'))+'.png'
 return download(blob,suggestedName)
}
async function download(blob,suggestedName){
 if(window.orca?.files?.saveAs)return window.orca.files.saveAs({suggestedName,mimeType:blob.type,data:await blob.arrayBuffer()})
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=suggestedName;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return
 if(!stageReady||preparing||!$('loading').hidden&&view==='stats')return
 if(el.id==='mute'||el.id==='toggleMute')return toggleMute()
 if(el.id==='mix')return mixer($('quick').hidden)
 if(!$('loading').hidden)return
 if(el.id==='lobby'){
  p.lobby=el.dataset.state==='unlock'||!p.lobby
  save();levels();lobby();return
 }
 if(el.hasAttribute('data-preview'))return togglePreview(+el.dataset.preview)
 if(el.dataset.k)return choose(el.dataset.k,el.dataset.k==='lang'?el.value:+el.value)
 const pick=()=>+$('pick').value
 const actions={
  toggleLobby:()=>choose('lobby',!p.lobby),
  reset:()=>render('confirm'),cancelReset:()=>render('settings'),
  confirmReset:()=>{Object.assign(p,defaults());inviting=false;finishedAgent=false;save();home()},
  daily:()=>{const d=daily();p.tracksBySlot[TRACKS[d.id].slot]=d.id;startTrack(d.track,d.tier)},
  nextTrack:()=>startTrack((p.track+1)%names.length,p.tier),
  accept:()=>start(),later:()=>{inviting=false;p.lastInvite=Date.now();save();syncInvite()},
  stats:()=>render('stats'),statsQuick:()=>render('stats'),
  mode:switchMode,coach:()=>render('coach'),coaches:()=>render('coach'),styles:()=>render('wardrobe'),dress:()=>render('wardrobe'),config:()=>render('settings'),close:()=>render(paused?'pause':'home'),practice:()=>render('practice'),pause,home,save:exportPoster,start:()=>start(),restart:()=>start(),resume:()=>paused?start(paused.i,loop,true):home(),loop:()=>start(pick(),pick()),repeat:()=>start(pick(),-1,!!paused&&pick()===paused.i)}
 actions[el.id]?.()
})
document.oninput=e=>{
 const k=e.target.dataset.range||e.target.dataset.level
 if(!k)return
 p[k]=+e.target.value
 if(k==='offset')$('voffset').textContent=p[k]
 else{levels();if(k==='volume')lobby()}
 save()
}
const pad=key=>document.querySelector('[data-pad='+key+']')
function feedback(grade,key,release){
 const error=['EARLY','WRONG','BAD','MISS'].includes(grade)
 sound.feedback(grade,!error&&round.fever===12&&!$('arcade').classList.contains('fever'),release)
 const el=pad(key)
 if(!el)return
 for(const effect of el.getAnimations())if(!effect.animationName)effect.cancel()
 if(error){
  el.animate([0,-4,4,-3,3,0].map((x,i)=>({backgroundColor:i===5?'':grade==='BAD'?'#ed641f':'#f33b58',transform:'translateX('+x+'px)'})),{duration:260})
 }else{
  el.animate([{background:'var(--key)',color:'#191431',boxShadow:'0 0 24px var(--key)'},{}],{duration:release?410:240})
 }
}
function input(down,key,source){
 if(view!=='play'||!p.game)return
 if(down){
  if(pressed.has(source))return
  pressed.set(source,key)
 }else if(!pressed.delete(source))return
 pad(key).classList.toggle('pressed',[...pressed.values()].includes(key))
 const t=sound.now()-p.offset/1000
 if(t>=sessionStart-hitWindow)round.input(t,down,key,source)
}
// Mouse activation starts on down, touch/pen activation may only arrive on
// release. Keep listening through rejected resumes and later interruptions.
function unlockLobby(e){
 if(!stageReady||intro?.isConnected)return
 if(!p.muted&&(view==='play'||listen.id!==null||preparing||!p.lobby)){
  try{sound.unlock()?.catch(()=>{})}catch{}
 }
 if(!waitingRoom()||listen.id!==null||p.muted||!p.lobby||!p.volume||sound.lobby.live)return
 if(e.type==='keydown'){
  if(e.code==='KeyM'||e.repeat)return
 }else{
  if(e.type==='pointerdown'&&e.pointerType!=='mouse'||e.type==='pointerup'&&e.pointerType==='mouse')return
  if(e.target.closest?.('#lobby,#toggleLobby,#mute,#toggleMute,[data-preview],#start,#daily,#accept'))return
 }
 lobby()
}
for(const type of ['pointerdown','pointerup','touchend','click','keydown'])
 document.addEventListener(type,unlockLobby,{capture:true,passive:true})
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#quick,#mix'))mixer(false)
 const el=e.target.closest('[data-pad]')
 if(!el||e.button!==0)return
 e.preventDefault()
 el.setPointerCapture(e.pointerId)
 input(true,el.dataset.pad,e.pointerId)
})
function release(e){
 const key=pressed.get(e.pointerId)
 if(key)input(false,key,e.pointerId)
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,release)
window.addEventListener('blur',()=>{
 for(const [source,key] of pressed)input(false,key,source)
})
const keyboard=(e,down)=>{
 const key=Object.hasOwn(bindings,e.code)&&bindings[e.code]
 if(key&&p.game&&view==='play'&&(!down||!(e.altKey||e.ctrlKey||e.metaKey))){
  e.preventDefault()
  if(!e.repeat)input(down,key,e.code)
  return
 }
 if(!stageReady||intro?.isConnected||!$('loading').hidden||!down||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
 if(e.code==='KeyM'&&!e.target.closest?.('[data-range],select,textarea,[contenteditable]'))return toggleMute()
 if(e.code==='Escape'){
  if(!$('quick').hidden)return mixer(false)
  if(preparing)return
  if(view==='confirm')return render('settings')
  if(view==='play')pause()
  else if(view==='pause')$('resume').click()
  else if(view!=='home')render(paused?'pause':'home')
 }
}
window.onkeydown=e=>keyboard(e,true);window.onkeyup=e=>keyboard(e,false)
let away=false,toastTimer
function visibility(hidden){
 away=hidden
 if(away){
  if(listen.id!==null){listen.stop();listenButtons()}
  pause()
 }
 else{syncInvite();if(lostCanvas)restore(lostCanvas)}
 if($('loading').hidden)lobby()
}
document.addEventListener('visibilitychange',()=>visibility(document.hidden))
window.addEventListener('pagehide',()=>visibility(true))
window.addEventListener('pageshow',()=>visibility(document.hidden))
const text=(id,val)=>{let el=$(id);if(el.textContent!==val)el.textContent=val}
function hud(t){
 const pre=t<sessionStart||t<c.start,s=locate(c,Math.max(sessionStart,t)),age=pre?0:(t-s.time)/c.step
 const left=pre?Math.max(c.start,sessionStart)-t:Math.max(0,s.end-t),pct=clamp((t-c.start)/(c.end-c.start))
 if(!pre){
  for(let item of c.segments)if(item.time>=sessionStart-.001&&item.end<=t)completed.set(item.i,item)
  round.tick(t-p.offset/1000)
 }
 const tail=t>=c.end
 text('percent',Math.floor(100*pct)+'%');text('counter',(loop>=0?tr('循环练习　','Loop · '):'')+Math.floor(Math.min(c.end-c.start,Math.max(0,t-c.start)))+' / '+Math.round(c.end-c.start)+tr(' 秒　 ·　','s · ')+Math.round(c.info.bpm)+' BPM')
 text('action',tail?tr('慢慢放松','Cool down'):action(s))
 const pending=c.notes[round.index]
 const hold=s.kind==='hold'&&(!c.game||round.held?.note.s.i===s.i||pending?.s.i===s.i&&pending.type==='hold')
 const verb=pre?tr('倒数','Ready'):tail?tr('放松','Relax'):
  hold?(c.game?tr('按住','Hold'):tr('保持','Hold')):
  s.kind==='breath'?tr('呼吸','Breathe'):s.kind==='rest'||s.kind==='reset'?tr('放松','Relax'):tr('跟做','Move')
 text('verb',verb)
 text('time',pre?Math.min(selection<0||c.game?4:2,Math.ceil(left/c.step)):display(left)+'s')
 $('dial').style.setProperty('--fill',clamp(left/(pre?c.step*(selection<0||c.game?4:2):s.duration))*100+'%')
 text('cue',!pre&&!tail&&s.beats>=4?(s.code==='inhale'?tr('缓缓吸气','Breathe in'):s.code==='exhale'||s.code==='shrug_drop'?tr('缓缓呼气','Breathe out'):s.code==='k_hold'?tr('持续呼吸','Keep breathing'):tr('自然呼吸','Breathe easy')):'')
 const now=$('icon').parentElement,next=loop>=0?s:c.segments[s.i+1]
 const key=pre?'ready':tail?'finish':s.code
 if(now.dataset.code!==key){
  now.dataset.code=key
  now.style.setProperty('--accent',color(s))
  $('icon').innerHTML=badge(tail?null:s)
  $('nextIcon').innerHTML=badge(tail?null:next)
  $('nextIcon').style.color=next?color(next):''
  text('next',tail?tr('完成','Done'):next?action(next):tr('收势','Finish'))
  if(!pre)now.animate([{filter:'brightness(1.6)',scale:'.97'},{scale:innerWidth<=760?'1':'1.016',offset:.62},{scale:'1',filter:'brightness(1)'}],{duration:120,easing:'ease-out'})
 }
 const change=!(pre||tail||loop>=0)&&c.segments.find(v=>v.change&&v.time>t&&v.time-t<=2*c.step+1e-8)
 const banner=$('change')
 banner.hidden=!change
 if(change){
  const beats=(change.time-t)/c.step
  if(banner.dataset.code!==change.code){
   banner.dataset.code=change.code
   $('upcoming').innerHTML=badge(change)
   text('warning',tr('马上换 · ','Next Up · ')+action(change))
   banner.style.setProperty('--target',color(change))
  }
  text('ticks',beats>1.000001?2:1)
  banner.style.setProperty('--shine',8+20*(beats%1)**3+'px')
 }
 const a=$('ui').querySelector('.strip').children
 if(phase!==s||!a[s.i].className){
  phase=s;for(let i=0;i<a.length;i++)a[i].className=i<s.i?'done':i===s.i?'on':''
 }
 a[s.i].style.setProperty('--remain',100*(1-clamp(age/s.beats))+'%')
 const beat=(t-c.start)/c.step, n=Math.max(-4,Math.floor(beat)), kick=beat< -4?0:(1-beat+n)**3
 text('number',beat< -4?'·':1+(n+8)%4)
 $('number').style.transform='scale('+(1+.26*kick)+')'
 for(let i=0;i<4;i++)$('dots').children[i].classList.toggle('lit',beat>=-4&&i===(n+8)%4)
 $('count').hidden=!pre||left>c.step*(selection<0||c.game?4:2)+.00001
 if(pre){
  text('count',[tr('走','Go'),'1','2','3'][Math.min(3,Math.ceil(left/c.step)-1)])
  $('count').style.transform='translate(-50%,-50%) scale('+(1+.22*kick)+')'
 }

 if(p.game){

   text('score',String(round.score).padStart(6,'0'));text('combo',round.combo+tr(' 连击',' COMBO'))
   text('rank',(round.fever===12?'✦ FEVER':'FEVER '+round.fever+' / 12')+'　'+round.accuracy+'%')
   $('arcade').classList.toggle('fever',round.fever===12)
   for(const el of $('pads').children)el.classList.toggle('holding',round.held?.key===el.dataset.pad)
 }
 rail($('rail'),round,t,sound.spectrum(),sessionStart,change,loop)
 return {s,age,pre}
}
let refreshIntro,stageReady=false,lostCanvas,restoreTimer,level=0,building=false,animating=false
const panel=$('stagePanel'),retry=$('stageRetry')
const coaches3d=coachLoader(ASSETS,(id,ratio,step)=>{
 if(id!==p.male||stageReady)return
 const message=step?tr('正在重试','Retrying')+' '+step+'/2':
  ratio===1?tr('正在准备 3D 舞台','Preparing 3D stage'):tr('加载教练','Loading coach')+' · '+Math.floor(100*ratio)+'%'
 notice(message)
 if(intro?.isConnected)$('introRing').setAttribute('stroke-dashoffset',100-70*ratio)
})
function notice(message){
 const curtain=intro?.isConnected&&!intro.classList.contains('leaving')
 const root=curtain?intro:document.body
 if(panel.parentNode!==root)root.append(panel)
 panel.hidden=false
 $('stageStatus').textContent=message
 if(curtain){
  $('introStatus').hidden=true
  $('introActions').hidden=true
 }
}
function discard(){
 const old=$('world')
 old.replaceWith(old.cloneNode(false))
 draw?.dispose()
 draw=null
}
function lost(canvas){
 if(canvas!==$('world')||lostCanvas)return
 lostCanvas=canvas;stageReady=false;pose=null
 // Retire GPU resources while their context is still lost. Never delete
 // pre-loss handles in a newly restored context.
 draw?.dispose();draw=null
 pause()
 notice(tr('正在恢复 3D 舞台…','Restoring 3D stage…'))
 restoreTimer=setTimeout(()=>{if(!document.hidden)restore(canvas)},1800)
}
function restore(canvas){
 if(canvas!==lostCanvas)return
 clearTimeout(restoreTimer);lostCanvas=null
 discard();prepareStage()
}
function createStage(){
 const canvas=$('world')
 canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();lost(canvas)
 })
 canvas.addEventListener('webglcontextrestored',()=>restore(canvas))
 return stage(canvas,coaches3d.models,level)
}
function frame(ms){
 requestAnimationFrame(frame)
 if(!stageReady)return
 try{paintFrame(ms)}
 catch(error){
  if(draw?.lost())return lost($('world'))
  console.warn('Stage redraw',error.message)
  level=Math.min(2,level+1)
  discard();pause();prepareStage()
 }
}
function paintFrame(ms){
 const playing=view==='play',t=playing?sound.displayTime():0
 if(playing&&preparing&&pose)return
 if(playing&&sound.mode==='interrupted'){pause();return}
 if(playing&&loop>=0&&t>=c.segments[loop].end){sound.stop();start(loop,loop);return}
 if(playing&&t>=c.stop){finish();return}
 const {s,age,pre}=playing?hud(t):{s:routine().segments[0],age:0}
 let w=innerWidth,h=innerHeight,landscape=w>h&&h<=540,narrow=w<=760&&!landscape
 const top=landscape?50:narrow?142:82,bottom=playing&&p.game?document.querySelector('.cards').getBoundingClientRect().top-(landscape?24:44):h-(landscape?h*.22+90:narrow?Math.min(140,h*.18)+174:Math.min(178,h*.208)+151)
 const q={home:!playing,pre,theme:theme(),x:w*(playing||narrow?.5:.696),
  y:playing?(top+bottom)/2:h*(narrow?.239:.515),
  height:playing?Math.min(Math.max(p.game?88:150,bottom-top)*(p.game?(p.track===2?.86:.96):1.09),w*1.28):Math.min(h*(narrow?.39:.88),w*(narrow?1.42:.87))}
 if(view==='wardrobe'&&narrow){q.y=h*.218;q.height=h*.34}
 if(view==='coach'&&narrow){q.y=h*.35;q.height=h*.59}
 if(view==='home'&&narrow&&inviting){
  q.height=Math.min(q.height,h*.345)
  q.y=h*.222
 }
 const clip=!playing&&listen.sample()
 const waiting=!playing&&(clip||sound.lobby.sample())
 if(clip)document.querySelector('[data-state=playing] .sweep').setAttribute('stroke-dashoffset',100*(1-clip.progress))
 if(!playing)musicButton()
 const beat=playing?(t-c.start)/c.step:waiting.beat
 q.bins=waiting.bins
 const elapsed=(ms-focusAt)/1000
 q.focus=view==='home'&&Number.isFinite(elapsed)&&elapsed>=0
 q.ms=ms;q.beat=beat;q.fever=playing&&round?.fever===12
 const ready=q.focus?ease(elapsed/.5)*(1-ease((elapsed-.55)/.82)):0
 // Practice can enter any segment. Fade into its initial pose during the final count.
 const first=playing?(sessionStart-c.start)/c.step:0
 const sample=pre&&selection>=0?Math.max(first,beat):beat
 const feet=q.focus&&p.track!==3?1-ease(elapsed/.68):1
 q.motion=playing?motion(routine(),sample):lobbyMotion(beat,ready,feet)
 if(clip)q.motion.nod*=.85+.15*clip.bins[1]/255
 if(pre&&selection>=0){
  const weights=ease(1+(beat-first)/.9)
  const mix=v=>typeof v==='number'?v*weights:Array.isArray(v)?v.map(mix):Object.fromEntries(Object.entries(v).map(([k,n])=>[k,mix(n)]))
  q.motion=mix(q.motion)
 }
 lastQuality=draw(p,beat,s,age,q)
 pose=q;effects(q,p,beat,s)
}
async function prepareStage(onBytes){
 if(building)return
 building=true;stageReady=false;pose=null
 const id=p.male,tip=loadingTips($('stageTip'))
 for(;;){
  tip('coach')
  retry.hidden=true
  notice(tr('正在加载教练','Loading coach')+' · 0%')
  try{
   await coaches3d.load(id,onBytes)
   for(;;){
    try{
     draw??=createStage()
     // A decoded file is not sufficient: link shaders and draw a real frame.
     paintFrame(performance.now())
     break
    }catch(error){
     console.warn('Stage',level,error.message)
     discard()
     if(level>=2||error.message==='WebGL unavailable')throw error
     level++
    }
   }
   break
  }catch(error){
   tip()
   notice(!coaches3d.models[id]?tr('教练加载失败，请检查网络后重试','Coach unavailable. Check your connection and retry.'):
    tr('无法启动 3D，请开启 WebGL 后重试','3D unavailable. Enable WebGL and retry.'))
   retry.textContent=tr('重新加载 3D 教练','Reload 3D coach')
   retry.hidden=false
   await new Promise(resolve=>{retry.onclick=resolve})
   level=0
  }
 }
 tip();panel.hidden=true;retry.onclick=null
 if(intro?.isConnected){
  document.body.append(panel)
  $('introStatus').hidden=false
 }
 building=false;stageReady=true
 refreshIntro?.()
 if(!animating){animating=true;requestAnimationFrame(frame)}
 // Embedded coaches require no network. On the web, load the second
 // coach only when selected, so neither coach competes with audio.
 if(!ASSETS.web&&!coaches3d.models[1-id])coaches3d.load(1-id).catch(()=>{})
}
async function prepareIntro(){
 const wantsMusic=p.lobby&&!p.muted&&p.volume>0
 // Establish autoplay policy now, without starting a media transfer.
 if(wantsMusic)void sound.lobby.running
 const status=$('introStatus'),actions=$('introActions'),play=$('enterSound')
 const tip=loadingTips($('introTip'))
 const reload=$('introRetry'),mute=$('enterMuted'),scene=theme()
 let imageReady=false,musicReady=!wantsMusic,imageFailed=false,musicFailed=false
 let starting=false,denied=false,attempt=0
 const leaving=()=>intro.classList.contains('leaving')
 function update(){
  if(!stageReady||leaving())return
  const ready=imageReady&&musicReady
  const failed=imageFailed||musicFailed
  tip(failed||ready?null:imageReady?'music':'studio')
  const value=sound.lobby.progress
  $('introRing').setAttribute('stroke-dashoffset',30-(imageReady?10:0)-(musicReady?20:value/5))
  status.textContent=imageFailed?tr('场景加载失败，请重试','Could not load the studio. Try again.'):
   musicFailed?tr('音乐加载失败，请重试','Could not load music. Try again.'):
   !imageReady?tr('正在准备场景…','Loading the studio…'):
   !musicReady?tr('正在加载音乐','Loading music')+(value?' · '+value+'%':'…'):
   tr('声音未启动，请再点一次','Tap again to enable sound.')
  status.hidden=ready&&!denied
  actions.hidden=!failed&&!imageReady
  reload.hidden=!failed
  play.hidden=!ready
  play.disabled=starting
  mute.hidden=!imageReady||starting||!wantsMusic
  intro.classList.toggle('ready',ready)
 }
 async function enter(muted){
  if(!stageReady||!imageReady||starting||leaving()||(!muted&&!musicReady))return
  if(muted){
   sound.lobby.defer();p.muted=true;levels();save().catch(()=>{})
  }else if(wantsMusic){
   starting=true;denied=false
   // start() invokes resume synchronously in this trusted input stack.
   await sound.lobby.start(p.volume,.025)
   starting=false
   if(!stageReady||document.hidden||away||!sound.lobby.live){
    sound.lobby.stop();denied=true;update()
    return
   }
  }
  tip();$('loading').hidden=true
  intro.classList.add('leaving')
  refreshIntro=null
  setTimeout(()=>{
   intro.remove()
   if(away||document.hidden)sound.lobby.stop()
  },260)
 }
 async function loadImage(){
  imageFailed=false
  const image=new Image()
  const url=ASSETS.images[scene]+(attempt++?'&retry='+Date.now():'')
  image.src=url
  try{
   await deadline(image.decode(),45000)
   ASSETS.images[scene]=url
   setBackground()
   imageReady=true
  }catch{
   image.removeAttribute('src');imageFailed=true
  }
 }
 async function loadMusic(){
  musicFailed=false
  try{await sound.lobby.preload(update);musicReady=true}
  catch{musicFailed=true}
 }
 function loaded(){
  if(leaving())return
  update()
  if(!stageReady||!imageReady||!musicReady)return
  if(!wantsMusic||sound.lobby.running)return enter(false)
  play.focus({preventScroll:true})
 }
 // Fetch lobby audio only once the selected coach has passed integrity
 // checks. Let studio decode and audio overlap Meshopt and shader startup.
 let pending
 function beginMedia(){
  pending??=Promise.all([loadImage().then(update),wantsMusic&&loadMusic().then(update)])
 }
 await prepareStage(beginMedia)
 beginMedia()
 refreshIntro=loaded
 $('introCard').onclick=e=>{
  if(e.target.closest('#introRetry')){
   const tasks=[]
   if(imageFailed)tasks.push(loadImage())
   if(musicFailed)tasks.push(loadMusic())
   update()
   Promise.all(tasks).then(loaded)
  }else if(e.target.closest('#enterMuted'))enter(true)
  else if(imageReady&&musicReady)enter(false)
 }
 update()
 await pending
 await loaded()
}
async function init(){
 if(intro){
  intro.oncancel=e=>e.preventDefault()
  intro.showModal()
 }
 try{
  const saved=host?(await deadline(host.call('storage.get',{key}),1600)).value:JSON.parse(localStorage.getItem(key))
  if(saved){
   for(const k of Object.keys(p))if(k!=='lang'&&typeof saved[k]===typeof p[k])p[k]=saved[k]
   // Older saves have no manualLanguage flag. Honor their valid language.
   p.manualLanguage=saved.manualLanguage!==false&&['zh','en'].includes(saved.lang)
   if(p.manualLanguage)p.lang=saved.lang
   const id=saved.male??saved.coach??saved.coachId
   const legacy=coaches.findIndex(({modelKey,id:index})=>modelKey===id||index===id)
   p.male=legacy>=0?legacy:Number(id===1||id===true||id==='1')
   if(!available(coaches[p.male]))p.male=coaches.findIndex(available)
   if(saved.halo==null)p.halo=1
   for(const k of ['looks','tracksBySlot','quests','unlocks'])if(!p[k]||Array.isArray(p[k]))p[k]={}
   let migrated=migrate(p,saved)
   // Keep stable numeric ids, including per-coach looks from earlier saves.
   for(const look of [p,...Object.values(p.looks)]){
    if(!look||typeof look!=='object')continue
    for(const [key,list] of [['skin',artStyles],['suit',OUTFITS]]){
     if(!Number.isInteger(look[key])||!list[look[key]]){look[key]=0;migrated=true}
    }
   }
   storageReady=true
   if(migrated||!saved.tracksBySlot||!saved.quests||!saved.unlocks||saved.male!==p.male||Object.keys(saved).some(k=>!Object.hasOwn(p,k)))save()
  }else storageReady=true
 }catch{
  $('toast').textContent=tr('存档读取失败，为保护原记录已暂停保存，请重新打开。','Could not read local data. Saving paused to protect it. Reopen to retry.')
  $('toast').hidden=false
 }
 render()
 if(native)observeAgents(window.orca,agentsChanged)
 setInterval(()=>{
  if(view!=='home'||document.hidden)return
  if($('daily').dataset.day!==daily().key)$('daily').outerHTML=todayButton()
  syncInvite()
 },1000)
 if(intro)return prepareIntro()
 await prepareStage()
 $('loading').hidden=true;lobby();syncInvite()
}
window.beat={p,sound,probe:()=>pose&&({beat:pose.beat,joints:pose.joints,bones:pose.sample?.(),x:pose.x,y:pose.y,height:pose.height}),get state(){return {view,c,round,stageReady,quality:lastQuality,loop,completed}},ready:init()}
