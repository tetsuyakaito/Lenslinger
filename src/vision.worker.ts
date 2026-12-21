import { modelAt } from './model'
let hand: Awaited<ReturnType<typeof modelAt>>
onmessage = async ({ data }) => {
  try {
    if (data.root) {
      hand = await modelAt(data.root)
      postMessage({ ready: true })
      return
    }
    let start = performance.now()
    let result = hand.detectForVideo(data.frame, data.stamp)
    postMessage({
      marks: result.landmarks[0] ?? [],
      stamp: data.stamp,
      cost: performance.now() - start,
    })
  } catch (e) {
    postMessage({ error: String(e) })
  } finally {
    data.frame?.close()
  }
}
