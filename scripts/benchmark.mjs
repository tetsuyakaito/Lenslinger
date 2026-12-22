import {simulateHand} from '../tests/hand-fixture.mjs'
import { chromium } from 'playwright-core'
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: [
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--disable-gpu-compositing',
    '--disable-software-rasterizer',
  ],
})
const url = process.env.URL || 'http://127.0.0.1:4173/'
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  await p.addInitScript(simulateHand)
  await p.addInitScript(()=>localStorage.setItem('lenslinger.curl90.1',JSON.stringify({tutorialSeen:true})))
  console.log('Chromium', b.version(), '1280 × 720. Simulated hand, default difficulty.')
  for (const level of [0, 1, 2, 3]) {
    await p.goto(url)
    await p.locator('[data-action=settings]').click()
    await p.selectOption('#quality', String(level))
    await p.locator('[data-action=back]').click()
    await p.locator('[data-action=play]').click()
    await p.evaluate(()=>{window.pose='up'})
    await p.locator('[data-action=hands]').click()
    await p.waitForSelector('#timer')
    await p.waitForTimeout(3200)
    const data = await p.evaluate(
      () =>
        new Promise((resolve) => {
          let last,
            start,
            frames = []
          function sample(t) {
            if (last) frames.push(t - last)
            else start = t
            last = t
            if (t - start < 5000) {
              requestAnimationFrame(sample)
              return
            }
            frames.sort((a, b) => a - b)
            const pct = (n) => frames[Math.floor((frames.length - 1) * n)].toFixed(2)
            resolve({
              duration: t - start,
              n: frames.length,
              p50: pct(0.5),
              p95: pct(0.95),
              fps: ((frames.length * 1000) / (t - start)).toFixed(2),
            })
          }
          requestAnimationFrame(sample)
        }),
    )
    console.log(['Low', 'Medium', 'High', 'Auto'][level], JSON.stringify(data))
  }
} finally {
  await b.close()
}
