import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Gesture, Tracking, Calibrator, observe, mapTip, standard, type Sample } from '../src/gesture'
import { Round, mapPointer, CAPACITY } from '../src/game'
import { Metrics } from '../src/metrics'
import { themes, themeAt, type Theme } from '../src/themes'

const pose = (press: number, x = 0.5, open = false, y = 0.4): Sample => ({
  tip: { x, y: 0.5 },
  wrist: { x: 0.4, y },
  bend: 5, height: .8 - press / 90, tipGap: 1 - press/100,
  open,
})
test('video mirrors exactly once and clamps reach bounds', () => {
  assert.equal(mapTip({ x: 0.1, y: 0.1 }, standard).x, 480)
  assert.equal(mapTip({ x: 0.99, y: 0.9 }, standard).x, 0)
  assert.ok(Math.abs(mapTip({ x: 0.5, y: 0.5 }, standard).y - 135) < 0.001)
})
test('letterbox and resize map to the same centre', () => {
  for (const [w, h, y] of [
    [1440, 810, 0],
    [1024, 576, 96],
  ])
    assert.deepEqual(mapPointer(w / 2, y + h / 2, { left: 0, top: y, width: w, height: h }), {
      x: 240,
      y: 135,
    })
})
test('calibration requires range, extension and three complete thumb presses', () => {
  let a = new Calibrator()
  a.add({ ...pose(0, 0.2), tip: { x: 0.2, y: 0.2 } })
  assert.ok(!a.ready)
  a.add({ ...pose(0), tip: { x: 0.8, y: 0.8 } })
  assert.ok(a.ready)
  a.stage++
  for (let i = 0; i < 8; i++) a.add(pose(7))
  assert.ok(a.ready)
  a.stage++
  for (let i = 0; i < 3; i++) {
    a.add(pose(80))
    a.add(pose(8))
  }
  assert.ok(a.ready)
  assert.ok(Math.abs(a.finish().openGap - .93) < 1e-6)
})
test('synthetic joint geometry distinguishes bent and straight fingers', () => {
  const pts = Array.from({ length: 21 }, () => ({ x: 0.3, y: 0.8, z: 0 }))
  pts[9].y = 0.6
  pts[5].y = 0.5
  pts[6].y = 0.4
  pts[7].y = 0.3
  pts[8].y = 0.2
  assert.ok(observe(pts, 1)!.bend < 1)
  pts[8].y = 0.4
  pts[8].x = 0.5
  assert.equal(observe(pts, 1)!.bend, 90)
  assert.equal(observe([], 1), null)
})
test('confirmation frame captures its own coordinates and time', () => {
  const g = new Gesture(),
    feed = (b: number, x: number, t: number) => g.feed(pose(b, x), t, standard, 0, 'manual')
  let before = feed(10, 0.25, 0),
    early = feed(53, 0.44, 20),
    fire = feed(55, 0.45, 33),
    after = feed(90, 0.6, 66)
  // The opening is .90. A gap of .47 is short of halfway, .45 is the threshold.
  assert.equal(early.fire, false)
  assert.equal(fire.fire, true)
  assert.equal(fire.stamp, 33)
  assert.equal(fire.aim.x, mapTip(pose(55, 0.45).tip, standard).x)
  assert.notEqual(before.aim.x, fire.aim.x)
  assert.notEqual(fire.aim.x, after.aim.x)
  assert.ok(!after.fire)
})
test('held, noisy, and initially closed fingers only rearm after extension', () => {
  const g = new Gesture()
  assert.deepEqual(
    [87, 0, 34, 47, 50, 88, 53, 47, 59, 33, 10, 58].map(
      (b, i) => g.feed(pose(b), i * 40, standard, 0.2, 'manual').fire,
    ),
    [false, false, false, false, true, false, false, false, false, false, false, true],
  )
  g.reset()
  assert.equal(g.feed(pose(90), 600, standard, 0, 'manual').fire, false)
})
test('a thumb release into open fingers does not reload. A deliberate palm hold does', () => {
  const g = new Gesture(),
    feed = (t: number, a: number, o = true) => g.feed(pose(a, 0.4, o), t, standard, 0, 'palm')
  feed(0, 0, false)
  const f = feed(31, 65, false)
  assert.ok(f.fire && !f.reload)
  for (const t of [60, 120, 520, 820, 1200]) assert.ok(!feed(t, 8).reload)
  feed(1240, 0, false)
  feed(1280, 0)
  assert.ok(feed(1590, 0).reload)
  assert.ok(!feed(1800, 0).reload)
})
test('wrist flick and simultaneous thumb press are exclusive', () => {
  const g = new Gesture(),
    feed = (b: number, t: number, y: number) => g.feed(pose(b, 0.4, false, y), t, standard, 0, 'flick')
  feed(2, 0, 0.7)
  assert.ok(feed(0, 88, 0.4).reload)
  feed(0, 580, 0.7)
  let f = feed(65, 651, 0.4)
  assert.ok(!f.reload && f.fire)
})
test('tracking grace, interrupted countdown and reacquisition', () => {
  let tr = new Tracking(300, 200)
  assert.ok(!tr.update(0, true, true))
  tr.update(120, true, true)
  tr.update(201, true, true)
  assert.ok(tr.update(234, true, true))
  assert.ok(!tr.update(250, false, false))
  assert.ok(!tr.paused)
  tr.update(550, false, false)
  assert.ok(tr.paused)
  tr.update(620, true, true)
  tr.update(790, false, false)
  tr.update(840, true, true)
  tr.update(995, true, true)
  assert.ok(tr.paused)
  assert.ok(!tr.update(1050, true, true))
  assert.ok(tr.update(1070, true, true))
})
test('only one overlapping hit, capped streak, miss and empty shots', () => {
  const r = new Round()
  r.practice = true
  r.spawn()
  r.birds.push({ ...r.birds[0] })
  const p = { ...r.birds[0] }
  assert.equal(r.fire(p)?.points, 100)
  assert.equal(r.birds.length, 1)
  r.fire({ x: 2, y: 2 })
  assert.equal(r.accuracy, 50)
  assert.equal(r.streak, 0)
  for (let i = 0; i < 3; i++) r.fire({ x: 5, y: 2 })
  assert.equal(r.fire(p), null)
  assert.equal(r.shots, CAPACITY)
  assert.equal(r.accuracy, 20)
  assert.ok(!r.autoReady())
  r.step(1.01)
  assert.ok(r.autoReady())
  r.reload()
  r.streak = 15
  assert.equal(r.fire(p)?.points, 200)
})
test('seeded repeatable flight and frame-rate independence', () => {
  let a = new Round(),
    b = new Round()
  for (let i = 0; i < 90; i++) a.step(1 / 60)
  for (let i = 0; i < 180; i++) b.step(1 / 120)
  assert.ok(Math.abs(a.birds[0].x - b.birds[0].x) < 1)
  assert.ok(Math.abs(a.birds[0].y - b.birds[0].y) < 1)
})
test('quality responds to sustained load and respects an override', () => {
  const perf = new Metrics()
  for (let i = 0; i < 100; i++) perf.frame(i * 30, 3)
  assert.equal(perf.quality, 1)
  perf.frame(3020, 2)
  assert.equal(perf.quality, 2)
  perf.frame(3050, 0)
  assert.equal(perf.quality, 0)
})
test('themes share one typed contract and a fixture can override the palette', () => {
  const fixture: Theme = { ...themeAt('A'), sky: ['#111', '#333'] }
  assert.notEqual(themes[0].sky[0], fixture.sky[0])
  assert.equal(new Set(themes.map((t) => t.id)).size, 3)
})

test('both hands: thumb motion fires once with stationary index, curling alone cannot fire', () => {
  for (const sign of [-1,1]) {
    const m=Array.from({length:21},()=>({x:.5,y:.6,z:0}))
    m[0].y=.8
    for(let i=5;i<=8;i++) m[i].x=.5+sign*(i-5)*.06
    m[4].x=.5+sign*.04
    const g=new Gesture()
    const press=(y:number,t:number)=>{
      m[4].y=y
      m[4].x=.5+sign*(y>.5?.14:.04)
      return g.feed(observe(m,1)!,t,standard,.26,'manual')
    }
    const up=press(.43,0)
    const down=press(.58,33)
    assert.equal(down.fire,true)
    assert.ok(Math.hypot(down.aim.x-up.aim.x,down.aim.y-up.aim.y)<1e-8)
    assert.ok(!press(.59,66).fire)
    press(.43,99)
    assert.ok(press(.58,132).fire)
    press(.43,165)
    m[8].x=.5;m[8].y=.76
    assert.ok(!press(.43,198).fire)
    assert.ok(!press(.58,230).fire)
  }
})
test('thumb falling away from the index or an open palm cannot shoot',()=>{
 const g=new Gesture()
 g.feed(pose(0),0,standard,0,'manual')
 assert.ok(!g.feed({...pose(70),tipGap:1},33,standard,0,'manual').fire)
 assert.ok(!g.feed(pose(75,.5,true),66,standard,0,'palm').fire)
})

test('near-tip contact fires even when the index slopes upwards, once per lift', () => {
  for(const sign of [-1,1]){
    const m=Array.from({length:21},()=>({x:.5,y:.6,z:0}))
    m[0].y=.8
    for(let i=5;i<=8;i++)m[i]={x:.5+sign*(i-5)*.06,y:.6-(i-5)*.03,z:0}
    const g=new Gesture()
    const sample=(near:boolean,t:number)=>{
      m[4]={x:near?m[8].x-sign*.055:.5,y:near?.48:.4,z:0}
      const s=observe(m,1)!
      if(near){assert.ok(s.tipGap!>.2 && s.tipGap!<.39);assert.ok(s.height>standard.release)}
      return g.feed(s,t,standard,.26,'manual')
    }
    const a=sample(false,0),b=sample(true,33)
    assert.ok(!a.fire&&b.fire)
    assert.deepEqual(a.aim,b.aim)
    assert.ok(!sample(true,66).fire)
    assert.ok(!sample(true,150).fire)
    sample(false,210)
    assert.ok(sample(true,245).fire)
  }
})
test('halfway gap only, with hysteresis on release and no shot on acquisition',()=>{
 for (const gap of [.55, .9, 1.35, 2]) {
  const g = new Gesture()
  const press = (closure: number) => g.feed({...pose(0),tipGap:gap*(1-closure)},0,
    {...standard,openGap:gap},0,'manual').fire
  assert.deepEqual([.89,0,.25,.49,.499,.50,.80,.49,.50,.20,.55,0,.51].map(press),
    [false,false,false,false,false,true,false,false,false,false,false,false,true])
 }
})
test('lift is applied equally to the camera reticle and shot and keeps the borders reachable',()=>{
 const g=new Gesture()
 const a=g.feed(pose(0),0,standard,.26,'manual',2)
 const b=g.feed(pose(50),33,standard,.26,'manual',2)
 assert.ok(b.fire)
 assert.deepEqual(a.aim,b.aim)
 assert.ok(Math.abs(b.aim.y-129.6)<1e-6)
 assert.ok(Math.abs(b.aim.x-240)<1e-8)
 for (const lift of [-6,0,2,8]){
   const points=Array.from({length:101},(_,i)=>mapTip({x:.5,y:.18+.64*i/100},standard,lift).y)
   assert.equal(points[0],0)
   assert.equal(points[100],270)
   assert.ok(points.slice(1).every((y,i)=>y>points[i]))
 }
})
test('translating, mirroring and scaling the hand cannot close the gap',()=>{
 for (const aspect of [4/3,16/9]) for (const dir of [-1,1]){
  const sample=(k:number,move:number,press:number)=>{
    const m=Array.from({length:21},()=>({x:.45+move,y:.5,z:0}))
    m[0].y+=k*aspect
    for(let i=5;i<=8;i++)m[i].x+=dir*(i-5)*k/3
    m[4].x+=dir*k*press
    m[4].y-=.75*aspect*k*(1-press)
    return observe(m,aspect)!
  }
  const g=new Gesture(),c={...standard,openGap:1.25}
  for(const k of [.13,.10,.08,.17])assert.ok(!g.feed(sample(k,.08,0),0,c,.26,'manual').fire)
  assert.ok(!g.feed(sample(.09,0,.49),0,c,.26,'manual').fire)
  assert.ok(g.feed(sample(.09,0,.5),33,c,.26,'manual').fire)
 }
})
test('steady aim rejects small noise and large intentional movement crosses immediately',()=>{
 const g=new Gesture()
 const aim=(x:number,t:number)=>g.feed(pose(0,x),t,standard,.26,'manual').aim.x
 aim(.5,0)
 assert.ok(Math.abs(aim(.505,33)-240)<2)
 assert.ok(Math.abs(aim(.7,66)-90)<.1)
})
test('horizontal and vertical reach progress independently on a fresh run',()=>{
  const c = new Calibrator()
  c.add({...pose(0),tip:{x:.5,y:.45}})
  assert.deepEqual(c.coverage,{width:0,height:0})
  c.add({...pose(0),tip:{x:.68,y:.45}})
  assert.deepEqual(c.coverage,{width:100,height:0})
  assert.equal(c.ready,false)
  c.add({...pose(0),tip:{x:.5,y:.62}})
  assert.equal(c.ready,true)
  c.stage++
  for(let i=0;i<8;i++){
    c.add(pose(0))
    c.add(pose(0,.5,true))
  }
  assert.equal(c.ready,true)
})
test('previewing aim during countdown never arms a shot',()=>{
  const g=new Gesture()
  const a=g.point(pose(0,.31,true),100,standard,.26,2)
  const b=g.point(pose(0,.76),133,standard,.26,2)
  assert.ok(a.x > b.x + 200)
  assert.equal(g.armed,false)
  assert.equal(g.feed(pose(70),166,standard,.26,'manual').fire,false)
})
