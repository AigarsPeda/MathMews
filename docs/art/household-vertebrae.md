# Spinal joints for Alekss and Mija

28 December 2026. Code: [household-vertebrae.ts](../../utils/household-vertebrae.ts), applied by `articulateSpine` in [native-household-posture.ts](../../utils/native-household-posture.ts). Check: `node scripts/check-household-vertebrae.mjs`, with `--trace` for every joint angle.

The model has 25 joints from L5–S1 to C0–C1. Each has flexion, turn and side bend, a disc, nine ligament bands and six bilateral muscle contributions. Across the spine these give 225 bands and 300 local contributions. The same muscle can act at several levels. The rigs still have four spine skin controls, so the joints are simulated but individual vertebrae are not drawn.

## Mechanics

- **Ends.** The clip sets the rotation from pelvis to chest (17 joints) and chest to skull (8 joints). The joints share it, so the head, hands and contacts stay where the clip put them. The remaining moment at the ends is returned as `reaction`.
- **Passive tissue.** The disc is linear. A band pulls only when stretched: it starts at 60% of the joint's range, follows a quadratic toe, then a straight line up to a ceiling. The same arms convert stretch to moment, so the bands conserve energy.
- **Muscles.** Each level samples bilateral lines of action from [the whole-body table](../../utils/household-anatomy.ts). The moment arms and relative capacities distribute 90% of each external moment. Opposing muscles co-contract so the weakest pull stays positive. The coupled turn and side-bend commands use a two-axis inverse. Activation rises in 32–57 ms and falls 1.65 times more slowly. Force is limited by the previous frame’s whole-body fatigue for that muscle. The same tension stiffens the joint in proportion to each squared moment arm. Regional projections approximate the action of longer muscles across several joints.
- **Load.** Weight above the joint, trunk lean, force in the hands and an optional moment per joint.
- **Time.** Discs and bands creep with an 80 ms time constant. There is no vertebral inertia.

Axes match [household-ligaments.md](household-ligaments.md): flexion, turn, side bend towards side −1. Mija uses 0.74 of Alekss' moments.

## Evidence

Only search summaries of these papers were available. The full texts were blocked or unreadable, so check the tables before relying on a number.

| Source | Used for |
| --- | --- |
| [Cervical rotation in vivo, 16 people](https://pmc.ncbi.nlm.nih.gov/articles/PMC3701975/) | One-sided turn per joint, C0–C1 to C7–T1: 2.4, 38.5, 3.1, 4.0, 5.3, 4.6, 2.3, 1.6°. Side bend uses the bend measured during that turn, which is not a maximum |
| [Lumbar stiffness matrix](https://escholarship.org/uc/item/9bs9f3g5), citing Markolf | Range across L1–S1 in Nm/rad: flexion 120–92, turn 527–613, side bend 92–69. Values between the ends are interpolated |
| [Thoracic segments in vitro, 68 units, ±7.5 Nm](https://pmc.ncbi.nlm.nih.gov/articles/PMC5433776/) | Side bend of 10–12° in the upper and 8–9° in the lower thorax, read as both sides together |
| [Lumbar segments in vitro](https://pmc.ncbi.nlm.nih.gov/articles/PMC5133048/) | Turn of about 0.6–1.7° and side bend of about 4–6° per joint, read as one-sided |
| [Review of cervical motion](https://link.springer.com/article/10.1007/s10439-022-03088-8) | C4–C6 flex most, C1–C2 turns most |

**Estimated, not measured:** flexion and extension ranges, thoracic turn, thoracic and cervical stiffness, the 60/40 split between disc and bands, all band arms and ceilings, muscle forces and arms, masses, levers and time constants.

[Walking EMG in 19 adults](https://pmc.ncbi.nlm.nih.gov/articles/PMC5098207/) motivates separating longissimus, multifidus, rectus abdominis and external oblique activity. The per-level assignments and response times are animation estimates. The whole-body [model references](household-anatomy.md) describe the source of the muscle parameters.

## Skin controls

The controls sit at L3, T7, the collar and C2. A gain per control and axis matches the previously approved pose when the spine is unloaded. Each control stays within 3° of that pose, which protects the shirt and collar. A heavy load can therefore change the joint state more than the picture.

## Use

`articulateSpine(manager, identity, rig, chain?)` returns the joint state. Without `chain` the joints settle immediately. For live timing, store the result and pass it back:

```ts
state = articulateSpine(manager, identity, rig, {
  previous: state, seconds, small: id === 'mia', loads: { hands: 20 },
});
```

`loads.moments` holds three values per joint and `loads.strength` one. `vertebralResponse` returns the passive moment, stiffness and band tensions of a single joint. Clear the state when the asset changes.

## Limits

- Not a medical model. It has no vertebral translation, disc pressure, compression or separate facet contact. Rib motion drives the clothing separately.
- The state reads whole-body fatigue and does not integrate a second fatigue state. The trunk and neck ligaments in `household-ligaments.ts` describe the same tissue as whole regions, so do not add both moments.
- Pelvic tilt has no control in the rig. Trunk flexion uses chest pitch, limited to 0.23 rad.
- Small-angle sums join the joints. Large combined neck turns are approximate.
- Not tested on a phone. The check reports the step time in Node.
