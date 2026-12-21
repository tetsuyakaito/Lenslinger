import {Gesture,Calibrator,observe,standard,mapTip} from '../src/gesture'
import {Round} from '../src/game'
function sample(x:number,y:number,angle=0){
 const m=Array.from({length:21},()=>({x:.5,y:.5,z:0}))
 m[0].y+=.14
 for(let i=5;i<=8;i++)m[i].x+=(i-5)*.06
 m[4].x+=x;m[4].y-=y
 const a=angle*Math.PI/180
 for(const p of m){const dx=p.x-.5,dy=p.y-.5;p.x=.5+dx*Math.cos(a)-dy*Math.sin(a);p.y=.5+dy*Math.cos(a)+dx*Math.sin(a)}
 return observe(m,1)!
}
const up=sample(.04,.14),c=new Calibrator();c.stage=1
for(let i=0;i<10;i++)c.add(up)
c.stage=2
const cal=c.finish()
for(const [label,x,y] of [['straight down',.04,0],['mostly down',.06,.01],['half toward tip',.11,.07],['near tip',.16,.02]] as const){
 const g=new Gesture()
 g.feed(up,0,cal,.26,'manual')
 let press=sample(x,y)
 console.log(label,'closure',Math.round(100*(1-press.tipGap/up.tipGap)),g.feed(press,33,cal,.26,'manual').fire)
}
for(let i=0;i<3;i++){c.add(sample(.04,0));c.add(up)}
console.log('downward calibration count',c.count)
for(const a of [0,30,45,60]){const g=new Gesture();g.feed(sample(.04,.14,a),0,cal,.26,'manual');console.log('angle',a,'armed',g.armed)}
const r=new Round();r.spawn();const r2=new Round();r2.spawn();console.log('identical first bird',JSON.stringify(r.birds)===JSON.stringify(r2.birds))
const g=new Gesture()
for(const [i,f] of [1,.48,1,.49,1].entries())console.log('single-frame outlier',i,g.feed({...up,tipGap:f*up.tipGap},i*33,cal,.26,'manual').fire)
// Compare a local-coordinate thumb pull with current distance logic.
for(const dir of [1,-1])for(const deg of [0,30,45,60]){
 const rad=deg*Math.PI/180
 function height(x:number,y:number){
  const a={x:dir*.18*Math.cos(rad),y:dir*.18*Math.sin(rad)}
  const b={x:dir*x*Math.cos(rad)+y*Math.sin(rad),y:dir*x*Math.sin(rad)-y*Math.cos(rad)}
  return Math.abs(a.x*b.y-a.y*b.x)/Math.hypot(a.x,a.y)
 }
 const top=height(.04,.14),end=height(.04,0)
 const progress=(h:number)=>(top-h)/(top-end)
 const vals=[0,.49,.50,1].map(f=>progress(height(.04,.14*(1-f)))>=.5-1e-8)
 console.log('proposed threshold',dir,deg,vals)
}
