import {t,english} from './locale.js'
import {brand,coaches} from './brand.js'
export function poster(canvas,p,r,name,tier,song){
 const g=canvas.getContext('2d'),bg=g.createLinearGradient(0,0,1080,1080)
 bg.addColorStop(0,p.game?'#a152ff':'#c4f6d1');bg.addColorStop(1,p.game?'#4324af':'#edf8b3')
 g.fillStyle=bg;g.fillRect(0,0,1080,1080)
 const ink=p.game?'#fff':'#24213e',mint=p.game?'#ddff6c':'#674dde'
 function txt(s,x,y,size,col=ink,width=1030-x){g.fillStyle=col;g.font='900 '+size+'px system-ui';g.fillText(s,x,y,width)}
 function ring(x,y,r,start,end,c,w){g.beginPath();g.arc(x,y,r,start,end);g.strokeStyle=c;g.lineWidth=w;g.stroke()}
 for(let j=0;j<7;j++)ring(1030,40,110+j*48,0,Math.PI*2,'#ffffff42',15)
 txt(t(brand.zhName+'  /  '+brand.taglineZh,brand.enName.toUpperCase()+'  /  '+brand.taglineEn)+'  '+brand.version,62,96,34)
 txt(p.game?t('节拍挑战','Rhythm challenge'):t('跟练打卡','Workout recap'),60,225,english?90:104)
 txt(name+' · '+tier,64,305,english?36:41,ink,r.star?605:950)
 txt('♪ '+song,64,363,33,ink,380)
 if(r.star)txt(t('★ 今日推荐已完成','★ Daily pick complete'),678,296,36,mint)
 if(p.game){
  txt(r.rank,62,655,360,mint);txt(r.score+t(' 分',' pts'),465,497,79);txt(r.accuracy+t('% 准确率','% accuracy'),465,588,51);txt(t('最高连击  ','Best combo  ')+r.max,465,660,42)
  txt(t('个人最佳  ','Personal best  ')+r.pb,465,377,35,ink,350)
  if(r.record){
   g.fillStyle=mint;g.beginPath();g.roundRect(828,333,186,58,29);g.fill()
   txt(t('✦ 新纪录','✦ NEW PB'),848,374,english?28:34,'#342359')
  }
  txt(r.worst?t('漏拍最多  ·  ','Most misses · ')+r.worst[0]+'  × '+r.worst[1]:r.full?t('全连达成！','Full combo!'):t('连击中断','Combo broken'),64,990,english?35:45,mint,620)
  Object.entries(r.counts).forEach(([k,v],j)=>{txt(t(["完美","优秀","不错","漏拍","错键","早松","空敲"][j],k),64+j*139,806,25,ink,125);txt(v,64+j*139,884,54,mint)})
 }else{
  for(let i=0;i<3;i++)ring(262,564,158,i*2.094-1.53,(i+1)*2.094-1.61,i<r.count?mint:'#ffffffa8',32)
  txt((r.count||0)+' / 3',171,577,70);txt(t('今日打卡','Today'),english?210:191,637,34)
  txt(Math.round(r.seconds) +t(' 秒',' sec'),504,519,94,mint);txt(r.streak?t('连续打卡 '+r.streak+' 天','Streak · '+r.streak+(r.streak===1?' day':' days')):t('分段练习','Practice'),506,623,49)
  txt(t('保持 '+r.holds+' 次',r.holds+(r.holds===1?' hold':' holds')),69,846,46,ink,300);txt(t('完成 '+r.segments+' 段',r.segments+(r.segments===1?' move':' moves')),391,846,46,ink,285);txt(t('切换 '+r.switches+' 次',r.switches+(r.switches===1?' switch':' switches')),706,846,44)
 }
 const coach=coaches[p.male].name.toUpperCase()
 if(!p.game)txt(new Date().toLocaleDateString(t('zh-CN','en-US'))+'   /   '+coach,64,993,36)
 txt(p.game?coach:t('今天也动一动','KEEP MOVING'),719,993,34)
}
