import { chromium } from 'playwright-core'
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--disable-gpu-compositing',
    '--disable-software-rasterizer',
  ],
})
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  p.on('pageerror', console.error)
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  for (const id of ['A', 'B', 'C']) {
    await p.goto((process.env.URL || 'http://localhost:5173/') + '?review=' + id)
    await p.waitForSelector('body[data-ready=yes]', { timeout: 12000 })
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: 'docs/' + id + '.png' })
  }
} finally {
  await browser.close()
}
