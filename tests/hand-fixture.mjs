// Injected in isolated browser tests only. No camera input.
export function simulateHand() {
    navigator.mediaDevices.getUserMedia=async()=>{
      const c=document.createElement('canvas')
      c.width=640
      c.height=480
      setInterval(()=>c.getContext('2d').fillRect(0,0,640,480),40)
      return window.testStream=c.captureStream(25)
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
        if (window.target) {
          const dx = .5 + (.5 - window.target.x/480)*.64 - m[8].x
          const dy = .18 + (.09 + window.target.y/270)*.64 - m[8].y
          for (const p of m) {p.x+=dx;p.y+=dy}
        }
        const marks=window.pose==='lost'?[]:m
        queueMicrotask(()=>this.onmessage({data:{marks,stamp:data.stamp,cost:1}}))
      }
    }
  }
