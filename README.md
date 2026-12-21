# Lenslinger

Steer a crosshair with your index fingertip, lower your thumb to fire, and see how long you can keep a streak alive on the Japanese coast.

![Lenslinger title screen](docs/title.png)

**Playable development build.** Windward Coast is the default scene. Change scene cycles through three older pixel-art settings. Reload gestures are available to compare in Practice. The camera pipeline has been exercised with synthetic video. Real hand accuracy and latency still need testing. See [engineering results](docs/BENCHMARKS.md) and [design decisions](docs/DECISIONS.md).

## Start playing

- **Standalone download** — Open the supplied Lenslinger HTML file in a current desktop Chromium browser. Use a full browser window. Embedded previews may restrict camera access. The single-file build bundles the model and requires WebGL, WebAssembly SIMD and gzip decompression support for hand play. In Chromium with GPU and software rasterization both disabled, mouse play worked but camera tracking failed during image processing. Enable graphics acceleration or use a browser with WebGL available.
- **Local production build** — In the extracted project, run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist`. Open [http://127.0.0.1:8080](http://127.0.0.1:8080). On Windows, use `py` in place of `python3`. Use this option if local HTML camera permissions or worker support are limited. Stop the server with Ctrl+C.
- **Development** — Use Node 22.12 or newer and npm. Tested with Node 24.24. The lockfile pins dependencies. The model file is included. The postinstall script copies the WASM runtime out of the pinned vision package.

```sh
npm ci
npm run dev
```

Open the address Vite prints, normally [http://localhost:5173](http://localhost:5173).

## Controls

| Action | How to do it |
| --- | --- |
| Play | Choose Play, then Use mouse or Use camera. No timer or lives. |
| Hand aim | Keep one hand visible in even light. Either hand works. Move your index tip in a comfortable rectangle. |
| Hand shot | Keep your index pointing sideways with your other three fingers tucked. Bring your raised thumb close to the index finger or its tip, then lift it to rearm. Contact is optional. |
| Mouse | Move over the scene and left-click. No camera required. |
| Reload | Click Reload or press R. In Practice, compare the three methods below. |
| Pause | Select the pause icon or press Escape. Change input or difficulty here. |
| Scenes | Click the lower-right scene button on the title screen to cycle through studies A, B and C. |
| Reset calibration | From pause select Recalibrate in hand mode or use Settings → Reset calibration. |
| Diagnostics | Turn on Diagnostics in Settings to see frame time, effective quality, inference and update statistics. |

**Trigger sensitivity** starts at 75%. Raise it for a lighter press or lower it if you get accidental shots. Aim smoothing starts at 26% and adapts to movement. Try a stationary target in Practice first.

The first camera session guides you through comfortable reach, a steady thumb-up pose and three thumb presses. The yellow dot shows your index tip and the mint dot shows your thumb. Leave the whole hand in frame. When the hand is lost, firing is immediately blocked. The game pauses after 420 ms. Hold your thumb up and your index finger straight for the two-second countdown. The first recovered pose cannot fire.

### Compare reload methods

Choose **Practice → Use camera**. Set the bottom selector to A, B or C. Each change restarts the same sequence. The Stationary / Moving button toggles motion. Fire five valid shots until empty. Use a gesture once, then check Compare.

| Option | Action after the fifth shot |
| --- | --- |
| A · Open palm | Raise the thumb and point with the index, keeping the other fingers curled for half a second. Then spread and hold your fingers for at least 280 ms. |
| B · Wrist flick | Extend the index, wait half a second, then move your wrist up briskly through about one fifth of the camera height. Keep the motion comfortable. |
| C · Automatic | Wait one second of active game time. This one also works with a mouse. |

Compare shows average time from empty to reload, completions, early gesture detections and manual assists. Early detections are a proxy for accidental activations. A player must label intent to measure actual false positives. Times exclude pauses. Early manual gesture detections do not refill ammunition. A manual assist does not count as a successful trial. The comparison lasts for the page session. Try each method at least once to unlock the preference buttons. The choice is local and reversible.

![Practice on a letterboxed display](docs/practice.png)

[View the 12-second scene animation study](docs/scene-studies.mp4) · [Gameplay with diagnostics](docs/play.png)

## Scoring and pacing

The five-shot magazine, animation timings and three difficulty presets are tunable. Coastal geese use three size and speed classes. A shot counts within about 3.5 logical pixels of the visible silhouette, including the wings. The pixel-art birds use circular targets. The three classes have different base values, rarity weights and speeds. A hit earns the base value × rarity × speed / 48 × streak multiplier, rounded to the nearest five. Multipliers start at 1×, rise by 0.25 per consecutive hit and stop at 2×. A miss resets only the streak. HUD accuracy is hits divided by fired shots. Empty attempts and menu actions never count. Practice uses its own round.

## How a shot works

```mermaid
flowchart TD
  A[Local camera] --> B{Inference busy?}
  B -->|Yes| C[Drop new frame]
  B -->|No| D[MediaPipe in worker]
  D --> E{Valid hand?}
  E -->|No| F[Suppress shots and check pause]
  E -->|Yes| G[Map fingertip and measure thumb height]
  G --> H[Capture aim and sample time]
  H --> I[Common fire action]
  J[Mouse click] --> I
  I --> K[One hit test and score update]
  K --> L[Phaser canvas and Web Audio]
```

The vision model estimates joints. The reticle follows landmark 8. The trigger measures the height of the thumb tip (4) above the index base (5) and the distance to the nearest point along joints 5–8, scaled to palm length. At 75% sensitivity the separate fingertip check accepts a projected tip gap up to 0.395 palm lengths, including when the index is tilted. Distance is estimated in the image plane, so two fingertips that overlap on camera can trigger even if separated in depth. Arm with the index straight and other fingers tucked. Separate press and release thresholds prevent repeated shots while holding down. Whole-hand motion can still move the reticle. Run `node tests/thumb.mjs` after building the offline version for the synthetic calibration and firing test.

```mermaid
stateDiagram-v2
  [*] --> Waiting
  Waiting --> Countdown: Thumb up
  Countdown --> Waiting: Lost or bent
  Countdown --> Ready: Stable for two seconds
  Ready --> Armed: Thumb raised
  Armed --> Held: Confirm thumb press and emit once
  Held --> Armed: Raise thumb again
  Held --> Waiting: Sustained tracking loss
  Armed --> Waiting: Sustained tracking loss
```

## Where to look in the code

| Module | Responsibility |
| --- | --- |
| src/app.ts | Phaser scene, browser controls, session flow and settings |
| src/game.ts | Time-based seeded routes, hit tests, ammunition and score |
| src/camera.ts, model.ts, vision.worker.ts | Video consent, one in-flight frame, model loading, fallback and cleanup |
| src/gesture.ts | Mapping, calibration, trigger, tracking loss and reload gestures |
| src/coast.ts, coastal.css | Animated geese, silhouette collision mask, painted background and compact HUD |
| src/art.ts, landscape.ts, themes.ts | Pixel atlas, particles, cached scenery and typed theme data |
| src/hud.ts, base.css, ui.css | Scalable interface at the edge of the playfield |
| src/audio.ts, metrics.ts | Synthesized effects, ambience, frame timings and automatic graphics |

A new theme starts with three visual samples at the same scale. Add a typed entry in src/themes.ts, implement scenery layers in landscape.ts, adapt the atlas and weather in art.ts, and test the HUD and reticle against both dark and light areas. Keep scoring and control geometry unchanged. The review URLs use `?review=A`, `?review=B` or `?review=C`. Add `&live` for a looping effect study. The review HUD uses illustrative numbers. Use `?art=B` to start the actual game at the river.

## Test and ship

```sh
npm run check
npm test
npm run build
npm run offline
npm run preview -- --host 127.0.0.1 --port 4173
```

In a second terminal, use an installed Chromium binary via the CHROME environment variable or download Playwright Chromium with `npx playwright-core install chromium`. The browser tests use a synthetic camera stream and permission stubs. They never request your real webcam.

```sh
npm run smoke
node tests/coast.mjs
node tests/thumb.mjs
npm run bench
```

To deploy with permission, use a static host over HTTPS. Set the build command to `npm ci && npm run build` and the publish folder to `dist`. Keep the asset and vision folders intact. Serve .wasm as application/wasm. Use a top-level tab with same-origin camera and worker access. Try a clean browser profile, deny permission once, verify mouse play, then allow the camera and recalibrate. Hosting requires no secrets or server inference. The standalone builder writes offline/Lenslinger.html.

## Privacy, limitations and fixes

Only hand mode requests video. Game code keeps frames in memory and closes transferred frames after inference. The local storage key lenslinger.1 contains preferences and numerical calibration. Gameplay never saves video, raw landmark histories or account details. Switching to the mouse or ending the session releases the camera. A manual pause keeps the camera available. Changing devices or browser origins requires fresh calibration.

- If camera access fails, try localhost, close other camera apps and check the browser's site permissions. Disable extensions that block required scripts or use mouse mode.
- If tracking drops, improve front lighting, move the camera farther back and keep your wrist visible. Low graphics reduces decorative work. CPU inference can still dominate on slower machines.
- If the model is missing after a fresh install, run `node scripts/runtime.mjs`, verify the .task file and rebuild. The normal static build supports both SIMD and non-SIMD WASM.
- Moving targets can expose camera buffering and the physical difference between aiming and pressing the thumb. These need human testing.

## Credits

The coastal background and goose frames were adapted from the supplied visual reference with image generation. The pixel scenes, atlas drawings, control logic and synthesized sound were created for Lenslinger. Phaser and EventEmitter3 carry MIT notices. Fonts are Press Start 2P, Silkscreen and IBM Plex Mono via Fontsource. MediaPipe Tasks Vision is distributed under Apache 2.0. See [bundled notices](public/credits.txt), [Google Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js) and [the model asset](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task). The supplied model has SHA-256 `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. Preserve upstream terms and review model redistribution conditions before public release. No open-source licence has been selected for the original project.
