import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
export type Packed = { task: Blob; wasm: Blob; js: Blob; worker: string }

export async function modelAt(root: string | Packed) {
  // A file URL can have an opaque origin. Create worker assets in the same
  // context that imports them, even when the page itself is opened offline.
  const urls: string[] = []
  const local = (blob: Blob) => {
    const url = URL.createObjectURL(blob)
    urls.push(url)
    return url
  }
  try {
    const files =
      typeof root === 'string'
        ? await FilesetResolver.forVisionTasks(root + 'wasm')
        : { wasmLoaderPath: local(root.js), wasmBinaryPath: local(root.wasm) }
    return await HandLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath: typeof root === 'string' ? root + 'hand_landmarker.task' : local(root.task),
        delegate: 'CPU',
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.55,
    })
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url))
  }
}
