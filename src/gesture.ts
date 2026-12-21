import { W, H, clamp, type Point, type Reload } from './game'
export type Mark = Point & { z: number }
export type Calibration = {
  left: number
  right: number
  top: number
  bottom: number
  openGap: number
  downGap: number
}
export const standard: Calibration = {
  left: 0.18,
  right: 0.82,
  top: 0.18,
  bottom: 0.82,
  openGap: .76,
  downGap: .04,
}
export function mapTip(p: Point, c: Calibration, lift = 0): Point {
  const y = clamp((p.y - c.top) / (c.bottom - c.top))
  // Keep the correction constant across most of the field. Taper it near
  // the edges so both the top and bottom of the screen remain reachable.
  const edge = Math.min(1, y / 0.12, (1 - y) / 0.12)
  return {
    x: clamp((1 - p.x - c.left) / (c.right - c.left)) * W,
    y: (y - (edge * clamp(lift, -6, 8)) / 100) * H,
  }
}
// Bend is zero at full extension. Correct y for the camera aspect ratio.
export function bend(m: Mark[], i: number, aspect = 4 / 3) {
  const vector = (a: Mark, b: Mark) => [a.x - b.x, (a.y - b.y) / aspect, a.z - b.z]
  const a = vector(m[i + 1], m[i]),
    b = vector(m[i + 3], m[i + 1])
  return (
    (Math.acos(
      clamp(
        a.reduce((s, v, j) => s + v * b[j], 0) /
          Math.max(0.000001, Math.hypot(...a) * Math.hypot(...b)),
        -1,
        1,
      ),
    ) *
      180) /
    Math.PI
  )
}
export type Sample = { tip: Point; wrist: Point; bend: number; gap: number; open: boolean }
export function observe(m: Mark[], aspect: number): Sample | null {
  if (
    m.length !== 21 ||
    m.some((p) => !Number.isFinite(p.x + p.y + p.z)) ||
    Math.hypot(m[0].x - m[9].x, m[0].y - m[9].y) < 0.045
  )
    return null
  // Thumb tip to middle fingertip in palm units, independent of in-plane roll.
  const dist = (a: Mark, b: Mark) => Math.hypot(a.x - b.x, (a.y - b.y) / aspect, a.z - b.z)
  const length = dist(m[0], m[9])
  if (length < 0.035 || !Number.isFinite(length)) return null
  return {
    // Depth is noisier than the image coordinates when the tips overlap.
    gap: Math.hypot(m[4].x-m[12].x,(m[4].y-m[12].y)/aspect,.35*(m[4].z-m[12].z))/length,
    tip: m[8],
    wrist: m[0],
    bend: bend(m, 5, aspect),
    open: [9, 13, 17].every((i) => bend(m, i, aspect) < 30),
  }
}
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0
const pointing = (s: Sample) => s.bend < 65
export class Calibrator {
  stage = 0
  box = { left: 1, right: 0, top: 1, bottom: 0 }
  raised: number[] = []
  lows: number[] = []
  private recent: number[] = []
  private low = Infinity
  hint = 'Separate thumb and middle finger'
  get count() {
    return this.lows.length
  }
  get coverage() {
    return {
      width: Math.floor(100 * clamp((this.box.right - this.box.left) / 0.16)),
      height: Math.floor(100 * clamp((this.box.bottom - this.box.top) / 0.14)),
    }
  }
  get ready() {
    return this.stage === 0
      ? this.coverage.width === 100 && this.coverage.height === 100
      : this.count >= 2
  }
  interrupt() {
    this.recent = []
    this.low = Infinity
  }
  add(s: Sample) {
    if (!this.stage) {
      const x = 1 - s.tip.x,
        y = s.tip.y,
        b = this.box
      b.left = Math.min(b.left, x)
      b.right = Math.max(b.right, x)
      b.top = Math.min(b.top, y)
      b.bottom = Math.max(b.bottom, y)
      return
    }
    if (this.ready) return
    if (!pointing(s)) {
      this.hint = 'Point your index finger'
      this.interrupt()
      return
    }
    if (this.raised.length < 6) {
      if (s.gap >= 0.5) this.raised.push(s.gap)
      this.hint = 'Hold fingertips apart · ' + this.raised.length + '/6 samples'
      if (this.raised.length < 6) return
    }
    const top = median(this.raised)
    this.recent.push(s.gap)
    if (this.recent.length > 3) this.recent.shift()
    const gap = median(this.recent)
    if (gap <= Math.min(.45,top * .7)) this.low = Math.min(this.low, gap)
    if (Number.isFinite(this.low) && gap >= top * 0.76) {
      this.lows.push(this.low)
      this.low = Infinity
    }
    this.hint =
      this.count +
      '/2 · ' +
      (Number.isFinite(this.low) ? 'Separate fingertips' : 'Pinch thumb and middle fingertip')
  }
  finish(): Calibration {
    return {
      ...this.box,
      openGap: median(this.raised),
      downGap: this.lows.reduce((a, b) => a + b, 0) / Math.max(1, this.count),
    }
  }
}
// Strong filtering near rest. Ease off quickly when actually moving, including
// when the camera skips a frame. The cursor and the shot use the same sample.
export function stabilize(p: Point, prev: Point | null, amount: number, elapsed: number): Point {
  if (!prev || amount <= 0 || elapsed > 240) return p
  const travel = Math.hypot(p.x - prev.x, p.y - prev.y)
  const still = 1 / (1 + (travel / 9) ** 4)
  const weight = Math.pow((1 - (1 - amount) ** 4) * still, clamp(elapsed / 33.33, 0.55, 2))
  return { x: p.x + (prev.x - p.x) * weight, y: p.y + (prev.y - p.y) * weight }
}

export class Gesture {
  previousTime = -Infinity
  private above = 0
  private below = 0
  progress = 0
  private anchor: Point | null = null
  private anchorAt = 0
  private lastSample = -Infinity
  armed = false
  last: Point | null = null
  closed = false
  start = -1
  lastFire = -Infinity
  origin: Point | null = null
  since = 0
  reset() {
    this.above = this.below = this.progress = 0
    this.anchor = null
    this.lastSample = -Infinity
    this.armed = false
    this.last = null
    this.origin = null
    this.start = -1
    this.closed = false
    this.lastFire = -Infinity
  }
  point(s: Sample, stamp: number, c: Calibration, smoothing: number, lift: number) {
    this.last = stabilize(mapTip(s.tip, c, lift), this.last, smoothing, stamp - this.previousTime)
    this.previousTime = stamp
    return this.last
  }
  feed(s: Sample, stamp: number, c: Calibration, smoothing: number, mode: Reload, lift = 0) {
    if (stamp <= this.lastSample) return { aim: this.last!, stamp, fire: false, reload: false }
    if (stamp - this.lastSample > 650) this.reset()
    this.lastSample = stamp
    const prev = this.last
    let aim = this.point(s, stamp, c, smoothing, lift)
    const extended = s.bend < 65
    let fire = false,
      reload = false
    // Preserve halfway travel but constrain distances to a comfortable pinch.
    const closeAt = clamp((c.openGap+c.downGap)/2,.22,.45)
    const releaseAt = clamp(.8*c.openGap+.2*c.downGap,closeAt+.15,.69)
    this.progress = s.gap>=closeAt
      ? .5*clamp(1-(s.gap-closeAt)*.6/(releaseAt-closeAt))
      : .5+.5*clamp(1-s.gap/closeAt)
    if (!pointing(s)) {
      this.armed = false
      this.above = this.below = 0
    } else {
      this.above = s.gap >= releaseAt - 1e-7 ? this.above + 1 : 0
      if (this.above >= 2) this.armed = true
      this.below = this.armed && s.gap <= closeAt + 1e-7 ? this.below + 1 : 0
    }
    // Dampen small twitches briefly, allowing deliberate sweeps to continue.
    if (this.armed && this.progress > 0.2 && prev) {
      if (!this.anchor) {
        this.anchor = prev
        this.anchorAt = stamp
      }
      const dx = aim.x - this.anchor.x,
        dy = aim.y - this.anchor.y
      if (stamp - this.anchorAt <= 130 && Math.hypot(dx, dy) <= 6)
        aim = this.last = { x: this.anchor.x + 0.25 * dx, y: this.anchor.y + 0.25 * dy }
    } else this.anchor = null
    if (this.below >= 2) {
      this.armed = false
      this.above = this.below = 0
      this.anchor = null
      fire = true
      this.lastFire = stamp
      this.closed = false
      this.start = -1
      this.origin = null
    }
    // Require a separate deliberate action after returning to a pointing pose.
    if (stamp - this.lastFire > 380 && extended) {
      if (!s.open) {
        this.closed = true
        this.start = -1
      }
      if (mode === 'palm' && s.open && s.gap>=releaseAt && this.closed) {
        if (this.start < 0) this.start = stamp
        if (stamp - this.start >= 280) {
          reload = true
          this.closed = false
          this.start = -1
        }
      }
      if (mode === 'flick') {
        if (!this.origin || stamp - this.since > 190) {
          this.origin = s.wrist
          this.since = stamp
        } else if (this.origin.y - s.wrist.y > 0.16 && Math.abs(this.origin.x - s.wrist.x) < 0.11) {
          reload = true
          this.origin = null
          this.lastFire = stamp
        }
      }
    } else {
      this.origin = null
      this.start = -1
    }
    return { aim, stamp, fire, reload }
  }
}
export class Tracking {
  last = -Infinity
  stable = -1
  paused = true
  constructor(
    public grace = 850,
    public countdown = 2000,
  ) {}
  update(now: number, valid: boolean, extended: boolean) {
    if (!valid) {
      this.stable = -1
      if (now - this.last >= this.grace) this.paused = true
      return false
    }
    if (now - this.last >= this.grace) {
      this.paused = true
      this.stable = -1
    }
    this.last = now
    if (!this.paused) return true
    if (!extended) this.stable = -1
    else if (this.stable < 0) this.stable = now
    else if (now - this.stable >= this.countdown) {
      this.paused = false
      this.stable = -1
    }
    return false
  }
}
