---
name: brainpet-animation
description: Create, refine, or diagnose BrainPet’s 3D cat animations in Blender and native Filament playback, including hesitant steps, gait changes, paw contact, turns, jumps, expressions, care actions, puzzle reactions and clip transitions. Exclude unrelated UI animation.
---

# BrainPet cat animation

Work from the repository root. Read the relevant section of `docs/cat-animations.md`. Start with [Room gait and jump review](../../../docs/art/cat-motion-study.md#room-gait-and-jump-review-13-december-2026) for the references and the current measurement method. Older reviews record past experiments. Check the current source, shipped GLBs and working tree before changing generated assets.

## Study the movement

- Match the reported angle, scale and task. Capture the old motion before editing when possible. Watch a complete journey at game speed at phone size, then inspect contact, passing, full extension and the transition frames in profile. Compare the same route, camera, scale and start heading after the change.
- For walks, use [Steve Cady’s illustrated blocking example](https://www.animationmentor.com/blog/how-to-animate-quadruped-walk-cycles-with-a-jurassic-world-animator/) to separate the shoulder and hip passes. For runs, compare collection and extension against [Muybridge’s cat sequence](https://www.loc.gov/pictures/item/98514094/). Use feline observations for footfall timing. A dog tutorial can illustrate posing and toe roll.
- Keep the original BrainPet silhouette and rig. Follow the [Little Kitty, Big City animator’s example](https://www.gamedeveloper.com/art/deep-dive-how-little-kitty-big-city-rejects-realism-to-achieve-authenticity) of checking the whole curve through the moving character. A glance or ear can signal intent, the body transfers weight, then the tail finishes. Leave quiet intervals. Use playful references such as Animal Jam 3D for readability. Tune exaggeration by what survives the room camera and the character’s proportions.
- When researching a new behavior, link the relevant example or primary source in the study, identify the observation and explain which game parameter or test it informed. Separate measured animal behavior from artistic settings.

## Locate the cause

- **Baked pose or deformation.** Trace the exported GLB through `scripts/3d/game_cat.py`. The native walk, trot and run call `cat_gaits.pose_gait` after the shared controls in `cat_model.py`. Check the compact crawl and rubbing clips separately. Use `cat_acting.py` for performances and `puzzle_reactions.py` for puzzle feedback.
- **Only visible in the room.** Start at `components/pet/native/NativeCatActor.tsx` and follow the affected blend, placement, expression or spine adjustment into `utils/native-cat-*.ts`. Compare the displayed pose with the same phase of the baked clip. Measure slide relative to the floor or in the moving support’s local frame. Backward paw motion in a stationary loop is expected.
- **Activity timing or interruptions.** Inspect `utils/room-activities.ts` and `constants/cat-room-motion.ts`. Preserve completion from visible playback across pause, replacement and Reduce Motion. Keep care rewards synchronized with successful actions. For bites, check `constants/cat-meal.json`.

## Shape the movement

- **Hesitant or shuffling walk.** Count successive landings of the same paw. Measure distance and time per cycle, separating launch, cruise, bends, braking and supported pivots. On a straight, cycle time equals stride divided by speed in rig units. Compare the real gait with the requested maximum. Check `catCurveStride`, `catLaunchStep`, `gaitContacts` and `gaitSwings` for short steps or extra corrective lifts. A release carrying a contact offset into a natural swing is different from an extra step.
- **Nearby targets and rugs.** For a short direct move from rest, follow `catRepositionPaw` through the return to idle. Look for each paw moving once to its final position. Check that pose recovery does not erase the first lift. At a rug edge inspect each pad against its own support, especially the first step after a landing.
- **Stride changes.** Native navigation owns translation, heading and jump height. Match planted travel to `constants/cat-gaits.json` in fore L/R, hind L/R order. Blender forward is −Y and room forward at zero yaw is +Z. Keep the distance phase continuous when changing stride. Match incoming contacts on a gait switch. Check shoulder reach, knee bend, same-side mitten clearance, opposite leads, first and last steps and the loop seam. Check the exported clip and the runtime correction together.
- **Jumps.** Compare an ascent, a drop and a level hop in profile. Start with the head, chest and pelvis as in [Daniel Fotheringham’s quadruped method](https://danielfotheringham.com/quad-blog-beta/method/five-step-quadruped-method/). Inspect the slope and speed of that line across lift-off and first contact. The torso should carry through a contact while the loaded pad stays still.
- **Direction matters.** A climb lifts the chest, drives from the hind legs and briefly folds the paws. A [drop from a platform](https://pubmed.ncbi.nlm.nih.gov/6832259/) can lead with one foreleg. Reach down while the hips stay high, then absorb on both forelegs before the hindquarters land. Check the [jump references and traces](../../../docs/art/cat-motion-study.md#jump-direction-and-weight-transfer-13-december-2026). Check a resting exit and a walking exit.
- **Jump implementation.** Inspect the baked controls in `game_cat.py`, then the height-dependent torso and pad targets in `utils/native-cat-jump.ts`. Use `constants/cat-jump.json` for contact windows. Keep pose retiming inside flight and preserve the physical clock for collisions, supports and completion. Direct furnishing jumps and obstacle traversal have different paths. Check the actual rig on a small seat when changing duration or planned landing yaw.
- **Play and reactions.** Use `scripts/3d/cat_playful.py` and the daytime planner. Leave clearance for each prop and limb. Keep gestures interruptible at safe poses, let the last tap win, and preserve sleep, hunger, pause and Reduce Motion. Check spontaneous and player-triggered playback. Drive soft surfaces, leaves and hanging parts from contact and check near misses.
- **Clip changes.** Check loop position and velocity at the seam. End one-shots in a compatible pose. Register new actions in `scripts/3d/clips.json` as `[frameCount, fps]` and room one-shots in `ROOM_ONE_SHOT_CLIPS`. Trot and run take their clip entries from `cat-gaits.json`. Match action and NLA names to clip IDs. Preserve the 60 FPS bake and prop visibility scale keys.

## Verify the result

Choose checks for the changed behavior. Run commands from the repository root.

| Change | Focused checks |
| --- | --- |
| Gait, cadence or paw placement | `node scripts/check-cat-gaits.mjs --poses` and `node scripts/check-cat-stepping.mjs --all-skins` |
| Curves, pivots or redirects | `node scripts/check-cat-turning.mjs`, `node scripts/check-cat-fluid-motion.mjs` and `node scripts/check-cat-command-motion.mjs` |
| Jump, trajectory or departure | `node scripts/check-cat-locomotion.mjs`, `node scripts/check-cat-jumps.mjs --poses` and `node scripts/check-cat-landing-walk.mjs` |
| Acting or follow-through | `node scripts/check-cat-expression.mjs` or `node scripts/check-cat-spine.mjs` |
| Transitions or meals | `node scripts/check-cat-clip-handoffs.mjs` or `node scripts/check-cat-meals.mjs` |
| Rig or exported skin | `node scripts/check-native-cat-skin.mjs` |
| Autonomous play or contact reactions | `node scripts/check-cat-playful.mjs` |
| Room activity integration | `npm run animations:check` |

For authored changes, follow the cat rebuild in `assets/3d/README.md`. Preserve manual work in the editable orange rig, cat GLBs and related stills. Keep clip IDs and timings consistent across all three coats. Runtime-only fixes can use the existing GLBs.

For a fixed jump profile, capture before editing with `dir=$(mktemp -d)` and `node scripts/check-cat-jumps.mjs --baseline --profile="$dir"`. Render with Blender using `--background --python-exit-code 1 --python scripts/3d/render-cat-jumps.py -- --profile="$dir"`. Repeat in a fresh directory without `--baseline` after editing. Each directory pairs the orange GLB with its actual actor matrices. Play each sequence in `frames/` at 30 FPS. Look at normal speed first, then slow it down. Run the full jump tests separately.

For the wider jump comparison, `node scripts/check-cat-jumps.mjs --baseline` uses fixed temporary filenames. Copy the original orange GLB to `/tmp/brainpet-jump-baseline/cat-orange.glb` before rebuilding, as expected by `render-cat-jumps.py -- --before`. For gait comparisons, save the previous poses and renders before repeating `--poses`. Regenerate matrices from the exact GLB under review because prop bone names can differ across exports.

Run Blender with `--background --python-exit-code 1 --python scripts/3d/render-cat-gaits.py -- --runtime`, then `python3 scripts/3d/compare-cat-gaits.py` with Pillow. For baked skin and pose checks use Blender with `--background --python-exit-code 1 --python scripts/3d/review-native-cat.py -- --output="$(mktemp -d)" --motion` to keep disposable review frames outside the repository.

With a booted iOS development simulator and Metro on port 8081, `node scripts/native/capture-real-cat.mjs --only locomotion,sofa --out "$(mktemp -d)"` exercises the room renderer, installs a temporary QA route and relaunches the test app. Inspect footage and contact sheets. State what ran in the actor harness, Blender and simulator, and any gaps. Remove disposable review media after testing.
