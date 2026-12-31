# Clavicle and scapula for Alekss and Mija

Both apartment models have a clavicle and scapula on each side. [Watch Alekss stretch and Mija wave](../../prototypes/household/cafe/shoulder-motion.mp4). The close-up overlays are schematic projections of the animated joints. The video was rendered offline from the game assets.

[resident_spine.py](../../scripts/3d/resident_spine.py) binds the front and back of the day and night shirts to the new joints. The clavicle rotates at the sternum. Its tip carries the scapula, whose orientation is expressed relative to the chest. The existing sleeve stays on the chest so the two-link arm solver can preserve palm contacts.

## Mechanics

[The joint solver](../../utils/household-shoulders.ts) tracks each side separately. [The runtime adapter](../../utils/native-household-girdle.ts) collects the final command for each arm, poses both bones and shares fatigue with the body. [The arm controller](../../utils/native-household-arms.ts) blends the animated wrist towards the reach target before computing the shoulder command.

- **Axes, from the authored rest pose:** clavicle protraction, elevation and backward roll; scapular upward rotation, posterior tilt and internal rotation.
- **Command:** the wrist target in Chest space sets the wanted angles. Forward and cross-body reach protract. Raising the arm elevates and retracts the clavicle and turns the scapula up and back. A hand folded near the face asks for almost nothing.
- **11 muscle paths:** serratus anterior (2), trapezius (3), rhomboids (2), levator scapulae, pectoralis minor, subclavius, clavicular sternocleidomastoid. Each only pulls, in proportion to its remaining shortening, up to its peak force.
- **9 ligament bands:** costoclavicular (2), sternoclavicular (2), interclavicular, acromioclavicular (2), conoid, trapezoid. Each is slack, then linear, then capped. Clavicle roll has no command: the conoid tightens with upward rotation and rolls it.
- The initial pose comes from static moment balance. During motion the solver interpolates the command and load, integrates at 120 Hz and carries fractional ticks. At each tick it solves coupled muscle, tendon and ligament moments against the arm, held mass and viscous resistance. The implicit iteration evaluates each trial from the same history so fatigue advances only once.
- Each muscle retains activation, fibre length, shortening speed, tension and fatigue. Fatigue reduces recruitment and the requested shortening. Nine paths per side share the larger of the local and whole-body fatigue estimates. Pectoralis minor and subclavius remain local.
- Free gestures move the hands with the shoulders. Walking preserves the authored arm swing. Bracing and mattress support relax the joints over a 115 ms time constant. Pillow support begins near 78° recline, measured at bed phase 0.6 on descent or 1.3 when waking. The arm pulling the quilt remains active. Time beyond 100 ms in a single frame counts as rest. Reduced motion resets the extra transforms.

## Evidence

| Source | Measured | Use |
| --- | --- | --- |
| [McClure et al. 2001](https://doi.org/10.1067/mse.2001.112954), abstract. Bone pins, 8 healthy adults, scapular-plane elevation | Upward rotation 50° (SD 4.8), posterior tilt 30° (13), external rotation 24° (12.8) | Command peaks at 50°, 23° and external rotation |
| [Ludewig et al. 2009](https://doi.org/10.2106/JBJS.G.01483), abstract. Bone pins, 12 adults | Clavicle elevates, retracts and rolls back 31° | Overhead roll is 29° |
| Costic et al. 2003, 11 cadaver shoulders, read from a search summary only | Conoid 70 ± 23 N/mm, trapezoid 83 ± 40 N/mm | Ligament stiffness |
| [Looft et al. 2018, table 4](https://pmc.ncbi.nlm.nih.gov/articles/PMC6092960/) | Pooled fatigue and recovery rates 0.0097 and 0.00091 per second, rest multiplier 15 | Shared general rates. The study has no shoulder-specific cohort |
| [Fatigue study](https://pubmed.ncbi.nlm.nih.gov/12881824/) and [comparison](https://pubmed.ncbi.nlm.nih.gov/21944066/) | Scapular changes under fatigue vary by task | No fixed droop angle. Each path responds to its own loading |
| [Scapulothoracic modelling](https://pubmed.ncbi.nlm.nih.gov/38354513/) | Motion depends on individual thorax geometry | The game's fixed offsets approximate this geometry |

No source with clavicle angles for a forward reach was found. The 15° protraction peak, moment arms, slack lengths, other stiffnesses and the shoulder bone offsets are estimates. Forces reuse the values in `household-anatomy.ts` where that muscle is listed; pectoralis minor and subclavius are estimates.

## Lifted sleeves

[Compare the same frames before and after the correction](../../prototypes/household/cafe/shoulder-comparison.png). The original sleeve rotated away from the jacket and the half-angle skin pushed the forearm panels beyond the elbow. [The exporter](../../scripts/3d/resident_sleeves.py) adds three shapes to each sleeve on both outfits, after Bend, Gather and Compression.

- Armhole unfolds the cap as the arm rises. Its shading follows nearby shirt panels in a representative greeting pose.
- Lateral bend moves fabric around the elbow and distributes a diagonal fold across the flexor side. The [cloth driver](../../utils/native-household-cloth.ts) scales the crease targets before temporal filtering. Scaling the output on every frame used to suppress creases at higher refresh rates.
- Overhead smooths the stretched knit along the arm and extends the gusset towards the side seam. The shading references the raised shoulder. A straight arm starts pulling the fabric taut at shoulder height. Both reference poses come from the game rigs.

[Compare the inner elbow at frames 38, 47 and 70](../../prototypes/household/cafe/sleeve-folds.png). When the knit bends sideways, the lateral shape takes over from the forward compression crease. The wider blazer retains its compression to preserve sleeve volume. Mija’s day and night sleeves are also narrower around the elbow at rest. The exporter tapers the knit once per shared position buffer and recomputes its normals. The shoulder cap and cuff retain their original widths.

[Compare the sleeve and finger adjustments](../../prototypes/household/cafe/gesture-details.png). In the overhead shape the blazer cap tapers into the side panel, with zero displacement from this adjustment below the shoulder. The shoulder cap tucks in by at most one rig unit on the raised blazer.

[Watch Mija wave at normal speed and in slow motion](../../prototypes/household/cafe/mia-elbow.mp4) or [compare the two outfits at the elbow](../../prototypes/household/cafe/mia-elbow.png). These offline renders use the same poses, lighting and embedded knit textures before and after the change. The lighting approximates the material and can differ from the apartment on a phone.

[Preview a new knit without rebuilding Mija’s animation](household-knit.md). The mobile knit retains 8% of the old painted contrast and uses a local tint at the inner crease. The exporter smooths the bent base along the arm and sculpts a diagonal tuck with a secondary fold towards the cuff. It redistributes the stitch columns along this surface, rounds the inner elbow along each yarn line and restores section area. A temporary relief surface supplies fold normals without compressing the stitches further. The second fold shifts as Gather catches up to Bend. The two outfits have separate parameters and share six runtime targets.

Across 156 greeting ticks and 289 stretch ticks at 60 Hz, the four sleeves retained 97.1–108.0% of their rest section area. The shortest measured longitudinal edge during the greeting retained 57.8% of its rest length, up from 29.5%. The revised sleeves added 262,748 bytes to the previous packed model. No animation channels or joints changed.

Free gestures seat the humerus below the top seam. A stretch shares the correction between the upper and lower arm. The wave lets the wrist follow a change in direction with a 45 ms time constant. The knuckles respond to the difference between the current swing and its filtered value. The elbow settles and the wrist turns through a smaller arc on the second greeting. Mija’s palm is 22 mm lower at frame 72 than at frame 48. As the fingers flex, the span between her index and little fingertips decreases from 81.5 to 70.8 mm across those frames. As the wrist turns back the index starts to open while the ring and little fingers continue to curl. This applies only to a free wave. A crossfade uses the outgoing clip sample to preserve the same pose. A brace, grip target, held prop or reduced motion disables the extra gesture. These values and the finger angles are artistic choices for these characters.

| Offline measurement at 60 Hz | Original | Updated |
| --- | ---: | ---: |
| Alekss, elbow flexion at stretch frame 120 | 35.1° | 12.0° |
| Mija, elbow flexion at wave frame 48 | 122.1° | 103.3° |
| Mija, elbow below shoulder at wave frame 48 | 49.2 mm | 86.1 mm |
| Mija, largest change in flexion per wave frame | 5.98° | 4.45° |

The strict seam test samples both outfits at all 145 greeting and 301 stretch frames for each character. At least 16 sleeve vertices must lie within 15 mm of the shirt and span at least 75 mm. The smallest measured spans were 115.2 mm for Alekss and 94.3 mm for Mija. The panels remain separate surfaces. This measures proximity and cannot certify seamless lighting from every camera.

## Lowering the arm

[Watch the release at normal and half speed](../../prototypes/household/cafe/arm-release.mp4). At 4.0 seconds on the unretimed source clip the palm used to track the forearm almost rigidly. Measured in the front plane, the hand axis now trails the forearm by 10.48° for Alekss (previously 3.3°) and 8.49° for Mija (previously 1.3°). Positive means the hand points higher during descent. These are projected angles, so they differ from the three-dimensional wrist bend.

[The vertical arm movement study](https://doi.org/10.1152/jn.00324.2021) measured arm kinematics and deltoid activity in 30 right-handed adults moving between targets 40° apart. The reported directional differences support treating ascent and descent separately. The study did not measure hand delay during a side stretch. The 65 ms filter and 0.22 radian correction limit are animation choices. The correction decays as the arm approaches the hip and resets on a gap over 100 ms.

The game clock now advances the stretch by up to 190 ms near the end of the hold and gives that time back during descent. Total duration stays at 5 seconds for Alekss and 5/1.08 seconds for Mija. At 60 Hz the peak palm speed on descent fell from 1.75 to 1.57 m/s for Alekss. Mija reaches 1.48 m/s on her own clock. These timings are animation choices.

As Alekss holds the stretch, the hand traces a short arc. From frame 120 to 187 it moves 160 mm sideways and the elbow bends from 12° to 24°. [During descent](../../prototypes/household/cafe/gesture-angles.png) the elbow flexes to 27.2° at frame 221, then opens to 21.7° at frame 240, 16.4° at frame 247 and 12.7° at frame 254. A correction in the existing bend plane allows up to 8.6° of additional flexion beyond the authored pose. On the original clip clock, the three-dimensional angle between the forearm and hand axes falls from 14.1° at frame 96 to 6.9° at frame 185. The chest continues bending sideways from 16.6° at frame 120 to 19.8° at frame 150 and eases back to 16.8° at frame 180. The neck offsets part of this extra bend to steady the gaze. The forearm rolls up to 0.78 radians around the elbow-to-wrist axis, then unwinds before the descent. Between 2.2 and 4.25 seconds of the source clip the fingers fan farther apart as the palm turns. The little finger starts closing first, followed by the ring, middle and index fingers. The thumb and occupied hands keep their existing poses. The extra side bend, roll and stagger are artistic choices. The tests check rotation, bone lengths and clearance inside the bracelet.

[Compare interrupted gestures at normal and half speed](../../prototypes/household/cafe/gesture-interruptions.mp4). When returning to a free standing pose, the game now keeps the outgoing sample through short waits and adjusts the blend duration according to arm height. The duration ranges from 0.21 seconds near rest to 1.52 seconds for Alekss or 1.36 seconds for Mija at full stretch. A wave takes up to 0.99 seconds. The blend accelerates over the first fifth, runs at a steady rate in the middle and decelerates over the last fifth. Its phase is recovered from the current blend weight when a scene changes. Walking and carrying retain their timing.

The interruption test runs the game's scene transition code on the exported rigs. It plays each clip from its first sample, interrupts stretches at 2, 2.5 and 4 seconds and waves at 0.8 and 1.2 seconds, checks the transition to standing, then starts the gesture again. Across both residents at 30, 60 and 120 Hz, the largest palm displacement from 0.4 seconds before interruption through the full return in those 30 trials was 31.71 mm for stretching and 42.47 mm for waving, normalized to 1/60 s. The test also starts another wave or stretch 400 ms into the release from a 2-second stretch or from either wave beat. When the same gesture repeats, both the outgoing and incoming samples contribute to finger spread and wrist motion. The next gesture starts immediately and retains the outgoing pose while its own shoulder correction ramps in over 300 ms. The 36 restart cases follow the hand through the entire blend, checking the first step separately. They include 18 repeats and 18 switches. [Watch the four paths](../../prototypes/household/cafe/gesture-restarts.mp4) or [compare the same frames](../../prototypes/household/cafe/gesture-restarts.png). The first step must stay below 45 mm and each subsequent step below 65 mm, normalized to 1/60 s. A direct switch to an unrelated action can follow a different path.

## Trousers

[Compare the day and night outfits](../../prototypes/household/cafe/outfit-comparison.png). The trouser panel used to extend about 202 mm below Alekss’s hip origin and 147 mm below Mija’s even when seated. The standing cut now compresses from the fixed waistband towards the seat as both thighs lift. With full chair support the bottom is about 90 mm below the hip origin, matching the game's seat offset. The night waistband narrows under the shirt when standing. On a bent knee the middle cloth ring moves into the crease by up to 7.5 rig units and the compression target is reduced to 45%. These are geometric corrections for these two outfits.

## Hands

[Compare the fingers at the same three frames](../../prototypes/household/cafe/hand-comparison.png). The original mobile surface joined adjacent digits across a thin bridge. Sampling the hand field at 1.1 instead of 1.2 rig units and reducing the four finger radii by 10% keeps the channels open. The thumb and all joint centres keep their original dimensions. Each exported hand has 2,872 vertices. The tests require a connected, closed surface with Euler characteristic 2 and four separate digits above the web.

For both of Mija’s hands, the test intersects the skin mesh edges with the five cross sections of the metal rim at all 145 greeting and 301 stretch frames. It measures the signed distance from each intersection to the polygon sides in forearm coordinates. Minimum clearances were 0.81 mm and 0.84 mm during the wave and 0.50 mm and 0.84 mm during the stretch. This check covers the rim sections only. Camera angle and lighting still affect visibility.

## Historical static comparison on the GLBs

Pivot movement in mm (outwards, up, forwards), right arm, `look` clip. The wrist error was 0.000 mm and neither the feet nor the head moved in any case.

| Target | Alekss before | Alekss after | Mija before | Mija after |
| --- | --- | --- | --- | --- |
| Counter | −2, 0, 11 | 3, 3, 17 | −2, 0, 9 | 3, 2, 14 |
| Straight ahead | −6, 8, 26 | 9, 13, 40 | −5, 7, 23 | 8, 11, 33 |
| Shelf | −5, 15, 22 | 13, 22, 36 | −4, 13, 19 | 11, 20, 30 |
| Overhead | −1, 15, 3 | 8, 25, −7 | −1, 13, 3 | 7, 24, −6 |
| Across the body | −2, 5, 11 | 8, 10, 27 | −2, 4, 9 | 7, 9, 22 |

## Limits and checks

This reduced model uses estimated fibre lengths, damping, travel stops and a fatigue response tuned for game poses. The hand load saturates at 2 kg per side and reports the excess. Game props reach 1.55 kg. The solver approximates contact with the rib cage and omits bone inertia. It cannot predict individual strength or injury.

The solver adds up to 8 rig units of lift (about 27 mm) and accounts for lift already in a clip. At a sink rim or a moving fridge door the controller limits transient socket drift to about 1 mm around the static reach. The underlying joint angles and muscle states continue to evolve. The shirt follows only part of the displacement.

The full greeting and stretch were replayed at 30, 60 and 120 Hz. At matching timestamps against the 30 Hz run, maximum palm position differences were 0.396 mm for Alekss and 0.359 mm for Mija during the wave, and 0.027 mm and 0.024 mm respectively during the stretch. These are offline checks of the exported models and animation code. They do not measure device performance.

Run these checks from the repository root.

- `node scripts/check-household-shoulders.mjs` covers paired shoulders, frame rates, tendon balance, a 45-second 1.25 kg hold, supported recovery, grip and shelf release on both GLBs.
- `node scripts/check-household-detail.mjs --strict` checks garment vertices throughout both clips, left/right isolation and the neutral reset.
- `node scripts/check-household.mjs` checks the baked shadow contrast and loop spacing on both of Mija’s elbows in both outfits.
- `node scripts/check-household-fingers.mjs` checks hand topology, knuckle motion, release and the wrist inside Mija’s bangle.
- `node scripts/check-household-bedtime.mjs` checks sleeve section areas, bedding contacts and outfit changes.
- `node scripts/check-household-poses.mjs --strict` checks the resulting reach and clearance against furniture.
