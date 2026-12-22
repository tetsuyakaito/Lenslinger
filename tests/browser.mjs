// Timed Play in an isolated browser with simulated hand landmarks.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {simulateHand} from './hand-fixture.mjs'
const browser=await chromium.launch({executablePath:process.env.CHROME})
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(simulateHand)
  await page.addInitScript(()=>{
    localStorage.setItem('lenslinger.curl90.1',JSON.stringify({tutorialSeen:true}))
    const now=performance.now.bind(performance)
    window.extra=0
    performance.now=()=>now()+window.extra
  })
  const click=a=>page.locator('[data-action="'+a+'"]').click()
  const pose=v=>page.evaluate(p=>{window.pose=p},v)
  const screenshot=async name=>{
    if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})
  }
  await page.goto(process.env.URL||'http://127.0.0.1:4173/')
  await click('play')
  await screenshot('length')
  for (const seconds of [60,120,300]) {
    await page.locator('[data-duration="'+seconds+'"]').click()
    await click('hands')
    await page.waitForSelector('#timer')
    const timer=()=>page.innerText('#timer')
    const full=seconds/60+':00'
    assert.equal(await timer(),full)
    await page.waitForTimeout(1150)
    assert.equal(await timer(),full)
    await pose('up')
    await page.waitForTimeout(1200)
    assert.equal(await timer(),full)
    await page.waitForFunction(t=>document.querySelector('#timer')?.innerText!==t,full)
    const started=Date.now()-1000
    if(seconds===60) {
      await screenshot('play')
      await page.mouse.click(640,360)
      assert.equal(await page.locator('.ammo i.off').count(),0)
      await pose('down')
      await page.waitForSelector('.ammo .off')
      await page.keyboard.press('r')
      assert.equal(await page.locator('.ammo i.off').count(),0)
      await pose('up')
    } else {
      await pose('lost')
      await page.waitForTimeout(1250)
      const frozen=await timer()
      await page.waitForTimeout(1200)
      assert.equal(await timer(),frozen)
      await click('pause')
      await page.waitForTimeout(1100)
      await click('resume')
      assert.equal(await timer(),frozen)
      await pose('up')
      await page.waitForTimeout(2500)
    }
    if(!process.env.REALTIME || seconds!==60) {
      // Advance only the test page's clock, in increments below tracking grace.
      await page.evaluate(async()=>{
        for(let i=0;i<1600 && document.querySelector('#timer');i++){
          window.extra+=250
          await new Promise(requestAnimationFrame)
        }
      })
    }
    await page.waitForSelector('.results',{timeout:70000})
    if(process.env.REALTIME && seconds===60)assert.ok(Math.abs(Date.now()-started-60000)<1800)
    assert.equal(await page.evaluate(()=>window.testStream.active),false)
    assert.match(await page.innerText('.session'),new RegExp(seconds/60+'m 0s'))
    assert.ok(await page.evaluate(s=>localStorage.getItem('lenslinger.timed.1.'+s+'.1'),seconds))
    await screenshot('results'+seconds)
    if(seconds===60) {
      await click('again')
      await page.waitForSelector('#timer')
      assert.equal(await timer(),full)
      assert.equal(await page.innerText('#score'),'000000')
      await click('pause')
      await click('menu')
    }
    await pose('lost')
    await click('play')
    console.log(seconds,'seconds passed, results and camera shutdown verified')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
