# Individual ligaments for Alekss and Mija

28 December 2026. Code: [household-ligaments.ts](../../utils/household-ligaments.ts). Checks: `node scripts/check-household-ligaments.mjs`, with `--trace` for the limit table.

The model has 252 tension-only bands covering both directions of all 64 rig axes, with 10 on the midline and 121 on each side. 64 of them cross more than one axis. This is not every ligament in the body, see [Left out](#left-out).

| Region | Bands | Structures |
| --- | ---: | --- |
| Trunk | 12 | Supraspinous, interspinous, anterior and posterior longitudinal. Paired: flavum, facet capsule, intertransverse, iliolumbar |
| Neck | 14 | Nuchal, interspinous, anterior and posterior longitudinal, tectorial membrane, anterior atlanto-occipital membrane. Paired: flavum, alar, facet capsule, intertransverse |
| Hip | 2 × 10 | Iliofemoral (medial, lateral), pubofemoral, ischiofemoral (superior, inferior), ligamentum teres, four capsule regions |
| Knee | 2 × 12 | ACL and PCL (two bundles each), superficial MCL (two parts), posterior oblique, fibular collateral, anterolateral, oblique popliteal, arcuate, posterior capsule |
| Ankle | 2 × 14 | Three lateral collaterals, five deltoid parts, two tibiofibular, cervical talocalcaneal, bifurcate, two capsule regions |
| Shoulder | 2 × 10 | Superior, middle and inferior glenohumeral (two bands and the pouch), coracohumeral (two bands), three capsule regions |
| Elbow, forearm | 2 × 13 | Ulnar collateral (three parts), radial and lateral ulnar collateral, two capsule regions; radioulnar (two), interosseous central band, oblique cord, quadrate (two) |
| Wrist | 2 × 9 | Five palmar, two dorsal, two collateral |
| Fingers | 2 × 45 | Volar plate and two collateral restraints per hinge, three capsular restraints at the thumb base |

The count includes capsule regions, membranes and separate bundles of one ligament.

## Mechanics

Each band has one elongation, `L = Σ arm × angle`. It is slack until `L` passes its threshold, then follows a quadratic toe, a straight line and a smooth ceiling. The moment on each axis is `−tension × arm`, using the same arms, so a band across several axes conserves work. Loading raises tension by up to 15% and unloading lowers it by up to 15%. There is no stored state.

A positive arm means the band tightens in the positive direction. On the limbs, positive is hip extension, external rotation and abduction; knee flexion; plantarflexion, toes out and eversion; shoulder extension, external rotation and abduction; elbow flexion; ulnar deviation, supination and wrist extension; finger flexion. The exported right-hand mesh has its thumb towards +Z and its palm facing the thigh. Wrist X is therefore radial and ulnar deviation, and wrist Z is flexion and extension.

Mia uses 0.92 of the lengths and 0.87 of the stiffness, which makes her moments about 0.74 of Alekss'.

## Evidence

The studies below set **which** band tightens in which direction. I read abstracts, plus the van Arkel full-text tables. Where noted, only a search summary was available.

| Source | Used for |
| --- | --- |
| [Martin et al. 2008](https://pubmed.ncbi.nlm.nih.gov/18237703/), 12 matched pairs of cadaver hips | Ischiofemoral resists internal rotation. Pubofemoral and both iliofemoral arms resist external rotation |
| [van Arkel et al. 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4491667/), nine cadaver hips | Capsular ligaments supplied 66–98% of rotational restraint. Ligamentum teres is secondary, in flexion, adduction and external rotation |
| [Li et al. 2004](https://pubmed.ncbi.nlm.nih.gov/15310565/), in vivo lunge | ACL anteromedial bundle nearly constant to 90°, posterolateral shortens with flexion, both PCL bundles lengthen |
| [Hino et al. 2019](https://pubmed.ncbi.nlm.nih.gov/30352724/), six knees | Both ACL bundles longest near extension and shortest in deep flexion |
| [Siegler et al. 1988](https://pubmed.ncbi.nlm.nih.gov/3366428/), 120 ankle ligaments | Order of ceilings within the lateral group and within the deltoid |
| Colville et al. 1990, *Am J Sports Med* 18(2):196–200, ten ankles (search summary) | Lateral and tibiofibular directions. External rotation unloads the posterior tibiofibular ligament |
| [O'Connell et al. 1990](https://pubmed.ncbi.nlm.nih.gov/2285085/), six shoulders | External rotation loads the superior and middle bands at 0° abduction, the inferior band at 90° |
| [Regan et al. 1991](https://pubmed.ncbi.nlm.nih.gov/1914292/) and [Callaway et al. 1997](https://pubmed.ncbi.nlm.nih.gov/9278083/) | Posterior ulnar bundle tight in flexion, reciprocal anterior bands, 260 N anterior ligament failure load |
| [Distal radioulnar ligament motion](https://pubmed.ncbi.nlm.nih.gov/8409669/), six wrists (search summary) | Dorsal band moves in pronation, palmar band in supination |
| [Dorsal carpal ligament elongation](https://vivo.weill.cornell.edu/display/pubid22633233), 28 wrists (search summary) | Dorsal radiocarpal lengthens towards radial flexion |
| Minami et al. 1983, index finger (search summary) | Dorsal MCP collateral fibres lengthen 3–4 mm from 0° to 80° |
| [Lumbar dissection study 1987](https://pubmed.ncbi.nlm.nih.gov/3584154/), 25 segments | Which posterior bands exist and resist. The model does **not** match its order: flavum was the most restrictive there |
| [Alar ligament study 2020](https://pubmed.ncbi.nlm.nih.gov/31813563/), eight specimens | Alar bands resist rotation, side bending and flexion |

**Estimated, not measured:** every stiffness, toe length, threshold, moment arm and most ceilings. They were tuned to the rig's limits and the previous passive term. Directions for the coracohumeral, foot, forearm quadrate and oblique cord, palmar wrist and spinal intertransverse bands come from general anatomy, not a study checked here.

## Compared with the old passive term

Each end was tested with the other axes at zero. Alekss, Nm, old value in brackets:

| Axis end | At the limit | 0.15 rad past |
| --- | ---: | ---: |
| Trunk flexion 75° | 13.7 (16.8) | 31.4 (118) |
| Neck flexion 55° | 2.2 (2.2) | 4.9 (15.8) |
| Hip extension 35° | 5.9 (14.4) | 16.0 (102) |
| Knee extension −4° | 7.6 (15.6) | 23.5 (110) |
| Dorsiflexion −28° | 5.3 (10.8) | 15.1 (77) |
| Shoulder abduction 175° | 2.7 (5.6) | 5.6 (39.5) |
| Wrist extension 78° | 1.0 (1.4) | 2.5 (9.6) |

The new term is softer past a limit. It resists, but it is not a hard stop, so keep the rig's own angle limits.

| Check | Result |
| --- | ---: |
| Peak moment in 3,000 random poses, up to 35% wider than the joint ranges | 31% of joint strength |
| Weakest resistance 0.2 rad past a limit, 2,000 random poses | 2.6% of joint strength |
| Highest tension in one band | 600 N |
| Average 30 or 60 Hz moment compared with 120 Hz | within 0.02% of joint strength |
| Largest moment in walk, look, talk, carry, rest and shelf clips, wrists excluded | 5.5% of joint strength |
| Same clips, wrist | 13% of joint strength |
| All 32 clips | 33%, wrist extension. The old term reached its 300% ceiling |
| One call on a Mac | about 29 µs with JIT, 81 µs without |

Clip poses were read before the arm and foot corrections. The solver test uses the serialized worklet. Neither the app nor a phone was used.

## Integration

```ts
const passive = ligamentResponse(angles, velocity, small);
```

The [resident solver](../../utils/household-dynamics.ts) adds the band moments to the delivered muscle moments once. Fatigue changes muscle capacity only. The older single-axis pair is used in numerical tests.

## Findings in the existing rig data

- Wrist X now allows ±38° deviation and wrist Z allows ±78° flexion and extension. The limits in the bands and motor controller agree.
- Some raw clips pass the table: wrist Z reaches 138° in `coffee`, foot turn 49° in `turn` and hip flexion 141°.
- Side −1 is called left in code. With +Z forward and +Y up, it is the character's anatomical right. Ids therefore end in `.-1` and `.1`.

## Left out

- **No matching axis:** acromioclavicular, coracoclavicular, sternoclavicular, sacroiliac, plantar, midfoot, intercarpal and toe ligaments, annular and transverse ligaments, and knee rotation, varus, valgus and sliding.
- **Lumped:** the trunk and neck are aggregate regions in this calculation. A [separate spinal model](household-vertebrae.md) distributes their rotation. The [finger model](household-skeleton.md) uses individual flexion hinges with a simplified thumb base.
- **Simplified:** arms are constant and bands do not wrap around bone. A band that is tight at both ends of a range, or through most of it, is tight at one end only. The interosseous central band peaked near neutral in one study but tightens in pronation here. Rotation vectors are treated as independent angles, which is least accurate in large shoulder poses.
- **Not simulated:** injury, creep, ageing and individual laxity. This is an animation model, not a medical one.

## Does it improve the animation?

Most bands are slack in ordinary poses. The earlier [gait comparison](household-anatomy.md) measures the combined effect of muscles and ligaments separately from the arm swing adjustment. It does not isolate a visual benefit from ligaments alone.
