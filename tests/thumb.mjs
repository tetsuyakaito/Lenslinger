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
         m[4]={x:down?x-.02:x-.14,y:y-(down?.055:.14),z:0}
         this.onmessage({data:{marks:m,stamp:performance.now(),cost:1}})
       }
       window.pose()
     }
   }
 })
 await page.goto(process.env.URL||pathToFileURL('offline/Lenslinger.html').href)
 await page.locator('[data-action=practice]').click()
 await page.locator('[data-action=hands]').click()
 await page.waitForSelector('#thumb')
 await page.evaluate(()=>{
   const next=()=>document.querySelector('[data-action=next]').click()
   window.pose(false,.28,.25);window.pose(false,.72,.75);next()
   for(let i=0;i<10;i++)window.pose()
   next()
   for(let i=0;i<3;i++){window.pose(true);window.pose()}
   next()
   window.stream=setInterval(()=>window.pose(),35)
 })
 await page.waitForSelector('#score')
 await page.waitForFunction(()=>!document.querySelector('#notice').textContent)
 await page.waitForTimeout(450)
 const result=await page.evaluate(()=>{
    clearInterval(window.stream)
    const count=()=>document.querySelectorAll('.ammo .off').length
    window.pose()
    const series=[count()]
    for(const down of [true,true,true,false,true]){
     window.pose(down)
     series.push(count())
    }
    return series
 })
 assert.deepEqual(result,[0,1,1,1,1,2])
 console.log('Guided calibration, countdown, hold, rearm and second shot passed',result)
}finally{await browser.close()}
