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
      if (window.deny) throw new DOMException('Denied','NotAllowedError')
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
  await page.waitForSelector('[data-action=play]')
  assert.equal(await page.locator('[data-action=test]').count(),0)
  await page.evaluate(() => document.fonts.ready)
  if (process.env.CAPTURE) await page.screenshot({path: 'docs/title.png'})
  await click('tutorial')
  assert.equal(await page.innerText('.lesson h2'),'Aim at the target')
  await click('connectLesson')
  await page.waitForSelector('#lessonVideo', {timeout: 45000})
  assert.match(await page.locator('#lessonStatus').innerText(), /hand/i)
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-action=settings]')
  assert.equal(await page.evaluate(() => window.testStream.getTracks()[0].readyState), 'ended')
  const check = async () => {
    const overflow = await page.evaluate(() => {
      const frame = document.querySelector('#frame').getBoundingClientRect()
      return [...document.querySelectorAll('.card,button,select')].some(el=>{
        const b=el.getBoundingClientRect()
        return b.top < frame.top-1 || b.bottom > frame.bottom+1
      })
    })
    assert.equal(overflow,false)
  }
  await click('settings')
  await check()
  assert.equal(await page.inputValue('#trigger'),'thumb')
  assert.equal(await page.inputValue('#sensitivity'),'50')
  await page.selectOption('#trigger','middle')
  await page.locator('#sensitivity').press('End')
  await page.reload()
  await click('settings')
  assert.equal(await page.inputValue('#trigger'),'middle')
  assert.equal(await page.inputValue('#sensitivity'),'100')
  await page.locator('#sensitivity').press('Home')
  assert.equal(await page.innerText('#sensitivityValue'),'0')
  await click('resetSensitivity')
  assert.equal(await page.inputValue('#sensitivity'),'50')
  await page.selectOption('#trigger','thumb')
  await click('back')
  await click('play')
  await check()
  assert.equal(await page.locator('#score').count(),0)
  await click('skip')
  await click('mouse')
  await page.waitForSelector('#score')
  const rounds=()=>page.locator('.ammo i:not(.off)').count()
  assert.equal(await rounds(),10)
  for(let i=0;i<11;i++)await page.mouse.click(640,360)
  assert.equal(await rounds(),0)
  await page.keyboard.press('r')
  assert.equal(await rounds(),10)
  await page.mouse.click(640,360)
  assert.equal(await rounds(),9)
  await click('reload')
  assert.equal(await rounds(),10)
  await page.keyboard.press('Escape')
  await click('menu')
  await page.evaluate(()=>{window.deny=true})
  await click('tutorial')
  await click('connectLesson')
  await page.getByText('Camera unavailable').waitFor()
  await click('mouseLesson')
  const advance=()=>click('nextLesson')
  await page.locator('.bullseye').hover()
  await advance()
  await page.locator('.bullseye').click()
  await advance()
  await page.keyboard.press('r')
  await advance()
  await click('practice')
  await click('mouse')
  await page.waitForSelector('#score')
  for(let i=0;i<25;i++)await page.mouse.click(640,360)
  assert.equal(await page.innerText('.ammo'),'∞')
  assert.equal(await page.locator('#reload').count(),0)
  await page.keyboard.press('Escape')
  await page.getByText(/25$/).first().waitFor()
  assert.deepEqual(errors, [])
  console.log('Model startup, settings, skip, replay, denial fallback, mouse tutorial, Play and unlimited Practice passed on',url)
} finally {
  await browser.close()
}
