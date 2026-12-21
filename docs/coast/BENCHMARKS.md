> Frame timing tables in the earlier build section are historical. The coastal edition passes 18 logic tests. The smoothing replay below is current. Real-hand trigger accuracy and latency are unmeasured.

# Lenslinger · Measurements and test plan

The first question is whether a player can hit what they intend. Browser frame rate, model inference time, gesture detection accuracy and actual motion-to-display delay measure different parts of that problem.

## Windward Coast checks

The standalone Chromium build passed the mouse, permission denial, retry, reload, pause and stream cleanup tests. The coastal test verified a hit on an opaque wing beyond the previous body radius, a miss in nearby sky and switching scenes. The thumb test used synthetic landmarks through calibration and a near-touch press. Ammo spent followed 0 → 1 → 1 → 1 → 1 → 2 for raise, press, two holds, lift and press.

An isolated run of `node tests/model-smoke.mjs` on the standalone HTML used a 640 × 480 artificial video with no hand in headless Chromium with software WebGL. At calibration the diagnostic window showed 30 render FPS on Low, a 4.1 Hz result rate and 167.1 ms median model time. This was a short test on a virtual machine. With a concurrent production build, a separate startup snapshot showed 0.9 Hz and 517.5 ms median model time. The game ignores poses more than 350 ms old. A computer producing delays that long may struggle to calibrate. These timings are neither physical trigger latency nor a prediction for a laptop. Completely disabling WebGL prevented camera inference even with the CPU delegate. Mouse controls remained usable.

## Earlier build measurements

- Strict TypeScript check, Vite production build and 13 automated logic tests. The suite checks mirrored bounds, resizing and letterboxing, calibrated thresholds, landmark angles, noisy holds, the position on the confirmation frame, a lost hand, an interrupted countdown, both reload gestures, scoring, ammo, seeded movement, quality changes and a theme fixture.
- Chromium smoke test at 1440 × 810 and 1024 × 768. The test starts Play, shoots, pauses, changes settings, resumes, restarts, hits a practice target, runs the auto reload and checks camera denial and recovery. Requests are observed for nonlocal destinations and bodies. The denial comes from a stub.
- The test supplies synthetic 640 × 480 video with a changing counter, requested at 18 Hz, to the real on-device MediaPipe runtime. It checks that inference reaches the calibration screen and that switching to the mouse stops the stream. No person, real lighting condition or physical camera was involved. In a standalone-file smoke run the worker processed the stream and the network log contained only local reads. This exercises model loading, scheduling and cleanup. It cannot reveal how well a real hand will track.

### Browser frame pacing

Run `npm run build`, then `npm run preview -- --host 127.0.0.1 --port 4173`. In a second terminal, set CHROME to your browser executable if needed. Run `npm run smoke` and `npm run bench` separately. A different address can be selected through URL. Preserve the terminal output. For an offline-file smoke test set URL to the absolute file URL of the standalone HTML.

The short benchmark measures browser animation callbacks in headless Chromium 143.0.7499.0 on a shared Debian 13 x86-64 sandbox reporting an AMD EPYC 7763. GPU acceleration was disabled for the frame-rate test. Viewport 1280 × 720, scene A, default difficulty, mouse only, no shots, seed 47. Each preset starts from a new page with a one-second warmup followed by at least five seconds of sampling. No camera, lighting or physical display is part of this trial. Frames are callback intervals. These are timing observations on one shared host. Use a physical PC and longer repeated runs before attributing differences to a quality setting.

| Preset | Seconds | Samples | FPS | Median ms | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Low | 5.017 | 227 | 45.25 | 16.70 | 33.40 |
| Medium | 5.017 | 213 | 42.46 | 16.70 | 33.40 |
| High | 5.016 | 230 | 45.85 | 16.70 | 50.00 |
| Auto | 5.016 | 278 | 55.42 | 16.70 | 16.80 |

In a separate run with competing browser activity, Low recorded 16.89 FPS while High recorded 47.05 FPS. This inconsistent ordering shows why a single short run cannot rank these settings. Auto has a cooldown and can take longer than a five-second window to settle. The 60 FPS target on a physical mid-range laptop remains **Not tested**.

### Camera pipeline smoke observations

In the separate production preview test, a synthetic stream reached calibration in the worker. The diagnostics snapshot in the 1024 × 768 browser reported 51 FPS over the most recent 240 display intervals, median 16.8 ms and p95 32.9 ms. This window includes the transition into calibration. Inference was 51.0 ms median with 10.5 updates per second and a last result age of 63.2 ms. The stream contains no hand and the model can repeatedly run its detection pass. No shots were fired by a person. These numbers do not estimate physical latency. The network test saw 13 local GET requests and zero outbound payloads.

The first standalone experiment fell back to main-thread processing when the worker could not read a page-created blob URL. The corrected build creates temporary asset URLs inside the consuming context. The follow-up offline run reached worker inference and released the stream. One earlier fallback sample recorded a 508.1 ms median during a heavily contended run. The follow-up worker sample recorded 117.2 ms under different load. Treat these as debugging observations. No controlled speedup is claimed.

## Coastal edition · Reproducible smoothing experiment

Run `node --import tsx scripts/replay.ts`. It adds deterministic uniform coordinate noise (±0.009 in normalized space, seed 58) to a stationary point or a 125-pixel sinusoidal horizontal sweep at 4 radians/sec. Use the same 30 Hz sample sequence for every weight. Ignore the first 30 samples, then report radial error over 600 samples on a 480 × 270 logical canvas. A separate noiseless step measures extra frames until 90% of the change is visible. Larger weights give the previous aim more influence.

| Weight | Still median / p95, px | Moving median / p95, px | Extra frames to 90% |
| --- | ---: | ---: | ---: |
| 0% | 4.03 / 6.80 | 4.03 / 6.80 | 0 |
| 26% previous filter | 3.01 / 5.46 | 4.16 / 9.68 | 1 |
| 26% adaptive | 2.17 / 4.03 | 3.92 / 8.56 | 0 |
| 65% adaptive | 1.31 / 2.48 | 4.02 / 9.49 | 0 |

At 26% smoothing the adaptive filter reduced median stationary error by 28% compared with the previous filter on the same fixture. The step result only describes the isolated large jump. It cannot predict camera latency. The test deliberately uses mathematically generated coordinates to isolate the filter.

## What remains to measure with a webcam

Create a new row per configuration. Record hardware, OS, browser version, resolution, browser zoom, refresh rate, camera resolution and delivered rate, lighting, hand, distance, duration, number of attempts, version and quality preset. Keep test data local. Record aggregate counts only unless participants explicitly authorize more.

| Question | Status | Procedure |
| --- | --- | --- |
| Actual jitter and target error | Not tested | In Practice, repeat 30 stationary and 30 moving trials per smoothing value. Use the same target order. At each attempt compute the distance from the crosshair to the target at confirmation, in logical pixels. Log only numerical errors with a local test build. |
| Fixed versus calibrated thumb press | Not tested on people | Use the same reach box. On one test branch use thresholds from standard in gesture.ts, on the other the saved thresholds. Alternate order. Cue 50 thumb presses per configuration, each separated by raising the thumb, plus 60 seconds idle. Label misses, duplicate shots and false positives separately. Report successful gestures / 50 and idle false positives per minute. |
| Real tracking overhead | Not tested | On the same device run the default seed for 60 seconds with no shots, three repetitions per input and preset. Warm up ten seconds. Record the diagnostic overlay in equal intervals or instrument Metrics locally. Include inference median and p95, updates/sec, age and browser frame-time percentiles. Repeat with the worker deliberately disabled in the local test environment to characterize the fallback. |
| Software time to fire | Not tested on a real gesture | In hand mode the diagnostics line Frame to shot reports a rolling median from browser frame handling to a valid shot event. Collect at least 30 shots. This excludes sensor delay and display scanout. |
| Physical end-to-end latency | Not tested | With permission, use an external 120 or 240 FPS camera framing both the hand and display. Count frames from the first visible downward thumb movement to the first crosshair pulse. Multiply by 1000 / capture FPS. Repeat at least 30 times. Report median, p95, and the event definition. Do not infer physical latency from a model timing. |
| Reload usability | Not tested by a player | Empty the magazine ten times per method. Rotate A/B/C order. Track actual unintended activations, assists, successful runs, mean time and comfort. Count early detections separately. Use Compare in Practice for in-session totals. |

The landmark model is pretrained. Lenslinger's contribution is the coordinate mapping, user-specific thresholds, gesture transitions, turn-taking between actions, feedback loop and evaluation harness. Occlusion, camera buffering, poor light, a moving wrist and fingertip movement during a thumb press can all affect the results.
