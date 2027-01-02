import {brand} from '../src/brand.js'
// Each line is a phrase. Suffix = beats per action, ! = a separate phrase for the two-beat preview.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const file='docs/choreo-blueprint.json'
const tracks=[
 {"routine": "neck", "tier": "slow", "bpm": 76, "source": "new"},
 {"routine": "neck", "tier": "standard", "bpm": 92, "source": "new"},
 {"routine": "neck", "tier": "energetic", "bpm": 104, "source": "reuse:assets/raw/track-01-funk-neck-104.mp3"},
 {"routine": "core", "tier": "slow", "bpm": 72, "source": "new"},
 {"routine": "core", "tier": "standard", "bpm": 96, "source": "reuse:assets/raw/track-02-electro-core-96.mp3"},
 {"routine": "core", "tier": "energetic", "bpm": 104, "source": "new"},
 {"routine": "arms", "tier": "slow", "bpm": 76, "source": "new"},
 {"routine": "arms", "tier": "standard", "bpm": 96, "source": "new"},
 {"routine": "arms", "tier": "energetic", "bpm": 116, "source": "reuse:assets/raw/track-03-disco-hands-116.mp3"},
 {"routine": "ankle", "tier": "slow", "bpm": 80, "source": "new"},
 {"routine": "ankle", "tier": "standard", "bpm": 92, "source": "new"},
 {"routine": "ankle", "tier": "energetic", "bpm": 104, "source": "reuse:assets/raw/track-04-funk-ankle-104.mp3"}
]
const songs=JSON.parse(fs.readFileSync('charts/beats.json'))
const cues={
 sit:'坐稳 双脚踩实，肩膀放松',
 tilt_L:'头向左倾 头轻轻向左倾，肩膀放松',tilt_R:'头向右倾 头轻轻向右倾，肩膀放松',
 tuck:'收下巴 眼睛平视，下巴轻轻后收',center:'头回正 头回正，目视前方',
 shrug_up:'耸肩 双肩轻轻抬起',shrug_drop:'放下双肩 呼气，放下双肩',
 shrugL:'抬左肩 左肩抬起，右肩放松',shrugR:'抬右肩 右肩抬起，左肩放松',
 lookL:'向左看 保持平视，轻轻向左转头',lookR:'向右看 保持平视，轻轻向右转头',
 chestOpen:'扩胸 双肘微微后拉，胸口打开',close:'放松双肩 双肘回到身侧',
 roll_back:'向后绕肩 双肩向后画圈，目视前方',
 inhale:'缓缓吸气 坐稳，腹部自然起伏',exhale:'缓缓呼气 缓缓吐气，肩颈放松',
 k_hold:'收紧保持 轻轻收紧，持续呼吸不憋气',k_relax:'充分放松 放松腹部，自然呼吸',
 q_squeeze:'轻轻收紧 轻轻向上提，不憋气',release:'放松 慢慢松开，自然呼吸',
 armsUp:'举起双臂 双手向上伸展',armUpL:'举左臂 左手向上伸展',armUpR:'举右臂 右手向上伸展',
 armsForward:'双手前推 双掌向前推',armsWideW:'W字展臂 屈肘向两侧打开',armsWide:'侧平举 双臂向两侧伸展',
 armsRest:'放下双臂 双手轻放膝上',elbowsIn:'收肘回正 双肘收回，双拳放在胸前',prayerPress:'胸前合掌 双掌轻轻相贴',
 punchL:'出左拳 右拳护胸，左拳向前',punchR:'出右拳 左拳护胸，右拳向前',
 openHand:'张开手掌 五指自然张开',hookFist:'勾起手指 指根伸直，弯曲指尖',fullFist:'握拳 拇指放在外侧',tableHand:'弯曲指根 弯曲指根，指尖伸直',
 flatFist:'半握拳 指尖轻轻收向掌心',turnHand:'翻掌 双掌向外翻开',
 altHandL:'张开左手 左手张开，右手握拳',altHandR:'张开右手 右手张开，左手握拳',
 wristUp:'抬腕 指尖向上',wristDown:'压腕 指尖向下',
 wristRoll:'绕腕 双手轻轻画圈',wristReverse:'反向绕腕 双手反向画圈',
 dorsi:'勾脚 脚跟贴地，抬起前掌',plantar:'绷脚 前掌下压，脚背伸展',
 pedalL:'勾左脚尖 左脚尖上勾，右脚绷直',pedalR:'勾右脚尖 右脚尖上勾，左脚绷直',
 marchL:'抬左膝 左脚离地，右脚踩稳',marchR:'抬右膝 右脚离地，左脚踩稳',
 raise:'踮脚 前掌着地，提起脚跟',lower:'落脚跟 脚跟轻轻落地',plantFeet:'双脚踩稳 双脚放平，坐稳再动',
 knee_L:'伸左腿 左小腿向前伸直',knee_R:'伸右腿 右小腿向前伸直'
}
for(const side of ['L','R'])for(const dir of ['cw','ccw'])
 cues['circle_'+side+'_'+dir]=(side==='L'?'左脚':'右脚')+(dir==='cw'?'画圈 顺时针画圈':'反绕 逆时针画圈')
const zones={
 neutral:'sit center shrug_drop close chestOpen roll_back',shoulder:'shrug_up shrugL shrugR',
 tiltL:'tilt_L',tiltR:'tilt_R',turnL:'lookL',turnR:'lookR',chin:'tuck',
 seated:'inhale exhale k_hold k_relax q_squeeze release',
 overhead:'armsUp armUpL armUpR',wide:'armsWide armsWideW',lap:'armsRest',guard:'elbowsIn',
 chest:'armsForward prayerPress punchL punchR openHand hookFist fullFist tableHand flatFist turnHand altHandL altHandR wristUp wristDown wristRoll wristReverse',
 ground:'dorsi plantar pedalL pedalR raise lower',planted:'plantFeet',
 liftL:'knee_L marchL circle_L_cw circle_L_ccw',liftR:'knee_R marchR circle_R_cw circle_R_ccw'
}
const zone=Object.fromEntries(Object.entries(zones).flatMap(([z,codes])=>codes.split(' ').map(k=>[k,z])))
// Resets are single cues even when the rest interval lasts several beats.
const resets=new Set('center shrug_drop close k_relax release armsRest elbowsIn lower plantFeet'.split(' '))
function movementKind(code,beats){
 if(code==='sit')return 'rest'
 if(resets.has(code))return 'reset'
 if(code==='inhale'||code==='exhale')return 'breath'
 if(code==='roll_back'||code.startsWith('punch'))return 'pulse'
 // Foot circles and wrist rolls maintain a raised limb throughout the rotation.
 return beats>=2?'hold':'move'
}
const routines=[]
const repeat=(n,phrase)=>Array(n).fill(phrase).join(' ')
function song(style,tags,...phrases){
 const i=routines.length,{routine:id,tier}=tracks[i],{duration,phase,bpm}=songs[i]
 const chartBeats=Math.round((duration-phase)*bpm/60)-6,segments=[]
 let startBeat=0
 for(const [phrase,line] of phrases.entries())for(const token of line.split(/\s+/)){
  const [,code,n,separate]=token.match(/^(\w+?)(\d+)?(!?)$/)
  const beats=Number(n||1)
  const [name,cue]=cues[code].split(' ')
  assert.ok(zone[code],code)
  const kind=movementKind(code,beats)
  segments.push({code,zone:code==='sit'?({arms:'lap',ankle:'planted'}[id]||'neutral'):zone[code],phrase:separate||tier==='slow'?startBeat+1000:phrase,...(code==='roll_back'?{cycle:[4,2,1][i]}:{}),startBeat,beats,name,cue,kind,
   handsBusy:/^(openHand|hookFist|fullFist|flatFist|tableHand|turnHand|altHand|wrist|prayerPress)/.test(code)})
  startBeat+=beats
 }
 assert.equal(startBeat,chartBeats,'track '+i+' beats '+startBeat)
 routines.push({id,tier,style,tags:tags.split(' '),chartBeats,segments})
 console.log(i,chartBeats,segments.length,((segments.length-1)*bpm/chartBeats).toFixed(2))
}
const pop='shrug_up shrug_drop',shoulders='shrugL shrugR',turn='lookL2 center2 lookR2 center2',open='chestOpen close'
const slowTilt='tilt_L6! center2 tilt_R6! center2'
song('慢慢伸展 · 放松肩颈','左右侧倾 收下巴 向后绕肩',
 'sit4',slowTilt,'tuck4! center2 shrug_up4! shrug_drop4! chestOpen4! roll_back8',slowTilt,
 'shrug_up4! shrug_drop4! roll_back8 chestOpen4! tuck4! center2',slowTilt)
const pops='shrug_up2 shrug_drop2',solos='shrugL2 shrugR2',chests='chestOpen2 close2',tilts='tilt_L4! center2 tilt_R4! center2'
song('跟着节拍 · 舒展肩颈','耸肩沉肩 左右转头 交替抬肩',
 repeat(4,pops),tilts,turn,repeat(2,solos),'shrug_drop4!',tilts,repeat(2,chests),repeat(2,'tuck2 center2'),'roll_back8',
 'shrug_up4! shrug_drop4!',turn,'chestOpen4!')
song('双拍律动 · 交替抬肩','耸肩沉肩 交替抬肩 四拍组合',
 repeat(4,pops),repeat(3,shoulders)+' shrug_drop2',repeat(2,turn),repeat(2,chests),repeat(4,pop),
 repeat(2,solos),repeat(2,pops),repeat(2,'tuck2 center2'),repeat(2,open)+' '+chests,turn,repeat(2,shoulders+' '+pop))
const slowAir='inhale4 exhale4',deepHold='k_hold8! k_relax8',steady='k_hold6! k_relax6',wave='k_hold4! k_relax4'
const pair='q_squeeze2 release2',quick='q_squeeze release2'
song('轻轻收紧 · 腹式呼吸','保持八拍 放松八拍 平静呼吸',
 slowAir,deepHold,steady,steady,slowAir,steady,slowAir,steady,slowAir)
song('收紧保持 · 双拍放松','六拍保持 双拍轻提 彻底放松',
 steady,wave,repeat(4,pair),wave,wave,repeat(4,pair),wave,wave,steady)
song('快慢交替 · 轻轻收紧','四拍保持 快速收紧 充分放松',
 wave,repeat(4,quick),wave,repeat(2,pair),steady,wave,repeat(4,quick),wave,repeat(4,quick),wave)
const reach='armsUp2 armsRest2',spread='armsWideW2 elbowsIn2',wrists='wristUp2 wristDown2'
const boxing='punchL punchR',alt='altHandL altHandR'
const deep=['armsUp6!','armsRest2','armsForward6!','prayerPress6!','openHand4! hookFist4! fullFist4! tableHand4! flatFist4!',
 'wristRoll4 wristReverse4','elbowsIn2 armsWide6!','armsRest2']
song('伸展双臂 · 放松手腕','高举伸展 胸前合掌 手指伸展',
 'sit4',...deep,...deep)
song('双臂开合 · 手腕律动','双臂上举 W字展臂 张手握拳',
 repeat(4,reach),'armsUp4! elbowsIn4',repeat(4,spread),'armsForward4! elbowsIn4',
 repeat(2,'openHand2 hookFist2 fullFist2 turnHand2'),'openHand4! fullFist4!',
 repeat(2,'openHand2 fullFist2'),repeat(2,wrists),'wristUp4! wristDown4!','wristRoll4 wristReverse4','prayerPress4!','elbowsIn4','armsUp4!','armsRest4')
const jab='punchL2 punchR2',high='elbowsIn2 armUpL2 elbowsIn2 armUpR2',combo=boxing+' openHand fullFist'
song('双拍出拳 · 四拍连击','交替出拳 单臂高举 张手握拳',
 repeat(4,jab),repeat(2,high),'elbowsIn2 altHandL2 altHandR2 openHand2',repeat(4,alt),'elbowsIn2 armsWideW2 elbowsIn2 openHand2',repeat(2,wrists),
 repeat(4,boxing),high,'elbowsIn2 armsWideW2 elbowsIn2 fullFist2','prayerPress4! openHand4!',
 repeat(2,combo),repeat(2,jab),repeat(2,combo))
const stretch='dorsi4! plantar4!',pedal='pedalL pedalR',bounce='raise lower'
const circles=side=>'circle_'+side+'_cw4 circle_'+side+'_ccw4'
const slowLeg=side=>'knee_'+side+'6! '+circles(side)+' plantFeet2'
song('舒展小腿 · 脚尖画圈','勾脚绷脚 伸直小腿 脚尖画圈',
 'sit4',repeat(2,'dorsi6! plantar6!'),'raise4! lower4 dorsi4! plantar6! plantFeet2',repeat(2,slowLeg('L')+' '+slowLeg('R')))
const pumps='dorsi2 plantar2',pedals='pedalL2 pedalR2',marches='marchL2 plantFeet2 marchR2 plantFeet2',heels='raise2 lower2'
const leg=side=>'knee_'+side+'4! '+circles(side)+' knee_'+side+'4!'
song('交替踩踏 · 双拍抬膝','勾脚绷脚 交替踩踏 抬膝踏步',
 repeat(4,pumps),stretch,repeat(4,pedals),repeat(2,heels),'dorsi4! plantar2 raise2 plantFeet2',
 repeat(2,marches),leg('L'),'plantFeet2',leg('R'),'plantFeet4')
song('双拍踩踏 · 交替抬膝','交替踩踏 抬膝踏步 踮脚落地',
 repeat(2,pumps),repeat(4,pedals),repeat(4,pedal),repeat(2,heels),repeat(4,bounce),repeat(2,pumps),
 repeat(4,pedal),'raise2 lower2 dorsi2',repeat(2,bounce+' '+pedal),'plantFeet2',repeat(4,marches))
fs.writeFileSync(file,JSON.stringify({version:brand.version,generatedBy:'scripts/choreo.mjs',tracks,routines},null,1)+'\n')
