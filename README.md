# Lenslinger

[Play in your browser](https://tetsuya.tech/lenslinger/) · [Download the offline game](https://github.com/tetsuyakaito/Lenslinger/releases/latest) · [Release history](CHANGELOG.md)

[![Checks](https://github.com/tetsuyakaito/Lenslinger/actions/workflows/checks.yml/badge.svg)](https://github.com/tetsuyakaito/Lenslinger/actions/workflows/checks.yml)

Aim with your index finger. Curl your middle finger to catch a bird, release to rearm, and see how long you can keep a streak alive with five shots per reload. Lenslinger is a desktop browser game built with TypeScript, Phaser and MediaPipe Hand Landmarker.

[![Lenslinger title screen with a fox in a golden field beneath flying birds](docs/title.png)](https://tetsuya.tech/lenslinger/)

## Try it in a minute

Choose **Practice → Use mouse** to try a stationary target without a camera. For hand controls, open **Test curl**, allow camera access and keep your wrist in view.

| Action | Control |
| --- | --- |
| Aim | Point with your index finger or move the mouse |
| Fire | Pull your middle finger toward your palm or click |
| Rearm | Return your middle finger to its comfortable resting pose |
| Align | Hold **C** on the centre ring until prompted to release |
| Fine-tune height | **↑** or **↓** in half-percentage-point steps |
| Reload / pause | **R** / **Escape** |

Try five pulls. The counter should advance once per pull, even if you hold the last one. If your reach feels cramped, use **Settings → Recalibrate camera**. Practice also lets you compare palm, flick and automatic reloads.

**Privacy.** The browser runs the hand model locally. The game does not upload webcam frames. Settings and best scores stay in browser storage. Camera mode requires HTTPS or localhost on the web. The downloadable HTML includes the model and runtime, though some browsers restrict webcam access from local files.

## Why a trigger needs more than an angle

In a front-facing webcam test, a comfortable resting pose measured about 32°. During the pull the tracker still drew both fingertip dots, but the estimated finger length sometimes exceeded the geometry check. The counter stayed still.

[The detector](src/gesture.ts) keeps the original angle check and adds a second measurement for this view. It tracks the distance from the middle fingertip to the palm centre, scaled by hand geometry. Turning the wrist can shrink that distance too, so this path also requires the finger to bend further. Two consecutive samples confirm a press. A separate release threshold and two more samples rearm the trigger.

Replaying two still poses in local Brave produced five shots for five simulated pulls in both **Test curl** and **Practice**. That check covers one pose pair. Lighting, occlusion and camera placement still affect live tracking.

## Inside a frame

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
```

The [logic suite](tests/core.test.ts) uses synthetic hands to check both handednesses, rotation, missed landmarks, duplicate timestamps and rearming. The smoke test loads the real model with a blank video stream, checks camera shutdown and fires a mouse shot. For a live check, repeat the five pulls with each hand, rotate your wrist and bring a curled hand back into frame. Watch for extra shots and aim drift.

The production site uses `dist/`. The self-contained build is `offline/Lenslinger.html`. See [third-party notices](public/credits.txt) for bundled dependencies and [the changelog](CHANGELOG.md) for earlier control experiments.
