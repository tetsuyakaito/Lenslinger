// Force a known seed only in this browser test. Shoot a pixel in the actual
// flapping wing far outside the former hit circle, then verify saved scores.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-dev-shm-usage']})
try{
 const p=await browser.newPage({viewport:{width:960,height:540}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>{
   const old=CanvasRenderingContext2D.prototype.drawImage
   CanvasRenderingContext2D.prototype.drawImage=function(...a){
     const result=old.apply(this,a)
     if(a[0].width===256&&a[0].height===256&&a[2]===144&&a[3]===48){
       window.gold={x:this.getTransform().e,y:this.getTransform().f,frame:a[1]/48,atlas:a[0]}
     }
     return result
   }
 })
 await p.goto(process.env.URL||pathToFileURL('offline/Lenslinger.html').href)
 await p.waitForSelector('[data-action=play]')
 await p.evaluate(()=>{
   const rand=Math.random
   Math.random=()=>34/4294967296
   document.querySelector('[data-action=play]').click()
   Math.random=rand
 })
 await p.locator('[data-action=mouse]').click()
 await p.waitForFunction(()=>window.gold?.y<205)
 await p.screenshot({path:'.capture/golden.png'})
 const hit=await p.evaluate(()=>new Promise(resolve=>{
   const check=()=>{
     const {frame,x,y,atlas}=gold
     if(frame!==0)return requestAnimationFrame(check)
     const c=atlas.getContext('2d')
     const click=(dx,dy)=>document.querySelector('#world').dispatchEvent(new PointerEvent('pointerdown',{clientX:(x+dx)*2,clientY:(y+dy)*2,button:0}))
     for(let j=-16;j<-11;j++)for(let i=-17;i<-9;i++){
       if(Math.hypot(i,j)<16||c.getImageData(24+i,168+j,1,1).data[3]<200)continue
       click(20,-20)
       const miss=document.querySelector('#score').innerText
       click(i,j)
       resolve([miss,document.querySelector('#score').innerText,i,j])
       return
     }
     resolve(null)
   }
   check()
 }))
 console.log('Gold, miss and wing hit',hit)
 assert.deepEqual(hit.slice(0,2),['000000','000600'])
 await p.locator('[data-action=pause]').click()
 assert.match(await p.locator('.session').innerText(),/1 \/ 2/)
 await p.reload()
 await p.waitForSelector('.bestTitle')
 assert.match(await p.locator('.bestTitle').innerText(),/000600/)
 assert.deepEqual(errors,[])
 console.log('Session statistics and record on reload passed')
}finally{await browser.close()}
