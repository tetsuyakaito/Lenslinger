import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Gesture,
  AimCenter,
  Tracking,
  TipGuard,
  Calibrator,
  observe,
  bend,
  mapTip,
  standard,
  type Sample,
} from '../src/gesture'
import { Round, durations, formatTime, CAPACITY } from '../src/game'
import { defaults } from '../src/settings'
import { Metrics } from '../src/metrics'
import { themes, themeAt, type Theme } from '../src/themes'

const pose = (press: number, x = 0.5, open = false, y = 0.4): Sample => ({
  tip: { x, y: 0.5 },
  wrist: { x: 0.4, y },
  indexExtended: true,
  palmTravel: .45 + .004 * press,
  angle: 90 + .6 * press,
  curl: press / 100,
  open,
})
test('video mirrors exactly once and clamps reach bounds', () => {
  assert.equal(mapTip({ x: 0.1, y: 0.1 }, standard).x, 480)
  assert.equal(mapTip({ x: 0.99, y: 0.9 }, standard).x, 0)
  assert.ok(Math.abs(mapTip({ x: 0.5, y: 0.5 }, standard).y - 135) < 0.001)
})
test('synthetic joint geometry distinguishes bent and straight fingers', () => {
  const pts = Array.from({ length: 21 }, () => ({ x: 0.3, y: 0.8, z: 0 }))
  pts[9].y = 0.6
  pts[5].y = 0.5
  pts[6].y = 0.4
  pts[7].y = 0.3
  pts[8].y = 0.2
  assert.ok(bend(pts, 5, 1) < 1)
  pts[8].y = 0.4
  pts[8].x = 0.5
  assert.equal(bend(pts, 5, 1), 90)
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
test('practice has unlimited ammo, one overlapping hit, capped streak and misses', () => {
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
  for (let i = 0; i < 100; i++) assert.ok(r.fire({ x: 5, y: 2 }))
  assert.equal(r.shots, 102)
  assert.equal(r.ammo, CAPACITY)
  assert.equal(r.emptyAt, -1)
  assert.equal(r.reload(),false)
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
  const g = new Gesture('middle')
  const aim = (x: number, t: number) => g.feed(pose(0, x), t, standard, 0.26, 'manual').aim.x
  aim(0.5, 0)
  assert.ok(Math.abs(aim(0.505, 33) - 240) < 2)
  assert.ok(Math.abs(aim(0.7, 66) - 90) < 0.1)
})
test('previewing aim during countdown never arms a shot', () => {
  const g = new Gesture('middle')
  const a = g.point(pose(0, 0.31, true), 100, standard, 0.26, 2)
  const b = g.point(pose(0, 0.76), 133, standard, 0.26, 2)
  assert.ok(a.x > b.x + 200)
  assert.equal(g.armed, false)
  assert.equal(g.feed(pose(70), 166, standard, 0.26, 'manual').fire, false)
})
function sequence() {
  const g = new Gesture('middle')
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
test('two steps learn the full travel of two middle finger curls', () => {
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
  assert.ok(Math.abs(c.finish().fullCurl - 1) < 0.0001)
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
test('missing middle joints, tracking loss and repeated timestamps cannot confirm', () => {
  for (const bad of ['missing','loss','duplicate']) {
    const { g, feed } = sequence()
    feed(0)
    feed(0)
    feed(85)
    if (bad === 'loss') g.reset()
    const b = bad === 'missing' ? { ...pose(80), curl: null } : pose(80)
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
test('left and right middle curls work across wrist roll, scale and aspect ratio', () => {
  for (const dir of [1, -1])
    for (const a of [0, 30, 45, 60, 100])
      for (const aspect of [4 / 3, 16 / 9]) {
        const g = new Gesture('middle')
        const samples = [87, 93, 100, 126, 132, 145].map((p, i) => {
          const angle = ((a + 2 * i) * Math.PI) / 180,
            k = 0.1 + i * 0.004
          const point = (x: number, y: number) => ({
            x: 0.5 + k * (dir * x * Math.cos(angle) - y * Math.sin(angle)),
            y: 0.5 + aspect * k * (dir * x * Math.sin(angle) + y * Math.cos(angle)),
            z: 0,
          })
          const m = Array.from({ length: 21 }, () => point(0, 0))
          m[0] = point(0, 1)
          for (let j = 5; j <= 8; j++) m[j] = point(.22, -(j - 5) * .31)
          const theta = p * Math.PI / 180
          m[10] = point(0, -.44)
          m[11] = point(.30 * Math.sin(theta), -.44 - .30 * Math.cos(theta))
          m[12] = point(.52 * Math.sin(theta), -.44 - .52 * Math.cos(theta))
          return g.feed(observe(m, aspect)!, i * 33, standard, 0.26, 'manual').fire
        })
        assert.deepEqual(samples, [false, false, false, false, true, false])
      }
})
test('intentional open palm hold and flick still reload', () => {
  const g = new Gesture('middle')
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
  while (r.ammo) r.fire({ x: -70, y: 0 })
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
// Rotate the middle finger out of the image plane. Keep the thumb independent.
function hand(degrees: number) {
  const m = Array.from({ length: 21 }, () => ({ x: .45, y: .5, z: 0 }))
  m[0].y = .7
  for (let i = 5; i <= 8; i++) m[i] = { x: .51, y: .5 - (i - 5) * .06, z: 0 }
  m[10].y = .41
  const angle = degrees * Math.PI / 180
  for (const [i, length] of [[11, .06], [12, .1]]) {
    m[i].y = .41 - length * Math.cos(angle)
    m[i].z = -length * Math.sin(angle)
  }
  return m
}
test('thumb can touch the middle fingertip without firing, then stay still throughout two shots', () => {
  const g = new Gesture('middle')
  const fired: number[] = []
  const frames = [90, 90, 90, 90, 90, 90, 125, 135, 140, 150, 110, 90, 95, 125, 125]
  frames.forEach((degrees, i) => {
    const m = hand(degrees)
    m[4] = i === 2 || i === 3 ? { ...m[12] } : { x: .2, y: .55, z: .01 }
    const s = observe(m, 1)!
    const event = g.feed(s, 33 * i, standard, .26, 'manual', defaults.lift)
    if (event.fire) fired.push(i)
    assert.deepEqual(event.aim, mapTip(m[8], standard, defaults.lift))
  })
  assert.deepEqual(fired, [7, 14])
})
test('straight finger moving toward wrist and collapsed joints cannot shoot', () => {
  const g = new Gesture('middle')
  for (let i = 0; i < 9; i++) {
    const m = hand(0)
    if (i > 2) for (const j of [10,11,12]) m[j].y = 1 - m[j].y
    if (i > 5) m[11] = m[10]
    const s = observe(m, 1)!
    if (i > 5) assert.equal(s.curl, null)
    assert.equal(g.feed(s, i * 33, standard, 0, 'manual').fire, false)
  }
})
test('only middle curl controls fire, independent of index bend', () => {
  const g = new Gesture('middle')
  const events = [0,0,0,0,100,100].map((curl, i) =>
    g.feed({...pose(curl), indexExtended: i < 2}, 33 * i, standard, 0, 'manual').fire)
  assert.deepEqual(events, [false,false,false,false,false,true])
})
test('lift raises centre aim by 9% with no horizontal change and preserves both edges', () => {
  const aim = (y: number, lift: number) => mapTip({x: .45, y}, standard, lift)
  const base = aim(.5, 0), lifted = aim(.5, defaults.lift)
  assert.equal(lifted.x, base.x)
  assert.ok(Math.abs(base.y - lifted.y - 24.3) < 1e-6)
  assert.ok(lifted.y < aim(.5, 5).y)
  for (const lift of [-20, -6, 0, 5, 9, 20]) {
    assert.equal(aim(standard.top, lift).y, 0)
    assert.equal(aim(standard.bottom, lift).y, 270)
    for (let i = 1; i <= 100; i++) assert.ok(aim(i/100, lift).y >= aim((i-1)/100, lift).y)
  }
})

test('going from straight to a right angle does not shoot, returning to 90 rearms', () => {
  const g = new Gesture('middle')
  const frames = [0, 0, 60, 85, 90, 95, 101, 110, 130, 132, 144, 135, 90, 130, 145, 102, 93, 135, 140]
  const fires = frames.map((degrees, i) => {
    const s = observe(hand(degrees), 1)!
    assert.ok(Math.abs(s.angle! - degrees) < 1e-4)
    return g.feed(s, i * 33, standard, .26, 'manual').fire ? i : -1
  })
  assert.deepEqual(fires.filter(i => i !== -1), [9,18])
})
test('a middle finger bent at the base can curl into the palm without straightening', () => {
  const g = new Gesture('middle')
  const fired = [0,0,15,55,65,70,0,0,50,60].map((degrees, i) => {
    const m = hand(0)
    m[10] = {x: .45, y: .5, z: -.09}
    for (const [j,d] of [[11,.06],[12,.1]]) {
      const angle = degrees * Math.PI / 180
      m[j].y = .5 + Math.sin(angle)*d
      m[j].z = -.09 - Math.cos(angle)*d
    }
    const s = observe(m, 1)!
    return g.feed(s, 33*i, standard, 0, 'manual').fire ? i : -1
  })
  assert.deepEqual(fired.filter(i => i !== -1), [4,9])
})
test('moving only the index while the middle stays at rest cannot fire', () => {
  const g = new Gesture('middle')
  for (let i = 0; i < 8; i++) {
    const m = hand(90)
    if (i >= 3) m[8].z = .24
    assert.equal(g.feed(observe(m,1)!, i*33, standard, 0,'manual').fire, false)
  }
})
test('calibration accepts a 90 degree rest and two partial curls', () => {
  const c = new Calibrator()
  c.add(pose(0,.25))
  c.add({...pose(0), tip: {x:.75, y:.74}})
  assert.ok(c.ready)
  c.stage++
  const frames = [92,94,87,89,92,91,90,90,135,135,91,90,132,130,95,93]
  for (const d of frames) c.add(observe(hand(d),1)!)
  assert.ok(c.ready)
  const g = new Gesture('middle')
  const shots = [95,95,125,127,90,90,130,130].map((d,i) =>
     g.feed(observe(hand(d),1)!, i*33, c.finish(), 0,'manual').fire)
  assert.deepEqual(shots,[false,false,false,true,false,false,false,true])
})
test('height calibration compensates measured bias and rejects a single bad frame', () => {
  for(const c of [standard, {...standard,top:.23, bottom:.69}]) {
    for(const bias of [-.13,0,.09,.16]) {
      const center = new AimCenter()
      const y = c.top + (.5+bias)*(c.bottom-c.top)
      for (let i=0;i<5;i++) center.add({...pose(0),tip:{x:.5,y:i===2 ? .15 : y}}, i*33,c)
      const lift = center.correction(145)
      assert.notEqual(lift,null)
      assert.ok(Math.abs(mapTip({x:.5,y},c,lift!).y-135) < .001)
      assert.equal(center.correction(600),null)
      center.add(null,610,c)
      assert.equal(center.correction(620),null)
    }
  }
})
test('unstable and out of range centre samples leave the existing height intact', () => {
  for (const ys of [[.5,.5,.5,.5],[.5,.4,.6,.46,.53],[.8,.81,.8,.8,.8]]) {
    const center = new AimCenter()
    ys.forEach((y,i)=>center.add({...pose(0),tip:{x:.5,y}},i*33,standard))
    assert.equal(center.correction(150),null)
  }
})

test('rotating the index alone cannot fire even with the middle already bent toward the wrist', () => {
  const g = new Gesture('middle')
  for(let i = 0; i < 6; i++) {
    const m = hand(135)
    if (i < 3) m[8].z = -.18
    const sample = observe(m,1)!
    assert.ok(i < 3 ? sample.angle! < 95 : sample.curl! > .5)
    assert.equal(g.feed(sample,33*i,standard,0,'manual').fire,false)
    if (i === 2) assert.ok(g.armed)
  }
})
test('new settings preserve a calibrated 90-degree rest and height without loading old curl thresholds', async () => {
  const { read, store, prefs, key } = await import('../src/settings')
  const data = new Map<string,string>([['lenslinger.curl.1', JSON.stringify({lift:5,cal:standard})]])
  const prev = globalThis.localStorage
  const backup = {...prefs}
  try {
    Object.defineProperty(globalThis, 'localStorage', {configurable:true,value:{
      getItem: (k:string) => data.get(k) ?? null,
      setItem: (k:string, v:string) => data.set(k,v)
    }})
    assert.equal(read().lift, 9)
    assert.equal(read().cal, null)
    prefs.lift = 12.5
    prefs.cal = {...standard,restCurl:.18,fullCurl:.72}
    store()
    assert.equal(read().lift,12.5)
    assert.deepEqual(read().cal, prefs.cal)
    assert.ok(data.has(key))
  } finally {
    Object.assign(prefs, backup)
    Object.defineProperty(globalThis, 'localStorage', {configurable:true,value:prev})
  }
})

// Approximate the dot spacing in the two Test curl screenshots. The hidden
// knuckles are synthetic. The index points toward the lens, not up the image.
function frontPose(pulled: boolean, mirror = 1, scale = 1, roll = 0, aspect = 4 / 3) {
  const point = (x: number, y: number) => ({
    x: .5 + scale * (mirror * x * Math.cos(roll) - y * Math.sin(roll)) / 708,
    y: .5 + scale * aspect * (mirror * x * Math.sin(roll) + y * Math.cos(roll)) / 708,
    z: 0,
  })
  const m = Array.from({length: 21}, () => point(0, 0))
  m[0] = pulled ? point(-22,22) : point(-28,23)
  m[9] = pulled ? point(22,-22) : point(28,-23)
  m[10] = pulled ? point(92,-22) : point(84,-22)
  m[11] = pulled ? point(64,-17) : point(108,-22)
  m[12] = pulled ? point(34,-12) : point(127,-22)
  for (let i = 0; i < 4; i++) m[5+i] = pulled
    ? point(2 + 8*i, -37 - 5*i) : point(11 + 17*i, -55 - 11*i)
  return m
}
test('front-facing trigger fires once, stays down and rearms at the pictured rest', () => {
  for (const mirror of [-1,1]) for (const roll of [0,.7,1.4]) for (const aspect of [4/3,16/9]) {
    const g = new Gesture('middle')
    const shots: number[] = []
    for (const [i,down] of [1,1,0,0,1,0,0,1,1,1,1,1,0,1,1,0,0,1,1].entries()) {
      const s = observe(frontPose(!!down,mirror,.9+i*.02,roll,aspect),aspect)!
      if (g.feed(s,33*i,standard,.26,'manual').fire) shots.push(i)
      if (i === 3) assert.ok(g.armed)
    }
    assert.deepEqual(shots,[8,18])
  }
})
test('front-facing calibration learns two pulls from a shallow index angle', () => {
  const c = new Calibrator()
  c.stage = 1
  for (const down of [0,0,0,0,0,0,0,0,1,1,0,0,1,1,0,0])
    c.add(observe(frontPose(!!down),4/3)!)
  assert.ok(c.ready)
  assert.ok(c.finish().fullCurl >= .5)
})
test('no front-facing shot on reacquisition, collapsed joints or a straight finger', () => {
  for (const bad of ['lost','joint','straight']) {
    const g = new Gesture('middle')
    for (let i=0; i<7; i++) {
      const m = frontPose(i >= 2)
      if (i === 2 && bad === 'lost') g.reset()
      if (i >= 2 && bad === 'joint') m[11] = m[10]
      if (i >= 2 && bad === 'straight') {
        m[10] = { x:.52, y:.48, z:-.09 }
        m[11] = { x:.51, y:.49, z:-.14 }
        m[12] = { x:.5, y:.5, z:-.18 }
      }
      assert.equal(g.feed(observe(m,4/3)!,i*33,standard,0,'manual').fire,false)
    }
  }
})

test('turning a fixed bent hand toward the camera cannot pull the trigger', () => {
  const g = new Gesture('middle')
  for (let i = 0; i < 8; i++) {
    const m = hand(120)
    m[8].z = -.18
    const a = i < 3 ? 0 : Math.PI / 4
    for (const p of m) {
      const y = p.y - .5, z = p.z
      p.y = .5 + y * Math.cos(a) - z * Math.sin(a)
      p.z = y * Math.sin(a) + z * Math.cos(a)
    }
    assert.equal(g.feed(observe(m,1)!,i*33,standard,0,'manual').fire,false)
    if (i === 2) assert.ok(g.armed)
  }
})

test('Play starts with 10 shots and rejects the eleventh until reload', () => {
  const r = new Round()
  assert.equal(r.ammo, 10)
  const p = {x:0,y:0}
  for (let i=0;i<10;i++) assert.ok(r.fire(p))
  assert.equal(r.fire(p),null)
  assert.equal(r.shots,10)
  assert.equal(r.reload(),true)
  assert.equal(r.ammo,10)
  assert.ok(r.fire(p))
})

test('sensitivity preserves calibrated centre, edges, lift and default response', () => {
  const c = {...standard,left:.26,right:.74,top:.14,bottom:.86}
  for (const sensitivity of [0, 20, 50, 75, 100]) {
    assert.deepEqual(mapTip({x:.5,y:.5},c,0,sensitivity), {x:240,y:135})
    for (const lift of [-20,0,9,20]) {
      let previous = {x:0,y:0}
      for (let i=0;i<=100;i++) {
        const tip = {x:1-c.left-(c.right-c.left)*i/100,y:c.top+(c.bottom-c.top)*i/100}
        const p=mapTip(tip,c,lift,sensitivity)
        if (sensitivity === 50) assert.deepEqual(p,mapTip(tip,c,lift))
        assert.ok(p.x >= previous.x && p.y >= previous.y && p.x <= 480 && p.y <= 270)
        if (!i) assert.deepEqual(p,{x:0,y:0})
        previous=p
      }
      assert.deepEqual(previous,{x:480,y:270})
    }
  }
  const [low,base,high]=[0,50,100].map(v=>mapTip({x:.45,y:.55},c,0,v))
  assert.ok(low.x<base.x && base.x<high.x && low.y<base.y && base.y<high.y)
})

function thumbPose(down: boolean, mirror=1, aspect=4/3) {
  const point = (x:number,y:number) => ({x:.5+mirror*x*.16,y:.5+y*.16*aspect,z:0})
  const m = Array.from({length:21},()=>point(0,0))
  m[0]=point(0,1)
  m[2]=point(-.15,.32)
  m[3]=point(.02,down ? .05 : -.25)
  m[4]=point(.25,down ? -.15 : -.66)
  for(let j=5;j<=8;j++) m[j]=point(.25+(j-5)*.28,0)
  return observe(m,aspect)!
}
test('thumb approaches the straight index without contact and needs two release frames', () => {
  for (const mirror of [1,-1]) for (const aspect of [4/3,16/9]) for(const sensitivity of [0,50,100]){
    const g=new Gesture()
    const shots:number[]=[]
    for (const [i,pressed] of [1,1,0,0,1,0,0,1,1,1,1,0,1,1,0,0,1,1].entries()) {
      const s=thumbPose(!!pressed,mirror,aspect)
      assert.ok(s.indexExtended && s.thumb!.gap > .1)
      if (g.feed(s,i*33,standard,.26,'palm',9,'thumb',sensitivity).fire) shots.push(i)
    }
    assert.deepEqual(shots,[8,17])
  }
})
test('index-only movement and a downward stroke away from the index cannot shoot', () => {
  for (const field of ['rise','gap'] as const) {
    const g=new Gesture()
    for (let i=0;i<6;i++) {
      const s=thumbPose(i>=2)
      s.thumb![field]=thumbPose(false).thumb![field]
      assert.equal(g.feed(s,i*33,standard,0,'palm',0,'thumb').fire,false)
    }
  }
})
test('both triggers ignore held presses on switching, tracking loss, or an open palm',()=>{
  for (const trigger of ['thumb','middle'] as const) {
    const g=new Gesture()
    let t=0
    const feed=(pressed:boolean,open=false,mode: 'thumb'|'middle'=trigger)=>
      g.feed({...pose(pressed?100:0),thumb:thumbPose(pressed).thumb,open},t+=40,standard,0,'palm',0,mode)
    for(const test of ['switch','loss','gap']) {
      const before=test==='switch'?(trigger==='thumb'?'middle':'thumb'):trigger
      feed(false,false,before)
      feed(false,false,before)
      assert.ok(g.armed)
      if(test==='loss')g.reset()
      if(test==='gap')t+=700
      for(let i=0;i<4;i++)assert.ok(!feed(true).fire)
    }
    feed(false)
    feed(false)
    feed(true)
    let reloads=0
    for(let i=0;i<24;i++) {
      const e=feed(true,true)
      assert.ok(!e.fire)
      if(e.reload)reloads++
    }
    assert.equal(reloads,1)
    g.reset()
    for(let i=0;i<10;i++)assert.ok(!feed(true,true).reload)
    feed(false)
    feed(false)
    for(let i=0;i<12;i++)if(feed(false,true).reload)reloads++
    assert.equal(reloads,2)
    for(let i=0;i<3;i++)assert.ok(!feed(true).fire)
  }
})

test('isolated fingertip flips are ignored but sustained aim and whole-hand sweeps pass', () => {
  const guard = new TipGuard()
  const sample = (y: number, joint: number, wrist: number): Sample => ({
    ...pose(0), tip: {x:.34,y}, indexJoint:{x:.35,y:joint}, wrist:{x:.27,y:wrist},
  })
  const centre = sample(.46,.52,.63)
  const flip = sample(.61,.56,.62)
  assert.equal(guard.filter(centre, 0), centre)
  assert.deepEqual(guard.filter(flip, 50).tip, centre.tip)
  assert.equal(guard.filter(centre, 100), centre)
  assert.deepEqual(guard.filter(flip, 150).tip, centre.tip)
  const transition = guard.filter(flip, 200)
  assert.ok(transition.tip.y > centre.tip.y && transition.tip.y < flip.tip.y)
  for (let i=1;i<=6;i++) guard.filter(flip, 200+i*50)
  assert.equal(guard.filter(flip, 550), flip)
  const sweep = sample(.3,.25,.33)
  assert.equal(guard.filter(sweep, 600), sweep)
  assert.equal(guard.filter(centre, 900), centre)
})

test('brief detection loss holds the dot, disarms shooting, and lets countdown continue', () => {
  const tr = new Tracking()
  const g = new Gesture()
  tr.update(0,true,true)
  tr.update(600,true,true)
  tr.update(900,true,true)
  tr.update(1200,true,true)
  tr.update(1250,false,false)
  assert.ok(tr.visible(1250))
  tr.update(1300,true,true)
  tr.update(1800,true,true)
  tr.update(2100,true,true)
  tr.update(2600,true,true)
  tr.update(2910,true,true)
  assert.ok(!tr.paused)
  for(const t of [2950,3000]) {
    assert.ok(tr.update(t,true,true))
    g.feed(thumbPose(false),t,standard,.26,'palm')
  }
  assert.ok(g.armed)
  assert.equal(tr.update(3050,false,false),false)
  g.reset()
  assert.ok(tr.visible(3170))
  assert.ok(!tr.visible(3240))
  assert.ok(tr.update(3250,true,true))
  for(const t of [3250,3300,3350]) assert.ok(!g.feed(thumbPose(true),t,standard,.26,'palm').fire)
  tr.update(4200,false,false)
  assert.ok(tr.paused)
  tr.update(4300,true,true)
  tr.update(4400,true,true)
  assert.ok(tr.paused)
  tr.update(4500,true,true)
  assert.ok(!tr.paused)
})

test('a foreshortened palm can continue aim but cannot initiate tracking, fire or reload', () => {
  const m = hand(0)
  m[9] = {...m[0]}
  assert.equal(observe(m, 1), null)
  const weak = observe(m, 1, true)!
  assert.ok(weak.aimOnly && !weak.open && !weak.indexExtended)
  assert.equal(weak.tip,m[8])
  assert.equal(weak.thumb,undefined)
  assert.equal(weak.curl,null)
  const tr = new Tracking()
  tr.update(0,true,true)
  tr.update(100,true,false)
  assert.ok(!tr.partial(100))
  tr.update(300,true,false)
  assert.ok(tr.partial(300))
  tr.update(350,true,true)
  assert.ok(!tr.partial(350))
  m[8] = {...m[0]}
  assert.equal(observe(m,1,true),null)
  assert.equal(observe([],1,true),null)
})

test('oversized reach keeps the calibrated centre while making every corner accessible in frame', () => {
  const c = {...standard,left:-.02,right:.993,top:.006,bottom:1.01}
  const original = {...c}
  for (const sensitivity of [0,50,54,100]) {
    for (const x of [.16,.84]) for (const y of [.16,.84])
      assert.deepEqual(mapTip({x,y},c,9,sensitivity),{x:x<.5?480:0,y:y<.5?0:270})
    const centre = mapTip({x:1-(c.left+c.right)/2,y:c.top+.59*(c.bottom-c.top)},c,9,sensitivity)
    assert.ok(Math.abs(centre.x-240)<.001 && Math.abs(centre.y-135)<.001)
  }
  assert.deepEqual(c, original)
})

test('corner recovery never applies a complete horizontal or diagonal jump after one lost frame',()=>{
  for(const y of [.55,.8]) {
    const guard = new TipGuard()
    const initial = {...pose(0),tip:{x:.45,y:.55},indexJoint:{x:.42,y:.54}}
    const jump = {...initial,tip:{x:.29,y}}
    guard.filter(initial,0)
    assert.deepEqual(guard.filter(jump,200).tip,initial.tip)
    let prev = initial.tip
    for(let t=250;t<=900;t+=50) {
      const tip=guard.filter(jump,t).tip
      assert.ok(Math.hypot(tip.x-prev.x,tip.y-prev.y)<.04)
      prev=tip
    }
    assert.deepEqual(prev,jump.tip)
  }
})

test('wide reach leaves space for the wrist at the bottom without changing a narrower calibration',()=>{
  const wide = {...standard,left:-.02,right:.99,top:.006,bottom:1.01}
  assert.equal(mapTip({x:.5,y:.78},wide,9).y,270)
  assert.ok(mapTip({x:.5,y:.78},standard,9).y < 270)
  const guard = new TipGuard()
  const edge = {...pose(0),tip:{x:.26,y:.78},wrist:{x:.32,y:.85},indexJoint:{x:.28,y:.75}}
  guard.filter(edge,0)
  const jitter = guard.filter({...edge,tip:{x:.29,y:.75}},50)
  assert.ok(Math.hypot(jitter.tip.x-edge.tip.x,jitter.tip.y-edge.tip.y)<.02)
})

test('each timed round stops exactly at zero, freezes score and rejects late shots and reloads',()=>{
  for(const duration of durations) {
    const r = new Round(42)
    r.duration = duration
    assert.equal(formatTime(r.remaining), duration/60 + ':00')
    r.step(.05, duration - .3)
    r.fire({x:0,y:0})
    r.slow = 1
    assert.equal(formatTime(r.remaining),'0:01')
    r.step(.05, .35)
    assert.ok(r.finished)
    assert.equal(r.time,duration)
    assert.equal(formatTime(r.remaining),'0:00')
    const final = JSON.stringify(r)
    assert.equal(r.fire({x:0,y:0}),null)
    assert.equal(r.reload(),false)
    assert.equal(r.step(1),false)
    assert.equal(JSON.stringify(r),final)
  }
})
test('Practice has no deadline or difficulty ramp',()=>{
  const r = new Round(42)
  r.practice = true
  r.step(.1,601)
  assert.ok(!r.finished && r.pressure===0 && r.remaining===Infinity)
  assert.ok(r.fire(r.birds[0])?.points)
  assert.equal(r.ammo,10)
})
test('timed flights ramp up gradually, respect the crowd limit and stay within reach',()=>{
  for (const level of [0,1,2]) {
    const r = new Round(1234)
    r.level = level
    const initial = r.speed(0)
    for (let frame=0;frame<3600;frame++) {
      r.step(1/60)
      assert.ok(r.birds.length <= r.capacity)
      assert.ok(r.birds.every(b=>b.y>=36 && b.y<=228.001))
      assert.ok(r.speed(0) <= initial*1.25)
    }
    assert.ok(r.finished && r.speed(0) > initial)
  }
})
