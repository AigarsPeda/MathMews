# First-step balance for Alekss and Mija

28 December 2026. Covers the first step of a normal walk or carry in the 3D apartment. The code is in `utils/household-balance.ts`, `utils/household-steps.ts` and `utils/native-household-legs.ts`.

## What happens on screen

1. The hips push the pressure under the shoes towards the foot that is about to move. Both shoes stay down.
2. That push carries the pelvis towards the supporting foot.
3. The pressure moves under the supporting foot. The free foot lifts once it carries less than 6% of the weight.
4. The body falls towards the next footprint, and the hips catch it after the landing.
5. The exported walk takes over between 35% and 85% of the first step.

## Evidence

| Observation | Source | Use here |
| --- | --- | --- |
| Before heel-off the pressure moves back and towards the swing foot, which drives the body forward and towards the stance foot. | [Gait initiation and stance width](https://pmc.ncbi.nlm.nih.gov/articles/PMC5015477/) | Order and direction of the shift |
| The preparation lasted 0.76–0.78 s, then the step 0.58–0.64 s (Table 1). | Same study | The game is much faster, see limits |
| The preparation is about 500 ms at natural speed and 300 ms at maximal speed. | [Review within a trunk muscle study](https://pmc.ncbi.nlm.nih.gov/articles/PMC8543010/) | Same |
| Peak hip abductor torque averaged 140 Nm (SD 44) in men and 86 Nm (SD 21) in women aged 20–40, lying on the side. | [Whiler et al. 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5963550/), read as a search extract, full text unavailable | Capacity of one hip |
| Default activation and deactivation times are 10 and 40 ms, scaled by the activation. | [Millard et al. 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3705831/), read as a search extract | Muscle response |

These values are estimates, not measurements: body mass (76 and 61 kg), height of the centre of mass (1.00 and 0.89 m), a 55 mm moment arm, 80 mm fibres, a maximum speed of 10 fibre lengths/s, the force curves, counting the two cooperating hips as 1.5 times one hip, and the 30 mm roll towards the inner edge of the shoe. The stance width comes from the rig.

## Model

Two opposed hip groups follow excitation → activation → force. Force depends on activation, fibre length and fibre speed. The tendon is rigid.

- `moment = arm × (catching force − pushing force)`
- `pressure = moment / (mass × g)`, limited to the area between the shoes
- `sideways acceleration = g / height × (shift − pressure)`

The motor command is planned for a healthy body. The available strength and mass then decide the result. The model runs once per resident at 480 Hz when the module loads. Filament reads a 60 Hz table. Time is recovered from the distance walked, so nothing accumulates between frames and a blocked path holds the pose.

## Results on the shipped GLBs

| | Alekss | Mija |
| --- | --- | --- |
| Peak pushing force, whole group | 3513 N | 1050 N |
| Free foot unloaded | 0.156 s | 0.154 s |
| First pelvis shift | 10.0 mm | 9.3 mm |
| Same shift at 40% strength | 3.9 mm | 3.6 mm |

Weaker hips also lift the foot later and let the body fall further towards the free side. The motion therefore follows the force.

**The first shift is smaller than before.** The previous blend reached about 16 mm for both adults, but the foot started moving at once. The gain here is the order of events and the later sway, not a larger lean.

The displayed pelvis shift is 1.25 times the simulated body shift. That factor is a readability estimate for the room camera. Turns, short steps and stopping are covered in [weight transfer](household-weight-transfer.md).

## Checks

`node scripts/check-household-balance.mjs` covers the muscle curve, the effect of strength and mass, serialized worklets, 30/60/120 FPS, a sliding support shoe, interruptions at three moments and short walks. Add `--trace` to compare the pelvis with the exported clip.

## Limits

- The walk begins moving forward at once, so the preparation takes 0.16 s. That is about half of the 300 ms reported at maximal speed. More visible anticipation needs a pause before the walk in `household-motion.ts`.
- On short steps the foot leaves by 8% of the step, before the model has fully unloaded it.
- This table controls only the initial lateral shift. The [whole-body model](household-dynamics.md) now also adjusts the subsequent pace and pose.
- The model covers sideways balance only. It has no ankle, knee or trunk muscles, no reflex delay and no fatigue. It is unsuitable for clinical conclusions.
- Strength and mass can be varied in the simulation. The game has no setting for them.
- The table assumes the usual step length and landing time. A slow, short or carried step reads the same table.
- Both residents appeared in the 3D apartment on the iPhone 17 simulator in low light. The measurements above come from the GLB tests. The simulator check did not resolve individual eye movements or the first weight shift.
