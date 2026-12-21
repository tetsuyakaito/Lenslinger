# Lenslinger · Curl90

Aim with your index finger and curl your middle finger to catch flying birds in a Japanese countryside scene. The game uses TypeScript, Phaser and MediaPipe Hand Landmarker. All webcam processing runs in the browser.

## Continue in Codex

Extract the entire ZIP, including the hidden .git directory. Open the **Lenslinger** folder containing this README and AGENTS.md in Codex. If you already use the Codex CLI, open a terminal inside this folder and run `codex`.

A useful first message is “Read AGENTS.md and README.md. Verify the current build and run Practice locally in Brave on Linux. Wait for my webcam feedback before changing controls.”

## Play or develop

For immediate play, open `offline/Lenslinger.html` from the extracted folder in Brave. The standalone file includes the model and runtime. If your browser restricts camera access on local files, use the localhost option below. Mouse play requires no camera.

With Node.js 22.12 or later and npm, run these commands at the project root. The first install needs access to the npm registry. The postinstall script copies the vision runtime into public/vision/wasm.

```sh
npm ci
npm test
npm run build
npm run dev -- --host 127.0.0.1
```

Open the displayed local address in Brave. Ctrl+C stops the server. Run `npm run offline` after changes to rebuild the standalone page. The archive includes that file for convenience. Generated output and installed dependencies are ignored by Git.

## Check the controls

1. Select **Test curl** and allow camera access. Keep your wrist in view, point with your index and let your middle finger rest at roughly a right angle. Watch the estimated angle and ready status.
2. Curl farther toward the palm. Hold briefly, then return to 90°. Check that the counter advances once per pull. Try five pulls without straightening your middle finger or moving your thumb.
3. Select **Practice**. Hold **C**, point at the centre ring, wait for the release message and release C. Use **↑** or **↓** to adjust the height in 0.5 percentage point steps. Aim lift defaults to 9%. Keep the same browser profile and local address for saved preferences.
4. If needed, choose **Settings → Recalibrate camera**. Cover your comfortable reach, then perform two curls from your resting pose. Check the aim at centre and near all four edges. Repeat with a rotated wrist and after moving out of frame.
5. **R** reloads and **Escape** pauses. Practice also offers palm, flick and automatic reload trials.

## Code map

| Location | Purpose |
| --- | --- |
| src/app.ts | Menus, camera lifecycle, centre adjustment and game loop |
| src/gesture.ts | Landmark geometry, filtering, calibration and trigger state |
| src/camera.ts, src/vision.worker.ts, src/model.ts | Capture, worker and fallback inference |
| src/game.ts, src/art.ts | Flight, scoring, drawing and sprite hit tests |
| src/landscape.ts, src/themes.ts | Pixel scenery and scene choices |
| src/settings.ts, src/metrics.ts | Local preferences and frame statistics |
| tests/core.test.ts | Automated logic tests with synthetic hands |
| public/vision/hand_landmarker.task, public/credits.txt | Model and bundled notices |
| docs/original-spec.md, docs/art, docs/coast | Original project brief, visual studies and historical documentation |

## Earlier versions

The repository was assembled from saved workspace snapshots. These Git commits record imports, with no claim to reconstruct the original commit dates. The main branch starts with Curl90 controls. Source tags are `coast`, `classic`, `hammer`, `pinch`, `curl` and `curl90`. The separate `early-builds` tag preserves older standalone files. To inspect one without touching your current work, use `git worktree add --detach ../Lenslinger-Classic classic`. Run npm ci in that new directory before building.

Historical README files and some browser automation scripts describe previous gestures. Use the current instructions above. The tests cover simulated landmark input. Real camera accuracy, latency and playability on the owner's laptop remain unverified. The original benchmarks in docs/coast cover an earlier version.
