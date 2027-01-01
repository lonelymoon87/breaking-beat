// Mirrored coach pictograms. Direction lives in the drawing as well as the text.
const head='M16 4a3.5 3.5 0 1 0 .01 0 M16 12v15 '
const up='M5 12V3m-3 3 3-3 3 3 '
const hand='M10 28 3 16q-1-4 3-2l4 4V6q2-4 4 0v7-9q2-4 4 0v9-8q2-3 4 0v10-6q2-3 4 0v10l-4 9z'
const fist='M8 27 5 19v-8q2-4 5-1V8q2-4 5-1 3-4 5 0 5-2 6 3v10l-4 7z M10 10v5h8q2 4-4 4h-3 M15 7v5m5-5v5'
const foot='M12 4v13l-4 6q-1 4 4 4h14q4-4-3-5l-6-5 3-13 M12 15h5'
const loop='M5 14a11 11 0 1 1 2 10 M4 7l1 7 7-2'
const shapes={
 shrug:head+'M3 26v-7l13-4 13 4v7 '+up+'M27 12V3m-3 3 3-3 3 3',
 solo:head+'M3 25V15l13 1 12 5v5 '+up,
 look:'M18 5a7 7 0 0 1 5 12v4l5 6H10l4-7v-2h-3v-5l-2-1 4-6z M7 6H1l3-3M1 6l3 3',
 tilt:'M10 6a4 4 0 1 0 .01 0M12 14l4 4v10M4 24l12-6 12 6M24 12Q23 4 16 3l3 4',
 tuck:'M22 5q-9-3-11 5l-3 5h4v4h5v7M26 26l-2-10q5-9-2-11 M5 21l7 6H6m6 0v-5',
 down:head+'M4 26v-5l12-6 12 6v5 M4 5v10l-3-3m3 3 3-3 M28 5v10l-3-3m3 3 3-3',
 wide:head+'M2 15h28M6 11l-4 4 4 4m20-8 4 4-4 4',
 w:head+'M2 7l3 14 11-6 11 6 3-14',
 guard:head+'M16 16 6 23l5-10m5 3 10 7-5-10',
 lift:head+'M2 3l3 9 11 4 11-4 3-9',
 one:head+'M3 3l3 9 10 4 11 6-5-9',
 punch:'M20 4a4 4 0 1 0 .01 0 M22 28V16L11 15v8l11-2 6 4-1-10 M2 14h9v10H2z M3 9h7M5 6h5',
 push:'M16 5a4 4 0 1 0 .01 0 M3 9v12l8 2V11m10 0v12l8-2V9 M10 27l6-10 6 10',
 prayer:'M2 24l7-5 4-13q3-4 3 2v14l-9 7M30 24l-7-5-4-13q-3-4-3 2v14l9 7',
 wrist:'M4 28l8-13 3-11 9 3-3 12-7 9 M11 16l9 4 M7 11V3L3 7m4-4 3 4',
 roll:loop+' M12 18l4-8 5 3-4 8',
 hook:'M9 27 5 18l1-8q2-5 5-2 2-5 5-1 3-4 5 0 5-2 5 4v8l-4 8z M11 8v6h15 M16 7v7m5-7v7',
 table:'M8 28V10q0-4 4-4h15v6H16v16 M9 17h7',
 core:'M6 4q6 13-1 23m21-23q-6 13 1 23M16 26V11l-5 5m5-5 5 5 M10 6q6 3 12 0',
 foot:foot+' '+up,knee:'M22 28V14L9 10 6 23h6M22 14l5 5M5 9V2L2 5m3-3 3 3',
 heel:'M7 5v11l-4 3 21 9 4-3-13-10 2-10 M26 16V5l-4 4m4-4 4 4',
 hand,fist,loop,finish:'M4 16l8 8L28 7'
}
const groups={
 shrug:'shrug_up',solo:'shrugL shrugR',look:'lookL lookR',tilt:'tilt_L tilt_R',tuck:'tuck',
 down:'plantFeet shrug_drop center close armsRest sit',wide:'chestOpen armsWide inhale',w:'armsWideW',guard:'elbowsIn',
 lift:'armsUp',one:'armUpL armUpR',punch:'punchL punchR',push:'armsForward',prayer:'prayerPress',
 wrist:'wristUp wristDown',roll:'wristRoll wristReverse',loop:'roll_back circle_L_cw circle_L_ccw circle_R_cw circle_R_ccw',
 hand:'openHand turnHand altHandL altHandR',fist:'fullFist flatFist',hook:'hookFist',table:'tableHand',
 core:'k_hold k_relax q_squeeze release exhale',foot:'dorsi plantar pedalL pedalR',heel:'raise lower',knee:'marchL marchR knee_L knee_R'
}
const lookup=Object.fromEntries(Object.entries(groups).flatMap(([id,codes])=>codes.split(' ').map(k=>[k,id])))
export function badge(s){
 const k=s?.code||'',flip=/(R$|_R|Reverse|_ccw)/.test(k),down=/^(wristDown|plantar|lower|k_relax|release|exhale)$/.test(k)
 return '<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path transform="'+(flip?'translate(32 0) scale(-1 1)':down?'translate(0 32) scale(1 -1)':'')+'" d="'+shapes[lookup[k]||'finish']+'"/></svg>'
}
const labels={sit:'坐稳',plantFeet:'踩稳',
 shrug_up:'耸肩',shrug_drop:'沉肩',shrugL:'抬左肩',shrugR:'抬右肩',lookL:'向左看',lookR:'向右看',tilt_L:'头左倾',tilt_R:'头右倾',
 tuck:'收下巴',center:'头回正',chestOpen:'扩胸',close:'松肩',roll_back:'绕肩',inhale:'吸气',exhale:'呼气',
 k_hold:'收紧',k_relax:'放松',q_squeeze:'轻收紧',armsUp:'举臂',armsRest:'放下手',armUpL:'举左臂',armUpR:'举右臂',
 armsWideW:'展臂',elbowsIn:'收肘',armsWide:'侧平举',armsForward:'前推',punchL:'出左拳',punchR:'出右拳',prayerPress:'合掌',
 hookFist:'勾手指',tableHand:'弯指根',wristRoll:'绕腕',wristReverse:'反向绕',openHand:'张掌',altHandL:'张左手',altHandR:'张右手',
 pedalL:'勾左脚',pedalR:'勾右脚',raise:'踮脚',lower:'落脚跟',
 circle_L_cw:'绕左踝',circle_L_ccw:'左反绕',circle_R_cw:'绕右踝',circle_R_ccw:'右反绕'
}
export const shortName=s=>labels[s.code]||s.name
