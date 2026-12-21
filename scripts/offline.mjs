// Bundle a single local HTML file for players without Node or a local server.
// The model and WASM stay compressed until the player selects hand controls.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const read = (p) => readFileSync(p, 'utf8')
const opts = {
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  target: 'es2022',
  outdir: '.capture',
  loader: { '.png': 'dataurl', '.woff': 'dataurl', '.woff2': 'dataurl' },
  define: { 'import.meta.url': 'location.href' },
}
const worker = (await build({ ...opts, entryPoints: ['src/vision.worker.ts'] })).outputFiles[0].text
const bundle = await build({ ...opts, entryPoints: ['src/main.ts'] })
const src = (ext) => bundle.outputFiles.find((f) => f.path.endsWith(ext)).text
const assets = {}
for (const [k, kind] of [
  ['task', 'application/octet-stream'],
  ['js', 'text/javascript'],
  ['wasm', 'application/wasm'],
  ['worker', 'text/javascript'],
]) {
  let raw =
    k === 'worker'
      ? worker
      : readFileSync(
          'public/vision/' + (k === 'task' ? 'hand_landmarker.task' : 'wasm/vision_wasm_internal.' + k),
        )
  assets[k] = [kind, gzipSync(raw, { level: 6 }).toString('base64')]
}
async function unpack(data) {
  const entries = await Promise.all(
    Object.entries(data).map(async ([k, [type, b64]]) => {
      const buf = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))
      const bytes = await new Response(
        new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')),
      ).arrayBuffer()
      const blob = new Blob([bytes], { type })
      return [k, k === 'worker' ? URL.createObjectURL(blob) : blob]
    }),
  )
  return Object.fromEntries(entries)
}
const script =
  'window.LENS_PACK=()=>(' + unpack.toString() + ')(' + JSON.stringify(assets) + ');\n' + src('.js')
const html = read('index.html')
  .replace('</head>', () => '<style>' + src('.css') + '</style></head>')
  .replace(
    /<script type="module".*?<\/script>/,
    () => '<script>' + script.replaceAll('</script', '<\\/script') + '</script>',
  )
mkdirSync('offline', { recursive: true })
writeFileSync(
  'offline/Lenslinger.html',
  html + '\n<!--\n' + read('public/credits.txt').replaceAll('--', '- -') + '\n-->',
)
