import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-dev-shm-usage','--disable-software-rasterizer']})
try{
 const p=await browser.newPage({viewport:{width:1440,height:810}})
 p.on('pageerror',console.error)
 await p.goto(process.env.URL || new URL('../offline/Lenslinger.html',import.meta.url).href)
 const go=a=>p.locator('[data-action="'+a+'"]').click({timeout:15000})
 const snap=async name=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:'.capture/'+name+'.png'})}
 await p.waitForSelector('body[data-ready=yes]')
 await p.waitForTimeout(400)
 await snap('shore')
 await go('settings');await snap('prefs')
 await p.locator('#sensitivity').fill('95')
 await go('back');await go('play');await go('mouse')
 await p.mouse.move(370,215)
 await p.waitForTimeout(3000);await snap('birds')
 await go('pause');await go('menu')
 await go('settings')
 assert.equal(await p.locator('#sensitivity').inputValue(),'95')
 await go('back')
 await go('practice');await go('mouse')
 await p.mouse.move(120,485)
 // Shoot a visible wing outside the old circular target, in the same
 // browser frame as the pixel sample. Check transparent sky first.
 await p.waitForFunction(()=>{
   const w=document.querySelector('#world')
   const c=w.querySelector('canvas')
   const ctx=c.getContext('2d')
   const fire=(x,y)=>w.dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:y,button:0}))
   const data=ctx.getImageData(654,280,84,54).data
   for(let i=0;i<data.length;i+=4){
     if(data[i+3]<240)continue
     const x=654+(i/4)%84,y=280+Math.floor(i/336)
     if(Math.hypot(x-720,y-384)<55)continue
     fire(790,293)
     fire(x,y)
     return true
   }
   return false
 })
 assert.equal(await p.locator('#accuracy').innerText(),'50%')
 assert.equal(await p.locator('#streak').innerText(),'×1')
 await go('pause');await go('menu')
 await go('scene');assert.equal(await p.locator('.coastal').count(),0)
 await snap('retro')
 console.log('Coastal and legacy UI passed')
}finally{await browser.close()}
