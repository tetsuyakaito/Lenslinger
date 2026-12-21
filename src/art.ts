import { Hunter } from './hunter'
import { surface, brush, landscape, type Ctx } from './landscape'
import type { Theme } from './themes'
import { W, H, type Point, type Round, type Bird } from './game'
const ink = '#202238',
  paper = '#fff3cb'
const feathers = [
  ['#ff6930', '#c43530', '#703456', '#fff099'],
  ['#49e1ec', '#2780cd', '#28407f', '#ffbc40'],
  ['#ffdc32', '#f28c22', '#993960', '#fffdb7'],
  ['#fffc92', '#ffb412', '#d87408', '#fffbe0'],
]
function makeAtlas() {
  const ctx = surface(256, 256)
  const { rect, oval, line, poly } = brush(ctx)
  // Five distinct poses per species, including a long glide.
  for (let kind = 0; kind < 4; kind++)
    for (let frame = 0; frame < 5; frame++) {
      ctx.save()
      ctx.translate(24 + frame * 48, 24 + kind * 48)
      const [light, mid, dark, accent] = feathers[kind],
        a = [-16, -9, 3, 12, -5][frame],
        end = kind === 1 ? -21 : -17
      poly([-4, 0, 1, -4, 8, a, 1, a + 2, -6, -1], ink)
      poly([0, -3, 5, a + 3, 1, a + 4, -3, 0], dark)
      poly([-6, -3, end, -6, end + 4, 0, end - 1, 5, -4, 4], ink)
      poly([-7, 0, end + 3, -3, end + 6, 0, end + 3, 3, -6, 2], mid)
      oval(-1, 1, 11, 7, ink)
      oval(-1, 1, 9, 6, mid)
      oval(1, 3, 7, 4, paper)
      oval(6, -3, 7, 7, ink)
      oval(6, -3, 6, 6, light)
      if (kind === 3) {
        poly([0, -9, -2, -17, 3, -13, 6, -19, 8, -13, 13, -16, 11, -8], ink)
        poly([1, -10, 0, -14, 4, -11, 6, -16, 8, -11, 11, -13, 10, -9], light)
        rect(5, -12, 2, 2, '#ed4524')
      }
      if (kind === 2) {
        poly([1, -9, -3, -16, 4, -13, 5, -10, 10, -14, 10, -6], ink)
        line(1, -12, 5, -8, light, 2)
      }
      if (kind === 1) {
        poly([5, -9, -5, -12, 0, -6, -3, -5, 5, -4], ink)
        line(0, -9, 5, -8, light, 2)
      }
      rect(3, -1, 8, 4, accent)
      rect(5, 1, 4, 2, paper)
      rect(6, -7, 5, 6, ink)
      rect(8, -6, 2, 2, 'white')
      const tip = kind === 1 ? 21 : 17
      poly([12, -5, tip, -2, 12, 1], ink)
      line(13, -3, tip - 2, -2, '#ffbf27')
      const sign = a > 0 ? -1 : 1
      poly(
        [
          3,
          0,
          -3,
          a + sign * 2,
          -16,
          a,
          -14,
          a + 4 * sign,
          -17,
          a + 4 * sign,
          -11,
          a + 9 * sign,
          -9,
          3,
          -3,
          5,
        ],
        ink,
      )
      poly(
        [
          1,
          0,
          -4,
          a + sign * 4,
          -13,
          a + sign * 2,
          -10,
          a + sign * 6,
          -13,
          a + sign * 6,
          -8,
          1,
          -4,
          3,
        ],
        dark,
      )
      poly([1, 0, -4, a + sign * 4, -10, a + sign * 3, -6, 1, -3, 2], mid)
      rect(-7, -1, 5, 2, light)
      rect(-10, a + 4 * sign, 3, 2, paper)
      ctx.restore()
    }
  for (let f = 0; f < 4; f++) {
    ctx.save()
    ctx.translate(64 * f + 37, 230)
    const orange = '#f36422',
      sun = '#ff9a2c',
      shade = '#b33925'
    const up = f === 2
    // Plumed tail and little black paws
    poly([-5, 14, -20, 17, -33, 7, -34, -5, -23, -4, -15, 3, 1, 11], ink)
    poly([-5, 13, -18, 15, -31, 6, -32, -3, -23, -2, -16, 5, -2, 11], orange)
    poly([-31, 5, -32, -3, -23, -2, -21, 1, -26, 1, -23, 6, -28, 5, -27, 9], paper)
    oval(-6, 10, 13, 10, ink)
    oval(-6, 10, 11, 8, orange)
    oval(1, 12, 7, 7, paper)
    rect(-11, 16, 5, 4, ink)
    rect(3, 16, 5, 4, ink)
    ctx.translate(1, up ? -7 : f === 1 ? 1 : 0)
    poly([-14, 0, -14, -21, -5, -14, 4, -14, 14, -21, 14, -1, 17, 3, 5, 11, -6, 11, -17, 3], ink)
    poly([-12, 0, -12, -17, -5, -12, 5, -12, 12, -17, 12, 0, 14, 3, 5, 9, -6, 9, -14, 3], orange)
    poly([-10, -14, -6, -10, -10, -6], ink)
    poly([10, -14, 6, -10, 10, -6], ink)
    rect(-5, -11, 10, 2, sun)
    rect(-12, -3, 3, 4, shade)
    poly([-14, 2, -8, 1, -2, 4, 2, 1, 6, 4, 11, 0, 14, 2, 6, 9, -5, 9], paper)
    for (const x of [-5, 7]) {
      if (up || f === 1) {
        rect(x - 1, -2, 5, 2, ink)
        rect(x, -3, 3, 1, ink)
      } else {
        rect(x, -5, 3, 6, ink)
        rect(x + 1, -5, 1, 2, 'white')
      }
    }
    rect(1, 2, 4, 2, ink)
    rect(2, 4, 2, 1, ink)
    rect(0, 5, 2, 1, ink)
    rect(4, 5, 2, 1, ink)
    if (up) {
      rect(1, 6, 4, 2, ink)
      rect(2, 7, 2, 2, '#ff6173')
    }
    if (f === 3) {
      rect(16, -23, 3, 8, paper)
      rect(16, -13, 3, 3, paper)
    }
    ctx.restore()
  }
  return ctx.canvas
}
// One mask for all flaps and species. Read once, never from the live scene.
const atlas = makeAtlas()
const mask = atlas.getContext('2d')!.getImageData(0, 0, 256, 192).data
export function hitsBird(b: Bird, p: Point) {
  const x = Math.floor((p.x - Math.round(b.x)) * b.dir) + 24
  const y = Math.floor(p.y - Math.round(b.y)) + 24
  const offset = b.frame * 48 + (b.golden ? 3 : b.kind) * 48 * 256
  for (let j = -3; j <= 3; j++)
    for (let i = -3; i <= 3; i++) {
      if (i * i + j * j > 9 || x + i < 0 || x + i >= 48 || y + j < 0 || y + j >= 48) continue
      if (mask[4 * (offset + x + i + 256 * (y + j)) + 3] > 110) return true
    }
  return false
}
export class Painter {
  private hunter = new Hunter()
  layers: ReturnType<typeof landscape>
  atlas = atlas
  private grass = surface(W, 42)
  private grassTick = -1
  private grassQuality = -1
  // Cache the wind layer between animation ticks. Targets and aiming still draw every frame.
  private sway(c: Ctx, t: number, q: number) {
    const frame = Math.floor(t * [6, 12, 18][q])
    if (frame !== this.grassTick || q !== this.grassQuality) {
      this.grassQuality = q
      this.grassTick = frame
      this.grass.clearRect(0, 0, W, 42)
      const { line, rect } = brush(this.grass)
      for (let i = 0; i < 65 + q * 42; i++) {
        const x = (i * 53) % W,
          y = 21 + ((i * 13) % 26),
          sway = (2 + Math.sin(t * 0.7) * 2) * Math.sin(t * 2 + i * 0.33)
        line(x, y, x + 3 + sway, y - 11, this.theme.grass[i % 4], 2)
        rect(x + sway + 2, y - 12, 3, 2, this.theme.grass[(i % 4) + 1])
      }
    }
    c.drawImage(this.grass.canvas, 0, 228)
  }
  fx = Array.from({ length: 48 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, ttl: 0 }))
  pop = { x: 0, y: 0, points: 0, time: -5 }
  pulse = -2
  trigger: { armed: boolean; progress: number } | null = null
  bonus = false
  constructor(public theme: Theme) {
    this.layers = landscape(theme)
  }
  shot(p: Point, points: number, t: number, n: number, bonus = false) {
    this.pulse = t
    if (!points) return
    this.bonus = bonus
    this.pop = { ...p, points, time: t }
    for (let i = 0; i < n; i++) {
      let f = this.fx.find((z) => z.ttl <= 0)
      if (!f) break
      const a = i * 2.399
      Object.assign(f, {
        ...p,
        vx: Math.cos(a) * (28 + i * 3),
        vy: Math.sin(a) * 52 - 33,
        ttl: 0.65,
      })
    }
  }
  paint(c: Ctx, r: Round, t: number, dt: number, q: number, aim: Point | null, showcase = false) {
    c.imageSmoothingEnabled = false
    const { rect, oval, line } = brush(c),
      phase = t % 80,
      rain = phase > 46 && phase < 61 && q > 0
    c.drawImage(this.layers.sky, 0, 0)
    for (let i = 0; i < 5; i++) {
      let x = ((i * 126 + t * 3) % 650) - 76,
        y = 46 + i * 13
      rect(x, y, 43, 2, '#fffbdf87')
      rect(x + 11, y - 2, 18, 2, '#fff4e3a3')
    }
    c.drawImage(this.layers.back, 0, 0)
    if (q > 0) {
      if (rain) rect(0, 0, W, H, '#06305830')
      else if (q > 1) oval(((t * 13) % 820) - 180, 210, 179, 12, '#38204118')
      for (let i = 0; i < (rain ? 55 : 10) * q; i++) {
        const x = ((i * 77 + t * (rain ? 91 : 17)) % 544) - 35,
          y = (i * 43 + (rain ? 238 : 15) * t) % 276
        if (rain) line(x, y, x + 3, y + 7, '#efffff80')
        else if (phase > 27 && phase < 44) rect(x + Math.sin(y / 15) * 12, y, 3, 2, '#ffb5ad')
        else if (phase > 63 && i % 2 === 0) rect(x, 178 + Math.sin(y * 0.12) * 17, 2, 2, '#fffe9c')
      }
    }
    const demo = showcase
      ? [
          {
            id: 0,
            kind: 0,
            x: aim ? 129 : 96 + 12 * Math.sin(t),
            y: aim ? 78 : 111 + 6 * Math.cos(t * 1.4),
            dir: 1,
            age: 5,
          },
          { id: 1, kind: 1, x: 357, y: 149, dir: -1, age: 5 },
        ]
      : r.birds
    for (const b of demo) {
      if (showcase && aim && b.id === 0 && t - this.pop.time < 1.15) continue
      if (!r.practice && b.age < 0.22) {
        for (let i = -3; i <= 3; i++)
          line(b.x, 231, b.x + i * 3, 220 - Math.sin(i + t * 28) * 4, '#ffe584', 2)
        continue
      }
      c.save()
      c.translate(Math.round(b.x), Math.round(b.y))
      c.scale(b.dir, 1)
      let f = Math.floor(t * (8 + 2 * b.kind) * this.theme.flap + b.id * 2) % 4
      const gliding = 'path' in b && b.path === 'glide' && b.age > 1.35
      if ((t + b.id) % 3 > 2.25 || (gliding && t % 3 > 0.55)) f = 4
      if ('frame' in b) b.frame = f
      const gold = 'golden' in b && b.golden
      if (gold) {
        for (let j = 0; j < 4; j++) {
          const x = Math.round(21 * Math.cos(t * 3 + j * 1.57)),
            y = Math.round(19 * Math.sin(t * 3 + j * 1.57))
          rect(x - 2, y, 5, 1, '#ffca18')
          rect(x, y - 2, 1, 5, '#fff9ab')
        }
      }
      c.drawImage(this.atlas, 48 * f, 48 * (gold ? 3 : b.kind), 48, 48, -24, -24, 48, 48)
      c.restore()
    }
    c.drawImage(this.layers.front, 0, 0)
    let since = t - this.pop.time
    const pose = since < 0.8 ? 2 : t % 7 > 6 ? 3 : t % 4 > 3.84 ? 1 : 0
    const jump = since < 0.65 ? Math.sin((since / 0.65) * Math.PI) * 12 : 0
    c.drawImage(
      this.atlas,
      pose * 64,
      192,
      64,
      64,
      35,
      Math.round(207 + 2 * Math.sin(t * 3) - jump),
      64,
      64,
    )
    this.sway(c, t, q)
    if (!showcase) this.hunter.draw(c, aim, q > 0 ? t - this.pulse : Infinity)
    for (let i = 0; i < this.fx.length; i++) {
      let f = this.fx[i]
      if (f.ttl <= 0) continue
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.ttl -= dt
      f.vy += 154 * dt
      line(f.x, f.y, f.x + Math.cos(t * 12 + i) * 4, f.y + 3, i % 3 ? paper : '#ff833c', 2)
    }
    if (since < 0.88) {
      c.font = '9px "Press Start 2P"'
      c.textAlign = 'center'
      const x = Math.max(25, Math.min(455, this.pop.x)),
        y = Math.round(this.pop.y - 10 - since * 22)
      c.lineWidth = 3
      c.strokeStyle = ink
      c.strokeText('+' + this.pop.points, x, y)
      c.fillStyle = this.bonus ? '#ffcc37' : '#fff5a6'
      c.fillText('+' + this.pop.points, x, y)
    }
    if (this.bonus && since < 0.88) {
      const label = 'GOLD +500'
      const tx = Math.max(45, Math.min(435, this.pop.x))
      c.strokeText(label, tx, this.pop.y + 15)
      c.fillText(label, tx, this.pop.y + 15)
    }
    if (aim) {
      const x = Math.round(aim.x),
        y = Math.round(aim.y),
        radius = 9 + 3 * Math.max(0, 1 - (t - this.pulse) * 6)
      c.beginPath()
      c.arc(x + 0.5, y + 0.5, radius, 0, Math.PI * 2)
      c.strokeStyle = '#11131b'
      c.lineWidth = 2.5
      c.stroke()
      c.strokeStyle = '#fff'
      c.lineWidth = 1.1
      c.stroke()
      if (this.trigger) {
        const { armed, progress } = this.trigger
        const rim = (a: number, color: string, width: number) => {
          c.beginPath()
          c.arc(x + 0.5, y + 0.5, 13.5, -Math.PI * 0.94, -Math.PI * 0.94 + 2.76 * a)
          c.lineWidth = width
          c.strokeStyle = color
          c.stroke()
        }
        rim(1, '#152237', 3.4)
        rim(armed ? 1 : 0.24, armed ? '#75ffb2' : '#ffb745', 1.65)
        if (armed && progress > 0.02) rim(Math.min(0.75, progress * 1.5), '#fff', 1.2)
      }
      rect(x - 1, y - 1, 3, 3, '#111')
      rect(x, y, 1, 1, 'white')
    }
  }
}
