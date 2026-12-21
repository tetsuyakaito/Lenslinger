export const TITLE = 'Lenslinger',
  W = 480,
  H = 270,
  CAPACITY = 5,
  RELOAD_MS = 1000
export type Point = { x: number; y: number }
export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
export const mapPointer = (
  x: number,
  y: number,
  r: { left: number; top: number; width: number; height: number },
) => ({ x: clamp((x - r.left) / r.width) * W, y: clamp((y - r.top) / r.height) * H })
export const levels = ['Breeze', 'Standard', 'Swift']
export const types = [
  { name: 'Robin', base: 100, rarity: 1, speed: 1, r: 14 },
  { name: 'Kingfisher', base: 115, rarity: 1.2, speed: 1.14, r: 13 },
  { name: 'Suncrest', base: 135, rarity: 1.6, speed: 1.33, r: 12 },
]
export type Flight = 'dive' | 'zigzag' | 'glide' | 'flock' | 'wave'
export type Bird = Point & {
  kind: number
  dir: number
  age: number
  base: number
  id: number
  path: Flight
  golden: boolean
  frame: number
}
export type Reload = 'manual' | 'palm' | 'flick' | 'auto'
export const methods: Record<Reload, string> = {
  manual: 'Manual',
  palm: 'A · Open palm',
  flick: 'B · Wrist flick',
  auto: 'C · Automatic',
}
export const trialStats = () => ({ count: 0, ms: 0, unintended: 0, assists: 0 })
export class Round {
  birds: Bird[] = []
  ammo = CAPACITY
  shots = 0
  hits = 0
  streak = 0
  score = 0
  time = 0
  emptyAt = -1
  next = 0
  serial = 0
  practice = false
  level = 1
  moving = false
  constructor(public seed = Math.floor(Math.random() * 4294967296)) {}
  peak = 0
  gold = 0
  reloads = 0
  slow = 0
  flightTime = 0
  get scale() {
    return this.slow > 0 ? 1 - 0.55 * clamp(this.slow / 0.24) : 1
  }
  get accuracy() {
    return this.shots ? Math.round((100 * this.hits) / this.shots) : 0
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  spawn() {
    const practice = this.practice
    const dir = practice ? 1 : this.random() < 0.5 ? 1 : -1
    const dice = this.random()
    const kind = practice ? this.serial % 3 : dice < 0.55 ? 0 : dice < 0.87 ? 1 : 2
    const pack = !practice && this.birds.length <= 1 && this.serial > 0 && this.random() < 0.19
    const path: Flight = pack
      ? 'flock'
      : (['dive', 'zigzag', 'glide', 'wave'] as const)[Math.floor(this.random() * 4)]
    const base = 72 + this.random() * 81
    const entry = (pack ? 77 : 31) + this.random() * 52
    for (let i = 0; i < (pack ? 3 : 1); i++) {
      const id = this.serial++,
        leader = dir > 0 ? entry : W - entry
      this.birds.push({
        id,
        kind,
        dir,
        path,
        age: 0,
        frame: 0,
        golden: !practice && this.random() < 0.05,
        base: base + [0, -27, 27][i],
        x: practice ? [240, 110, 365, 172, 300][id % 5] : leader - dir * [0, 39, 55][i],
        y: practice ? [128, 80, 135, 170, 85][id % 5] : 228,
      })
    }
  }
  speed(kind: number) {
    return [31, 48, 71][this.level] * types[kind].speed
  }
  step(dt: number) {
    this.time += dt
    const rate = this.scale
    this.slow = Math.max(0, this.slow - dt)
    dt *= rate
    this.flightTime += dt
    const space = this.birds.length < (this.practice ? 1 : this.level + 1)
    let launch = false
    if (space && this.flightTime >= this.next) {
      this.spawn()
      this.next = this.flightTime + (this.practice ? 0.24 : 1.4 + this.random() * 0.95)
      launch = true
    }
    for (let i = this.birds.length - 1; i >= 0; i--) {
      const b = this.birds[i]
      b.age += dt
      if (this.practice) {
        if (this.moving) {
          b.x = 240 + 140 * Math.sin(b.age * 0.86)
          b.y = 121 + 36 * Math.cos(b.age * 1.7)
          b.dir = Math.cos(b.age * 0.86) > 0 ? 1 : -1
        }
        continue
      }
      if (b.age < 0.22) continue
      const t = b.age - 0.22
      b.x += dt * b.dir * this.speed(b.kind)
      const t0 = Math.max(0, t - 1)
      let path = b.base
      switch (b.path) {
        case 'dive':
          path += 51 * Math.exp(-(((t0 - 1.55) / 0.61) ** 2)) - 10 * Math.sin(t0 * 1.2)
          break
        case 'zigzag':
          path += 16 * Math.asin(Math.sin(t0 * 2.75))
          break
        case 'glide':
          path += 8 * Math.sin(t0 * 1.3) + Math.min(18, t0 * 4)
          break
        case 'flock':
          path += 9 * Math.sin(t0 * 2)
          break
        case 'wave':
          path += (6 + this.level * 4) * Math.sin(t * 1.6 + b.id) + 4 * this.level * Math.sin(t * 3)
      }
      b.y = path + (228 - path) * Math.pow(1 - clamp(t / 1.15), 2)

      if (b.x > W + 21 || b.x < -21) this.birds.splice(i, 1)
    }
    return launch
  }
  fire(aim: Point, hit?: (bird: Bird, aim: Point) => boolean) {
    if (!this.ammo) return null
    this.ammo--
    this.shots++
    if (!this.ammo) this.emptyAt = this.time
    // Prefer the frontmost bird in a crossing.
    let idx = this.birds.length - 1
    for (; idx >= 0; idx--) {
      const b = this.birds[idx]
      if (!this.practice && b.age < 0.22) continue
      if (hit ? hit(b, aim) : Math.hypot(aim.x - b.x, aim.y - b.y) <= types[b.kind].r) break
    }
    if (idx < 0) {
      this.streak = 0
      return { points: 0 }
    }
    const bird = this.birds.splice(idx, 1)[0]
    this.streak++
    this.hits++
    const type = types[bird.kind]
    const points =
      (bird.golden ? 500 : 0) +
      Math.round(
        (((type.base * type.rarity * this.speed(bird.kind)) / 48) *
          (1 + Math.min(4, this.streak - 1) * 0.25)) /
          5,
      ) *
        5
    this.peak = Math.max(this.peak, this.streak)
    if (!this.practice && this.streak % 5 === 0) this.slow = 1.15
    if (bird.golden) this.gold++
    this.score += points
    return { points, bird }
  }
  reload() {
    if (this.ammo === CAPACITY) return false
    this.reloads++
    this.ammo = CAPACITY
    this.emptyAt = -1
    return true
  }
  autoReady() {
    return !this.ammo && (this.time - this.emptyAt) * 1000 >= RELOAD_MS
  }
}
