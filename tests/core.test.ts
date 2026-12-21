import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Gesture,
  Tracking,
  Calibrator,
  observe,
  mapTip,
  standard,
  type Sample,
} from '../src/gesture'
import { Round, mapPointer, CAPACITY } from '../src/game'
import { Metrics } from '../src/metrics'
import { themes, themeAt, type Theme } from '../src/themes'

const pose = (press: number, x = 0.5, open = false, y = 0.4): Sample => ({
  tip: { x, y: 0.5 },
  wrist: { x: 0.4, y },
  bend: 5,
  gap: .76 - .0072 * press,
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
  let a = new Round(47),
    b = new Round(47)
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

test('steady aim rejects small noise and large intentional movement crosses immediately', () => {
  const g = new Gesture()
  const aim = (x: number, t: number) => g.feed(pose(0, x), t, standard, 0.26, 'manual').aim.x
  aim(0.5, 0)
  assert.ok(Math.abs(aim(0.505, 33) - 240) < 2)
  assert.ok(Math.abs(aim(0.7, 66) - 90) < 0.1)
})
test('previewing aim during countdown never arms a shot', () => {
  const g = new Gesture()
  const a = g.point(pose(0, 0.31, true), 100, standard, 0.26, 2)
  const b = g.point(pose(0, 0.76), 133, standard, 0.26, 2)
  assert.ok(a.x > b.x + 200)
  assert.equal(g.armed, false)
  assert.equal(g.feed(pose(70), 166, standard, 0.26, 'manual').fire, false)
})
function sequence() {
  const g = new Gesture()
  let t = 0
  const feed = (
    p: number,
    x = 0.5,
    open = false,
    mode: 'manual' | 'palm' | 'flick' = 'manual',
    y = 0.4,
  ) => g.feed(pose(p, x, open, y), (t += 33), standard, 0, mode, 2)
  return { feed, g }
}
test('two steps learn the full travel of two pinches', () => {
  const c = new Calibrator()
  c.add(pose(0, 0.3))
  assert.ok(!c.ready)
  c.add({ ...pose(0, 0.7), tip: { x: 0.7, y: 0.71 } })
  assert.ok(c.ready)
  c.stage++
  for (let i = 0; i < 8; i++) c.add(pose(0))
  for (const p of [99, 0, 0]) c.add(pose(p))
  assert.equal(c.count, 0)
  for (const p of [100, 100, 0, 0, 100, 100, 0, 0]) c.add(pose(p))
  assert.ok(c.ready)
  assert.ok(Math.abs(c.finish().downGap - .04) < 0.0001)
})
test('single noisy frames neither shoot nor rearm and half travel fires once', () => {
  const { feed } = sequence()
  const shots = [100, 100, 0, 0, 100, 0, 49, 50, 50, 90, 0, 99, 99, 0, 0, 50, 50].map((p, i) =>
    feed(p).fire ? i : -1,
  )
  assert.deepEqual(
    shots.filter((n) => n >= 0),
    [8, 16],
  )
})
test('curl, tracking loss and repeated timestamps cannot confirm', () => {
  for (const bad of ['curl','loss','duplicate']) {
    const { g, feed } = sequence()
    feed(0)
    feed(0)
    feed(85)
    if (bad === 'loss') g.reset()
    const b = { ...pose(80), bend: bad === 'curl' ? 75 : 0, open: bad === 'palm' }
    assert.equal(g.feed(b, bad === 'duplicate' ? 99 : 132, standard, 0, 'manual').fire, false)
  }
})
test('damps tiny movement while pressing and permits deliberate sweeps', () => {
  const { feed } = sequence()
  feed(0)
  const rest = feed(0)
  feed(60, 0.505)
  const f = feed(60, 0.505)
  assert.ok(f.fire && Math.abs(rest.aim.x - f.aim.x) < 1)
  feed(0)
  feed(0)
  feed(55, 0.55)
  assert.deepEqual(feed(60, 0.6).aim, mapTip({ x: 0.6, y: 0.5 }, standard, 2))
})
test('left and right pinches work across wrist roll, scale and aspect ratio', () => {
  for (const dir of [1, -1])
    for (const a of [0, 30, 45, 60, 100])
      for (const aspect of [4 / 3, 16 / 9]) {
        const g = new Gesture()
        const samples = [0, 0, 49, 50, 50, 80].map((p, i) => {
          const angle = ((a + 2 * i) * Math.PI) / 180,
            k = 0.1 + i * 0.004
          const point = (x: number, y: number) => ({
            x: 0.5 + k * (dir * x * Math.cos(angle) - y * Math.sin(angle)),
            y: 0.5 + aspect * k * (dir * x * Math.sin(angle) + y * Math.cos(angle)),
            z: 0,
          })
          const m = Array.from({ length: 21 }, () => point(0, 0))
          m[0] = point(0, 1)
          for (let j = 5; j <= 8; j++) m[j] = point((j - 5) * 0.4, 0)
          m[12]=point(.3,0);m[4]=point(.3,-(.76-p*.0072))
          return g.feed(observe(m, aspect)!, i * 33, standard, 0.26, 'manual').fire
        })
        assert.deepEqual(samples, [false, false, false, false, true, false])
      }
})
test('intentional open palm hold and flick still reload', () => {
  const g = new Gesture()
  const at = (t: number, open: boolean) => g.feed(pose(0, 0.5, open), t, standard, 0, 'palm')
  at(0, false)
  at(33, true)
  assert.ok(at(355, true).reload)
  assert.ok(!at(400, true).reload)
  const { feed } = sequence()
  feed(0, 0.5, false, 'flick', 0.75)
  assert.ok(feed(0, 0.5, false, 'flick', 0.45).reload)
})
test('seeded runs produce varied formations and 5% gold over a large sample', () => {
  const r = new Round(319),
    paths = new Set<string>()
  let n = 0,
    gold = 0
  for (let i = 0; i < 5000; i++) {
    r.birds = []
    r.spawn()
    paths.add(r.birds[0].path)
    if (r.birds.length === 3) {
      assert.equal(new Set(r.birds.map((b) => b.dir)).size, 1)
      assert.equal(new Set(r.birds.map((b) => b.base)).size, 3)
    }
    n += r.birds.length
    gold += r.birds.filter((b) => b.golden).length
  }
  assert.deepEqual([...paths].sort(), ['dive', 'flock', 'glide', 'wave', 'zigzag'])
  assert.ok(gold / n > 0.035 && gold / n < 0.065)
})
test('bonus awards 500 extra and slow motion never slows reload time', () => {
  const r = new Round(34)
  for (let i = 0; i < 5; i++) {
    r.birds = []
    r.spawn()
    const bird = r.birds[0]
    bird.age = 1
    const hit = r.fire(bird)
    if (!i) assert.equal(hit?.points, 600)
  }
  assert.equal(r.peak, 5)
  assert.ok(r.gold >= 1)
  assert.ok(r.scale < 0.5)
  r.step(1.01)
  assert.ok(r.autoReady())
  assert.ok(r.flightTime < 0.51)
  r.step(0.2)
  assert.equal(r.scale, 1)
  r.reload()
  r.fire({ x: -70, y: 0 })
  assert.equal(r.peak, 5)
  assert.equal(r.streak, 0)
})
test('practice excludes gold and streak slow motion', () => {
  const r = new Round(34)
  r.practice = true
  for (let i = 0; i < 5; i++) {
    r.spawn()
    r.fire(r.birds[0])
  }
  assert.equal(r.gold, 0)
  assert.equal(r.scale, 1)
})
test('hit testing honors visible wing and excludes empty sky', () => {
  const r = new Round(231)
  r.practice = true
  r.spawn()
  const b = r.birds[0]
  assert.equal(r.fire(b, () => false)?.points, 0)
  assert.ok(r.fire({ x: b.x - 16, y: b.y - 16 }, () => true)?.points)
})
test('pinching the middle tip works while knuckle and thumb are fixed',()=>{
 const g=new Gesture()
 const pose=Array.from({length:21},()=>({x:.4,y:.55,z:0}))
 pose[0].y=.75
 for(let j=5;j<=8;j++)pose[j].x=.4+(j-5)*.06
 pose[4].y=.4
 const trigger=[.6,.6,.6,.42,.42,.42,.6,.6,.42,.42].map((y,i)=>{
   pose[12].y=y
   const s=observe(pose,1)!
   return g.feed(s,33*i,standard,.26,'manual').fire
 })
 assert.deepEqual(trigger,[false,false,false,false,true,false,false,false,false,true])
})
