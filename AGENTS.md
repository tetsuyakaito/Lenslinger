# Lenslinger

Continue the existing game from the root of this repository. Lenslinger is an original TypeScript and Phaser browser game. The current local controls build extends Curl90. The owner is a first-year AI/ML student. Explain changes in plain language and keep the scope focused.

## Current controls and priorities

- Aim with index fingertip landmark 8. Thumb is the default. Raise the thumb and lower it toward the pointing index without touching. Settings → Shoot gesture also offers the existing middle-finger curl. The old automatic curl90 preference was never an explicit selection. Keep both trigger modes and saved calibration. Camera tracking is required for gameplay. Keep menu and settings buttons accessible.
- Play has 10 rounds. An open palm reloads once per hold, and R also reloads. Practice has unlimited ammo. The first-run tutorial and How to play cover aim, shooting and palm reload. Each completed step advances after three seconds. Test camera denial and retry.
- Play has 60, 120 and 300 second score rounds. Only active play counts. Practice is untimed. Keep timed records separate by length and difficulty.
- Sensitivity 50 keeps the calibrated mapping. Keep the 9% default lift, hold-C centre correction and arrow-key height adjustment. Test the edges at 0 and 100.
- Check both triggers with the owner in local Brave. Synthetic tests and earlier middle-finger screenshot replays do not establish live thumb accuracy.
- Watch for accidental shots on hand reacquisition, missed shots with a rotated wrist, crosshair drift during a pull, first-run tracking and recalibration. Check both arms of the trigger cycle and both hands. Preserve the current working version when experimenting.
- Keep live play and webcam testing in the owner's local Brave browser on Linux. Bind development servers to 127.0.0.1. Keep camera frames local. Do not launch a cloud browser or deploy the game for a local test.
- Preserve the playful fox, countryside birds and pixel scenes. Show the owner samples before finalizing new artwork. Avoid unrelated features during control fixes.

## Development

Read README.md. Use Node 22.12+ with npm ci. Run npm test and npm run build after edits, then npm run offline for a standalone file. Keep source edits in src and tests. Generated output is disposable. Update this handoff if the owner changes direction.

The older docs/original-spec.md captures the initial project request. The later controls above supersede its old trigger and any conflicting art or deployment suggestions. docs/coast and the older Git tags are historical. Use tests/arcade.mjs for the production smoke test and tests/lesson.mjs for simulated gestures and tests/browser.mjs for timed rounds. Older scripts may refer to retired controls. Keep synthetic input tests separate from camera trials. Report measurements only from runs you actually performed.

When asked to launch the game, start npm run dev -- --host 127.0.0.1 in this folder, use the local URL it prints in Brave and allow the owner to grant camera access. If the current environment is remote, say so and do not imply that a browser opened on the laptop.
