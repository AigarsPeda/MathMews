---
name: brainpet-animation
description: Create, refine, or diagnose BrainPet’s 3D cat animations in Blender and native Filament playback, including gaits, paw contact, jumps, expressions, care actions, puzzle reactions, and clip transitions. Exclude unrelated UI animation.
---

# BrainPet cat animation

Work from the repository root. Read the relevant section of `docs/cat-animations.md` and use `docs/art/cat-motion-study.md` for movement references. Check the current source and working tree before changing generated assets.

## Animation direction

Use Animal Jam 3D as a reference for the rhythm and readability of playful animal gestures. Keep the BrainPet silhouette, original rig, props, poses and timing. Aim for roughly 70% feline mechanics and 30% cartoon emphasis. Treat that ratio as artistic guidance.

- Show intent before action. Point one ear or the eyes first, shift the weight, give the main pose a brief readable hold, then let the tail finish the movement. Leave quiet intervals between accents. Check the head, ears, paws and tail against one another at phone size from the room camera.
- Use soft shoulder travel at a walk and a longer spine arc with a trailing tail at speed. Compress into a jump, open into flight, then absorb weight on the forelegs and hind legs in sequence. Keep the paws supported during exaggeration.
- For autonomous play, use `scripts/3d/cat_playful.py` and the daytime planner. Leave clearance for the full sweep of each prop and limb. Keep gestures interruptible at safe poses, let the last tap win, and preserve sleep, hunger, pause and Reduce Motion rules. Review both spontaneous and player-triggered playback.
- Drive soft surfaces, leaves and hanging parts from contact in the rendered scene. Keep the support and cat synchronized through settling and release. Verify that a near miss leaves the object still.

## Locate the cause

Identify the clip, pose or transition, the supporting surface, and when the problem appears. For a visible defect, capture a baseline at the affected angle and speed before editing when possible.

- **Baked pose or deformation.** Inspect the exported GLB and trace the pose through `scripts/3d/game_cat.py`. Use `scripts/3d/cat_model.py` for shared controls, `scripts/3d/cat_gaits.py` for stride and swing, `scripts/3d/cat_acting.py` for emotional performances, and `scripts/3d/puzzle_reactions.py` for puzzle feedback. Check each module’s axis and paw order before changing offsets.
- **Only visible in the room.** Start at `components/pet/native/NativeCatActor.tsx`. Follow the affected blend, placement, expression or spine adjustment into `utils/native-cat-*.ts`. Compare the rendered pose with the same phase of the baked clip. A paw moving backward in a stationary walk cycle is expected. Measure sliding in world coordinates during stance.
- **Activity timing or interruptions.** Inspect `utils/room-activities.ts` and `constants/cat-room-motion.ts`. Preserve completion based on visible playback, including pause, replacement and Reduce Motion. Keep care rewards synchronized with successful actions. For bites, check the shared contact frames in `constants/cat-meal.json`.

## Shape the movement

- Block the key poses against the cat’s actual proportions. Check the silhouette at game size, then refine timing and arcs. Give reactions a readable lead-in, peak and recovery. Let ears or gaze lead attention, transfer weight through the shoulders and hips, and delay the tail tip behind the base. Check existing runtime offsets before adding a second response.
- Keep locomotion in place. Native navigation owns translation, heading and jump height. Match planted paw travel to `constants/cat-gaits.json` and preserve distance-based phase through gait changes. Inspect toe clearance, lift-off, landing and the first and last steps. Let a loaded foot release before redirecting it.
- For jumps, align on the support before launch. Use `constants/cat-jump.json` for shared timing. Check hind-leg push, gathering, forepaw contact, hind-paw follow-through and compression. Inspect the first step out of a landing as well as a resting finish.
- Check loops across the seam for both position and speed. End one-shots in a pose compatible with the next action. For new clips, register `[frameCount, fps]` in `scripts/3d/clips.json`, keep action and NLA track names equal to the clip ID, and register one-shot room actions in `ROOM_ONE_SHOT_CLIPS`. Preserve the 60 FPS bake for contact accuracy and scale keys used to hide props.

## Verify the result

Choose checks for the changed behavior. Run commands from the repository root.

| Change | Focused checks |
| --- | --- |
| Gait or foot placement | `node scripts/check-cat-gaits.mjs --poses` and `node scripts/check-cat-stepping.mjs --all-skins` |
| Jump or departure | `node scripts/check-cat-jumps.mjs` and `node scripts/check-cat-landing-walk.mjs` |
| Acting or follow-through | `node scripts/check-cat-expression.mjs` or `node scripts/check-cat-spine.mjs` |
| Transitions or meals | `node scripts/check-cat-clip-handoffs.mjs` or `node scripts/check-cat-meals.mjs` |
| Rig or exported skin | `node scripts/check-native-cat-skin.mjs` |
| Autonomous play or contact reactions | `node scripts/check-cat-playful.mjs` |
| Room activity integration | `npm run animations:check` |

For authored changes, follow the cat rebuild in `docs/cat-animations.md` and `assets/3d/README.md`. The generator rewrites `prototypes/cat-model/cat-orange.blend`, cat GLBs and related stills. Preserve manual work before regenerating. Keep the same clip IDs and timings across orange, grey and white. Runtime-only fixes can use the existing GLBs.

Review the shipped GLB with `scripts/3d/review-native-cat.py` in Blender for skin or baked pose changes. For gait comparisons, generate poses with the gait check above, then run Blender with `--background --python-exit-code 1 --python scripts/3d/render-cat-gaits.py -- --runtime` and assemble the sequence with `python3 scripts/3d/compare-cat-gaits.py` (Pillow required). Compare matched frames and playback, including the transition. Report what was tested, what was visually inspected, and any gaps.
