# Lenslinger

Continue the existing game from the root of this repository. The current version is Curl90, an original TypeScript and Phaser browser game. The owner is a first-year AI/ML student. Explain changes in plain language and keep the scope focused.

## Current controls and priorities

- Aim with index fingertip landmark 8. The owner showed a relaxed middle finger reaching out from the palm, then a trigger pull toward the palm. Fire once and rearm on returning to that natural rest. The thumb has no trigger role. Preserve mouse mode.
- When pointing toward the camera the resting angle can read about 32°. Keep both the Curl90 angle check and the front view check for inward fingertip movement with increased bend. Test curl shows pull progress. Both pulling and releasing need two frames. The screenshot replay is separate from live webcam feedback. Check Test curl and Practice with the owner before further tuning.
- Aim still has 9% default lift, centre alignment by holding C and arrow-key adjustments.
- Watch for accidental shots on hand reacquisition, missed shots with a rotated wrist, crosshair drift during a pull, first-run tracking and recalibration. Check both arms of the trigger cycle and both hands. Preserve the current working version when experimenting.
- Keep live play and webcam testing in the owner's local Brave browser on Linux. Bind development servers to 127.0.0.1. Keep camera frames local. Do not launch a cloud browser or deploy the game for a local test.
- Preserve the playful fox, countryside birds and pixel scenes. Show the owner samples before finalizing new artwork. Keep reload trials selectable until the owner chooses. Avoid unrelated features during control fixes.

## Development

Read README.md. Use Node 22.12+ with npm ci. Run npm test and npm run build after edits, then npm run offline for a standalone file. Keep source edits in src and tests. Generated output is disposable. Update this handoff if the owner changes direction.

The older docs/original-spec.md captures the initial project request. The later controls above supersede its old trigger and any conflicting art or deployment suggestions. docs/coast and the older Git tags are historical. Older tests using thumb landmarks do not verify Curl90. Keep synthetic input tests separate from camera trials. Report measurements only from runs you actually performed.

When asked to launch the game, start npm run dev -- --host 127.0.0.1 in this folder, use the local URL it prints in Brave and allow the owner to grant camera access. If the current environment is remote, say so and do not imply that a browser opened on the laptop.
