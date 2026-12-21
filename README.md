# Lenslinger Classic

The three original pixel scenes, mouse controls, scoring and reload trials come from Lenslinger-Backup.html. The restored source reproduced that file byte for byte before applying this update.

## Play

Open the standalone Lenslinger-Classic-Fixed.html in a desktop Chromium browser with WebGL enabled. Use Practice → Use camera and allow video access. If file permissions prevent camera access, run the local build below. Play with the mouse to skip video entirely.

1. Move your index fingertip horizontally and vertically until both percentages reach 100%. Continue to the edges of your comfortable range before selecting Next.
2. Point sideways with your index straight, raise your thumb and tuck the remaining three fingers.
3. Move your thumb toward the index fingertip until the displayed closure reaches 50%, then lift. Repeat three times. Keep the hand in frame for the countdown.

The camera pointer starts 2% of the playfield height higher than the raw mapping. Increase Settings → Aim lift if you still aim low. Lower it if you overshoot. Zero restores the unshifted vertical mapping. The lift tapers in the top and bottom 12% to preserve full range. Aim smoothing suppresses small movements and decreases on larger movements. Neither setting changes mouse aim. The calibrated reach and controls use separate local storage from earlier builds. Use Settings → Recalibrate camera after moving the webcam. It starts the guide directly, leaving your saved calibration intact until you complete the new one. Save returns to Settings and releases the camera. Recalibrating mid-round resumes the same round. Start over clears only the current attempt. During Play or Practice, Use default range bypasses the guide for the current session.

The yellow dot shows your index fingertip. The green dot shows your thumb. The white game crosshair tracks a detected hand even during countdown. A raised thumb is needed to arm a shot. If the game reports no hand, keep your wrist visible and use even front lighting. If the camera is slow, close competing video applications. The game drops results older than 1.2 seconds and pauses on sustained tracking loss.

## How the trigger works

The camera model measures thumb tip 4 and index tip 8. The game corrects for video aspect ratio and divides the projected gap by the wrist-to-middle-knuckle distance. Calibration records the median raised gap. For each press the game takes the largest recent raised gap during arming, capped at the calibrated median. A shot occurs on the first frame at or below half that starting gap with the index extended and the other fingers tucked. A held press cannot fire again until the thumb rises and the gap returns to at least 82% of its calibrated opening. Shots use the same adjusted position as the crosshair.

Depth overlap, finger occlusion and changes in viewing angle can affect the projected distance. The automated tests use generated landmarks and synthetic video. Real-hand precision, comfort and end-to-end latency have not been measured. Only hand mode requests video. Inference runs locally.

## Build and test

Use Node 22.12 or later. Run these from the project folder.

```sh
npm ci
npm test
npm run build
npm run offline
npm run dev
```

The production output is in dist. To serve it locally run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` and open http://localhost:8080. The offline build writes offline/Lenslinger.html. See public/credits.txt for dependency notices.

For browser tests set CHROME to your Chromium binary or install a Playwright browser. Run `node tests/thumb.mjs` after the offline build. It injects model landmarks to verify calibration, aim lift, shot timing, hold and rearming. Test the real model with a synthetic video using `npm run preview` and `npm run smoke` in a second terminal, or point the URL environment variable at the standalone file. Browser tests do not use a physical webcam.

## Camera regression checks

The previous build mounted the source video in a panel that was removed when calibration ended. A Chromium test observed the video pause at that point. The source now stays mounted until capture is stopped. Calibration draws a mirrored preview on a separate canvas.

Run `node tests/continuous.mjs` with CHROME and URL set. The test uses a changing synthetic video stream, real frame capture and deterministic hand landmarks. It follows first use through the guide, checks two actual reticle locations on the game canvas, fires and reopens calibration via Settings. It also checks switching to the temporary range and saving a new calibration from the title screen.

Run `node tests/model-smoke.mjs` with the same environment for the real inference worker on a synthetic stream. This stream has no physical hand. The test checks continued detector output in gameplay and camera release on switching to the mouse.
