import { W, H, clamp, type Point, type Reload } from './game'
export type Mark = Point & { z: number }
export type Calibration = {
  left: number
  right: number
  top: number
  bottom: number
  restCurl: number
  fullCurl: number
}
export const standard: Calibration = {
  left: 0.18,
  right: 0.82,
  top: 0.18,
  bottom: 0.82,
  restCurl: 0,
  fullCurl: 1,
}
export const MAX_LIFT = 20
export function mapTip(p: Point, c: Calibration, lift = 0): Point {
  const y = clamp((p.y - c.top) / (c.bottom - c.top))
  // Keep the correction constant across most of the field. Taper it near
  // the edges so both the top and bottom of the screen remain reachable.
  const edge = Math.min(1, y / 0.25, (1 - y) / 0.25)
  return {
    x: clamp((1 - p.x - c.left) / (c.right - c.left)) * W,
    y: (y - (edge * clamp(lift, -MAX_LIFT, MAX_LIFT)) / 100) * H,
  }
}
// Compare directions in camera space, correcting the video aspect ratio.
function angleBetween(m: Mark[], i: number, j: number, k: number, l: number, aspect: number) {
  const vector = (a: Mark, b: Mark) => [a.x - b.x, (a.y - b.y) / aspect, a.z - b.z]
  const a = vector(m[j], m[i]), b = vector(m[l], m[k])
  const magnitude = Math.hypot(...a) * Math.hypot(...b)
  const dot = a.reduce((sum, v, n) => sum + v * b[n], 0)
  return Math.acos(clamp(dot / Math.max(.00000001, magnitude), -1, 1)) * 180 / Math.PI
}
export function bend(m: Mark[], i: number, aspect = 4 / 3) {
  return angleBetween(m, i, i + 1, i + 1, i + 3, aspect)
}
export type Sample = {
  tip: Point
  wrist: Point
  indexExtended: boolean
  palmTravel: number
  angle: number | null
  curl: number | null
  // In a front view the index angle can stay small even on a full pull.
  front?: { gap: number; flex: number; squeeze: number; angleCurl: number }
  open: boolean
}
export function observe(m: Mark[], aspect: number): Sample | null {
  if (
    m.length !== 21 ||
    m.some((p) => !Number.isFinite(p.x + p.y + p.z)) ||
    Math.hypot(m[0].x - m[9].x, m[0].y - m[9].y) < 0.045
  )
    return null
  // Landmarks use image-width units for depth. Use those units for all three axes.
  const dist = (a: Mark, b: Mark) => Math.hypot(a.x - b.x, (a.y - b.y) / aspect, a.z - b.z)
  const length = dist(m[0], m[9])
  if (length < 0.035 || !Number.isFinite(length)) return null
  // The index defines the reference direction. Compare it to the section
  // beyond the middle finger's first joint, whether the base is bent or not.
  const segments = [9, 10, 11].map(i => dist(m[i], m[i + 1]))
  const path = segments[0] + segments[1] + segments[2]
  const joints = segments.every(n => n > .045 * length) && path > .4 * length &&
    dist(m[5], m[8]) > .15 * length && dist(m[10], m[12]) > .08 * length
  const angle = angleBetween(m, 5, 8, 10, 12, aspect)
  // Rest around 90 degrees. Require independent evidence of middle finger
  // flexion toward the palm, so moving just the index cannot pull the trigger.
  const palmAngle = angleBetween(m, 0, 9, 10, 12, aspect)
  const flex = bend(m, 9, aspect)
  const palmTravel = (length + path - dist(m[0], m[12])) / Math.max(.0001, path)
  const angleCurl = path < 1.8 * length ? clamp(Math.min(
    (angle - 90) / 60,
    (palmAngle - 90) / 32,
    (flex - 10) / 35,
    palmTravel / .78,
  )) : 0
  // Use the same tip and palm centre as the green and pink preview dots.
  // Perspective can shorten the visible palm and inflate the path/length
  // ratio. Scale the gap by the first middle-finger bone instead, and
  // require a real bend so pointing a straight finger at the lens is safe.
  const gap = Math.hypot(
    m[12].x - (m[0].x + m[9].x) / 2,
    (m[12].y - (m[0].y + m[9].y) / 2) / aspect,
  ) / Math.max(segments[0], .5 * length)
  const squeeze = clamp(Math.min((1.2 - gap) / .8, (flex - 30) / 70))
  const valid = joints && path < 2.5 * length
  return {
    palmTravel,
    angle: valid ? angle : null,
    curl: valid ? Math.max(angleCurl, squeeze) : null,
    front: valid ? { gap, flex, squeeze, angleCurl } : undefined,
    tip: m[8],
    wrist: m[0],
    indexExtended: bend(m, 5, aspect) < 65, // Used only for reload gestures.
    open: [9, 13, 17].every((i) => bend(m, i, aspect) < 30),
  }
}
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0
// Measure vertical bias directly from the user's indicated screen centre.
// Keep a short median to reject a single faulty landmark. Don't overwrite
// a good setting if the hand leaves the frame or is still moving.
export class AimCenter {
  private samples: number[] = []
  private stamp = -Infinity
  add(s: Sample | null, stamp: number, c: Calibration) {
    if (!s || stamp - this.stamp > 350) this.samples = []
    if (!s || stamp <= this.stamp) return
    this.stamp = stamp
    this.samples.push(100 * ((s.tip.y - c.top) / (c.bottom - c.top) - .5))
    if (this.samples.length > 5) this.samples.shift()
  }
  correction(now: number): number | null {
    if (this.samples.length < 5 || now - this.stamp > 350) return null
    const bias = median(this.samples)
    if (Math.abs(bias) > MAX_LIFT || this.samples.filter(v => Math.abs(v - bias) <= 3).length < 4)
      return null
    return Math.round(bias * 2) / 2
  }
}
export class Calibrator {
  stage = 0
  box = { left: 1, right: 0, top: 1, bottom: 0 }
  rest: number[] = []
  peaks: number[] = []
  private recent: number[] = []
  private peak = 0
  hint = 'Relax your middle finger'
  get count() {
    return this.peaks.length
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
    if (this.rest.length < 6) this.rest = []
    this.peak = 0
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
    if (s.curl === null) {
      this.hint = 'Tracking unclear · turn wrist slightly'
      this.interrupt()
      return
    }
    if (this.rest.length < 6) {
      if (s.angle !== null && s.angle <= 115 && s.curl <= .42) this.rest.push(s.curl)
      else this.rest = []
      this.hint = 'Hold at rest · ' + this.rest.length + '/6 samples'
      if (this.rest.length < 6) return
    }
    this.recent.push(s.curl)
    if (this.recent.length > 3) this.recent.shift()
    if (this.recent.length < 3) return
    const curl = median(this.recent)
    const rest = median(this.rest)
    if (curl >= Math.max(.40, rest + .28)) this.peak = Math.max(this.peak, curl)
    if (this.peak && curl <= rest + .22) {
      this.peaks.push(this.peak)
      this.peak = 0
    }
    this.hint = this.count + '/2 · ' +
      (this.peak ? 'Release the trigger' : 'Curl middle finger into palm')
  }
  finish(): Calibration {
    return {
      ...this.box,
      restCurl: median(this.rest),
      fullCurl: this.peaks.reduce((a, b) => a + b, 0) / Math.max(1, this.count),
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
  private restTravel = 0
  private restFront?: Sample['front']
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
    let fire = false,
      reload = false
    const travel = c.fullCurl - c.restCurl
    const closeAt = Math.max(.33, c.restCurl + .5 * travel)
    const releaseAt = Math.min(closeAt - .09, Math.max(.25, c.restCurl + .25 * travel))
    if (s.curl === null || s.angle === null) {
      // An obscured joint must not interrupt aim or count as a press.
      this.armed = false
      this.above = this.below = this.progress = 0
    } else {
      this.progress = s.curl < closeAt
        ? .5 * clamp((s.curl - c.restCurl) / (closeAt - c.restCurl))
        : .5 + .5 * clamp((s.curl - closeAt) / (c.fullCurl - closeAt))
      const relaxed = s.curl <= releaseAt && s.angle <= Math.max(115, 90 + 60 * releaseAt)
      this.above = relaxed ? this.above + 1 : 0
      if (this.above >= 2) {
        this.armed = true
        this.restTravel = s.palmTravel
        this.restFront = s.front
      }
      // The angle path needs wrist-relative movement. The front view
      // instead needs visible travel toward the palm since the last rest.
      const angularPull = (s.front?.angleCurl ?? s.curl) >= closeAt && s.palmTravel - this.restTravel >= .05
      // A wrist turn can shrink the projected gap without bending the finger.
      const frontPull = s.front && this.restFront && s.front.squeeze >= closeAt &&
        this.restFront.gap - s.front.gap >= .2 && s.front.flex - this.restFront.flex >= 15
      const pulled = angularPull || frontPull
      this.below = this.armed && pulled ? this.below + 1 : 0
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
    if (stamp - this.lastFire > 380 && s.indexExtended) {
      if (!s.open) {
        this.closed = true
        this.start = -1
      }
      if (mode === 'palm' && s.open && s.curl !== null && s.curl <= releaseAt && this.closed) {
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
