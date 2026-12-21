// Deterministic integration test. This uses landmarks, not live camera frames.
// Run with the same CHROME and URL as npm run smoke.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']})
const url=process.env.URL || 'http://127.0.0.1:4173/'
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      const c=document.createElement('canvas')
      c.width=640
      c.height=480
      setInterval(()=>c.getContext('2d').fillRect(0,0,640,480),40)
      return c.captureStream(25)
    }
    window.pose='lost'
    window.Worker=class {
      terminate() {}
      postMessage(data) {
        if (data.root) return queueMicrotask(()=>this.onmessage({data:{ready:true}}))
        data.frame.close()
        const down=window.pose==='down'
        const middle=window.middle
        const hand=(x,y)=>({x:.5+(x-(middle ? .25 : 1.09))*.13,y:.558+(y+(middle ? .84 : 0))*.13*4/3,z:0})
        const m=Array.from({length:21},()=>hand(0,0))
        m[0]=hand(0,1)
        m[2]=hand(-.15,.32)
        m[3]=hand(.02,down ? .05 : -.25)
        m[4]=hand(.25,down ? -.15 : -.66)
        for(let j=5;j<=8;j++)m[j]=middle ? hand(.25,-(j-5)*.28) : hand(.25+(j-5)*.28,0)
        for (const i of [9,13,17]) {
          m[i+1]=hand(0,-.45)
          if (window.pose==='palm'){
            m[i+2]=hand(0,-.75)
            m[i+3]=hand(0,-.95)
          }else{
            const a=window.pose==='curl'?2.5:Math.PI/2
            for (const [k,d] of [[2,.3],[3,.5]]) m[i+k]=hand(d*Math.sin(a),-.45-d*Math.cos(a))
          }
        }
        if (window.pose==='side') m[9]={...m[0]}
        const marks=window.pose==='lost'?[]:m
        queueMicrotask(()=>this.onmessage({data:{marks,stamp:data.stamp,cost:1}}))
      }
    }
  })
  page.setDefaultTimeout(6500)
  const pose=name=>page.evaluate(name=>{window.pose=name},name)
  const click=a=>page.locator('[data-action="'+a+'"]').click()
  const status=label=>page.locator('#lessonStatus').filter({hasText:label}).waitFor()
  const next=()=>click('nextLesson')
  const capture=async name=>{
    if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/'+name+'.png'})
  }
  for (const trigger of ['thumb','middle']) {
    await page.goto(url)
    await page.evaluate(trigger=>{
      localStorage.setItem('lenslinger.curl90.1',JSON.stringify({trigger}))
    },trigger==='thumb'?'curl90':trigger)
    await page.reload()
    await page.evaluate(v=>{window.middle=v},trigger==='middle')
    await click('settings')
    assert.equal(await page.inputValue('#trigger'),trigger)
    await capture('settings')
    await click('back')
    await click('practice')
    assert.match(await page.innerText('.lessonTop'), /1 \/ 3/)
    assert.equal(await page.innerText('.lesson h2'),'Aim at the target')
    await page.locator('.bullseye').waitFor()
    await capture('permission')
    await click('connectLesson')
    await status('Tracking paused')
    await pose('up')
    await status('On target')
    await capture('aim')
    await pose('lost')
    await status('Tracking paused')
    assert.ok(await page.locator('[data-action=nextLesson]').isDisabled())
    await pose('up')
    await next()
    await status('Ready')
    await capture(trigger)
    await pose(trigger==='thumb'?'down':'curl')
    await status('Shot registered')
    await next()
    await pose('palm')
    await status('Reloaded')
    await capture('palm')
    assert.equal(await page.locator('#score').count(),0)
    await next()
    await page.waitForSelector('#score')
    await capture('practice')
    await page.locator('#sensitivity').press('End')
    assert.equal(await page.innerText('#sensitivityValue'),'100')
    await click('resetSensitivity')
    assert.equal(await page.innerText('#sensitivityValue'),'50')
    assert.equal(await page.innerText('.ammo'),'∞')
    await page.keyboard.press('Escape')
    await click('menu')
    await click('play')
    await click('hands')
    await page.waitForSelector('#score')
    await pose('up')
    await page.waitForTimeout(2500)
    const ammo=()=>page.locator('.ammo i:not(.off)').count()
    assert.equal(await ammo(),10)
    await pose('side')
    const partial=page.locator('#notice').filter({hasText:'Aim only'})
    await partial.waitFor()
    await pose(trigger==='thumb'?'down':'curl')
    await partial.waitFor({state:'hidden'})
    await page.waitForTimeout(300)
    assert.equal(await ammo(),10)
    await pose('up')
    await page.waitForTimeout(300)
    await pose(trigger==='thumb'?'down':'curl')
    await page.waitForSelector('.ammo .off')
    await page.waitForTimeout(350)
    assert.equal(await ammo(),9)
    await pose('palm')
    await page.waitForSelector('.ammo .off',{state:'detached'})
    assert.equal(await ammo(),10)
    console.log(trigger,'tutorial, tracking recovery, sensitivity, held shot and palm reload passed')
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
