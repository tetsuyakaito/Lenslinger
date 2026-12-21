# Lenslinger 0.2 · Thumb Hammer

Play in a desktop Chromium browser. Open Lenslinger-Hammer.html in its own window, then choose Practice → Use camera. Grant video permission. The model runs locally. WebGL and WebAssembly SIMD must be available for the standalone hand tracker. Use mouse mode to play without a camera. The pixel scenes and reload trials from Classic are retained.

## Two-step setup

1. **Aim.** Move the yellow index dot left and right, then up and down. Cover your comfortable reach before selecting Next. This sets the boundaries of the playfield. If the pointer aims low, increase Aim lift in Settings.
2. **Thumb hammer.** Point your index finger sideways and curl the other three fingers. Hold the thumb up until the prompt changes. Lower the green thumb dot toward the pink middle knuckle, then lift it again. Repeat for two full pulls. Keep the index straight. Finish to play or Save to return to Settings.

Keep the wrist and fingertips in frame. A green arc above the crosshair means ready. Lower the thumb through half of your calibrated travel and keep it there for two tracking samples. Return to the top fifth of the range for two samples to rearm. An amber segment means the trigger is unavailable. Check your thumb, index finger, ammo and countdown. You can aim before the countdown ends.

Settings → Recalibrate camera starts a new guide. The earlier fingertip-gap calibration is incompatible, so the hammer edition uses a separate storage key. Use default range bypasses setup for the current session. R or Reload always refills the magazine during active play. Practice lets you compare open palm, flick and automatic reload before choosing one. Escape pauses.

## Field guide

- Play starts with a fresh random seed. Birds dive, zigzag, glide, fly in waves or form groups of three. A crowned golden bird has a 5% chance per spawn and adds 500 points.
- Every five consecutive hits, the flight clock slows to 45% speed then returns to normal over a total of 1.15 seconds. Reloads and tracking use real time. Reduced effects disables slow motion.
- Pause shows hits, shots, accuracy, elapsed playing time, best streak and gold count. The title screen shows local best score and streak after scoring. Both records include all difficulties and both input modes. Practice has separate counters and never changes records.
- Browser storage can be cleared or restricted, particularly for local files. Reopening at the same location in the same browser profile is recommended.

## Architecture

```mermaid
flowchart LR
    A[Camera] --> B[MediaPipe worker]
    B --> C[Hand landmarks]
    C --> D[Reach mapping and smoothing]
    C --> E[Thumb travel and confirmation]
    D --> F[Crosshair]
    E --> F
    F --> G[Shot and sprite collision]
    H[Mouse] --> G
    G --> I[Score and records]
```

The thumb measurement uses the 3D landmark distance from thumb tip 4 to middle MCP 9 divided by palm length 0–9. Vertical coordinates are adjusted for video aspect ratio. This avoids a screen-up requirement. Landmark depth is an estimate, and out-of-plane turns or occlusion may still cause errors. The index tip only controls aim, with an extension check for the pointing pose. The guide uses the median of six raised samples and averages the minima of two pulls after a rolling median filter.

A separate threshold for release prevents repeating shots while held. Confirmation adds one tracking interval. For the first 130 ms of a pull, small shifts within six logical pixels of the starting aim are damped. Larger movements remain responsive. The shot uses the same point as the reticle. Collision checks use opacity from the rendered pose and direction with three logical pixels of tolerance. The sprite atlas is read once.

## Build and verify

Use Node 22.12+ and npm from this directory. The included dist folder can be served with `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist`. Open http://127.0.0.1:8080 if your browser blocks local file camera access.

```sh
npm ci
npm test
npm run build
npm run offline
export CHROME=/path/to/chromium
export URL="file://$PWD/offline/Lenslinger.html"
mkdir -p .capture
node tests/continuous.mjs
node tests/thumb.mjs
node tests/bonus.mjs
node tests/model-smoke.mjs
```

The unit tests cover geometry, both hands, five wrist angles, frame glitches, small and large movement, scoring, flight and timers. The browser tests use synthetic video and scripted landmark samples. The model smoke test separately runs the bundled worker on artificial video without a hand. These tests cannot establish physical accuracy, comfort or webcam latency.

For a hardware comparison, use the same chair, camera, lighting and stationary practice targets in Classic and Hammer. Count successful, missed and duplicate shots for 30 intended pulls per hand, then count unintended shots while aiming without firing for one minute. Record inference rate and median frame time from Diagnostics separately from end-to-end video measurements. No camera footage is saved by the game.

Third-party notices are included in public/credits.txt.
