export function systemLanguage(browser=globalThis.navigator){
 const locale=browser?.languages?.[0]||browser?.language
 return typeof locale==='string'&&/^zh(?:-|$)/i.test(locale)?'zh':'en'
}
export let english=false
export function setLanguage(lang){
 english=lang==='en'
 document.documentElement.lang=english?'en':'zh'
}
export const t=(zh,en)=>english?en:zh

export const artStyles=[
 ['暖彩赛璐珞','Anime Cel'],['潮漫轻网点','Comic Pop'],['柔和粉彩','Soft Pastel']
]

// A movement keeps its original code and timing in either language.
// The short version fits inside a single beat on the mobile rail.
export const movements={
 sit:['Sit tall','Sit'],tilt_L:['Tilt left','Tilt L'],tilt_R:['Tilt right','Tilt R'],center:['Face forward','Reset'],
 tuck:['Tuck chin','Tuck'],shrug_up:['Shrug','Shrug'],shrug_drop:['Drop shoulders','Drop'],
 chestOpen:['Open chest','Open'],roll_back:['Shoulder rolls','Roll'],lookL:['Look left','Look L'],lookR:['Look right','Look R'],
 shrugL:['Left shrug','Shrug L'],shrugR:['Right shrug','Shrug R'],close:['Relax shoulders','Relax'],
 inhale:['Breathe in','Inhale'],exhale:['Breathe out','Exhale'],k_hold:['Lift & hold','Lift'],k_relax:['Relax fully','Relax'],
 q_squeeze:['Gentle lift','Lift'],release:['Release','Relax'],armsUp:['Arms up','Arms up'],armsRest:['Lower arms','Lower'],
 armsForward:['Push forward','Push'],prayerPress:['Press palms','Press'],openHand:['Spread fingers','Spread'],
 hookFist:['Curl fingers','Curl'],fullFist:['Make a fist','Fist'],tableHand:['Bend knuckles','Bend'],flatFist:['Half fist','Half fist'],
 wristRoll:['Roll wrists','Wrist'],wristReverse:['Roll back','Reverse'],elbowsIn:['Elbows in','Reset'],
 armsWide:['Arms out','Open'],armsWideW:['W stretch','W arms'],turnHand:['Flip palms','Flip'],wristUp:['Wrists up','Up'],wristDown:['Wrists down','Down'],
 punchL:['Punch left','Punch L'],punchR:['Punch right','Punch R'],armUpL:['Raise left arm','Raise L'],armUpR:['Raise right arm','Raise R'],
 altHandL:['Open left hand','Open L'],altHandR:['Open right hand','Open R'],
 dorsi:['Toes up','Toes up'],plantar:['Point toes','Point'],raise:['Lift heels','Heels'],lower:['Lower heels','Lower'],
 plantFeet:['Feet flat','Reset'],knee_L:['Extend left leg','Leg L'],knee_R:['Extend right leg','Leg R'],
 circle_L_cw:['Circle left foot','Circle L'],circle_L_ccw:['Reverse left','Rev L'],
 circle_R_cw:['Circle right foot','Circle R'],circle_R_ccw:['Reverse right','Rev R'],
 pedalL:['Left toes up','Toes L'],pedalR:['Right toes up','Toes R'],marchL:['Left knee up','Knee L'],marchR:['Right knee up','Knee R']
}
export const action=s=>english?movements[s.code][0]:s.name
export const summaries=[
 ['Ease neck tension','Side tilts','Chin tucks','Shoulder rolls'],
 ['Stretch and hold','Shrugs','Head turns','Shoulder lifts'],
 ['Alternate shoulders','Shrugs','Single shrugs','4-beat sets'],
 ['Lift and breathe','Hold 8 beats','Rest 8 beats','Breathe'],
 ['Lift and release','6-beat hold','Light lift','Relax'],
 ['Mix up the pace','4-beat hold','Quick lifts','Relax'],
 ['Stretch and unwind','Reach up','Palm press','Fingers'],
 ['Open & release','Arms up','W stretch','Fists'],
 ['Punch to the beat','Punches','Arm lifts','Fists'],
 ['Easy ankle rolls','Point & flex','Leg extensions','Circles'],
 ['Pedal and lift','Toe lifts','Footwork','Knee lifts'],
 ['March to the beat','Footwork','Knee lifts','Heels']
]
