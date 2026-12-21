import gooseURL from './assets/geese.png'
import { H,W, type Round, type Point, type Bird } from './game'

const birds = new Image()
const scales = [.131, .123, .112]
// Cache a quarter-resolution opacity mask once. Shots use the last rendered
// wing pose, and never read pixels back from the live game canvas.
let mask: Uint8ClampedArray | undefined
birds.onload = () => {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.drawImage(birds, 0, 0, 384, 256)
  mask = ctx.getImageData(0, 0, 384, 256).data
}
birds.src = gooseURL
const poses = [0,1,2,3,4,5,4,3,2,1]
const anchors = [[231,363],[225,360],[229,362],[228,234],[220,229],[218,226]]
export class Coast {
  private frames = new WeakMap<Omit<Bird,'base'>,number>()
  hits(b: Bird, p: Point) {
    const f = this.frames.get(b)
    if (f === undefined) return false
    const dx = (p.x-b.x)*b.dir, dy = p.y-b.y
    if (!mask) return Math.hypot(dx,dy) <= 12
    const [ax,ay] = anchors[f], scale = scales[b.kind]
    const x = Math.round((ax + dx/scale)/4), y = Math.round((ay + dy/scale)/4)
    const radius = Math.ceil(3.5/(scale*4))
    const offset = (f%3)*128 + Math.floor(f/3)*128*384
    for (let j = Math.max(0,y-radius); j <= Math.min(127,y+radius); j++) {
      for (let i = Math.max(0,x-radius); i <= Math.min(127,x+radius); i++) {
        if ((i-x)**2 + (j-y)**2 <= radius**2 && mask[4*(offset+j*384+i)+3] > 95) return true
      }
    }
    return false
  }
  pulse=-3
  hit = {x:0,y:0,points:0,time:-4}
  particles=Array.from({length:36},()=>({x:0,y:0,vx:0,vy:0,life:0}))
  shot(p:Point,points:number,t:number,n:number){
    this.pulse=t
    if (!points) return
    this.hit={x:p.x,y:p.y,points,time:t}
    for(let i=0;i<n;i++){
      const f=this.particles.find(z=>z.life<=0)
      if(!f)break
      Object.assign(f,{x:p.x,y:p.y,vx:Math.cos(i*2.4)*(25+i*2),vy:Math.sin(i*2.4)*38-20,life:.77})
    }
  }
  paint(c:CanvasRenderingContext2D,r:Round,t:number,dt:number,q:number,aim:Point|null,showcase=false){
    c.save()
    c.setTransform(c.canvas.width/W,0,0,c.canvas.height/H,0,0)
    c.clearRect(0,0,W,H)
    c.imageSmoothingEnabled=true
    const phase=t%80
    if(q){
      c.fillStyle='#fffbed80'
      for (let i=0;i<q*13;i++){
        const x=195+(i*83%191),y=218+(i*59%42)
        c.globalAlpha=.45+.45*Math.sin(t*2+i)
        c.fillRect(x+1.8*Math.sin(t+i),y,3+i%6,.45)
      }
      c.globalAlpha=1
      if(phase>46&&phase<61){
        c.fillStyle='#23374b18';c.fillRect(0,0,W,H)
        c.beginPath()
        for(let i=0;i<90*q;i++){
          const x=(i*71+60*t)%W,y=(i*43+205*t)%H
          c.moveTo(x,y);c.lineTo(x+1.7,y+6)
        }
        c.strokeStyle='#e9f6fd70';c.lineWidth=.39;c.stroke()
      }
    }
    const flock=showcase?[
      {id:0,dir:1,kind:0,x:aim?124:81+13*Math.sin(.42*t),y:aim?78:77+5*Math.sin(t),age:3},
      {id:1,dir:1,kind:1,x:aim?293:371+17*Math.sin(.34*t),y:aim?118:125+5*Math.cos(t),age:3}
    ]:r.birds
    if(birds.naturalWidth)for(const b of flock){
      if(!r.practice&&b.age<.22)continue
      if(showcase&&aim&&b.id===0&&t-this.hit.time<1)continue
      const f=(t+b.id*1.4)%3.5>2.8?2:poses[Math.floor(t*(14+b.kind*2)+b.id*5)%10]
      const [ax,ay]=anchors[f]
      const size=scales[b.kind]
      if(!showcase)this.frames.set(b,f)
      c.save()
      c.translate(b.x,b.y)
      c.scale(size*b.dir,size)
      c.drawImage(birds,(f%3)*512,Math.floor(f/3)*512,512,512,-ax,-ay,512,512)
      c.restore()
    }
    for(const [i,f] of this.particles.entries()){
      if(f.life<=0)continue
      f.life-=dt;f.x+=f.vx*dt;f.y+=f.vy*dt;f.vy+=80*dt
      c.globalAlpha=Math.min(1,Math.max(0,f.life*3))
      c.fillStyle=i%3===0?'#594537':'#f7edd6'
      c.beginPath();c.ellipse(f.x,f.y,2.8,.72,t*6+i,0,2*Math.PI);c.fill()
    }
    c.globalAlpha=1
    const since=t-this.hit.time
    c.shadowColor='#142331';c.shadowBlur=3
    if(since<.86){
      c.font='600 8px "IBM Plex Mono"';c.textAlign='center';c.fillStyle='#fffbea'
      c.fillText('+'+this.hit.points,Math.min(465,Math.max(15,this.hit.x)),this.hit.y-11-since*21)
    }
    if(aim){
      c.beginPath();c.arc(aim.x,aim.y,5.9+2.6*Math.max(0,1-(t-this.pulse)*6),0,Math.PI*2)
      c.strokeStyle='#17243077';c.lineWidth=1.12;c.stroke()
      c.strokeStyle='#fffef6';c.lineWidth=.57;c.stroke()
      c.beginPath();c.arc(aim.x,aim.y,.87,0,Math.PI*2);c.fillStyle='#fffef6';c.fill()
    }
    c.restore()
  }
}
