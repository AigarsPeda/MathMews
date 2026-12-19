# Apartment household

Open `household.blend` for the seated portrait or `standing.blend` for the six-second studio loop (frames 1–144 at 24 fps). Each character is a separate collection. The named empties are joint pivots. The coloured meshes, camera and studio lights remain editable. Press Space in the standing scene to preview the motion.

Mia wears the **Medus** outfit in both portraits and during the day in the game. The game exports separate `Pullover` and `Blazer` surfaces on the chest. Each top, including the night variant, has a stride and a seated fold for each leg and a fifth shape for the lower back during bends. The collar stays fixed while the hem, petals and fastening move together. Export dense shape keys for Filament on iOS. The player in `utils/native-household-cloth.ts` reads the thighs after foot placement and lets the knit settle a little more slowly than the jacket. Fine knit ribs are only modelled in the studio scenes.

## Build from the repository root

These commands use Blender 5.3. On macOS the executable is usually `/Applications/Blender.app/Contents/MacOS/Blender`.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/3d/household.py -- final
blender -b --factory-startup --python-exit-code 1 -P scripts/3d/household.py -- standing final
blender -b --factory-startup --python-exit-code 1 -P scripts/3d/household.py -- mobile
node scripts/check-household.mjs
node scripts/check-household-poses.mjs
node scripts/check-household-bedtime.mjs
```

The first two commands replace the corresponding Blender scene and generate an ignored PNG preview alongside it. Save manual edits separately before rebuilding. Omit `final` for quick stills in `HOUSEHOLD_REVIEW` (defaults to `/tmp/bp-house`).

The mobile build uses the same procedural source, reduces the fleece and seam detail and merges meshes by joint using vertex colours. It writes three animated characters and one shared `props.glb` under `assets/3d/household`. Each character has a single 60 fps timeline with keys every third frame.

The mobile adults have a separate chest, shoulder and wrist pivots. Import the GLBs at 60 fps to inspect a full stride in place. For a ground-contact review, translate the root along glTF +Z (Blender −Y) by the stride in `constants/household-gaits.json`. Alex and Mia always walk indoors, including when carrying objects. The run clip remains available in the models. The jump includes its own vertical motion.

The Blender exporter and the native player share the frame ranges in `constants/household-clips.json`. The app positions the shared props using `utils/household-props.ts`. Rebuild the mobile models after changing the ranges, poses or props. The exporter keeps both ends of constant keyframe runs to reduce file size.

In the apartment, `utils/household-steps.ts` fits whole steps to each walk. The two-step `turn` and `turnCarry` clips use a quarter turn in Blender. The player scales the angle and reverses the clip for the opposite direction. After each blend, `utils/native-household-legs.ts` solves the legs against the planned footprints. The book and rest clips expect the root to travel back over two steps and then descend to the cushion. Use `residentPoint` when reviewing those clips outside the player.

The visible actor and carried props share the same lift over rugs. During sitting the pelvis transfers its weight to the cushion while the shoes sample the rug separately. `handTargets` in `utils/household-props.ts` defines the grips on each prop. `utils/native-household-arms.ts` converts them to chest space, adjusts the reach and solves the elbows using each model's segment lengths. For low shelves it deepens the squat and plants the feet again. Preview these corrections in the native apartment as they depend on furniture placement.

`node scripts/check-household-poses.mjs` samples both exported models at 60 Hz with simulated Filament transforms. It checks floor contact during bends, turns, interruptions and sitting, rug edges, wrist positions during pickups and set-downs, spoon contact during cooking, serving and eating, both hands at the sink and bristle placement at the lips.

`node scripts/check-household-bedtime.mjs` checks the exported limb meshes against the sliding drawer panel and replays the climb, lie and wake sequences in the furnished bedrooms at 30 Hz. Morning playback starts with a dedicated six-second `wake` clip. Keep the pelvis on the mattress while sitting up. During each subsequent push, `residentPoint` moves the hips while `handTargets` holds both palms at fixed points. With a clear route, turn toward the resident’s own side. If that side is blocked, use short pushes toward the foot of the bed. The last two seconds use the forward dismount from `rest`. Match its ankle roll and palm positions at the join and check the landing with the rug in place.

The duvet uses two dense morph targets. `Folded` gathers the fabric beside the sleeper and `Raised edge` lifts the inner seam during the pull. Follow `utils/household-bedtime.ts` for fixture selection and outfit phases and `utils/household-props.ts` for hand and cloth targets.

The fridge check samples both actors at 30 Hz with all five models, both hinge sides and extra cabinet heights. It measures joint clearance against the moving door, checks the pulling hand against the handle and keeps the carried bowl clear of the swept area. Run `node scripts/check-fridges.mjs` to check the native hinge callback and the saved manual opening.

## Everyday life

- `utils/household-day.ts` selects stories using the game clock. Shared meals and borrowing a book span several scenes. A short action history and a daily coffee allowance live in memory while the apartment is mounted.
- `utils/household.ts` resolves stops against the current furniture and plans walking routes through the apartment. An inaccessible or missing fixture can change the activity.
- `utils/household-routine.ts` gives each adult their own sequence of errands. One can pick up, use and return an item while the other is still walking. A partial scene change preserves the continuing actor's route, stride, pose and prop. A free adult can use a nearby shelf, seat or unreserved item when there is time. A shared meal, conversation, catch or single-file passage still has explicit meeting points.
- `utils/household-motion.ts` samples the clips, coordinates mealtimes and fetch, and places readers on sofa cushions. The return to the shelf uses the pickup clip in reverse. The bath scene uses a steam and bubble screen over the clothed model.
- At a hinged fridge, each resident waits on the handle side, steps in after the door opens and steps back out before it closes. The door, footsteps and bowl transfer share one clock. A free hand pulls a reachable handle. With both hands carrying the bowl the door opens automatically.
- `NativeHousehold` only runs in the native shared apartment. Camera moves preserve the current story. Editing and backgrounding pause playback. Reduced motion keeps the figures still. Props and the dog's ball are visual and do not consume inventory or create save entries. The cat keeps its existing controls.

Run `node scripts/check-household-layouts.mjs` to test both adults against the ten sofa variants at four sizes and four rotations. It checks cushion contact, toe and heel clearance, access around tables, and two people sharing a narrow approach. For a high cushion the planner reserves space for the palms. The person steps back, bends the knees, pushes up and lets the shins hang. The feet reach for the floor before the knees absorb the landing. The right hand keeps hold of a book during both transfers. A reachable lower seat takes priority. A blocked cushion or one above arm reach still requires another seat. The test samples both transfers on all 60 high combinations in the 320-case matrix.

Run `node scripts/check-household.mjs` to check the baked motion, verify walking speed on long approaches to greetings and jumps, and play stories in a furnished apartment. Morning starts in the kitchen. The conversation after breakfast and the one at 14:00 include a wave. The greeter alternates by day. During continuous play the residents may first finish the previous activity.

The day check advances the game clock from 06:00 to night in three furnished kitchens and also covers the 09:00 launch. It tracks pauses across scene changes. The time budget counts the part of each wait beyond two seconds, including small gestures, and divides it by elapsed daytime. At least 96% of the day must fall outside that excess. The check also limits continuous inactivity to three seconds and any wait including gestures to ten seconds. These measures describe scheduling. Judge motion quality separately in close-up playback.

The diners share a start condition at the island. Each follows a separate sequence of reaches, bites and pauses in `mealTiming`. The first diner changes with the day and meal. Alex tastes his portion while Mia brings hers. He gathers the spoon at his own plate while she clears the island. Food consumption follows completed lifts, including that early taste. The spoon stays in the hand between bites while the clip reverses. Keep the glance inside the pause at the plate so the spoon tip still meets the lips.

Quiet poses keep their own time across errands. The renderer turns the head towards the other person or a nearby animal and lets the shoulders and free hand follow. Grip and foot placement still use the same physical targets. A long approach by one resident can extend the active middle of the other's reading or work. The entrance, exit and prop transfer each play once.

## People, pets and shared scenes

The player samples upcoming bends against the projected motion of the cat, Maple and the other resident. A crossing reserves the leading side of the animal. The new route starts at a future foot contact. An occupied seat triggers a fresh seat search while retaining the book and its owner. If a lane is blocked, the resident brakes and waits for room. A pair of evening rest jobs on the same sofa triggers a seated exchange. The second person follows after a short delay.

The following interfaces keep character presentation and task selection independent.

- `useHouseholdActor` loads the same character for a room or a standalone scene. A `HouseholdOutfit` selects a compatible GLB, garment surface and relaxation time. Keep the rig names, clip timings and four garment targets consistent across variants.
- `queueHouseholdTask` returns the updated schedule. Feed it to `nextBeat` after the current scene. Requests wait behind outstanding jobs and item returns. A task for both people can request a conversation or a shared rest.
- `reactionPose` samples the existing jump, wave, talk and look clips for feedback or a short performance. Time is in seconds. Pass its sample to animation zero on the standalone model. Reduced motion resolves immediately to a still pose. Future game events can sequence these beats without changing apartment inventory or advancing the story.
