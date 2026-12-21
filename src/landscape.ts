import type { Theme } from './themes'
import { W, H } from './game'
export type Ctx = CanvasRenderingContext2D
export function surface(w = W, h = H) {
  let canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  let c = canvas.getContext('2d')!
  c.imageSmoothingEnabled = false
  return c
}
export function brush(c: Ctx) {
  const rect = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  const oval = (x: number, y: number, w: number, h: number, col: string) => {
    h = Math.round(h)
    for (let i = -h; i <= h; i++) {
      const a = Math.round(w * Math.sqrt(1 - (i / (h + 0.3)) ** 2))
      rect(x - a, y + i, 2 * a + 1, 1, col)
    }
  }
  const line = (a: number, b: number, x: number, y: number, col: string, s = 1) => {
    const n = Math.max(1, Math.abs(x - a), Math.abs(y - b))
    for (let i = 0; i <= n; i++) rect(a + ((x - a) * i) / n, b + ((y - b) * i) / n, s, s, col)
  }
  const poly = (p: number[], color: string) => {
    const ys = p.filter((_, i) => i % 2)
    for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++) {
      const xs: number[] = []
      for (let i = 0; i < p.length; i += 2) {
        let j = (i + 2) % p.length
        if (p[i + 1] <= y != p[j + 1] <= y)
          xs.push(p[i] + ((y - p[i + 1]) * (p[j] - p[i])) / (p[j + 1] - p[i + 1]))
      }
      xs.sort((a, b) => a - b)
      for (let i = 0; i < xs.length; i += 2)
        rect(Math.round(xs[i]), y, Math.round(xs[i + 1]) - Math.round(xs[i]) + 1, 1, color)
    }
  }
  return { rect, oval, line, poly }
}
export function landscape(t: Theme) {
  let seed = 2548
  function rand(n = 1) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return (seed / 4294967296) * n
  }
  let c = surface()
  let { rect, oval, line, poly } = brush(c)
  const sky = c.createLinearGradient(0, 0, 0, 163)
  sky.addColorStop(0, t.sky[0])
  sky.addColorStop(1, t.sky[1])
  c.fillStyle = sky
  c.fillRect(0, 0, W, H)
  const sun = t.id === 'A' ? 324 : t.id === 'B' ? 143 : 278
  oval(sun, 75, 34, 34, '#fff4b429')
  oval(sun, 75, 26, 26, '#fff2bd50')
  oval(sun, 75, 20, 20, '#fff7cf')
  function cloud(x: number, y: number, w: number) {
    const colors = ['#ffffff54', '#fff6ddbf', '#fffee7']
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < w; i += 3) {
        const u = i / w,
          h =
            (Math.sin(u * Math.PI) ** 3 * 0.87 + 0.36 * Math.sin(u * 12) ** 4 + 0.17 * rand()) *
            w *
            0.106
        rect(x + i, y - h - j * 2, 3, h + 1, colors[j])
      }
    }
    for (let i = 0; i < 6; i++) rect(x - 10 + rand(w), y + rand(7), rand(30) + 3, 1, '#fffde397')
  }
  cloud(6, 64, 102)
  cloud(118, 93, 56)
  cloud(352, 56, 119)
  cloud(302, 90, 100)
  cloud(-60, 106, 163)
  for (let i = 0; i < 48; i++) rect(rand(W), 84 + rand(50), rand(38), 1, '#fff9ec5c')
  const skyLayer = c.canvas
  c = surface()
  ;({ rect, oval, line, poly } = brush(c))
  function pine(x: number, y: number, h: number, col: string, lit: string) {
    rect(x - 1, y - h, Math.max(1, h * 0.04), h, col)
    for (let i = 0; i < h * 0.87; i += 2) {
      const w = (0.16 * i + 1) * (Math.sin(i * 0.47) * 0.25 + 0.75 + rand(0.4))
      rect(x - w, y - h + i, 2 * w + 1, 3, col)
      rect(x - w, y - h + i, w * 0.5, 1, lit)
    }
  }
  function tree(x: number, y: number, w: number, cols: string[]) {
    for (let n = 0; n < 10; n++) {
      const a = x + (rand(2) - 1) * w,
        b = y + rand(w * 0.48)
      oval(a, b, w * 0.52, w * 0.41, cols[0])
      for (let k = 0; k < 46; k++) {
        let v = rand(6.28),
          r = rand(w * 0.57),
          dx = Math.cos(v) * r,
          dy = Math.sin(v) * r * 0.78
        oval(a + dx, b + dy, w * 0.15, w * 0.11, cols[dy < -w * 0.18 ? 2 : dy < 0 ? 1 : 0])
        rect(a + dx, b + dy, w * 0.12, 1, cols[3])
      }
    }
  }
  const dark = ['#193a46', '#265551', '#447252', '#86a345']
  const pink = ['#b55274', '#f5879c', '#ffc3b9', '#ffefcf']
  const cedar = ['#173740', '#205650', '#3a7963', '#87b05f']
  for (let l = 0; l < 3; l++) {
    if (l === 1 && t.id === 'A') {
      // A stepped snow line and long facets of reflected light on the peak.
      poly([66, 166, 143, 132, 186, 102, 218, 70, 239, 70, 277, 108, 309, 132, 392, 166], '#6478a0')
      poly([82, 164, 185, 103, 218, 70, 231, 70, 195, 126, 207, 117, 179, 146, 126, 160], '#92a8c3')
      poly(
        [224, 72, 242, 75, 281, 115, 329, 148, 277, 135, 253, 109, 264, 129, 241, 106, 235, 114],
        '#4c618e',
      )
      for (let i = 0; i < 60; i++) {
        const x = 216 + rand(25),
          y = 72 + rand(18),
          d = (x - 229) / 12
        line(x, y, x + d * (12 + rand(41)), y + rand(45), '#c6d8df55', rand() > 0.85 ? 2 : 1)
      }
      poly(
        [
          177, 109, 198, 89, 217, 69, 239, 69, 273, 104, 252, 93, 255, 99, 240, 87, 242, 95, 233, 87,
          223, 104, 225, 89, 209, 107, 215, 91, 200, 104, 204, 96,
        ],
        '#fffae4',
      )
      poly(
        [223, 104, 230, 74, 239, 70, 272, 104, 250, 91, 247, 93, 238, 85, 239, 92, 232, 86],
        '#c4d6e4',
      )
      rect(220, 70, 16, 2, '#b3bbd2')
      for (let j = 0; j < 14; j++) rect(127 + rand(160), 114 + rand(19), rand(40) + 3, 1, '#fff5e077')
    }
    let walk = 0
    for (let x = 0; x < W; x++) {
      walk = walk * 0.91 + rand(3) - 1.5
      const y =
        139 +
        l * 18 +
        10 * Math.sin(x * 0.043 + l * 2) +
        6 * Math.sin(x * 0.096) +
        walk -
        (t.id === 'A' ? 28 : 54) * Math.pow((x - 232) / 250, 2)
      rect(x, y, 1, 220 - y, t.hills[l])
      if (l === 2 && x % 3 === 0) pine(x, y + 5, 5 + rand(13), t.hills[l], t.hills[l])
    }
  }
  if (t.id === 'A') {
    rect(0, 179, W, 91, '#d7ad50')
    for (let i = 0; i < 8; i++) {
      for (let x = 0; x < W; x++) {
        const y = 178 + i * 5 + i * i * 0.7 + Math.round((2 + i) * Math.sin(x * 0.014 + i * 0.38))
        rect(x, y, 1, 3 + i * 0.4, i % 3 === 1 ? '#de892d' : '#edac38')
        rect(x, y - 1, 1, 1 + rand(2), '#ffe482')
        rect(x, y + 2 + i * 0.4, 1, 2 + i * 0.2, '#9c5b32')
        if (rand() > 0.64) rect(x, y - 2, 1, 2, '#ffcd41')
      }
    }
    for (let i = 0; i < 12; i++) pine(48 + rand(66), 188, 18 + rand(37), '#294751', '#496353')
    for (let i = 0; i < 11; i++) pine(379 + rand(104), 185, 18 + rand(64), '#233d4e', '#345651')
    tree(19, 151, 36, dark)
    tree(463, 161, 32, dark)
    // Farmhouses and receding fence
    for (const x of [106, 135, 361]) {
      rect(x, 176, 22, 10, '#e7ad67')
      rect(x + 4, 179, 5, 7, '#533c44')
      rect(x + 14, 178, 5, 4, '#91634e')
      poly([x - 4, 177, x + 2, 169, x + 19, 169, x + 26, 177], '#323f4d')
      rect(x, 171, 20, 1, '#6c6471')
    }
    for (let k = 0; k < 2; k++) {
      line(-5, 202 + k * 15, 170, 227 + k * 8, '#543744', 6)
      line(-5, 202 + k * 15, 170, 227 + k * 8, '#c57b45', 2)
    }
    for (let i = 0; i < 5; i++) {
      let x = 9 + 45 * i - i * i * 2,
        y = 190 + 8 * i
      rect(x, y, 11 - i, 51, '#593842')
      rect(x + 1, y, 4, 49, '#9e5536')
      rect(x, y, 11 - i, 3, '#ffc170')
      rect(x + 3, y + 14 - i, 2, 2, '#332e37')
    }
  } else if (t.id === 'B') {
    const wood = '#563948'
    rect(0, 178, W, 92, '#4986a1')
    for (let i = 0; i < 600; i++)
      rect(
        rand(W),
        178 + rand(71),
        rand(20) + 1,
        1,
        ['#bfe9e5', '#67b7c6', '#306381', '#e8caca'][i % 4],
      )
    for (const x of [10, 55, 114, 295, 332, 389, 431]) {
      let y = 134 + rand(22)
      rect(x, y, 42, 180 - y, '#ffd8a1')
      rect(x + 4, y + 8, 33, 11, wood)
      for (let k = 0; k < 6; k++) rect(x + 6 + k * 5, y + 9, 3, 8, '#c08675')
      rect(x + 6, y + 24, 8, 180 - y - 24, wood)
      poly([x - 7, y + 6, x + 3, y - 6, x + 33, y - 6, x + 48, y + 6], '#353750')
      rect(x - 5, y + 3, 52, 1, '#777894')
      rect(x, y - 7, 36, 2, wood)
      for (let k = 0; k < 10; k++) rect(x - 2 + k * 5, y, 1, 3, '#676b89')
      rect(x + 31, y + 21, 5, 8, '#e45248')
    }
    for (const x of [55, 152, 320, 400]) tree(x, 150, 16, pink)
    for (let x = 80; x <= 389; x++) {
      let y = 172 + Math.pow((x - 234) / 26, 2)
      rect(x, y, 1, 9, '#603943')
      rect(x, y, 1, 3, '#bf553a')
      rect(x, y - 12, 1, 3, '#a43635')
      rect(x, y - 13, 1, 1, '#ffb066')
      if (x % 13 === 0) rect(x, y - 14, 3, 15, '#993136')
      if (x % 55 === 0) {
        rect(x, y + 7, 6, 206 - y, '#513742')
        rect(x + 1, y + 7, 2, 206 - y, '#95554f')
      }
    }
    for (const x of [6, 466]) {
      const d = x < 80 ? 1 : -1
      line(x, 222, x + 8 * d, 112, wood, 13)
      line(x, 130, x + 48 * d, 98, wood, 8)
      tree(x, 87, 48, pink)
      tree(x + 50 * d, 102, 23, pink)
      tree(x, 150, 29, pink)
    }
  } else {
    rect(0, 179, W, 91, '#7a9941')
    for (let k = 0; k < 40; k++) {
      let x = rand(480)
      let size = 22 + Math.abs(x - 230) * 0.45 + rand(40)
      pine(x, 202, size, k % 2 ? '#31625e' : '#254e52', '#52856c')
    }
    for (let i = 0; i < 44; i++) rect(rand(W), 155 + rand(25), rand(120), 2, '#d8edbe39')
    for (let i = 0; i < 190; i++)
      rect(rand(W), 201 + rand(37), rand(39), 2, ['#476e3a', '#acc545', '#e7d15e'][i % 3])
    poly([151, 251, 305, 190, 342, 190, 368, 250], '#d69852')
    for (let i = 0; i < 8; i++) {
      let y = 194 + i * 6
      rect(290 - i * 9, y, 59 + 16 * i, 4, '#846b50')
      rect(290 - i * 9, y, 59 + 16 * i, 2, '#fac47a')
    }
    for (const x of [260, 369]) {
      rect(x, 106, 13, 110, '#812e2b')
      rect(x + 2, 109, 7, 103, '#e54624')
      rect(x, 116, 2, 93, '#ff9a3e')
      rect(x - 2, 199, 17, 17, '#293944')
      rect(x - 3, 198, 19, 3, '#41515b')
    }
    rect(242, 129, 156, 7, '#8e2927')
    rect(242, 129, 155, 4, '#ef572c')
    rect(311, 107, 16, 23, '#ac3929')
    rect(313, 112, 12, 15, '#3b3540')
    rect(318, 116, 2, 8, '#efb44f')
    for (let x = 229; x <= 412; x++) {
      let d = Math.pow((x - 320) / 91, 4) * 10
      rect(x, 101 - d, 1, 11, '#9a3026')
      rect(x, 99 - d, 1, 8, '#ed5424')
      rect(x, 94 - d, 1, 7, '#202e35')
      rect(x, 94 - d, 1, 1, '#578280')
    }
    tree(43, 142, 43, cedar)
    tree(449, 120, 37, cedar)
    pine(23, 208, 184, '#143340', '#18605b')
  }
  const back = c.canvas
  c = surface()
  ;({ rect, oval, line, poly } = brush(c))
  for (let x = 0; x < W; x++) {
    const y = 232 + Math.sin(x * 0.031) * 6 + Math.cos(x * 0.055) * 3
    rect(x, y, 1, 60, t.grass[1])
  }
  for (let i = 0; i < 3400; i++) {
    const x = rand(W),
      y = 233 + Math.floor(i / 80) + Math.sin(x * 0.031) * 6 + Math.cos(x * 0.055) * 3
    const h = rand(10) + 4
    line(x, y, x + 4, y - h, t.grass[i < 1200 ? 2 : 0], 2)
    line(x, y, x - 2, y - h * 0.7, t.grass[i < 1800 ? 3 : 1], 2)
    if (i % 3 === 0) line(x + 3, y - h, x + 6, y - h - 3, t.grass[i < 1200 ? 4 : 2], 2)
  }
  for (let i = 0; i < 30; i++) {
    let x = rand(480),
      y = 241 + rand(29)
    rect(x, y, 5, 2, '#ffe2a7')
    rect(x + 2, y - 2, 2, 5, '#fff6db')
    rect(x + 2, y, 1, 1, '#ec8336')
  }
  return { sky: skyLayer, back, front: c.canvas }
}
