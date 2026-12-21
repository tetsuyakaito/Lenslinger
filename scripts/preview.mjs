import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
const base=process.env.URL||'http://127.0.0.1:4173/'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-gpu-compositing','--disable-software-rasterizer']})
try{
 const page=await browser.newPage({viewport:{width:960,height:540}})
 const f=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','24','-i','-','-vf','scale=960:540:flags=neighbor','-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-threads','2','-crf','16','-movflags','+faststart','docs/scene-studies.mp4'],{stdio:['pipe','ignore','inherit']})
 for(const scene of ['A','B','C']){
  await page.goto(base+'?review='+scene+'&live&stepped')
  await page.waitForFunction(()=>window.step!==undefined)
  for(let batch=0;batch<8;batch++){
   const frames=await page.evaluate(()=>Array.from({length:12},()=>{window.step();return document.querySelector('canvas').toDataURL().split(',')[1]}))
   for(const frame of frames)if(!f.stdin.write(Buffer.from(frame,'base64')))await once(f.stdin,'drain')
  }
 }
 f.stdin.end()
 if((await once(f,'exit'))[0])throw Error('Preview encoding failed')
}finally{await browser.close()}
