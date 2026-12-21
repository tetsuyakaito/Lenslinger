import { W, H, clamp, type Point, type Reload } from './game'
export type Mark = Point & { z: number }
export type Calibration = {
  left: number
  right: number
  top: number
  bottom: number
  fire: number
  release: number
}
export const standard: Calibration = {
  left: 0.18,
  right: 0.82,
  top: 0.18,
  bottom: 0.82,
  fire: 0.28,
  release: 0.52,
}
export function mapTip(p: Point, c: Calibration): Point {
  return {
    x: clamp((1 - p.x - c.left) / (c.right - c.left)) * W,
    y: clamp((p.y - c.top) / (c.bottom - c.top)) * H,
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
export type Sample = { tip: Point; wrist: Point; bend: number; height: number; gap: number; tipGap?: number; open: boolean }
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
  // The nearest point can be anywhere along the index, including the fingertip.
  // Use camera-space distances so either hand works without flipping the gesture.
  let gap = Infinity
  for (let i = 5; i < 8; i++) {
    const dx = m[i+1].x - m[i].x, dy = (m[i+1].y - m[i].y) / aspect
    const tx = m[4].x - m[i].x, ty = (m[4].y - m[i].y) / aspect
    const along = clamp((tx * dx + ty * dy) / Math.max(1e-7, dx * dx + dy * dy))
    gap = Math.min(gap, Math.hypot(tx - along * dx, ty - along * dy) / length)
  }
  return {
    height: (m[5].y - m[4].y) / (aspect * length),
    gap,
    tipGap: Math.hypot(m[4].x - m[8].x, (m[4].y - m[8].y) / aspect) / length,
    tip: m[8],
    wrist: m[0],
    bend: bend(m, 5, aspect),
    open: [9, 13, 17].every((i) => bend(m, i, aspect) < 30),
  }
}
export class Calibrator {
  stage = 0
  count = 0
  raised: number[] = []
  pressed: number[] = []
  low = Infinity
  get up() {
    const sorted = [...this.raised].sort((a,b) => a-b)
    return sorted[Math.floor(sorted.length/2)] ?? 0
  }
  box = { left: 1, right: 0, top: 1, bottom: 0 }
  add(s: Sample) {
    if (!this.stage) {
      const p = s.tip,
        b = this.box
      b.left = Math.min(b.left, 1 - p.x)
      b.right = Math.max(b.right, 1 - p.x)
      b.top = Math.min(b.top, p.y)
      b.bottom = Math.max(b.bottom, p.y)
    } else if (this.stage === 1) {
      if (s.bend < 42 && s.height > .28 && (s.tipGap ?? 1) > .55 && !s.open) {
        if (this.raised.length < 30) this.raised.push(s.height)
      } else if (!this.ready) this.raised = []
    } else if (s.bend < 58 && !s.open) {
      if (s.gap < .66 && (s.height < this.up - .15 || (s.tipGap ?? 1) < .43)) this.low = Math.min(this.low,s.height,this.up-.15)
      if (s.height >= this.up - .08 && (s.tipGap ?? 1) > .55 && Number.isFinite(this.low)) {
        this.pressed.push(this.low)
        this.count++
        this.low = Infinity
      }
    }
  }
  get ready() {
    const b = this.box
    return this.stage === 0
      ? b.right - b.left > 0.23 && b.bottom - b.top > 0.2
      : this.stage === 1 ? this.raised.length >= 8 : this.count >= 3
  }
  finish(): Calibration {
    const down = [...this.pressed].sort((a,b) => a-b)[Math.floor(this.count/2)]
    const travel = Math.min(this.up - down, this.up)
    return { ...this.box, release: this.up - travel * .28, fire: this.up - travel * .72 }
  }
}
export function thumbUp(s: Sample, c: Calibration) {
  return s.bend < 45 && !s.open && s.height >= c.release && (s.tipGap ?? 1) > .55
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
  armed = false
  last: Point | null = null
  closed = false
  start = -1
  lastFire = -Infinity
  origin: Point | null = null
  since = 0
  reset() {
    this.armed = false
    this.last = null
    this.origin = null
    this.start = -1
    this.closed = false
    this.lastFire = -Infinity
  }
  feed(s: Sample, stamp: number, c: Calibration, smoothing: number, mode: Reload, sensitivity = .75) {
    this.last = stabilize(mapTip(s.tip,c),this.last,smoothing,stamp-this.previousTime)
    this.previousTime = stamp
    const extended = s.bend < 45
    let fire = false, reload = false
    const nearTip = (s.tipGap ?? Infinity) <= .20 + .26 * sensitivity
    if ((!extended && !(nearTip && s.bend < 70)) || s.open) this.armed = false
    if (thumbUp(s, c)) this.armed = true
    // Fire earlier during a short downward press. A near pinch at the tip is
    // also valid even if the index points diagonally upwards.
    const press = c.fire + (c.release-c.fire) * sensitivity * .60
    if (this.armed && (nearTip || (s.height <= press && s.gap <= .54+.18*sensitivity))) {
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
    return { aim: this.last, stamp, fire, reload }
  }
}
export class Tracking {
  last = -Infinity
  stable = -1
  paused = true
  constructor(
    public grace = 420,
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
