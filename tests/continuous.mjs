// Keep the real camera frame pump, substituting a changing stream and known model outputs.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-dev-shm-usage']})
try {
 const p=await browser.newPage({viewport:{width:960,height:540}})
 const errors=[]
 p.on('pageerror', e=>errors.push(e.message))
 await p.addInitScript(()=>{
   window.framesRead=0
   window.hand={x:.5,y:.5,press:0}
   const play=HTMLVideoElement.prototype.play
   HTMLVideoElement.prototype.play=function(){window.sourceVideo=this;return play.call(this)}
   navigator.mediaDevices.getUserMedia=async()=>{
     const c=document.createElement('canvas'),ctx=c.getContext('2d')
     c.width=640;c.height=480
     setInterval(()=>{ctx.fillStyle='#325788';ctx.fillRect(0,0,640,480);ctx.fillStyle='white';ctx.fillText(String(performance.now()),20,25)},43)
     return c.captureStream(24)
   }
   window.Worker=class {
     terminate(){this.closed=true}
     postMessage(data){
       if(data.root){setTimeout(()=>this.onmessage({data:{ready:true}}),30);return}
       if(!data.frame)throw Error('missing camera frame')
       data.frame.close()
       const {x,y,press,open,age=0,missing}=window.hand
       const marks=Array.from({length:21},()=>({x:x-.18,y,z:0}))
       marks[0].y=y+.19
       for(let i=5;i<=8;i++)marks[i].x=x-(8-i)*.06
       if(open)for(const j of [9,13,17])for(let k=1;k<=3;k++)marks[j+k].y=y-k*.035
       const delta=.14*(1-press)
       marks[4]={x:x-.18,y:y-delta,z:0}
       if(!this.closed) {
         window.framesRead++
         this.onmessage({data:{marks:missing?[]:marks,stamp:data.stamp-age,cost:1}})
       }
     }
   }
 })
 const go=async a=>p.locator('[data-action='+a+']').click({timeout:30000,noWaitAfter:true})
 const report=async()=>p.evaluate(()=>({frames:window.framesRead,connected:sourceVideo.isConnected,paused:sourceVideo.paused,screen:document.querySelector('h2')?.innerText,notice:document.querySelector('#notice').textContent,progress:document.querySelector('#progress')?.textContent}))
 const pose=async(change,n=2)=>{
   const count=await p.evaluate(change=>{Object.assign(hand,change);return framesRead},change)
   await p.waitForFunction(t=>window.framesRead>=t,count+n,{timeout:8500})
 }
 await p.goto(process.env.URL)
 try{
   await go('play');await go('hands')
   await p.waitForSelector('#guide')
   await pose({x:.3,y:.3,age:455})
   await p.screenshot({path:'.capture/guide.png'})
   await pose({x:.7,y:.7})
   await pose({age:0})
   console.log(await report());await go('next')
   await pose({x:.5,y:.5},10)
   for(let i=0;i<2;i++){await pose({press:.9},4);await pose({press:0},4)}
   console.log(await report())
   await p.screenshot({path:'.capture/hammer.png'})
   await pose({open:true})
   await go('next')
   await p.waitForSelector('#score')
   await p.waitForTimeout(600)
   console.log(await report())
   await pose({x:.45},4)
   console.log('frame delivery continues',await report())
   assert.equal((await report()).connected,true)
   assert.equal((await report()).paused,false)
   const crosshair=async(x,y)=>p.waitForFunction(([x,y])=>{
      const ctx=document.querySelector('#world canvas').getContext('2d')
      const pixel=ctx.getImageData(x,y,1,1).data
      return pixel[0]===255&&pixel[1]===255&&pixel[2]===255
   },[x,y],{timeout:6000})
   await crosshair(300,130)
   await pose({x:.55,y:.54},5)
   await crosshair(180,157)
   await p.waitForFunction(()=>!document.querySelector('#notice').textContent)
   await pose({open:false,press:0});await pose({press:.441})
   assert.equal(await p.locator('.ammo .off').count(),0)
   await p.screenshot({path:'.capture/armed.png'})
   await pose({press:.45},4);assert.equal(await p.locator('.ammo .off').count(),1)
   await pose({press:0})
   console.log('moving reticle, open-palm countdown and live thumb shots passed')
   await go('pause');await p.screenshot({path:'.capture/stats.png'});await go('settings');await go('reset')
   await p.waitForSelector('#guide')
   await pose({x:.65,y:.7})
   await go('restartCal');await pose({x:.5,y:.5},4)
   await go('defaults');await p.waitForSelector('#score')
   assert.equal(await p.locator('.ammo .off').count(),1)
   await go('pause');await go('menu')
   await go('settings');await go('reset')
   await p.waitForSelector('#guide')
   await pose({x:.3,y:.28});await pose({x:.7,y:.72})
   await go('next');await pose({x:.5,y:.5},10)
   for(let i=0;i<2;i++){await pose({press:.9},4);await pose({press:0},4)}
   await go('next')
   await p.waitForSelector('#lift')
   assert.equal(await p.evaluate(()=>document.querySelectorAll('video').length),0)
   await go('back');await go('practice');await go('hands')
   await p.waitForSelector('#score')
   await pose({x:.5,y:.5},4);await crosshair(240,130)
   console.log('recalibration from pause and title, camera cleanup, saved settings passed')
 }catch(e){console.log('failure',await report());throw e}
 assert.deepEqual(errors,[])
}finally{await browser.close()}
