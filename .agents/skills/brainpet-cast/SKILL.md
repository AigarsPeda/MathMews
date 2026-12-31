---
name: brainpet-cast
description: How Alekss (Alex) and Mija (Mia) must look, and how to change their models, faces, hair, clothes, portraits and renders without losing the approved Pixar-style design. Use before editing cafe_heads.py, cafe_models.py or render-cafe.py, before regenerating their GLBs, menu portraits, result scenes or loading artwork, and when reviewing any picture of them. For walking, contacts and routines use brainpet-animation. For staging a reaction use brainpet-2d-animation.
---

# The approved look of Alekss and Mija

Two warm, young adults in a 3D animated-film style. Mija is about 22, Alekss about 27. The user approved this look step by step in December 2026, so treat every line below as a decision. Change one only when the user asks.

The approved pictures are [Alekss from all sides](../../../prototypes/household/cafe/alex-views.png), [Mija from all sides](../../../prototypes/household/cafe/mia-views.png) and [both portraits](../../../prototypes/household/cafe/portraits.png). Compare every new render with them at the same size.

## Both

- **Matte, never glossy.** Skin, hair and cloth must not look like plastic. Skin shows fine pores and small colour variation.
- **Relaxed faces.** No strain, no squeezed eyes. Eyes are not enlarged and not moved apart.
- **Warm colour.** Rosy cheeks, nose tip and ears.
- **Short necks, one collar each.** The collar lies close to the neck.
- **A natural side view.** The chest is one smooth curve and the upper back is rounded over a slimmer waist. No dents on the chest, no collar standing out like a plate, no lapel lifting off the chest.
- **Hats are fixed.** Keep their shape, size and colour.
- **Full-length trousers** that cover the ankles.

## Alekss

- Dark brown wavy hair with a side parting. One big wave rolls over the forehead and flicks up at its tip. It stays close to the head and is tidy and short at the back and sides.
- Ordinary **clear glasses** in a broad black frame, rounded and slightly flatter on top, with small silver rivets. He wears them by day and in the evening. Never sunglasses. The eyes are always visible.
- Full brows that sit clearly **above** the frame.
- A short, fine, dense beard with a soft cheek line and a light moustache. No long hairs and no solid brown patch.
- A larger, soft nose that grows out of the face, never a ball stuck on. A small chin.
- Charcoal single-breasted blazer with two high buttons and notched lapels, a cream roll-neck, a flat cap, charcoal trousers and pale shoes. In the evening a grey-blue sweater over a pale roll-neck.

## Mija

- **No glasses**, at any time.
- Dark brown jaw-length layered cut with a side parting. A deep sweep covers one temple, the other side is tucked behind the ear. The ends turn in softly under the jaw. No straight spikes.
- The smile is wide and gentle. The corners rise only a little, the upper lip stays almost straight and the lower lip is short and round. Teeth show as a narrow band in the middle and never reach the corners.
- Full but soft brows, small round nose, rosy cheeks, gold hoops.
- Cream hat, light cream sweater **without buttons**, wide terracotta trousers, pale shoes. In the evening a dusty-pink sweater.

## Where the look lives

| Part | Source |
| --- | --- |
| Faces, brows, beard, hair, mouth and expressions | [cafe_heads.py](../../../scripts/3d/cafe_heads.py) |
| Glasses, hats, clothes, arms, legs, hands, shoes | [cafe_models.py](../../../scripts/3d/cafe_models.py) |
| Studio light, poses, portraits and the phone export | [render-cafe.py](../../../scripts/3d/render-cafe.py) |
| Casting them into the result and loading scenes | [cafe-cast.py](../../../prototypes/characters-2d/cafe-cast.py) |

`Model(lite=True)` is the phone version. It uses the same guide lines and proportions with fewer points, so make a change once and check both. Rig names `Pullover` (Mija) and `Blazer` (Alekss) are cloth slots used by the game. Keep them.

The phone version differs on purpose. The game light is harder than the studio light.

- The glasses are a frame only. Glass turns white and opaque in the game.
- Alekss' coat, cap and hair and Mija's hair are painted lighter, her trousers less orange. Judge them in the apartment, not in Blender.
- The sixth face shape `Bare` folds the glasses into the head while Alekss sleeps.

The result and loading scenes use the studio model with `strands=0.3` and are rendered in **Cycles with the studio light**. Do not go back to EEVEE. The skin turned pale and orange and the user noticed the loss of quality. 

## Texture

Smooth surfaces read as plastic to the user, but noise reads as dirt. A council of three judges settled on these levels. The pets and people in the clips share them, and all of it lives in `cafe-cast.py`.

- **Skin**: faint two-scale colour flecks and a shallow bump, sized in clip pixels. `calm()` takes red out of the nose and cheeks because the clip light adds some.
- **Cloth**: flecks on every garment. Only the felt hat of Mija and the knitwear have short down. No down on Alekss' cap or blazer, which looked like bristles.
- **Cat**: real short hair, combed back and down, longer on the cheeks and chest and bare around the eyes, nose, mouth and collar. The cream chin has a little own light. Too little turns it grey, too much hides the fur.
- **Maple**: curly clumped wool, short around the face. The skin below has the same dye, so gaps do not look like clay.
- **Film grain**: [film-grain.cjs](../../../prototypes/characters-2d/film-grain.cjs) adds it while encoding, strength 2.4, new pattern every second frame. Strength 4 was too much.

Judge texture at app size first and check two neighbouring frames for flicker.

## Bodies and hands in motion

The user looked at moving clips and named each of these. `cafe-cast.py` handles them, so extend its tables and do not key around them.

- **Hips.** Trunk, seat and thighs are one surface. `Hips` lets the seat follow the trunk and the raised leg and rests the coat or sweater hem on it. Look at the frames with the highest knee in every run, sit and jump.
- **Sleeves and trousers** bend in one arc, without a fold at the joint or a bulge on the shoulder.
- **A hand that strokes** lies palm down, fingers along the fur, and moves with the head of the animal. Key it in the head's own space, as `stroke_cat()` does.
- **A hand that holds** closes around the thing. Add the scene to `HOLD` and place the arm with `hold()` in `serija.py`. No racket, umbrella or pan floats next to a hand.
- **An open hand** is flat for a wave or a high five. Palms touch and never cross.
- **Balls and other loose things** need somebody who throws, hits or drops them.
- **Nothing moves by itself.** People lift, push, turn and press things with their hands, animals with a paw or the nose. Show the contact, then the effect.
- **Elbows and wrists** follow [hands.py](../../../prototypes/characters-2d/hands.py). An elbow never folds backwards, a wrist folds no further than a person's, and an arm never lies across the chest or passes the face. When Alekss and Mija work on something between them, both use the outer arm: Alekss his right (side `-1`), Mija her left (side `1`). Turn the body 35–45° towards the thing with `heading`, so the outer shoulder comes forward and no sleeve hides a face. Someone alone does the same for anything that stands close by or at head height (a newspaper, a dog to pat); the near arm is only for a thing far enough away to stretch out to. In the older timelines `swivel()` in hands.py turns the body. Leave an arm's length between a person and whatever they stroke, so the elbow stays open and low. A hand on its way up shows its palm and never dangles from the wrist. Have one council judge ask of every scene: would the other hand be more logical?
- **Arms go around things.** Name the direction of the elbow in `ELBOWS` when a board, lid or table is in the way, and step through the reach and the return.
- **The cat's paw.** `Paw` bends the whole leg in one arc, without hinges. The white bib stays on the chest and the leg is ginger all around, so a raised leg has one colour. In the air the paw hangs along the leg. For a contact pass the direction that the sole faces (`into`), for example down on a button or sideways against a palm. Keep the point about 40 units from the shoulder: closer than that the leg folds up in front of the chest. A paw in front of the face or bent like a hoof is wrong. To push or bat a thing use `cat_reach(…, stiff=True)` (in `serija.py`: `straight_paw`): the leg stays straight and only the shoulder turns, about 9° back and 35° forward. Turn the cat towards the target first, because its front leg swings forward and never out to the side.
- **Only what a cat can do.** No high fives, stamping or turning the paw. The user dropped a whole scene for that. Stage the story with the nose, a head tilt, a tap or a push instead.
- **Handles run across the forearm.** Rest the hand on the thing first, then close the fingers around the bar from below, then lift. A hand that comes from the side needs a bar that runs from front to back, or the wrist bends sideways. Rotate the grip with the lid.
- **An open palm on a thing** (a toy roof, a lid): the fingers point on from the elbow. Work out where the elbow is, take the direction from there to the hand as `fingers`, and set `thumb = fingers.cross(palm)` for side `-1` (`palm.cross(fingers)` for side `1`). A fixed thumb direction leaves the hand hanging across the forearm as soon as it passes the chest. After letting go the hand keeps that line and sinks behind the table; it never waits in the air.
- A wave: the upper arm hangs, the elbow stays below the shoulder and is the pivot; only the forearm swings, fingers open. Raise and lower the hand with the palm facing inwards. An elbow lifted out to the side looks wrong.
- To pick something up beside the body, a person first turns to it. Turn the shoulders with the hand, keep the object fixed to the palm the whole way, and never let a pet or a prop hide the arm that does the work.
- **A run.** One leg is on the belt for about a third of the cycle, then both feet are in the air. The foot lands just ahead of the hips with a bent knee, the body is lowest in the middle of the support, the toes push off, the heel comes up behind and the knee drives through. The trunk leans forward a little. The arm goes with the opposite leg, elbow near 90°, the fist from the hip to the chest. `RUN` and `WALK` in `serija.py` hold the cycle, and the belt moves as fast as the foot on it.
- **An ear under a hand** folds down, and the cat pushes its head into the palm.
- **Alekss and Mija are two people.** Give them different steps, gestures and timing, in a dance too.
- **Tempo changes within a scene.** Slow before the surprise, fast through the action, a pause after it.
- **Growing or folding props** must stay inside their pot, cup or bag at every size. Check the first frames, where a scaled-down part can poke through a wall.

### Check in grey first

A colour frame takes several seconds, a grey one less than one. Render every new or changed scene in Workbench without hair, look at the whole movement and at close-ups of every contact, and run `hands.audit()`. `WRIST` lists every hand that folds more than 50° off the forearm. `ease_arms()` stops at 69°, so a long row of 69 means that the scene asks for something impossible. Look at each of those frames: a closed fist on a stick may pass, an open hand may not. Start the colour render only when hands, paws and paths are right. For a set of new scenes the user wants a small council to vote on the grey sheets first.

## Changing something

1. Save a copy of the sources and one render of the current state outside the repository.
2. Render only what you change. `CAFE_WHO=mia CAFE_ONLY=night,mia-night-smile CAFE_SAMPLES=12 HOUSEHOLD_REVIEW=<folder> blender -b --factory-startup --python-exit-code 1 -P scripts/3d/render-cafe.py -- bust` takes under a minute. Use `bust` for faces, `heads` for hair from every side, `relaxed` for the body, `turnarounds` for the four full-length views.
3. Look at the front, three-quarter, side and back. Several faults were only visible from the side.
4. Ask the user before changing a decision above. For smaller choices compare old and new side by side without labels. That is more reliable than a score out of 100, which moves by several points between judges and rounds.
5. Then update **every** place that shows them, listed below.

## Everywhere they appear

Regenerate all of these from the same sources, so no screen shows an old face.

| Place | How |
| --- | --- |
| Apartment, day and evening | `render-cafe.py -- mobile` writes `assets/3d/household/cafe/{alex,mia}.glb` |
| Menu portraits | `render-cafe.py -- portraits` writes `assets/3d/household/cafe/{alex,mia}-face.png` |
| Animations after a puzzle, a level, a challenge and a streak | [render-reactions.cjs](../../../prototypes/characters-2d/render-reactions.cjs), then copy `media/` into `components/puzzle/result-scenes/media` |
| Loading screen | [render-loading.sh](../../../prototypes/characters-2d/loading/render-loading.sh), then copy into `components/branding/media` and refresh the hashes in `scripts/3d/branding-source.json` |
| Reference sheets | `render-cafe.py -- turnarounds` and `standing save` into `prototypes/household/cafe` |

Finish with `node scripts/check-household.mjs`, `check-household-poses.mjs`, `check-household-bedtime.mjs`, `check-household-layouts.mjs`, `check-household-seating.mjs`, `check-native-menus.mjs`, `check-result-scenes.mjs`, `npm run test:startup` and `npm run typecheck`. Then open the app and look at the apartment, a result and the loading screen.
