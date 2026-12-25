# Build and ship a result scene

## Plan the framing

Choose a shot from the [stage index](../../../../prototypes/characters-2d/README.md). Work in a copy. Multi-shot files use global frame numbers. Generated scenes start at 1. Keep the final beat still long enough to show on the result sheet. Set the poster on a readable action or exchanged look so the interaction survives Reduce Motion.

| Study | Check in the app |
| --- | --- |
| `alekss-mija` | Each character takes a turn. In the close-up, the bottom edge fades into the sheet along a shallow curve. |
| `dod-pieci` | Both palms meet at the same height on frames 144–147. Keep both pairs of shoes in view. |
| `majiens` | Mija sees Maple first. Maple follows her wave with a paw a little later. Keep the paw clear of the ear and tail. |
| `kepa` | In profile, keep the near sleeve clear of the chest and the paw resting on the open palm during the weight transfer. |
| `glasts` | Let the cat lean into each stroke. Check that the wrist clears the ears and the sleeve leaves Mija's eyes and smile visible. |
| `vaze` | The flower tip stays inside the frame through the fall. The line appears after the impact. |
| `bumba` | The ball has a contact shadow. Both eye lines follow the same bounce before the animals look at each other. |

## Walking in a shot

Use [Martinsen's walk breakdown](https://www.animationmentor.com/blog/tutorial-animating-human-walk-cycle/) for posing and [this stylized example](https://www.animationmentor.com/blog/tutorial-animating-sneak-walk-cycle-with-personality/) for changing the intent of a step. Mark successive landings of the same shoe. A cycle normally contains two steps. Translate reference times into the shot's actual exposure map. Reserve time for starting, slowing and settling when the shot includes them. At a passing pose, use the supporting knee, hip level and silhouette to distinguish the two legs. Delay the free wrist after its shoulder and keep a gripping hand on its handle.

1. Choose a ground reference. In a stationary shot with a visible floor, track the loaded heel, flat sole and toe in stage coordinates. In a tracking shot subtract the apparent ground motion first. For a transparent shot with no fixed background, document the implied ground speed and compare the foot with a rolling wheel, shadow or another moving reference. A shoe moving across the frame alone cannot establish sliding.
2. In [serija.py](../../../../prototypes/characters-2d/ikdiena/serija.py), inspect `build_taksometrs` for Mija pulling the cart. Check `phase`, `stride`, root travel and wheel rotation together. A rolling wheel covers radius × angle in radians relative to the ground. Account for heading and projection. The shot has its own stage units and camera. Keep the apartment's metre-based contact offsets and movement planner out of this rig.
3. Use `pants`, `humanbody`, then `foot` for each leg. The foot helper targets the ankle. A rotated shoe needs an offset to hold the active sole edge still. If the leg reaches its limit, revise the hip path or step and remeasure the mesh. Check for compression or separation of the trouser cuff and sock. Inspect the handheld prop, heel and shadow at every contact, including frames after retiming.
4. `review_pose.py --planted` assumes both shoes are flat and stationary for the entire interval. For a walk inspect each support window separately, including the moving pivot at heel lift. Review the final WebP at normal speed and half speed. For a loop compare position and velocity across the join and avoid displaying the same endpoint twice. Preserve intentional holds in a one-shot.

## Build a new everyday scene

Use [serija.py](../../../../prototypes/characters-2d/ikdiena/serija.py) with the **original** [Pilnā augumā](../../../../prototypes/characters-2d/pilna-auguma/pilna-auguma.blend) file. The generator clears its input animation in memory. An optional output directory saves a separate Blender timeline containing controls, animals and props. Run `cafe-cast.py` to attach the people when rendering it. Reopening the generated file as the source would lose the shared rig setup.

1. Pick a stable lowercase ID. Add a `build_<id>()` beside a related shot and register it in `builders`. Choose the outcome and speaker from the table below. Plan a visual setup, action and delayed response that work with captions hidden. Look at adjacent scenes for pose, pace and cast variety.
2. Build props under `root()` once. In the per-frame callback use `setScene(chars, cameraWidth, cameraCenterZ, prop)`. A, M, D and K stand for Alekss, Mija, Maple and the cat. X runs across the frame, Z points up, negative Y is closer to the camera. Angles in the pose helpers are degrees. Use `at(t, frame, value, ...)` on independent channels. Call `mark(title, frameCount, callback, (frame, beat), ...)` to bake and label the shot.
3. The cast script bends each trouser leg at the knee. Drive the hips with `humanbody`, then solve planted feet with `foot` or `seated_feet`. See `build_snauda` for the different hip offsets. In `build_gramata`, hands drive the book. Update the view layer before reading a moving control with `gpos`. Use `animal` for seated pets and adjust their support and shadow together.
4. Save the editable change in the builder. Test the first, contact, extreme and last poses, then play the entire export. Keep the generated blend, raw frames and trial exports in scratch. For shared multi-shot timelines, retain the edited Blender source and preserve neighboring shots.

From the project root, this example rebuilds the reading scene. Use Blender and FFmpeg on PATH or set `BLENDER` and `FFMPEG`. Substitute the correct ID, last frame, poster and review poses from the index. The optional `--planted` checks both shoes over **every** frame between the first and last requested pose. Use it only for actors whose soles are planted on the zero-height floor for that interval. Omit it for running, jumps and close-ups.

```sh
scratch=$(mktemp -d)
base=prototypes/characters-2d
helpers=.agents/skills/brainpet-2d-animation/scripts
"${BLENDER:-blender}" -b "$base/pilna-auguma/pilna-auguma.blend" --python-exit-code 1 \
  --python "$base/ikdiena/serija.py" -- gramata "$scratch"
"${BLENDER:-blender}" -b "$scratch/gramata.blend" --python-exit-code 1 \
  --python "$base/cafe-cast.py" --python "$helpers/review_pose.py" -- --frames 1 64 83 112 --planted M --out "$scratch/review"
"${BLENDER:-blender}" -b "$scratch/gramata.blend" --python-exit-code 1 -P "$base/cafe-cast.py" -o "$scratch/frames/####" -a
node "$helpers/pack_scene.mjs" --frames "$scratch/frames" --range 1-112 \
  --still 83 --id gramata --out "$scratch/sample"
```

## Time the shot

Before packing a shot add its ID to [timing.js](../../../../components/puzzle/result-scenes/timing.js). Use a sequence of local frame numbers and exposure times in milliseconds, starting at frame 1. Keep keys in ascending frame order. Allow at least 20 ms per frame for mobile playback. For example, `[1, 42, 12, 23, 19, 40]` accelerates towards frame 12 and eases off by frame 19. The last exposure holds through the last frame. Choose the keys from the action in this shot.

The Blender stage uses 30 fps for authoring. The packer writes variable WebP durations and the app derives speech, replies, follow-ups and replay from the same cumulative times. For a timing-only revision, run `node .agents/skills/brainpet-2d-animation/scripts/retime_scene.mjs "$scratch/sample/bumba.webp"` from the repository root on a copy named after the scene. This updates frame durations in place without re-encoding pixels. Review that copy before replacing the shipped clip. Compare the fastest action and the held pose at full speed, then inspect contact at half speed.

## Export

For an existing shot featuring either person, run `node prototypes/characters-2d/render-reactions.cjs "$scratch" dod-pieci` from the project root, substituting the scene ID. Use `--all` in place of the ID for all human shots. This applies the current faces, matches the original timing, checks decoded frames and writes the animation and poster to `$scratch/media`. For a new human scene, add its source range and poster to that script when integrating it. Use [the separate loading export](../../../../prototypes/characters-2d/loading/README.md) for the intro and idle loop. The manual steps below are useful when authoring a new shot.

Use Film → Transparent, PNG RGBA and 30 fps. In the original close-up stage hide the `Fons ·` objects throughout the render, including keyed visibility. Retain the separate contact shadows. Render one complete shot without crossing a cut. Run this example from the repository root with Blender and FFmpeg on PATH, or set `BLENDER` and `FFMPEG` to their executables.

```sh
scratch=$(mktemp -d)
stage=prototypes/characters-2d/pilna-auguma/pilna-auguma.blend
"${BLENDER:-blender}" -b "$stage" --python-exit-code 1 -P prototypes/characters-2d/cafe-cast.py -o "$scratch/####" -s 103 -e 204 -a
node .agents/skills/brainpet-2d-animation/scripts/pack_scene.mjs \
  --frames "$scratch" --range 103-204 --still 145 --id dod-pieci --out "$scratch/sample"
```

[pack_scene.mjs](../scripts/pack_scene.mjs) reads consecutive four-digit PNGs and writes one single-play WebP and a matching transparent still. It overwrites that ID in the chosen output directory. FFmpeg needs the `libwebp_anim` and `libwebp` encoders. For original full-body shots keep 640 × 640, use `--crop 640:400` for `bumba` and `vaze` and `--crop 640:480` for `kepa` and `glasts`. Keep the full 640 × 480 frame from the series generator. Check the extreme poses before cropping a new shot.

For the [everyday stage](../../../../prototypes/characters-2d/ikdiena/ikdiena.blend), render 768 × 432 frames. Use `--range 116-235 --still 222 --id kopbilde --bust` to cut the same curved lower edge as the original close-ups. Use the same flag for `pavada`. Keep the complete frame for the parcel and toaster.

## Connect and verify

The [catalog](../../../../components/puzzle/result-scenes/catalog.ts) drives both the game and gallery. [PlaySession](../../../../app/play.tsx) supplies the outcome. One scene plays per event. Checkpoint and puzzle feedback is compact. A full-size gallery preview alone cannot validate those layouts.

| Moment | Gameplay trigger |
| --- | --- |
| `outOfLives` | No lives remain, including losing the last one to a timeout. |
| `retry` | Timer expires, including while a result sheet is already open. |
| `encouragement` | Every second accepted mistake on the same puzzle with lives remaining. Stop when the player edits. |
| `streak` | First correct answer advancing the local day to an eligible streak. Set `streakDay` and use `exactDayOnly` when the art shows a fixed number. |
| `challenge` | The active attempt completes. On the ten-task path the untimed challenge ends at step 8, the timed one at step 10. |
| `level` | The last task completes the level. |
| `recovered` | Solved after one or more mistakes. |
| `milestone` | Every third task within the level. |
| `solved` | Other correct answers. |

The correct-answer rows are in priority order. A milestone streak can replace the art at level or challenge completion. Preserve the actual result title, rewards, explanation and navigation. Only mounted live results advance the session rotation. A replay, clock tick, preview or trial must not consume the next variation.

1. After review copy the matching clip and poster to [media](../../../../components/puzzle/result-scenes/media/). Register the two literal require paths, inclusive `frames`, `moment`, `speaker` and exported `aspectRatio` (default 16/9). Keep `animation` lazy. `fullBody` and `everyday` are extra gallery filters. When adding a new streak day, extend the milestone checks in [check-result-scenes.mjs](../../../../scripts/check-result-scenes.mjs).
2. In lv, en and ru add the gallery title at `developer.resultScenes.names.<id>`. Gameplay text lives at `resultScenes.speech.<id>`. Use `solo`, `left`, `center` or `right` to position the bubble. An `exchange` starts on the right, with the left actor answering under `<id>-reply`. A single speaker can replace a line under `<id>-follow-up`. A leading ellipsis continues the first phrase on the still. For `silent`, provide `resultScenes.descriptions.<id>` for screen readers and omit speech and cue fields.
3. `speechFrame`, `replyFrame` (default 40) and `followUpFrame` are local and one-based. Convert a global beat with `global - first + 1`. For example, the high five on frame 144 of a shot starting at 103 is local frame 42. Check the actual variable durations in `frameTimes()` and leave time to read the response before the final hold. The first line normally fades in over 175 ms. For a short sound, set `speechFadeMs` so it becomes legible during the gesture. In `marite`, frame 68 and 85 ms bring “Apčī!” to full contrast by frame 71.
   - Android uses the decoded frame clock for every animated scene. On iOS, set `framePlayback: true` if dialogue or replay overtakes the action. Check [FramePlayer](../../../../components/puzzle/result-scenes/FramePlayer.tsx) on first play and replay. It reads the same WebP and advances the clock with the decoded image. Verify that it holds the last frame, waits for a tap and returns to the first image without a blank flash. Check the system image fallback separately.
   - On Android compare the first and last visible words with the translation after a cold launch and a replay. Check both single and paired bubbles. A line can lose a word even when the accessibility label and cue timing are correct. Include [the Android checks](../../../../prototypes/characters-2d/parbaude-android.md) when testing changes to the player.
4. Run `node scripts/check-result-scenes.mjs`, `node scripts/check-puzzle-replay.mjs`, `node scripts/check-locales.mjs` and `npm run typecheck`. Check the selected outcome in normal play with developer mode off. In the `result-scenes` gallery, inspect the still, full playback, replay, narrow layout, translated bubbles and Reduce Motion with manual play. Check Continue during motion. If Metro displays cached art, restart the app and confirm the current export is actually visible.
5. Apply the [seven review criteria](../SKILL.md#score-every-animation-before-delivery) to the final clip. Report tested platforms and distinguish simulator observations from automated checks.
