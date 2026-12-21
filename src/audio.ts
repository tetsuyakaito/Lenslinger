export class Sound {
  ctx?: AudioContext
  master?: GainNode
  wind?: GainNode
  rain?: GainNode
  next = 0
  start(level: number) {
    if (!window.AudioContext) return
    if (!this.ctx) {
      const a = (this.ctx = new AudioContext()),
        out = (this.master = a.createGain())
      out.connect(a.destination)
      const buffer = a.createBuffer(1, a.sampleRate * 3, a.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      const source = a.createBufferSource()
      source.buffer = buffer
      source.loop = true
      for (const f of [460, 4300]) {
        const filter = a.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.value = f
        const g = a.createGain()
        g.gain.value = 0
        source.connect(filter).connect(g).connect(out)
        if (f === 460) this.wind = g
        else this.rain = g
      }
      source.start()
    }
    this.volume(level)
    void this.ctx.resume()
  }
  volume(n: number) {
    if (this.master) this.master.gain.value = n / 100
  }
  ambience(t: number, shower: boolean) {
    const a = this.ctx
    if (!a) return
    this.wind!.gain.setTargetAtTime(0.06 + 0.03 * Math.sin(t * 0.6), a.currentTime, 0.25)
    this.rain!.gain.setTargetAtTime(shower ? 0.069 : 0, a.currentTime, 0.6)
    if (t > this.next) {
      this.next = t + 6 + Math.random() * 7
      this.tone(1700, 2450, 0.12, 0.035)
      this.tone(2200, 1820, 0.11, 0.03, 0.16)
    }
  }
  tone(from: number, to: number, duration: number, level = 0.12, delay = 0) {
    const a = this.ctx
    if (!a) return
    const at = a.currentTime + delay,
      osc = a.createOscillator(),
      gain = a.createGain()
    osc.connect(gain).connect(this.master!)
    osc.frequency.setValueAtTime(from, at)
    osc.frequency.exponentialRampToValueAtTime(to, at + duration)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level, at + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    osc.start(at)
    osc.stop(at + duration + 0.01)
  }
  shot(hit: boolean) {
    this.tone(412, 74, 0.14, 0.32)
    if (hit) {
      this.tone(960, 960, 0.25, 0.1, 0.04)
      this.tone(1440, 1440, 0.26, 0.06, 0.11)
    }
  }
}
