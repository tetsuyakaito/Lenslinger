import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const url = process.env.URL || 'http://127.0.0.1:4173/'
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.addInitScript(() => {
    // Exercise the real inference worker without accessing a physical camera.
    navigator.mediaDevices.getUserMedia = async ({ audio }) => {
      if (audio !== false) throw Error('Unexpected audio capture')
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      setInterval(() => ctx.fillRect(0, 0, 300, 150), 80)
      window.testStream = canvas.captureStream(12)
      return window.testStream
    }
  })
  await page.goto(url)
  const click = action => page.locator('[data-action="' + action + '"]').click()
  await page.waitForSelector('[data-action=test]')
  await page.evaluate(() => document.fonts.ready)
  if (process.env.CAPTURE) await page.screenshot({path: 'docs/title.png'})
  await click('test')
  await page.waitForSelector('#state', {timeout: 45000})
  assert.match(await page.locator('#state').innerText(), /hand/i)
  await click('menu')
  assert.equal(await page.evaluate(() => window.testStream.getTracks()[0].readyState), 'ended')
  await click('practice')
  await click('mouse')
  await page.waitForSelector('#score')
  await page.mouse.click(640,360)
  await page.waitForSelector('.ammo .off')
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-action=resume]')
  assert.deepEqual(errors, [])
  console.log('Hand model, camera shutdown, mouse shot and pause passed on', url)
} finally {
  await browser.close()
}
