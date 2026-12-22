// A deterministic golden bird and a synthetic thumb press exercise score storage.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {simulateHand} from './hand-fixture.mjs'
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const page=await browser.newPage({viewport:{width:960,height:540}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(simulateHand)
  await page.addInitScript(()=>{
    localStorage.setItem('lenslinger.curl90.1',JSON.stringify({tutorialSeen:true}))
    window.pose='up'
    const now=performance.now.bind(performance)
    window.extra=0
    performance.now=()=>now()+window.extra
    const draw=CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage=function(...args) {
      if(args[0].width===256 && args[0].height===256 && args[2]===144 && args[3]===48) {
        const {e:x,f:y}=this.getTransform()
        window.target={x,y}
      }
      return draw.apply(this,args)
    }
  })
  await page.goto(process.env.URL || pathToFileURL('offline/Lenslinger.html').href)
  await page.waitForSelector('[data-action=play]')
  await page.evaluate(()=>{
    const rand=Math.random
    Math.random=()=>34/4294967296
    document.querySelector('[data-action=play]').click()
    Math.random=rand
  })
  const click=a=>page.locator('[data-action="'+a+'"]').click()
  await click('hands')
  await page.waitForFunction(()=>window.target?.y<160)
  await page.waitForTimeout(650)
  await page.evaluate(()=>{window.pose='down'})
  await page.waitForSelector('.ammo .off')
  assert.equal(await page.innerText('#score'),'000600')
  await page.evaluate(async()=>{
    for(let frame=0;frame<600 && document.querySelector('#timer');frame++){
      window.extra+=170
      await new Promise(requestAnimationFrame)
    }
  })
  await page.waitForSelector('.results')
  assert.match(await page.innerText('.results'),/New best!/)
  await page.reload()
  await page.waitForSelector('.bestTitle')
  assert.match(await page.innerText('.bestTitle'),/000600/)
  await click('play')
  assert.match(await page.innerText('[data-duration="60"]'),/600/)
  assert.doesNotMatch(await page.innerText('[data-duration="120"]'),/600/)
  assert.deepEqual(errors,[])
  console.log('Golden bird, thumb hit, new personal best and record isolation passed')
} finally {
  await browser.close()
}
