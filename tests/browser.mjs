import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('.capture', { recursive: true })
const url = process.env.URL || 'http://127.0.0.1:4173/'
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: process.env.CPU_ONLY
    ? [
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-gpu-compositing',
        '--disable-software-rasterizer',
      ]
    : ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--disable-gpu-compositing'],
})
const errors = [],
  requests = []
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  p.context().on('request', (r) => requests.push([r.method(), r.url(), r.postDataBuffer()?.length]))
  p.on('pageerror', (e) => {
    errors.push(e)
    console.log('ERROR', e)
  })
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) || /wasm|GL context/i.test(m.text()))
      console.log(m.text().slice(0, 240))
  })
  await p.addInitScript(() => {
    window.n = 0
    navigator.mediaDevices.getUserMedia = async (opts) => {
      if (opts.audio !== false) throw Error('audio requested')
      window.n++
      if (!window.fake) throw new DOMException('Denied', 'NotAllowedError')
      const c = document.createElement('canvas')
      c.width = 640
      c.height = 480
      const ctx = c.getContext('2d')
      setInterval(() => {
        ctx.fillStyle = '#449988'
        ctx.fillRect(0, 0, 640, 480)
        ctx.fillStyle = 'white'
        ctx.fillText(String(performance.now()), 45, 50)
      }, 55)
      window.mockStream = c.captureStream(18)
      return window.mockStream
    }
  })
  const go = async (a) => (
    console.log(a), p.locator('[data-action="' + a + '"]').click({ timeout: 6000 })
  )
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: '.capture/' + name + '.png', timeout: 8000 })
  }
  await p.goto(url)
  await p.waitForSelector('body[data-ready=yes]')
  await shot('title')
  await go('settings')
  await p.selectOption('#level', '2')
  await p.check('#diag')
  await shot('settings')
  await go('back')
  await go('play')
  await go('mouse')
  await p.mouse.move(680, 290)
  await p.waitForTimeout(1750)
  await shot('play')
  assert.equal(await p.locator('.ammo .off').count(), 0)
  await p.mouse.click(600, 300)
  assert.equal(await p.locator('.ammo .off').count(), 1)
  await go('pause')
  await go('settings')
  await p.selectOption('#level', '0')
  await p.uncheck('#diag')
  await go('back')
  await go('resume')
  assert.equal(await p.locator('.ammo .off').count(), 1)
  await go('reload')
  await p.keyboard.press('Escape')
  await go('menu')
  await p.setViewportSize({ width: 1024, height: 768 })
  await go('practice')
  await go('mouse')
  await p.selectOption('#trial', 'auto')
  const box = await p.locator('#world').boundingBox()
  const aim = async (x, y) =>
    p.mouse.click(box.x + (x * box.width) / 480, box.y + (y * box.height) / 270)
  await p.waitForTimeout(300)
  await aim(240, 128)
  assert.equal(await p.locator('#accuracy').innerText(), '100%')
  await shot('practice')
  for (let i = 0; i < 4; i++) await aim(445, 80)
  await p.waitForTimeout(1450)
  assert.equal(await p.locator('.off').count(), 0)
  await go('results')
  await shot('results')
  await go('resume')
  for (const m of ['palm', 'flick']) await p.selectOption('#trial', m)
  await go('move')
  await go('pause')
  await go('menu')
  assert.equal(await p.evaluate(() => window.n), 0)
  await go('play')
  await go('hands')
  await p.waitForSelector('[data-action=retry]')
  await go('mouse')
  assert.equal(await p.locator('#score').innerText(), '000000')
  console.log('Mouse, HUD, hit, ammo, pause, settings, restart, trials and denied video passed')
  await go('pause')
  await go('menu')
  await p.evaluate(() => (window.fake = true))
  await go('settings')
  await p.check('#diag')
  await go('back')
  await go('play')
  await go('hands')
  await p.waitForFunction(() => document.querySelector('#guide,[data-action=retry]'), null, {
    timeout: 40000,
  })
  await p.waitForTimeout(1300)
  await shot('camera')
  console.log('Camera', await p.locator('#metrics').textContent(), await p.locator('h2').textContent())
  assert.equal(await p.locator('#guide').count(), 1, 'No inference result')
  await go('mouse')
  assert.equal(await p.evaluate(() => window.mockStream.getTracks()[0].readyState), 'ended')
  assert.deepEqual(errors, [])
  assert.deepEqual(
    requests.filter(
      ([m, u, b]) =>
        m !== 'GET' ||
        b ||
        !(
          u.startsWith(new URL(url).origin + '/') ||
          (url.startsWith('file:') &&
            (u.startsWith('file:') || u.startsWith('blob:') || u.startsWith('data:')))
        ),
    ),
    [],
  )
  console.log(requests.length, 'local GETs. No outgoing payload. Camera released. Smoke checks passed.')
} finally {
  await browser.close()
}
