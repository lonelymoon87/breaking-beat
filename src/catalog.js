import tracks from './tracks.json' with {type:'json'}

// Numeric ids remain stable for pre-catalog saves and the model/texture arrays.
const released=rows=>rows.map((row,id)=>({id,unlocked:true,unlockRule:null,...row}))
export const available=item=>item&&(item.unlocked===true||item.unlocked==null&&!item.unlockRule)
export const COACHES=released([
 {name:'Cindy',modelKey:'luna',defaultOutfit:0,bioZh:'节奏轻柔，跟着呼吸慢慢舒展。',bioEn:'Ease into each stretch, one breath at a time.'},
 {name:'James',modelKey:'alto',defaultOutfit:0,bioZh:'鼓点利落，带你踩准每一拍。',bioEn:'Sharp moves. Crisp beats. Let’s go!'}
])
export const OUTFITS=released([
 {zh:'电光紫',en:'Electric Violet',colors:'#8059ff,#60fcea'},
 {zh:'珊瑚日落',en:'Coral Sunset',colors:'#fc644c,#fff2c4'},
 {zh:'薄荷绿',en:'Fresh Mint',colors:'#659d83,#f3e9d9'},
 {zh:'午夜黑金',en:'Midnight Gold',colors:'#13142a,#ffca35'}
])
export const ACCESSORIES=released([
 {key:'head',zh:'头饰',en:'Headwear',options:[['无','None'],['运动耳机','Headphones'],['赛博目镜','Visor'],['运动发带','Headband']]},
 {key:'hands',zh:'手饰',en:'Hands',options:[['无','None'],['运动护腕','Wristbands'],['双色发光手套','Glow gloves']]},
 {key:'shoes',zh:'运动鞋',en:'Shoes',options:[['经典运动鞋','Classic'],['流光鞋环','Glow']]},
 {key:'halo',zh:'光环',en:'Halo',options:[['关闭','Off'],['全息节拍环','Halo']]}
])
export const STUDIOS=released([
 {zh:'霓虹天台',en:'Neon Skyline',short:['霓虹天台','Neon'],asset:'neon-studio'},
 {zh:'暖阳阁楼',en:'Sunny Loft',short:['暖阳 Loft','Loft'],asset:'warm-loft'},
 {zh:'日落露台',en:'Sunset Terrace',short:['日落露台','Sunset'],asset:'sunset-terrace'}
])
// Append a track with the next stable id and the desired choreography slot.
// UI, daily picks and all three bundles consume the same list.
export const TRACKS=tracks
export const TRACK_GROUPS=Array.from({length:4},(_,part)=>Array.from({length:3},(_,tier)=>
 TRACKS.filter(t=>t.slot===part*3+tier).map(t=>t.id)))
export function selectedId(p){
 const group=TRACK_GROUPS[p.track][p.tier],id=p.tracksBySlot[p.track*3+p.tier]
 return group.includes(id)?id:group[0]
}
