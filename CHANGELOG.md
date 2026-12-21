# Release history

## [0.4.0](https://github.com/tetsuyakaito/Lenslinger/releases/tag/v0.4.0) · Thumb controls and tutorial

- Thumb shooting is now the default. Middle-finger curl is still available in Settings.
- Play has 10 shots per reload. Show an open palm, press R, or use the Reload button. Practice has unlimited ammo.
- A replayable camera or mouse tutorial teaches aiming, shooting, and reloading.
- Camera aim sensitivity is adjustable from 0 to 100, with 50 as the default.
- A pixel-art hunter follows the crosshair and reacts when you fire.
- Hand tracking filters brief vertical jumps and holds aim through short tracking gaps without firing.

## [0.3.0](https://github.com/tetsuyakaito/Lenslinger/releases/tag/v0.3.0) · Front-facing trigger

- Recognize a trigger pull when a bent middle finger moves toward the palm even if the index points into the camera.
- Require a change in bend to reject wrist rotation. Keep two-frame confirmation on press and release.
- Accept a natural resting pose during calibration and show trigger progress in Test curl.
- Add regression tests for both hands, changing wrist angles, tracking loss and held pulls.
- Exercise the browser build with a simulated video stream, then verify mouse play and pause.

## [0.2.0](https://github.com/tetsuyakaito/Lenslinger/tree/v0.2.0) · Curl90

The imported Curl90 snapshot uses a right-angle resting pose, a middle finger trigger and vertical aim correction. The version comes from its package manifest.

## Earlier experiments

The repository preserves imported source snapshots. Their import dates do not describe the original development timeline.

| Tag | What changed |
| --- | --- |
| [curl](https://github.com/tetsuyakaito/Lenslinger/tree/curl) | Middle finger curl |
| [pinch](https://github.com/tetsuyakaito/Lenslinger/tree/pinch) | Thumb and middle finger pinch |
| [hammer](https://github.com/tetsuyakaito/Lenslinger/tree/hammer) | Thumb trigger and expanded gameplay |
| [classic](https://github.com/tetsuyakaito/Lenslinger/tree/classic) | Pixel countryside scenes |
| [coast](https://github.com/tetsuyakaito/Lenslinger/tree/coast) | Coastal artwork and controls |
| [early-builds](https://github.com/tetsuyakaito/Lenslinger/tree/early-builds) | Archive of standalone prototypes |
