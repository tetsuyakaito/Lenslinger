# Build an original webcam arcade game in TypeScript and Phaser

You are my implementation partner. Build, run, test and document a playable desktop browser game in this workspace. I am a first-year student learning game development and computer vision. Handle the engineering independently. Explain the important decisions in plain language so I can defend them in an internship interview.

## What a player should experience

Open a link on a laptop. A fox peeks through swaying grass below an open sky. Choose Play or Practice. Raise one hand, move the index fingertip to steer a small crosshair and curl that same finger to fire. A hit produces a burst of pixel feathers, a floating score and a clear chime. A player can keep playing at their own pace, pause, change difficulty or use a mouse. No installation, account, microphone, paid API or server-side inference.

Build original art, characters, audio, movement and layout. The first theme is retro Japanese countryside. Future themes should plug into the same game.

## How to work with me

1. Inspect the workspace, project instructions and existing changes before editing. Preserve unrelated work. If the repository is empty, scaffold the project. Briefly state the plan, then start implementing in the same turn.
2. Keep these working title candidates together in your first update. **Curlcade** evokes curling a finger to fire. **Flitloop** suggests endless flight. **Flockflare** evokes a flock bursting into colour. **Arcfeather** follows a bird's flight path. **Skimbeat** suggests rhythmic movement. Recommend Curlcade. Use Curlcade as a provisional display title in one configuration field until I choose. Keep the repository name unchanged. These are proposals without guaranteed availability.
3. Work independently between two decisions that require my input. First, show three artwork samples and wait for my choice before finalizing visual assets. Second, let me test all three reload methods before assigning a default. Aim and fire are already decided. Get my choice before assigning any additional gestures. Keep unrelated work moving while a decision is pending.
4. Give me short, lettered choices in ordinary chat text so I can answer even if selection buttons disappear. Let me mix, reject or describe alternatives. Record decisions in a small project note. Avoid asking the original questionnaire again.
5. Build and test locally. Prepare a deployable static build and publishing instructions. Leave public deployment, repository creation and remote pushes for my explicit request.

## First deliverable — three comparable art samples

Before committing to a visual direction, show three original, actual 16:9 gameplay mockups at the same scale. Make the samples easy to compare side by side and view individually. Use an available image tool for concept art or draw original pixel scenes with code. If a visual tool is missing, render the samples through the game. Text descriptions alone do not fulfill this step.

| Sample | Setting | Art direction |
| --- | --- | --- |
| A | Golden rice terraces beneath a snow-capped volcanic peak | Teal sky, warm straw, indigo foothills and a wooden fence |
| B | Riverside village and an arched wooden bridge | Soft blue water, tiled roofs, cherry blossoms and quiet reflections |
| C | A clearing beside a hillside shrine | Red torii gate, layered cedar silhouettes, sunlit grass and distant mist |

Use fixed daylight. Skip the day–night cycle. In all three samples show the same red fox, two distinct birds, a readable HUD and a white ring crosshair with a black outline and centre dot. Place targets against both light and dark areas to test contrast. Keep open sky for gameplay. Use restrained outlines, deliberate pixel clusters and a consistent pixel grid.

Recommend the strongest composition for visual appeal, target visibility and mid-range performance. Ask which background, palette, fox and HUD details to combine. Include a short preview of wingbeats, fox reactions and the feather effect in the art review where possible. Use placeholders for independent systems while awaiting approval. Apply this three-sample process to each future theme.

## Build a small playable loop first

Use TypeScript in strict mode, Phaser, Vite and MediaPipe Hand Landmarker for the web. Verify compatible package versions and current APIs, lock dependencies and document the supported Node version. Serve the model, runtime and game assets from the app origin where licensing permits. Provide a simple local command, local URL and production build. Keep mouse play available while vision assets load or if they fail.

Start with one moving bird, a mouse-controlled crosshair, one shot, hit feedback and a score. Add the real hand input to that same playable loop early. Build Practice alongside it. Then extend the approved visuals, scoring, settings and effects. No additional prototype approval is needed.

### Controls and tracking

- **Camera consent.** Ask only after the player chooses hand input. Explain that frames stay on the device. Request video only. Use HTTPS in deployment and localhost in development. Handle absent, busy, blocked or disconnected cameras with a clear retry and a visible mouse option. Stop camera tracks when leaving hand mode or exiting to the menu. Dispose of workers and graphics resources on scene shutdown as appropriate.
- **Calibration.** On first use, show a mirrored guide. Ask the player to move to comfortable reach limits, hold a straight index finger, then curl and release it several times. Estimate motion bounds and per-player curl thresholds. Support either hand. Save only versioned numerical settings and preferences locally. Offer reset and recalibration at any time. If storage is unavailable, continue for the session. Never save or upload frames, recordings or raw player landmark histories.
- **Aim.** Track one hand. Map index fingertip landmark 8 to the game's logical coordinates, accounting for camera mirroring exactly once, calibration, canvas scaling, resizing and letterboxing. Apply light adjustable smoothing. The crosshair follows fingertip position. Avoid direct pointing geometry and automatic target snapping.
- **Fire.** Detect the start of a deliberate index-finger curl using the calibrated finger joints, for example landmarks 5–8. Require a valid extended state first. Use separate trigger and release thresholds to prevent chatter. On the first sample that confirms curling, capture that sample's mapped aim position and timestamp together. Resolve the shot there. Use the same aim mapping as the displayed crosshair. Never rewind to a pre-curl point, wait for a closed fist or defer aim sampling to a later frame. A sustained curl produces exactly one shot. Require extension to rearm.
- **Practice and reload choice.** Supply a repeatable practice drill with stationary and moving targets. Offer A, open palm, B, wrist flick, and C, automatic reload after a short delay. Let me switch methods, compare completion time and accidental activations, and choose the default. Until then use a visible manual reload button outside the trial. Keep a click-accessible reload option in mouse mode. Prevent simultaneous firing and reloading. Explicitly test a return to an extended finger after firing so it does not accidentally reload.
- **Tracking loss.** Immediately suppress shots on unreliable or missing input. Allow a brief configurable grace period before pausing the simulation. Freeze targets, ammunition, score and streak. On stable reacquisition require an extended finger and a short visible countdown before resuming. Interrupt the countdown if tracking drops again. Never fire on reacquisition. Manual pause and a hidden tab should also prevent shots.
- **Mouse fallback.** Make mouse aim and primary-click firing usable without any camera permission. Route both inputs through the same game actions. Keep one mode active at a time and separate menu clicks from shots. Do not count the click that starts or resumes play.

## Gameplay, art and sound

- Create a living animated countryside title screen with **Play**, **Practice** and **Settings**. Include an accessible pause menu, input switch, recalibration, difficulty, graphics and volume controls.
- Build a relaxed endless mode. No timer, lives or forced game over. Let players change difficulty at any time without resetting progress. Vary speed, path complexity and simultaneous bird count. Keep flight predictable enough to track. Start with gentle curves, readable takeoffs and short glides. Use time-based motion so faster monitors do not change the difficulty.
- Design several original, colourful countryside bird species with distinct silhouettes, wingbeats and flight styles. Telegraph a launch with a rustle. Give the mischievous red fox idle, curious and celebratory reactions. Keep the fox out of the target layer.
- Show **score, ammunition, accuracy and current streak**. Award points using species, rarity and speed plus a capped consecutive-hit multiplier. Misses reset the streak without subtracting score. Count accuracy as successful shots divided by shots actually fired. Exclude empty clicks, blocked events, menu input and practice from the main statistics. Give at most one bird credit per shot. Keep ammunition capacity, reload delay and scoring values easy to tune. Document initial choices as tuning defaults.
- On every valid shot play a soft arcade pop and briefly pulse the thin white ring with black outline and centre dot. Keep its centre stationary during the pulse. A hit adds pixel feathers, floating points and a satisfying chime. Use natural environmental sounds only in the background, including breeze, distant birds and rain. No music. Start audio after user interaction and provide mute.
- Include swaying grass, slow clouds, wind gusts, occasional showers, petals, moving cloud shadows and subtle fireflies in shaded areas. Use coherent weather states so the effects take turns. Keep silhouettes and HUD readable. Support reduced effects.

## Architecture and mid-range performance

Keep Phaser scenes responsible for presentation. Separate hand tracking, calibration, gesture state, input actions, simulation, scoring, theme data, audio and performance diagnostics into small testable modules. Use a typed theme manifest for assets, palettes, animations, weather and sounds. Ship only the approved Japanese theme. Verify the theme boundary with a lightweight test fixture.

Aim for smooth 60 FPS rendering on mid-range desktop hardware, with tracking updates at the available camera and inference rate. Treat these as targets. Never promise a measured result before testing.

- Run inference independently of drawing. Process fresh frames only, preferably in a worker if supported. Allow one inference in flight and discard stale frames instead of building a queue. Close transferred frame resources. Provide a measured fallback for unsupported worker or GPU paths.
- Use texture atlases, pooled particles, capped particle counts and inexpensive layered scenery. Avoid per-frame asset allocations and full-screen post-processing on lower presets. Cap internal resolution on high-DPI displays.
- Offer **Auto, Low, Medium and High**. Auto should respond to sustained frame-time pressure with a cooldown to avoid oscillation. Reduce ornamental particles, shadows, weather density and background updates first. Preserve controls, hitboxes, target speed, scoring and input timing across presets. Respect manual overrides.
- Provide an optional diagnostics overlay with render FPS, frame-time percentiles, inference time, tracking update rate, result age and active quality. Keep it hidden in ordinary play.

## Prove that it works

Write and run automated checks for calibration mapping, mirroring, resizing, noisy curls, a held curl, release, one shot per gesture, confirmation-frame coordinates, reload conflicts, tracking loss, interrupted countdown, scoring, accuracy and quality changes. Use synthetic landmark sequences for deterministic tests. Include a test where the fingertip moves during curling and the pre-curl, confirmation and later positions are different.

Run type checks, unit tests, production build and browser smoke tests. Test Play, Practice, Settings, denied camera permission, mouse-only play, session restart and a running built preview. Check for network requests containing camera data. Inspect the actual rendered game at two desktop sizes. Test a real webcam when available and authorized. Clearly distinguish live hardware results from simulated tests and untested paths.

### Computer vision portfolio report

Create a reproducible benchmark guide and a results table with hardware, OS, browser, resolution, lighting, camera settings, duration and sample count. Use the same seeded bird route for comparisons. Include the following experiments.

| Question | Comparison and measurements |
| --- | --- |
| Does smoothing help? | Raw versus smoothed coordinates. Measure stationary jitter, moving-target error and added delay. |
| Does calibration help? | Fixed versus calibrated thresholds. Count correct detections, misses, duplicates and false shots during a timed idle period using labeled trials. |
| What does tracking cost? | Compare mouse and camera modes, then Low, Medium, High and Auto. Report median and p95 frame time, FPS, inference time and update rate. |
| How does firing feel? | Measure software time from a received frame to a shot event separately from physical motion-to-display latency. For true end-to-end testing, document a high-frame-rate external camera method filming hand and screen together. |
| Which reload works best? | Compare the three methods over repeated attempts. Report success rate, time and unintended reloads. |

Use measured data only. Label missing measurements **Not tested** and give exact steps to collect them. Distinguish the pretrained MediaPipe model from our calibration and gesture algorithms. Report limitations such as occlusion, dim light, camera buffering and downward fingertip motion while curling. Preserve my selected firing behaviour unless I explicitly change it.

## GitHub-ready handoff

Deliver a working project with source, pinned dependencies, model setup, useful tests, local run instructions and a tested static build. Include an original README with a clear one-line pitch, actual gameplay screenshots or a short demo when possible, controls, privacy, troubleshooting, asset and model credits, licensing information, known issues and a link to the benchmark report. Add Mermaid diagrams for the camera-to-shot pipeline and the gesture state machine. Document how to add a future theme and how to deploy to an HTTPS static host.

Finish each substantial milestone with a brief update on what works, what you tested, what remains and any choice that actually needs me. At final handoff include exact commands, observed results and a short explanation of how a webcam frame becomes a scored hit. Start now.
