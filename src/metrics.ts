export function quantile(a: number[], q: number) {
  return [...a].sort((x, y) => x - y)[Math.floor(q * (a.length - 1))] ?? 0
}
export const qualities = ['Low', 'Medium', 'High', 'Auto']
export class Metrics {
  frames: number[] = []
  costs: number[] = []
  updates: number[] = []
  latency: number[] = []
  quality = 2
  last = -1
  hold = 0
  age = 0
  rate = 0
  sample(a: number[], x: number) {
    a.push(x)
    if (a.length > 240) a.shift()
  }
  frame(t: number, preset: number) {
    if (this.last > 0 && t - this.last < 500) this.sample(this.frames, t - this.last)
    this.last = t
    if (preset !== 3) {
      this.quality = preset
      this.hold = t + 3000
      return
    }
    if (this.frames.length >= 90 && t >= this.hold) {
      const p = quantile(this.frames.slice(-90), 0.9)
      if (p > 23 && this.quality > 0) {
        this.quality--
        this.hold = t + 6000
      } else if (p < 18 && this.quality < 2) {
        this.quality++
        this.hold = t + 12000
      } else this.hold = t + 1200
    }
  }
  result(t: number, cost: number, stamp: number) {
    this.age = t - stamp
    this.sample(this.costs, cost)
    this.sample(this.updates, t)
    this.rate = (1000 * (this.updates.length - 1)) / Math.max(1, t - this.updates[0])
  }
  report() {
    const avg = this.frames.reduce((s, n) => s + n, 0) / this.frames.length
    return {
      n: this.frames.length,
      fps: Math.round(1000 / avg) || 0,
      p50: quantile(this.frames, 0.5).toFixed(1),
      p95: quantile(this.frames, 0.95).toFixed(1),
      quality: qualities[this.quality],
      inference: quantile(this.costs, 0.5).toFixed(1),
      tracking: this.rate.toFixed(1),
      age: this.age.toFixed(1),
      toShot: this.latency.length ? quantile(this.latency, 0.5).toFixed(1) : '—',
    }
  }
}
