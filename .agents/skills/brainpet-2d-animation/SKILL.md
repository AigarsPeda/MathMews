---
name: brainpet-2d-animation
description: Create, revise and review BrainPet’s textured 2D reactions for puzzles, levels, challenges, mistakes, lives and daily streaks. Use for character acting in Blender, transparent WebP, timed dialogue, gameplay selection and gallery previews. For 3D room animation and GLBs use brainpet-animation.
---

# BrainPet 2D reactions

Work from the repository root. Start with the [shot index](../../../prototypes/characters-2d/README.md). For new everyday scenes use the [series generator](../../../prototypes/characters-2d/ikdiena/serija.py) and [build, export and gameplay guide](references/result-scenes.md). For a revision, use that shot’s original builder or marked timeline. Work in a fresh directory until the candidate passes review. Keep prototypes separate from the playable catalog.

## Match the result screen

The approved look is the live transparent artwork in [ResultScene](../../../components/puzzle/result-scenes/ResultScene.tsx). Compare the [glance](../../../components/puzzle/result-scenes/media/alekss-mija.webp), [jump](../../../components/puzzle/result-scenes/media/kakis.webp) and [Maple's response](../../../components/puzzle/result-scenes/media/mija-maple.webp) at phone size. Earlier MP4s document timing and poses. Their beige studio walls, floors and rectangular frames belong to those previews.

- Keep the mint-to-white result gradient visible through the artwork. Use soft contact shadows beneath feet and props. Check the edges of fine fur, whiskers, hair, hoops and moving props against the actual gradient. For busts, use a shallow curved lower edge and keep stray tail tips out of the crop.
- Give each speaker a short, natural line tied to the action and outcome. Leave room for the puzzle explanation. Use the app's separate white, mint-outlined bubble with its tip pointing at the speaker. A single pet can speak beside the pose. Pairs speak above it. In a dialogue, time the response to the second actor's movement and keep both lines readable at rest.
- The [play screen](../../../app/play.tsx) uses these scenes in regular gameplay. Keep only the [gallery](../../../scripts/native/result-scenes/fixture.tsx) and trial level in developer mode. Test the actual outcome, including the compact feedback above a live puzzle where applicable. Keep Continue available immediately. Check replay and Reduce Motion.

## Match the cast

Use the current [Alex](../../../prototypes/household/cafe/alex-views.png) and [Mia](../../../prototypes/household/cafe/mia-views.png) sheets and the original reference sheets for the pets. Compare their silhouettes at equal head height in front, three-quarter and profile views. The reference sheets are stills for proportions and materials. Exclude any captured interface marks from the art.

- [Cat](../../../prototypes/characters-2d/references/cat.png) — a gently rounded forehead between upright triangular ears, softly curved cheeks narrowing to the chin, white blaze and socks, red collar with a small bell. Keep short, fine, straight ginger fur with irregular length and direction. Preserve the tabby markings. Watch for a flat chin, square cheek corners and a hard strip of colour below the jaw.
- [Maple](../../../prototypes/characters-2d/references/maple.png) — rounded crown, compact muzzle, small dark eyes nestled within dense apricot curls and ears hanging down the cheeks. Check that the nose and muzzle leave both eye lines readable. Use gaze, brow angle and asymmetric ear movement to distinguish uncertainty, listening and relief. A wag alone is ambiguous.
- For Alekss and Mija follow [brainpet-cast](../brainpet-cast/SKILL.md), which holds their approved faces, hair and clothes and lists every picture to regenerate after a change.
- Alekss wears a charcoal blazer, a cream roll-neck, a dark cap and clear glasses in a broad black frame, so his eyes always read. The cap flies off in `cepure`. In `dvini` Maple wears matching glasses and a cap.
- Mija wears a cream cap over a dark bob, gold hoops, a light cream sweater and wide terracotta trousers. She has no glasses. Check earring and collar clearance in a nod.

Preserve the quiet, warm, tactile style across ages. Prefer a diffuse key, subtle rim light and contact shadow. For a new 2D drawing match the same volumes and texture scale. Use jointed or separately drawn poses where the silhouette changes. Avoid warping one finished still across a turn.

## Direct a reaction

Choose one readable response to the puzzle result. Start with a moment from daily life. Let one actor notice, then the other respond after a short pause. Give the first and last poses enough time to read on a phone. Check that the acting still reads with the dialogue hidden and sound off. Skip stars, hearts, sparkles and confetti. For pacing, the exchange of looks in Alekss and Mija is a useful reference.

- Stage the action around an eye line. In [Maple learns to shake](../../../components/puzzle/result-scenes/media/kepa.webp), Alekss turns sideways, offers an open hand and waits. In [Mija strokes the cat](../../../components/puzzle/result-scenes/media/glasts.webp), the three-quarter angle leaves her expression and the cat's closed eyes visible together. Turn the torso and shoulders toward the other actor, check sleeve clearance and keep the hand in contact as the animal moves. Avoid a line of actors posing for the camera.
- Let a prop drive a short sequence when it helps. In [the vase](../../../components/puzzle/result-scenes/media/vaze.webp), the cat looks away, its tail brushes the vase, the flower falls, and only then does the cat react. Preserve weight, settling and soft shadows through contact. Use the character's own words. Avoid narration of the visible pose. Time a punchline after its cause.
- Turn from the base of the skull. The shoulders follow. Check the jaw flowing into the neck, skin entering the collar, compressed fur under the strap, and the bell staying attached. Test a held tilt and the return. When two actors touch, inspect the approach, contact, hold and release.
- For a hop, begin with a weight-bearing stance. Plan chest and pelvis paths separately. Bend elbows and hocks, keep toes planted through the push, and hold limb lengths and paw volume through flight. Keep a slight offset between the front paws. Reach for the floor, plant, then let the shoulders absorb the landing. The tail follows the transfer of weight. Avoid stretching the whole character or interpolating a seated silhouette into flight.
- For seated poses, size the furniture to the cast. Check seat height against each shin, the cushion against the hips and the backrest against the shoulders. Verify planted soles stay on the ground through every lean and paws have support on the actual armrest. Compare the bench and armchair at fixed camera scale. Review the full silhouette at phone size.

## Stage a human walk

For Alekss or Mija in a full-body result shot, use the [walk and camera checks](references/result-scenes.md#walking-in-a-shot). Compare the contact, weight acceptance, passing, rise and opposite contact in the final framing. Time the torso and free hand to the action. Keep the support readable under the clothing. With feet cropped out, judge what the hips, shoulders and head communicate and leave unseen contacts unscored.

## Check faces and rhythm in motion

- Inspect the final transparent export at result-sheet size, then step through every crossing from approach through separation. Check eyes, muzzle, mouth, eyelids, ears, hands and paws against handles, straps, sleeves, the other actors and the crop. Check the still too. Look for intersections, floating pieces and edges that merge for even one frame. In [the shopping bags](../../../components/puzzle/result-scenes/media/soma.webp), check local frames 45–64 and the final turn. The cat emerges in front of the handle and stays inside the bag. Adjust depth, path or camera first. If hiding a face is the joke, establish it clearly and show the reaction after the reveal.
- Block the rhythm before rendering. Mark anticipation, the fastest part of the gesture, contact, recovery and the reaction. Compare positions at **equal time intervals**. Let a dropped ball gather speed, rebound immediately, slow near the apex and lose height on each bounce. A reaching hand accelerates, brakes for a gentle touch or follows through after an impact. Let the wrist, fur and second actor settle on their own beats. Keep planted feet and palm contacts locked. Vary the pauses and accents across adjacent clips.
- Animate independent actions on their own curves in Blender. For final shot pacing use the [exposure map and export instructions](references/result-scenes.md#time-the-shot). A single speed change applied to a shot cannot correct a stiff joint or two actors moving in lockstep. Check native playback, dialogue and replay after export.

## Score every animation before delivery

After creating or revising an animation, watch the entire rendered clip at normal speed and phone size. Inspect contact and release at half speed and step through any apparent sliding. If a paw disappears, check overlap and camera angle before changing anatomy.

For app delivery, check the first play and replay against the actual gesture. A correct WebP duration cannot guarantee smooth playback. Check the first **readable** instant of each line, including the fade, and whether replay appears before motion ends. A late line on a smooth clip needs a different cue. If playback stalls while dialogue advances, investigate the player before retiming the animation. See the [native playback review](../../../prototypes/characters-2d/parbaude-lietotne.md). Record device, language, playback smoothness and cue timing separately from the source scores. Require at least 96 on each applicable playback check as well. Keep pending issues visible when only the source was rechecked.

**Mark a scene complete only when all seven criteria individually score at least 96/100.** Rate each criterion from 0 to 100 for each scene independently. Apply the threshold before rounding. A higher overall score cannot compensate for a criterion below 96.

- Visual style and fidelity to the character references, including proportions, textures and silhouette.
- Story clarity and relevance to the puzzle result.
- Natural motion, including joint movement, weight and balance.
- Readable emotion through gaze, expression and posture.
- Interaction with other characters, props or the ground, including contact and release.
- Visibility in motion. Facial features and limb silhouettes stay legible through every pose, without accidental occlusion, clipping or broken joins.
- Rhythm and acceleration. Speed and spacing suit the action, with distinct changes of pace, believable impacts, pauses and follow-through. Compare at least two neighboring clips for repeated cadence.

Report all seven scores and their equally weighted mean for each scene. Record the evidence in the [scene review](../../../prototypes/characters-2d/vertejums.md) for shipped clips. Use local frame numbers or timestamps measured in the final export. Record any intentional occlusion and the beats used to judge timing. Automated checks verify assets and triggers. They cannot establish a visual score.

If any criterion scores below 96, identify the visible issue for each failing criterion, revise the animation, render it again and reassess all seven criteria. Repeat until every criterion passes. When practical, compare both versions side by side at the same time and scale. Raise a score only when the new render shows an improvement. If blocked, report the actual scores and remaining issues and mark the scene incomplete. Leave unviewed clips unscored and incomplete.

## Check the body before rendering

Run `node prototypes/characters-2d/parbaudi-kustibas.cjs <scene>` after every change of a pose. It takes about ten seconds, renders nothing and lists every frame that a human body could not perform, with the angles. Fix the scene until it reports none, then look at grey sheets, and only then render in colour. `render-reactions.cjs` refuses a scene with faults. The rules, their tests and the sources are in [kermenis.py](../../../prototypes/characters-2d/kermenis.py) and [kermenis.md](../../../prototypes/characters-2d/references/kermenis.md).

- Do not raise a limit to silence a fault. Move the hand, the elbow (`ELBOWS`), the prop or the feet.
- Build a hand with `in_line` so that it goes on straight from the forearm. Give `ELBOWS` the same direction as its `pole`, and never one that points along the arm.
- A fist finds its own place round a fixed handle (`slide_round`). A stick that hangs on the hand is aimed with `wand`.
- Give the free hand something to do. It props, pats, helps to hold the prop or asks a question, and never lies still while the body moves. The check prints a `note` for such a hand, and for an arm that only hangs down. Behind a table use `rest_hand` in `ikdiena/serija.py`: the palm lies on the table, shifts with the body and pats or lifts at the turn of the story. A standing figure puts it on the hip, on the heart or pulls a happy fist. Give each scene and each person a different answer.
- Every hand that holds a prop needs a row in `HOLD` in `cafe-cast.py`, so its fingers close and the check can measure the grip. A held edge may stand aslant: aim at the real edge, not at the axis of the prop.
- Measure the picture edges in the grey frames as well. A tail or an elbow at the edge of the frame costs a second colour render.
- Use `on_cord` for a hand on something that hangs from above. Two people who clap turn to each other and use their outer hands: the palm of an inner hand cannot look sideways, away from its own body.
- When a hand comes up from the lap to a face or a shoulder, add a beat in front of the body with the thumb on top. A straight line between the two poses turns the hand over.
- The check knows people only. It ignores an arm that nobody sees. It reports a closed fist that holds nothing and a forearm that runs through the body, but it cannot judge an open hand, or an arm or can that covers a face. Judge those, animals, contact with props and expression by eye.

## Reuse the 2D stage

Use [cafe-cast.py](../../../prototypes/characters-2d/cafe-cast.py) after building the action and before rendering. It fits the current apartment models to the animated controls. Always start with the source timeline. Check the chin and collar at the deepest nod, the mouth against the cup and foam in `usas`, and the ball against the cap in `futbols`. For changes to the common model, follow the [2D export instructions](../../../prototypes/characters-2d/README.md#alekss-un-mija) and the [3D guide](../../../prototypes/household/cafe/README.md) to regenerate reactions, posters, launch artwork, menu portraits and apartment models.

The editable stages use orthographic cameras at 30 fps. Use timeline markers and preserve hard cuts. Each actor has position, body and head controls.

- For the generated series, inspect `build_snauda` for all four seated actors, `build_gramata` for a book and a sleeping cat, `build_treneris` for a standing exercise with weights, and `build_simts` for an ensemble reveal. The generator starts from Pilnā augumā and creates a separate 640 × 480 scene, starting at frame 1. Regenerate from the builder after changing it. Keep the builder as the editable source of truth.

- For the original close-ups and cat jump, start from [Locītavas](../../../prototypes/characters-2d/locitavas/locitavas.blend). The cat has separate standing and seated meshes sharing the same face controls. Key visibility in both viewport and render. For jumps use the standing mesh with the armature `K · Lēciens`. Its three-bone chains drive the four legs, including the toe blocks.
- For standing people, full figures and everyday interactions, start from [Pilnā augumā](../../../prototypes/characters-2d/pilna-auguma/pilna-auguma.blend). Keep the square frame for tall subjects. Use `Sleeve`, `Forearm` and `Palma` on each side for arm gestures. Check palm contact from the front and side, bend the elbows, keep feet planted and check the jacket hem during a bend. Maple has separate `Priekšķepa` controls. Check that a moving paw reads separately from the tail. Inspect the widest pose, including shoes, ears, fingertips, whiskers and shadow, before choosing a crop.

The helpers below use the object names in Locītavas. Run Blender in a separate background process. Set `BLENDER` to the executable if it is outside PATH. On macOS a typical path is `/Applications/Blender.app/Contents/MacOS/Blender`.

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
