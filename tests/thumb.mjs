// Replay synthetic model outputs through the calibration UI and practice round.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-dev-shm-usage']})
try {
 const page=await browser.newPage()
 page.on('pageerror', console.error)
 await page.addInitScript(()=>{
   navigator.mediaDevices.getUserMedia=async()=>{
     const canvas=document.createElement('canvas')
     canvas.width=640;canvas.height=480
     canvas.getContext('2d').fillRect(0,0,640,480)
     return canvas.captureStream(15)
   }
   window.Worker=class {
     terminate(){clearInterval(this.interval)}
     postMessage(data){
       if(!data.root)return
       window.pose=(down=false,x=.5,y=.5)=>{
         const m=Array.from({length:21},()=>({x:x-.18,y,z:0}))
         m[0].y=y+.19
         for(let i=5;i<=8;i++)m[i].x=x-(8-i)*.06
         const delta=.14*(1-Number(down))
         m[4]={x:x-.18,y:y-delta,z:0}
         this.onmessage({data:{marks:m,stamp:performance.now(),cost:1}})
       }
       window.pose()
     }
   }
 })
 await page.goto(process.env.URL||pathToFileURL('offline/Lenslinger.html').href)
 await page.waitForSelector('[data-action=practice]')
 const click=action=>page.locator('[data-action='+action+']').click()
 assert.match(await page.locator('[data-action=scene]').innerText(),/Golden terraces/i)
 await click('settings')
 assert.equal(await page.locator('#lift').inputValue(),'2')
 await page.locator('#lift').fill('3.5')
 assert.equal(await page.locator('#liftValue').innerText(),'3.5%')
 await page.screenshot({path:'.capture/lift.png'})
 await click('back')
 await click('settings')
 assert.equal(await page.locator('#lift').inputValue(),'3.5')
 await page.locator('#lift').fill('2')
 await click('back')
 await click('practice')
 await page.locator('[data-action=hands]').click()
 await page.waitForSelector('#thumb')
 await page.evaluate(()=>{
   const next=()=>document.querySelector('[data-action=next]').click()
   window.pose(false,.28,.25);window.pose(false,.72,.75);next()
   for(let i=0;i<10;i++)window.pose()
   for(let i=0;i<2;i++){window.pose(1);window.pose(1);window.pose();window.pose()}
   next()
   window.stream=setInterval(()=>window.pose(),35)
 })
 await page.waitForSelector('#score')
 await page.waitForFunction(()=>document.querySelector("#notice").textContent.includes("Starting"))
 await page.waitForFunction(()=>!document.querySelector("#notice").textContent)
 await page.waitForTimeout(450)
 await page.waitForFunction(()=>{
   const c=document.querySelector('#world canvas')
   const pixel=c.getContext('2d').getImageData(240,130,1,1).data
   return c.width===480 && pixel[0]===255 && pixel[1]===255 && pixel[2]===255
 })
 const result=await page.evaluate(async()=>{
    clearInterval(window.stream)
    const count=()=>document.querySelectorAll('.ammo .off').length
    window.pose()
    const series=[count()]
    for(const down of [.15,.49,.55,0,.5,.5,.7,0,.7,0,0,.5,.51]){
     await new Promise(resolve=>setTimeout(resolve,33))
     window.pose(down)
     series.push(count())
    }
    return series
 })
 assert.deepEqual(result,[0,0,0,0,0,0,1,1,1,1,1,1,1,2])
 console.log('Guided calibration, countdown, hold, rearm and second shot passed',result)
}finally{await browser.close()}
