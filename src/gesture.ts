import { W, H, clamp, type Point, type Reload } from './game'
export type Mark = Point & { z: number }
export type Calibration = {
  left: number
  right: number
  top: number
  bottom: number
  openGap: number
  release: number
}
export const standard: Calibration = {
  left: 0.18,
  right: 0.82,
  top: 0.18,
  bottom: 0.82,
  openGap: 1,
  release: 0.52,
}
export function mapTip(p: Point, c: Calibration, lift = 0): Point {
  const y = clamp((p.y - c.top) / (c.bottom - c.top))
  // Keep the correction constant across most of the field. Taper it near
  // the edges so both the top and bottom of the screen remain reachable.
  const edge = Math.min(1, y / .12, (1 - y) / .12)
  return {
    x: clamp((1 - p.x - c.left) / (c.right - c.left)) * W,
    y: (y - edge * clamp(lift, -6, 8) / 100) * H,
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
export type Sample = { tip: Point; wrist: Point; bend: number; height: number; tipGap: number; open: boolean }
export function observe(m: Mark[], aspect: number): Sample | null {
  if (
    m.length !== 21 ||
    m.some((p) => !Number.isFinite(p.x + p.y + p.z)) ||
    Math.hypot(m[0].x - m[9].x, m[0].y - m[9].y) < 0.045
  )
    return null
  // Measure the thumb in palm lengths. Translating the whole hand moves aim only.
  const length = Math.hypot(m[0].x - m[9].x, (m[0].y - m[9].y) / aspect)
  if (length < 0.03) return null
  return {
    height: (m[5].y - m[4].y) / (aspect * length),
    tipGap: Math.hypot(m[4].x - m[8].x, (m[4].y - m[8].y) / aspect) / length,
    tip: m[8],
    wrist: m[0],
    bend: bend(m, 5, aspect),
    open: [9, 13, 17].every((i) => bend(m, i, aspect) < 30),
  }
}
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0
const HALF = .5
const REARM = .82
const closedHalfway = (gap: number, start: number) => gap <= HALF * start + 1e-7
export class Calibrator {
  stage = 0
  count = 0
  private heights: number[] = []
  private gaps: number[] = []
  private pressed = false
  private start = 0
  box = { left: 1, right: 0, top: 1, bottom: 0 }
  progress = 0
  add(s: Sample) {
    if (this.stage === 0) {
      const p = s.tip, b = this.box
      b.left = Math.min(b.left, 1 - p.x)
      b.right = Math.max(b.right, 1 - p.x)
      b.top = Math.min(b.top, p.y)
      b.bottom = Math.max(b.bottom, p.y)
    } else if (this.stage === 1) {
      if (s.bend < 42 && !s.open && s.height > .28 && s.tipGap > .45) {
        this.heights.push(s.height)
        this.gaps.push(s.tipGap)
        if (this.gaps.length > 30) {
          this.gaps.shift()
          this.heights.shift()
        }
        this.start = median(this.gaps)
      }
    } else if (s.bend < 45 && !s.open) {
      const c = this.finish()
      this.progress = Math.floor(100 * clamp(1 - s.tipGap / this.start) + 1e-6)
      if (closedHalfway(s.tipGap, this.start)) this.pressed = true
      if (thumbUp(s, c)) {
        if (this.pressed) this.count++
        this.pressed = false
        this.start = Math.min(c.openGap,s.tipGap)
      }
    }
  }
  get coverage() {
    const b = this.box
    return {
      width: Math.floor(100 * clamp((b.right - b.left) / .16)),
      height: Math.floor(100 * clamp((b.bottom - b.top) / .14)),
    }
  }
  get raisedSamples() { return this.gaps.length }
  get ready() {
    return this.stage === 0
      ? this.coverage.width === 100 && this.coverage.height === 100
      : this.stage === 1 ? this.gaps.length >= 8 : this.count >= 3
  }
  finish(): Calibration {
    return { ...this.box, openGap: median(this.gaps), release: median(this.heights) * .68 }
  }
}
export function thumbUp(s: Sample, c: Calibration) {
  return s.bend < 45 && !s.open && s.height >= c.release && s.tipGap >= REARM * c.openGap
}
// Strong filtering near rest. Ease off quickly when actually moving, including
// when the camera skips a frame. The cursor and the shot use the same sample.
export function stabilize(p: Point, prev: Point | null, amount: number, elapsed: number): Point {
  if (!prev || amount <= 0 || elapsed > 240) return p
  const travel = Math.hypot(p.x-prev.x, p.y-prev.y)
  const still = 1 / (1 + (travel / 9) ** 4)
  const weight = Math.pow((1 - (1-amount)**4) * still, clamp(elapsed/33.33,.55,2))
  return { x:p.x + (prev.x-p.x)*weight, y:p.y + (prev.y-p.y)*weight }
}

export class Gesture {
  previousTime = -Infinity
  private startGap = 0
  armed = false
  last: Point | null = null
  closed = false
  start = -1
  lastFire = -Infinity
  origin: Point | null = null
  since = 0
  reset() {
    this.startGap = 0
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
    const aim = this.point(s, stamp, c, smoothing, lift)
    const extended = s.bend < 45
    let fire = false, reload = false
    if (!extended || s.open) this.armed = false
    if (thumbUp(s, c)) {
      // Keep the starting gap fixed during the squeeze. Cap it at the median
      // raised gap so one unusually wide reading cannot cause an early shot.
      this.startGap = Math.min(c.openGap, Math.max(this.armed ? this.startGap : 0, s.tipGap))
      this.armed = true
    }
    if (this.armed && closedHalfway(s.tipGap, this.startGap)) {
      this.armed = false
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
      if (mode === 'palm' && s.open && this.closed) {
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
