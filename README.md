# Lenslinger

[Play in your browser](https://tetsuya.tech/lenslinger/) · [Download the offline game](https://github.com/tetsuyakaito/Lenslinger/releases/latest) · [Release history](CHANGELOG.md)

[![Checks](https://github.com/tetsuyakaito/Lenslinger/actions/workflows/checks.yml/badge.svg)](https://github.com/tetsuyakaito/Lenslinger/actions/workflows/checks.yml)

Remember pointing the NES Zapper at the TV to play *Duck Hunt*? In **Lenslinger**, your hand is the controller. Point your index finger to aim, lower your thumb to shoot, and open your palm to reload. See how many birds you can hit in 60 seconds, 2 minutes, or 5 minutes.

All you need is a desktop browser and a webcam. Hand tracking runs locally, and your camera feed stays on your device.

[![Lenslinger title screen with a fox in a golden field beneath flying birds](docs/title.png)](https://tetsuya.tech/lenslinger/)

## Try it in a minute

The first time you choose **Play** or **Practice**, the tutorial starts with aiming, then covers shooting and reloading. Choose **Allow camera** on the target screen to use hand tracking. After each success, a three-second countdown advances the tutorial automatically. The countdown pauses if hand tracking drops. You can skip it or replay it from **How to play**. A webcam is required for gameplay. If access is blocked, allow camera access in the browser and choose **Retry**.

| Action | Control |
| --- | --- |
| Aim | Point with your index fingertip |
| Fire | Lower your raised thumb toward your index without touching |
| Rearm | Raise the thumb again |
| Alternate trigger | In **Settings → Shoot gesture**, choose **Middle-finger curl**. Curl toward the palm and relax to rearm. |
| Reload in Play | Show an open palm briefly or press **R** |
| Align | Hold **C** on the centre ring until prompted to release |
| Fine-tune height | **↑** or **↓** in half-percentage-point steps |
| Pause | **Escape** |

**Play** gives you ten shots per reload and offers 60-second, 2-minute and 5-minute rounds. Pick a length and choose **Start with camera**. The clock starts when your hand is ready and pauses during tracking pauses or calibration. As the round progresses, birds appear more often, fly faster and travel in small flocks. Every fifth consecutive hit slows flight briefly while the score clock keeps running. Best scores and streaks are saved locally by round length and difficulty.

**Practice** has unlimited ammo and no timer. Adjust camera aim sensitivity in Settings or while practising with the camera. The default of 50 keeps the calibrated response. Lower it for finer movement near the centre or raise it to move farther with a small gesture. Use **Settings → Recalibrate camera** to change your reach. Thumb mode saves the reach without changing your middle-finger calibration. Keep your wrist in view and use comfortable movements. If an oversized calibration extends to the camera border, the game brings the edges within reach while keeping the saved centre. During brief tracking gaps, the crosshair stays visible and firing is disabled.

**Privacy.** The browser runs the hand model locally. The game does not upload webcam frames. Settings and best scores stay in browser storage. Camera mode requires HTTPS or localhost on the web. The downloadable HTML includes the model and runtime, though some browsers restrict webcam access from local files.

## How the middle-finger option works

In a front-facing webcam test for v0.3, a comfortable resting pose measured about 32°. During the pull the tracker still drew both fingertip dots, but the estimated finger length sometimes exceeded the geometry check. The counter stayed still.

[The detector](src/gesture.ts) keeps the original angle check and adds a second measurement for this view. It tracks the distance from the middle fingertip to the palm centre, scaled by hand geometry. Turning the wrist can shrink that distance too, so this path also requires the finger to bend further. Two consecutive samples confirm a press. A separate release threshold and two more samples rearm the trigger.

Replaying two still poses in local Brave produced five shots for five simulated pulls in both **Test curl** and **Practice**. That check covers one pose pair. Lighting, occlusion and camera placement still affect live tracking.

## Inside a frame

Lenslinger is built with TypeScript, Phaser and MediaPipe Hand Landmarker.

| Stage | Implementation |
| --- | --- |
| Capture | [Camera](src/camera.ts) keeps one inference request in flight and falls back to the main thread if the worker fails. |
| Inference | [Worker](src/vision.worker.ts) runs the [hand model](src/model.ts) and returns timestamped landmarks. |
| Input | [Gesture logic](src/gesture.ts) mirrors fingertip coordinates, smooths small movements, and handles calibration and trigger state. |
| Gameplay | [Game logic](src/game.ts) updates bird flight, streaks and reloads. [Artwork](src/art.ts) draws the scene and checks hits against the sprites. |
| Feedback | [App](src/app.ts) connects the camera, game loop and menus. [Metrics](src/metrics.ts) tracks runtime performance. |

## Run locally

Use Node.js 22.12 or newer and npm. The install step copies the MediaPipe runtime into the local vision directory.

```sh
git clone https://github.com/tetsuyakaito/Lenslinger.git
cd Lenslinger
npm ci
npm run dev -- --host 127.0.0.1
```

Open the printed URL. Keep the same port and browser profile to reuse calibration.

## Verify a change

```sh
npm test
npm run build
npm run offline
npm run preview -- --host 127.0.0.1
```

With the preview running, use a second terminal for the [browser smoke test](tests/arcade.mjs). Set CHROME to the path of your Chromium-based browser.

```sh
CHROME=/usr/bin/brave URL=http://127.0.0.1:4173/ npm run smoke
CHROME=/usr/bin/brave URL=http://127.0.0.1:4173/ node tests/lesson.mjs
CHROME=/usr/bin/brave URL=http://127.0.0.1:4173/ node tests/browser.mjs
```

The [logic suite](tests/core.test.ts) uses synthetic hands to check both handednesses, rotation, missed landmarks, duplicate timestamps and rearming. The smoke test loads the real model with a blank video stream, checks camera shutdown and tests permission denial and retry. The tutorial test supplies synthetic landmarks for both triggers. For a live check, try five pulls with each hand in **Practice**, rotate your wrist and return to frame while holding the trigger down. Watch for extra shots and aim drift.

The production site uses `dist/`. The self-contained build is `offline/Lenslinger.html`. See [third-party notices](public/credits.txt) for bundled dependencies and [the changelog](CHANGELOG.md) for earlier control experiments.
