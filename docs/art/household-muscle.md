# Joint muscles, ligaments and fatigue for Alekss and Mija

[Current resident simulation](household-anatomy.md). The single-axis pair below remains a numerical test case. The live solver uses its individual fibre and tendon equations.

28 December 2026. The numerical core is in `utils/household-muscle.ts`, its checks in `scripts/check-household-muscle.mjs`. One `MusclePair` is one joint axis with two opposing muscle groups and ligaments at both ends. See the [resident model](household-dynamics.md) for joint definitions, load calculation, rig drive and GLB checks.

## Use

```ts
let pair = freshPair();
pair = stepPair(pair, q, velocity, demand, dt, min, max, strength, arm);
```

| Field | Meaning |
| --- | --- |
| `torque` | Muscle plus ligament torque, Nm. It already includes `passive`, so do not add that again. |
| `passive` | Ligament torque alone, Nm. Negative near `max`, positive near `min`. |
| `positive`, `negative` | Tendon tension of each group, N. Never below 0. |
| `fatigue` | Fatigue of the more tired group, 0–1. Per group: `flexor.fatigued` (positive direction) and `extensor.fatigued`. |

- `demand` is the wanted muscle torque without the ligament share. It is limited to ±2 × `strength`.
- `q` and `velocity` describe the end of the frame. The angle within the frame is rebuilt as `q − velocity × remaining time`, so the two must agree.
- `freshPair()` is relaxed. Step it for about 0.3 s with the starting pose and load before the first visible frame, or the joint sags briefly.
- Time beyond 0.1 s in one step, such as a paused app, counts as rest.
- Inputs are not mutated and there are no history arrays. The state can be serialized.

The optional final arguments select regional fatigue rates, the strength used for passive resistance and the fraction of active drive. Two-joint paths set passive ligament strength to zero because both joints already include it. A supported sleeping pose releases active drive.

## Sources and constants

| Part | Value | Basis |
| --- | --- | --- |
| Activation | 10 ms rise, 40 ms fall | Defaults in [Millard et al. 2013](https://doi.org/10.1115/1.4023390). [De Groote et al. 2016](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5043004/) use 15 and 60 ms. The dependence on current activation (0.5 + 1.5a) is a common model form that was not checked against a source here. |
| Tendon | 4.9% strain at unit normalized force | The [OpenSim tendon curve](https://github.com/opensim-org/opensim-core/blob/main/OpenSim/Actuators/TendonForceLengthCurve.cpp#L87) defaults to 0.049 at unit normalized force. The quadratic toe and straight line are our simplification. |
| Fibre damping | 0.1 | The damped-fibre approach is Millard's. The number is chosen for stability. |
| Force and speed | Hill hyperbola, curvature 0.25, up to 1.4 when lengthening | The shape is described in [this review](https://pmc.ncbi.nlm.nih.gov/articles/PMC6593051/). Both numbers are model assumptions. |
| Top speed | 10 fibre lengths/s, which gives 10–32 rad/s depending on joint range | [Seven athletes](https://pmc.ncbi.nlm.nih.gov/articles/PMC5260637/), isolated flexion / extension: knee 16.6 / 22.4, elbow 18.6 / 25.6, hip 12.0 / 12.4, ankle 8.0 / 10.7 rad/s. The model gives 23.6 for a 2.6 rad knee and 10.9 for a 1.2 rad ankle. It is too fast for hips and shoulders. |
| Fatigue | F = 0.0097, R = 0.00091 s⁻¹, R × 15 at rest | "General" row in [Looft et al. 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6092960/). The residents use ankle, knee, elbow and grip rates from Table 4 for those regions. The isolated checks below use the general rates. |
| Ligaments | Exponent 12 rad⁻¹, 8% of `strength` exactly at the limit | [Anderson et al.](https://dash.harvard.edu/bitstream/1/37133659/1/A_new_method_for_gravity_correction_of_dynamometer_data_and_determining_passive_elastic_moments_at_the_joint.pdf), Table 1: 12.71 at the flexed end of the knee, 5.1–18.2 rad⁻¹ across the hip, knee and ankle. The 8%, the onset band of up to 0.15 rad and the damping are game choices. |

The force-length curve (Gaussian, optimum in the middle of the range), the tendon length of 1.5 fibre lengths, the passive fibre curve and the constant 1.5% tone are assumptions too, not measurements.

## How it works

1. The controller turns the wanted torque into effort, allowing for fibre length, speed, tone and passive resistance. The opposing group keeps only its tone.
2. Activation follows with a delay. Motor units are active, fatigued or resting, and active plus fatigued never exceeds 100%. Activation dynamics replace the published model's own controller. The rest multiplier fades in between 8% and 3% activation.
3. A bracketed Newton search finds the fibre speed at which fibre and tendon carry the same tension.
4. Substeps last at most 1/120 s, so 30, 60 and 120 fps use the same ones.

## Measured in the model

| Check | Result |
| --- | ---: |
| Rise to 90% / fall to 10%, half load | 58 / 133 ms |
| Full effort at −4, 0, 4, 8 rad/s, `strength` 180 Nm | 226, 175, 79, 35 Nm |
| Largest difference from 120 fps in motion, 60 / 30 fps | 0.5 / 1.4% of `strength` |
| Fatigue after one minute at 10, 50, 100% load | 0.07 / 0.29 / 0.43 |
| After the full-effort minute and one minute of rest | 0.20 |
| Time a 50% load can be held | 104 s |

Knee and elbow pendulums under gravity settled on a 1.4 rad target at all three frame rates. The checks also cover random jumps, invalid inputs, zero strength and the serialized worklet. One 60 Hz frame of 64 pairs took 0.04 ms of Mac CPU time with the JIT and 0.70 ms with `node --jitless`. It has not been timed on a phone.

## Limits

- A pair represents opposing groups. The resident model couples an additional six pairs across two joints each. Moment arms are fixed.
- Both directions share one `strength`. Real joints usually differ.
- The optimum sits mid-range, leaving about 51% of active force at either end. A straight knee at 0 rad is therefore weaker and tires sooner.
- The fatigue parameters come from isometric tasks and are not validated for movement. Fatigue does not slow relaxation.
- Ligaments are one lumped resistance per end, not separate anatomical ligaments. They do not replace joint limits in the rig.
- This is an animation model, not a medical calculation.
