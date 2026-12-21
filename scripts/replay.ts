// A deterministic mathematical fixture for algorithm checks. No camera or trained model here.
import { Gesture, standard, type Sample } from '../src/gesture'
import { quantile } from '../src/metrics'

function replay(weight: number, moving: boolean) {
  const g = new Gesture()
  const error: number[] = []
  let seed = 58
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return (seed / 4294967296 - 0.5) * 0.018
  }
  for (let i=0; i<630; i++) {
    const target = moving ? 240 + 125 * Math.sin(i / 30 * 4) : 240
    const s: Sample = {
      tip: {x:1 - (standard.left + (standard.right-standard.left)*target/480)+noise(), y:0.5+noise()},
      wrist: {x:0.5, y:0.65}, height: .8, tipGap:1, bend: 6, open:false,
    }
    const {aim} = g.feed(s, i*1000/30, standard, weight,'manual')
    if(i>=30)error.push(Math.hypot(aim.x-target,aim.y-135))
  }
  const step = new Gesture()
  for(let i=0;i<80;i++){
    const s={tip:{x:i===0?.7:.3,y:.5},wrist:{x:.4,y:.6},height:.8,tipGap:1,bend:0,open:false}
    const p=step.feed(s,i*1000/30,standard,weight,'manual').aim
    if(p.x>=90+300*.9){
      return {weight,moving,p50:quantile(error,.5).toFixed(2),p95:quantile(error,.95).toFixed(2),extraFrames:i-1}
    }
  }
}
for (const w of [0,.26,.65])for (const moving of [false,true]) console.log(JSON.stringify(replay(w,moving)))
