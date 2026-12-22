import { W, H, clamp, type Point, type Reload } from './game'
export type Trigger = 'thumb' | 'middle'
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
// Apply gain after calibration and lift. Below 50, blend back to the
// original endpoints near the edges so the entire screen stays reachable.
function gain(value: number, sensitivity: number) {
  if (sensitivity === 50) return value
  const offset = value - .5
  const factor = sensitivity < 50
    ? 1 - (50 - sensitivity) / 100 * (1 - 4 * offset * offset)
    : sensitivity / 50
  return clamp(.5 + offset * factor)
}
// A single landmark outside the camera can stretch an old calibration to
// the full image. Keep its centre and lift, but reach the edges before the
// hand leaves the frame. Comfortable, narrower ranges pass through unchanged.
function cameraAxis(value: number, low: number, high: number, pivot: number, min: number, max: number) {
  const span = high - low
  if (!(span > 0)) return .5
  const centre = low + pivot * span
  const left = Math.max(low, min), right = Math.min(high, max)
  if ((low >= .1 && high <= .9) || centre - left < .07 || right - centre < .07)
    return clamp((value - low) / span)
  return clamp(value < centre
    ? pivot * (value - left) / (centre - left)
    : pivot + (1 - pivot) * (value - centre) / (right - centre))
}
export function mapTip(p: Point, c: Calibration, lift = 0, sensitivity = 50): Point {
  const bias = clamp(lift, -MAX_LIFT, MAX_LIFT) / 100
  // Leave room below the fingertip for the wrist when aiming low.
  const y = cameraAxis(p.y, c.top, c.bottom, .5 + bias, .18, .78)
  const edge = Math.min(1, y / .25, (1 - y) / .25)
  return {
    x: gain(cameraAxis(1 - p.x, c.left, c.right, .5, .18, .82), sensitivity) * W,
    y: gain(y - edge * bias, sensitivity) * H,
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
  indexJoint?: Point
  aimOnly?: boolean
  wrist: Point
  indexExtended: boolean
  palmTravel: number
  angle: number | null
  curl: number | null
  // In a front view the index angle can stay small even on a full pull.
  front?: { gap: number; flex: number; squeeze: number; angleCurl: number }
  thumb?: { height: number; gap: number; rise: number }
  open: boolean
}
export function observe(m: Mark[], aspect: number, allowPartial = false): Sample | null {
  if (m.length !== 21 || m.some(p => !Number.isFinite(p.x + p.y + p.z))) return null
  if (Math.hypot(m[0].x - m[9].x, m[0].y - m[9].y) < .045) {
    // A side view can superimpose the wrist and middle knuckle. Continue
    // an existing aim only if the index still spans a visible distance.
    if (!allowPartial || Math.hypot(m[8].x - m[0].x, m[8].y - m[0].y) < .045) return null
    return {
      tip: m[8], indexJoint: m[6], wrist: m[0], aimOnly: true,
      indexExtended: false, open: false, angle: null, curl: null, palmTravel: 0,
    }
  }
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
  // Compare thumb to the base of the index and to the nearest part of
  // the pointing finger. Distances are in palm lengths, on either hand.
  const thumb = dist(m[3],m[4]) > .04 * length && dist(m[5],m[8]) > .15 * length
    ? {
        height: (m[5].y - m[4].y) / aspect / length,
        gap: Math.min(...[5,6,7,8].map(i => dist(m[4],m[i]))) / length,
        rise: (m[2].y - m[4].y) / aspect / length,
      }
    : undefined
  return {
    thumb,
    palmTravel,
    angle: valid ? angle : null,
    curl: valid ? Math.max(angleCurl, squeeze) : null,
    front: valid ? { gap, flex, squeeze, angleCurl } : undefined,
    tip: m[8],
    indexJoint: m[6],
    wrist: m[0],
    indexExtended: bend(m, 5, aspect) < 65,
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
  constructor(private activeTrigger: Trigger = 'thumb') {}
  private raised?: Sample['thumb']
  // A tracking dropout is not a palm release. Clear the latch only after
  // two tracked non-palm samples, even across a reset.
  private palmLatched = false
  private palmRelease = 0
  private restTravel = 0
  private restFront?: Sample['front']
  progress = 0
  private anchor: Point | null = null
  private anchorAt = 0
  private lastSample = -Infinity
  armed = false
  last: Point | null = null
  start = -1
  lastFire = -Infinity
  origin: Point | null = null
  since = 0
  reset(keepAim = false) {
    this.above = this.below = this.progress = 0
    this.raised = undefined
    this.palmRelease = 0
    this.anchor = null
    this.lastSample = -Infinity
    this.armed = false
    if (!keepAim) this.last = null
    this.origin = null
    this.start = -1
    this.lastFire = -Infinity
  }
  point(s: Sample, stamp: number, c: Calibration, smoothing: number, lift: number, sensitivity = 50) {
    this.last = stabilize(mapTip(s.tip, c, lift, sensitivity), this.last, smoothing, stamp - this.previousTime)
    this.previousTime = stamp
    return this.last
  }
  feed(s: Sample, stamp: number, c: Calibration, smoothing: number, mode: Reload, lift = 0,
    trigger: Trigger = this.activeTrigger, sensitivity = 50) {
    if (trigger !== this.activeTrigger) {
      this.reset()
      this.activeTrigger = trigger
    }
    if (stamp <= this.lastSample) return { aim: this.last!, stamp, fire: false, reload: false }
    if (stamp - this.lastSample > 650) this.reset(stamp - this.previousTime <= AIM_HOLD_MS)
    this.lastSample = stamp
    const prev = this.last
    let aim = this.point(s, stamp, c, smoothing, lift, sensitivity)
    let fire = false,
      reload = false
    const travel = c.fullCurl - c.restCurl
    const closeAt = Math.max(.33, c.restCurl + .5 * travel)
    const releaseAt = Math.min(closeAt - .09, Math.max(.25, c.restCurl + .25 * travel))
    // Give a palm exclusive priority, even with a thumb close to the index.
    if (s.open && s.indexExtended) {
      this.armed = false
      this.raised = undefined
      this.above = this.below = this.progress = 0
      this.anchor = null
      this.palmRelease = 0
      if (this.start < 0) this.start = stamp
      if (mode === 'palm' && !this.palmLatched && stamp - this.start >= 280) {
        this.palmLatched = true
        reload = true
      }
      return { aim, stamp, fire: false, reload }
    }
    this.start = -1
    if (this.palmLatched && ++this.palmRelease >= 2) this.palmLatched = false
    if (trigger === 'thumb') {
      const thumb = s.thumb
      if (!thumb || !s.indexExtended) {
        this.armed = false
        this.raised = undefined
        this.above = this.below = this.progress = 0
      } else {
        const up = thumb.height >= .32 && thumb.rise >= .35 && thumb.gap >= .42
        this.above = up ? this.above + 1 : 0
        if (this.above >= 2) {
          if (!this.armed || !this.raised || thumb.height > this.raised.height)
            this.raised = thumb
          this.armed = true
        }
        // Require both a downward stroke and closing the gap. Moving just
        // the index or translating the whole hand cannot supply both.
        const rest = this.raised
        const stroke = rest ? Math.min(rest.height - thumb.height, rest.rise - thumb.rise) : 0
        const approach = rest ? rest.gap - thumb.gap : 0
        this.progress = clamp(Math.min(stroke / .36, approach / .22))
        const pressed = thumb.height < .24 && stroke >= .18 && approach >= .11
        this.below = this.armed && pressed ? this.below + 1 : 0
      }
    } else if (s.curl === null || s.angle === null) {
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
      this.start = -1
      this.origin = null
    }
    // Keep the original optional flick recognizer separate from the palm.
    if (mode === 'flick' && stamp - this.lastFire > 380 && s.indexExtended) {
      if (!this.origin || stamp - this.since > 190) {
        this.origin = s.wrist
        this.since = stamp
      } else if (this.origin.y - s.wrist.y > .16 && Math.abs(this.origin.x - s.wrist.x) < .11) {
        reload = true
        this.origin = null
        this.lastFire = stamp
      }
    } else this.origin = null
    return { aim, stamp, fire, reload }
  }
}
// Keep the last crosshair briefly, never a trigger state or a live shot.
export const AIM_HOLD_MS = 220

export class TipGuard {
  private accepted?: Sample
  private stamp = -Infinity
  private pending?: Point

  filter(s: Sample, stamp: number): Sample {
    const last = this.accepted
    let result = s
    if (last && stamp - this.stamp <= AIM_HOLD_MS && last.indexJoint && s.indexJoint) {
      // A stationary wrist and knuckle cannot explain a large fingertip
      // jump. Check the whole vector, including horizontal and diagonal flips.
      const dx = s.tip.x - last.tip.x, dy = s.tip.y - last.tip.y
      const travel = Math.hypot(dx, dy)
      const support = (a: Point, b: Point) =>
        ((b.x - a.x) * dx + (b.y - a.y) * dy) / (travel * travel)
      // At the bottom edge the tracker can swap between a foreshortened
      // finger and an extended one while the wrist stays put.
      const low = s.wrist.y > .75 && last.wrist.y > .75 && s.tip.y > .68 && last.tip.y > .68
      if (travel > (low ? .012 : .03) && (this.pending || support(last.wrist, s.wrist) < .55)) {
        const confirmed = this.pending && support(last.tip, this.pending) > .4
        this.pending = s.tip
        if (!confirmed && travel > .05 && support(last.indexJoint, s.indexJoint) < .65) {
          this.stamp = stamp
          return { ...s, tip: last.tip }
        }
        // A second frame confirms direction, not the size of the jump.
        // Let real wrist movement increase the distance covered per frame.
        const wristTravel = Math.max(0, support(last.wrist, s.wrist)) * travel
        const limit = low ? .012 + wristTravel * .35 : .026 + wristTravel * .65
        const fraction = Math.min(1, Math.min(.038, limit) / travel)
        result = { ...s, tip: { x: last.tip.x + dx * fraction, y: last.tip.y + dy * fraction } }
      } else this.pending = undefined
    } else this.pending = undefined
    this.accepted = result
    this.stamp = stamp
    return result
  }
}

export class Tracking {
  last = -Infinity
  stable = -1
  paused = true
  started = false
  private interrupted = false
  private lastFull = -Infinity
  partial(now: number) {
    return this.visible(now) && now - this.lastFull > AIM_HOLD_MS
  }
  visible(now: number) {
    return now - this.last <= AIM_HOLD_MS
  }
  constructor(
    public grace = 850,
    public countdown = 2000,
  ) {}
  update(now: number, valid: boolean, extended: boolean) {
    if (!valid) {
      this.interrupted = true
      if (now - this.last > 130) this.stable = -1
      if (now - this.last >= this.grace) this.paused = true
      return false
    }
    if (now - this.last >= this.grace) {
      this.paused = true
      this.stable = -1
    }
    if (this.interrupted && now - this.last > 130) this.stable = -1
    this.interrupted = false
    this.last = now
    if (extended) this.lastFull = now
    if (!this.paused) return true
    if (!extended) this.stable = -1
    else if (this.stable < 0) this.stable = now
    else if (now - this.stable >= (this.started ? Math.min(180, this.countdown) : this.countdown)) {
      this.started = true
      this.paused = false
      this.stable = -1
    }
    return false
  }
}
