import type { Packed } from './model'
declare global {
  interface Window {
    LENS_PACK?: () => Promise<Packed>
  }
}
let unpack: Promise<Packed> | undefined
import type { Mark } from './gesture'
import type { HandLandmarker } from '@mediapipe/tasks-vision'
type Result = { marks: Mark[]; stamp: number; cost: number }
export class Camera {
  video = document.createElement('video')
  worker?: Worker
  stream?: MediaStream
  model?: HandLandmarker
  private lastFrame = 0
  private watchdog = 0
  private frameId = 0
  private dead = false
  private busy = false
  private last = -1
  private raf = 0
  private timer = 0
  private root: string | Packed = new URL('./vision/', document.baseURI).href
  path = 'loading'
  constructor(
    private receive: (r: Result) => void,
    private fail: (s: string) => void,
  ) {}
  async start() {
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error('Open over HTTPS or localhost to use your webcam.')
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
        audio: false,
      })
      if (this.dead) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      this.stream = stream
      stream.getVideoTracks()[0].onended = () => this.error('Camera disconnected.')
      const v = this.video
      // Keep the source connected for its entire lifetime. Swapping the
      // calibration panel must never detach or pause the camera.
      v.className = 'trackingSource'
      v.setAttribute('aria-hidden', 'true')
      document.body.append(v)
      v.srcObject = stream
      v.muted = true
      v.playsInline = true
      await v.play()
      if (this.dead) return
      if (window.LENS_PACK) {
        unpack ??= window.LENS_PACK()
        this.root = await unpack
      }
      if (this.dead) return
      this.watchdog = window.setInterval(() => {
        if (this.dead || document.hidden) return
        if (v.paused) void v.play().catch(() => this.error('Video paused. Retry camera access.'))
        if (this.path === 'loading' || !this.lastFrame) return
        const elapsed = performance.now() - this.lastFrame
        if (elapsed > 8000) {
          if (this.worker) void this.fallback()
          else this.error('No new camera frames. Retry or check your webcam.')
        } else if (elapsed > 500 && !this.busy) this.capture()
      }, 350)
      this.startWorker()
    } catch (e) {
      const code = (e as Error).name
      this.error(
        (
          {
            NotAllowedError:
              'Camera permission blocked. Allow video in site settings or use the mouse.',
            NotReadableError: 'Camera busy. Close other camera apps and retry.',
            NotFoundError: 'No webcam found. Connect a camera or use your mouse.',
          } as Record<string, string>
        )[code] ?? 'Camera unavailable. Check HTTPS or localhost and camera access.',
      )
    }
  }
  private startWorker() {
    try {
      if (!globalThis.createImageBitmap || !globalThis.OffscreenCanvas) throw Error()
      const w = (this.worker =
        typeof this.root === 'object'
          ? new Worker(this.root.worker)
          : new Worker(new URL('./vision.worker.ts', import.meta.url)))
      w.onmessage = ({ data }) => {
        if (this.dead || this.worker !== w) return
        if (data.error) {
          console.warn('Worker fallback', data.error)
          void this.fallback()
          return
        }
        if (data.ready) {
          clearTimeout(this.timer)
          this.lastFrame = performance.now()
          this.path = 'worker'
          this.loop()
          return
        }
        this.busy = false
        this.lastFrame = performance.now()
        this.receive(data)
      }
      w.onerror = (e) => {
        console.warn('Worker unavailable', e.message)
        e.preventDefault()
        void this.fallback()
      }
      w.postMessage({ root: this.root })
      this.timer = window.setTimeout(() => {
        if (this.path === 'loading') void this.fallback()
      }, 19000)
    } catch {
      void this.fallback()
    }
  }
  private async fallback() {
    if (this.dead || this.path === 'cpu') return
    this.worker?.terminate()
    this.worker = undefined
    this.path = 'cpu'
    this.lastFrame = 0
    cancelAnimationFrame(this.raf)
    this.video.cancelVideoFrameCallback?.(this.frameId)
    clearTimeout(this.timer)
    try {
      const api = await import('./model')
      const model = await api.modelAt(this.root)
      if (this.dead) {
        model.close()
        return
      }
      this.model = model
      this.last = -1
      this.lastFrame = performance.now()
      this.busy = false
      this.loop()
    } catch {
      this.error('Hand model could not start. Check the vision files or use the mouse.')
    }
  }
  private loop = () => {
    if (this.dead) return
    if (typeof this.video.requestVideoFrameCallback === 'function')
      this.frameId = this.video.requestVideoFrameCallback(this.loop)
    else this.raf = requestAnimationFrame(this.loop)
    this.capture()
  }
  private capture() {
    const v = this.video
    if (document.hidden || v.readyState < 2 || this.busy || this.last === v.currentTime) return
    this.last = v.currentTime
    const stamp = performance.now()
    if (this.worker) {
      this.busy = true
      const w = this.worker
      createImageBitmap(v)
        .then((frame) => {
          if (this.dead || w !== this.worker) {
            frame.close()
            return
          }
          try {
            w.postMessage({ frame, stamp }, [frame])
          } catch {
            frame.close()
            void this.fallback()
          }
        })
        .catch(() => this.fallback())
    } else if (this.model) {
      try {
        const res = this.model.detectForVideo(v, stamp)
        this.lastFrame = performance.now()
        this.receive({ marks: res.landmarks[0] ?? [], stamp, cost: performance.now() - stamp })
      } catch {
        this.error('Tracking interrupted. Retry or use your mouse.')
      }
    }
  }
  private error(msg: string) {
    if (!this.dead) {
      this.stop()
      this.fail(msg)
    }
  }
  stop() {
    this.dead = true
    clearInterval(this.watchdog)
    cancelAnimationFrame(this.raf)
    this.video.cancelVideoFrameCallback?.(this.frameId)
    clearTimeout(this.timer)
    this.worker?.terminate()
    this.stream?.getTracks().forEach((t) => t.stop())
    this.video.srcObject = null
    this.video.remove()
    this.model?.close()
  }
}
