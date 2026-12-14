# Apartment household

Open `household.blend` for the seated portrait or `standing.blend` for the six-second studio loop (frames 1–144 at 24 fps). Each character is a separate collection. The named empties are joint pivots. The coloured meshes, camera and studio lights remain editable. Press Space in the standing scene to preview the motion.

Mia wears the **Medus** outfit in both portraits and the game. The mobile rig groups all five daisies with the `Pullover` pivot so the sweater can gather above her jeans as she walks or sits. Fine knit ribs are only modelled in the studio scenes.

## Build from the repository root

These commands use Blender 5.3. On macOS the executable is usually `/Applications/Blender.app/Contents/MacOS/Blender`.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/3d/household.py -- final
blender -b --factory-startup --python-exit-code 1 -P scripts/3d/household.py -- standing final
blender -b --factory-startup --python-exit-code 1 -P scripts/3d/household.py -- mobile
node scripts/check-household.mjs
```

The first two commands replace the corresponding Blender scene and generate an ignored PNG preview alongside it. Save manual edits separately before rebuilding. Omit `final` for quick stills in `HOUSEHOLD_REVIEW` (defaults to `/tmp/bp-house`).

The mobile build uses the same procedural source, reduces the fleece and seam detail and merges meshes by joint using vertex colours. It writes three animated characters and one shared `props.glb` under `assets/3d/household`. Each character has a single 60 fps timeline with keys every third frame.

The mobile adults have a separate chest, shoulder and wrist pivots. Import the GLBs at 60 fps to inspect a full stride in place. For a ground-contact review, translate the root along glTF +Z (Blender −Y) by the stride in `constants/household-gaits.json`. Alex and Mia always walk indoors, including when carrying objects. The run clip remains available in the models. The jump includes its own vertical motion.

The Blender exporter and the native player share the frame ranges in `constants/household-clips.json`. The app positions the shared props using `utils/household-props.ts`. Rebuild the mobile models after changing the ranges, poses or props. The exporter keeps both ends of constant keyframe runs to reduce file size.

## Everyday life

- `utils/household-day.ts` selects stories using the game clock. Shared meals and borrowing a book span several scenes. A short action history and a daily coffee allowance live in memory while the apartment is mounted.
- `utils/household.ts` resolves stops against the current furniture and plans walking routes through the apartment. An inaccessible or missing fixture can change the activity.
- `utils/household-motion.ts` samples the clips, coordinates mealtimes and fetch, and places readers on sofa cushions. The return to the shelf uses the pickup clip in reverse. The bath scene uses a steam and bubble screen over the clothed model.
- `NativeHousehold` only runs in the native shared apartment. Camera moves preserve the current story. Editing and backgrounding pause playback. Reduced motion keeps the figures still. Props and the dog's ball are visual and do not consume inventory or create save entries. The cat keeps its existing controls.

Run `node scripts/check-household.mjs` to check the baked motion, verify walking speed on long approaches to greetings and jumps, and play stories in a furnished apartment. Morning starts in the kitchen. The conversation after breakfast and the one at 14:00 include a wave. The greeter alternates by day. During continuous play the residents may first finish the previous activity.
