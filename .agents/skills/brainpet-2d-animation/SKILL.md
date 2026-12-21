---
name: brainpet-2d-animation
description: Create, refine and review BrainPet's textured 2D character animations and between-puzzle reactions for Alekss, Mija, Maple and the orange cat, including Blender renders, poses, facial expressions and paw motion. Use for 2D previews and staging. For native room animation and shipped GLBs use brainpet-animation.
---

# BrainPet 2D reactions

Work from the repository root. Read the [shot index](../../../prototypes/characters-2d/README.md) for the latest editable source, frame ranges and earlier cuts. Use a copy for experiments. Keep the existing game assets and the comparison version intact when making a prototype.

## Match the cast

Inspect the original reference sheets for the actors in the shot. Compare their silhouettes at equal head height in front, three-quarter and profile views. The reference sheets are stills for proportions and materials. Exclude any captured interface marks from the art.

- [Cat](../../../prototypes/characters-2d/references/cat.png) — a gently rounded forehead between upright triangular ears, softly curved cheeks narrowing to the chin, white blaze and socks, red collar with a small bell. Keep short, fine, straight ginger fur with irregular length and direction. Preserve the tabby markings. Watch for a flat chin, square cheek corners and a hard strip of colour below the jaw.
- [Maple](../../../prototypes/characters-2d/references/maple.png) — rounded crown, compact muzzle, small dark eyes nestled within dense apricot curls and ears hanging down the cheeks. Check that the nose and muzzle leave both eye lines readable. Use gaze, brow angle and asymmetric ear movement to distinguish uncertainty, listening and relief. A wag alone is ambiguous.
- [Alekss](../../../prototypes/characters-2d/references/alex.png) — dark cap with attached brim, round cream-rimmed sunglasses, dark suit and knit collar. Check the cap in profile.
- [Mija](../../../prototypes/characters-2d/references/mia.png) — dark bob, gold hoops, round glasses, honey knit with daisies and cuffed denim. Check the hairline, earring clearance and the sweater neckline in a nod.

Preserve the quiet, warm, tactile style across ages. Prefer a diffuse key, subtle rim light and contact shadow. For a new 2D drawing match the same volumes and texture scale. Use jointed or separately drawn poses where the silhouette changes. Avoid warping one finished still across a turn.

## Direct a reaction

Choose one readable response to the puzzle result. Let one actor notice, then the other respond after a short pause. Give the first and last poses enough time to read on a phone. Keep the response visible with sound off and without text, stars, hearts, sparkles or confetti. For pacing, the exchange of looks in [Alekss and Mija](../../../prototypes/characters-2d/locitavas/alekss-mija.mp4) is a useful reference.

- Turn from the base of the skull. The shoulders follow. Check the jaw flowing into the neck, skin entering the collar, compressed fur under the strap, and the bell staying attached. Test a held tilt and the return. When two actors touch, inspect the approach, contact, hold and release.
- For a hop, begin with a weight-bearing stance. Plan chest and pelvis paths separately. Bend elbows and hocks, keep toes planted through the push, and hold limb lengths and paw volume through flight. Keep a slight offset between the front paws. Reach for the floor, plant, then let the shoulders absorb the landing. The tail follows the transfer of weight. Avoid stretching the whole character or interpolating a seated silhouette into flight.
- Watch the result at normal speed and phone size first. Check the pose either side of contact at half speed and step through any apparent sliding. If a paw disappears only in the shot, inspect overlap and camera angle before changing anatomy. For feedback, show the revised motion alongside the prior cut at the same time and scale when practical. Describe visible issues and the tests performed. A numerical self-rating is subjective.

## Reuse the 2D stage

The [editable stage](../../../prototypes/characters-2d/locitavas/locitavas.blend) uses orthographic Blender shots at 30 fps. In a working copy, use the timeline markers and preserve hard cuts. Each actor has a position, body and head control. The cat has separate standing and seated meshes sharing the same face controls. Key visibility in both viewport and render. For jumps use the standing mesh with the armature `K · Lēciens`. Its three-bone chains drive the four legs, including the toe blocks. Inspect poses in the camera before exporting. Use the existing 1280 × 720 framing unless the target specifies another size.

The helpers below use the object names in this stage. Run Blender in a separate background process. Set `BLENDER` to the executable if it is outside PATH. On macOS a typical path is `/Applications/Blender.app/Contents/MacOS/Blender`.

```sh
stage=prototypes/characters-2d/locitavas/locitavas.blend
helpers=.agents/skills/brainpet-2d-animation/scripts
review=$(mktemp -d)
"${BLENDER:-blender}" --background "$stage" --python-exit-code 1 \
  --python "$helpers/review_pose.py" -- --actor K --body \
  --frames 91 95 101 109 110 112 --views shot side reverse --out "$review"
"${BLENDER:-blender}" --background "$stage" --python-exit-code 1 \
  --python "$helpers/review_jump.py" -- --frames 81 144 --trace
```

[Pose review](scripts/review_pose.py) writes PNGs into a fresh output directory. Frame numbers are global. For a head review omit `--body` and use e.g. `--actor D --frames 1 43 --views front quarter side`. Actor IDs are A, M, D and K. The `shot` view preserves the full cast. Other views isolate the selected actor. Review both when a pose looks wrong.

[Jump review](scripts/review_jump.py) reads the evaluated skeleton, rigid toe vertices and floor over one ground-to-ground hop. It reports contact windows, bone length change, toe deformation, ground penetration and drift. For the sample hop, front contact ends at 92 and resumes at 109. Rear contact ends at 95 and resumes at 110. These are comparison points for this shot only. Use the new range for a retimed hop. The geometry test cannot detect visual overlap or judge appeal.
