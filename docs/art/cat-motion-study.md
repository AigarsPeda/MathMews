# Cat movement study

## First braking contact and camera lead, 1 January 2027

Review of the simulator footage showed the paws coming close together earlier than the old 300 ms test covered. The compact replay now checks the last 800 ms of route time, including the last gallop before braking. Trial 546 widens the landing on the approach to a curved stop and arcs the airborne forepaw around the supporting wrist. At 20, 24, 30, 60 and 120 Hz, the minimum lateral separation between the two forepaw centres over that interval changed from 103/89/50/54/88 mm in trial 541 to 110/94/90/96/112 mm. At 24 Hz, the right forepaw still passed 5 mm beyond the torso centreline in flight. Two paws can still overlap from the camera's perspective.

The lens now starts rising earlier for a fast sweep and lifts farther if the cat is running away. On the same 30 Hz simulation, time within 15° of the camera axis with less than 83% of a horizontal spine projected on screen fell from 0.23 s to 0.07 s. Mean camera pitch increased from 48.9° to 49.5°. This is a geometric estimate for the unobstructed route. The camera still passes behind the cat during the turn at the door.

## Launch and smoke at night, 1 January 2027

In trial 541 the body follows the same turn ramp as the diagonals on checked departures. Over the first 550 ms of the 460-point replay, the largest change of heading in one 30 Hz frame fell from 13.78° to 12.53°. The first 10 cm still took 0.17 seconds. The new limit in the compact replay test applies to the opening turn only.

Night smoke now loses brightness and opacity as it disperses. Broad shaded folds in the texture separate the overlapping puffs without extra geometry. The shadow test compares the same kick at night and noon, including the wake near the pad. The maximum simulated opacity over the hind paw remained 0.094.

## First push and final braking steps, 1 January 2027

Trial 539 uses the same 460-point replay as trial 494. On departure from the flag the loop camera leaves the first push visible before leading the cat. The transition uses distance travelled so a delay before launch does not consume it. In the first 0.4 seconds the largest distance between the cat and the tracking centre grew from 68 to 156 mm at 30 Hz. The chest stays low as the cat reaches forward into the first gallop. The dust plume grows rounder above a darker base. The trigger still requires 160 ms of sustained slip.

At the cabinet, turning the chest over a planted paw used to carry that paw up to 95 mm past the centreline. The outside forepaw now gets priority when both need to step on the same frame. Over the last 300 ms of the replay, the smallest signed separation across the body at 30 Hz changed from −7 to 122 mm. At 20, 24, 60 and 120 Hz the minima were 122, 84, 122 and 122 mm respectively. These are distances between the centres of the posed forepaws. They do not measure screen overlap. The compact replay checks this separation at 30 Hz. Use `npm run test:cat-trail:flag` for the short test with the start, running join, four bends, final steps and delayed first frame. The full traffic suite also tests all twenty pedestrian cases.

The 30 Hz run joined at 1.87 m/s, finished at the flag and emitted seven puffs across four sustained slides. The maximum difference from the accepted path was 5.10 screen points. Across the five fixed clocks, minimum speed between acceleration and braking was 1.26–1.30 m/s. A blocked finish can still require a safety stop. Run `npm run test:cat-trail`, `node scripts/check-apartment-trail-gaits.mjs`, `node scripts/check-native-shadows.mjs` and `npm run test:cat-trail:pan` to check the movement, camera, contact and drawing regressions.

## Replaying through an occupied doorway, 1 January 2027

A simulator replay ran into the time limit at the nursery door. The resident had reached the last waypoint and was still standing in the opening. The household now lets a free resident step aside even after finishing a walk. It checks the recess against the running path before falling back to the local door check. The forecast and the actual step use the same quicker turn and walking pace. A stale prediction used to send the cat around a person who had already moved.

The extension test adds four positions at the nursery door to the previous sixteen traffic cases. On the compact route in trial 532 all twenty reached the flag. The minimum speed outside the first and last 0.8 seconds was 1.03 m/s and the smallest separation was 0.85 m. The four new cases stayed above 1.18 m/s. A separate stress test introduced the same four blockers on the return at 22 seconds. The slowest of these improved from 0.53 to 1.18 m/s. The sudden appearance of a resident is a test condition only.

The side camera now anticipates a crossing of its viewing axis using the runner's upcoming headings. On the unobstructed 30 Hz replay, time spent within 15 degrees of the axis with less than 83% of a horizontal spine projected on screen fell from 1.40 to 0.23 seconds. This geometric estimate does not include furniture or measure the captured image. Some rear views remain on the way back through the door. A further camera comparison on trial 540 eased the start of the counter-pan when the cat runs away. At 30 Hz the time looking at the back within 25 degrees of the spine between 23.3 and 25.5 seconds dropped from 0.23 to 0.17 seconds. The variation in yaw over the whole run dropped from 10.22 to 10.00 radians. The first and last steps and the route were unchanged.

## Drawing through rooms and replaying the extension, 1 January 2027

The original extended replay measurements below use trial 494. Keep the saved start separate from the cat's current position. The actor signals the first crossing of a 25 cm radius once, so the approach caption stays in sync when someone steps into the route. The screen test rejects a callback from a previous run and checks that changing the caption keeps the same travel object. A short approach under 60 cm skips the extra caption.

On the first cut of the eight, the bank and the skid were both steering the tail across the outside hind foot. Reducing the second contribution keeps the tip following the spine. The actor still checks clearance against the walls. The cabinet at the flag now belongs to the partition mesh so the follow camera can cut it down along with the wall. The full cabinet remains in the apartment and the navigation geometry is unchanged.

The compact replay now also puts one pedestrian at the door and a second at the eight. Hold the first person's reserved spot when choosing the second one. Across the eight traffic setups at 30 Hz the minimum speed between launch and braking was 1.18 m/s or higher, with at least 0.865 m of clearance. Eight more scenarios reproduce two different interruptions seen in daylight recordings 461 and 462. Four start a walker towards the bedroom at 16, 17, 18 and 19 seconds. Four start someone on the kids’ room threshold. The household now sees which door the cat will use next. A walker outside the doorway can wait for the crossing. Someone already on the threshold takes a side step off the sprint line. A short approach to a detour keeps its speed if it still follows the drawn path. Across all 16 cases the slowest speed between launch and braking was 1.034 m/s and the closest pass was 0.850 m. The fixed-clock measurements use a separate run with stationary residents. Simulator recordings include the live household, which need not produce the same encounters.

At the cabinet, the hind pair now lands sooner to carry the shoulders through the last turn. In the 30 Hz recording of the rig the wrists finished planting about 120 ms before the stop, previously 60 ms. The camera uses the bend of the last stride to start lifting before the cat turns away through a doorway. It still passes directly behind the cat briefly.

Run `node scripts/check-native-shadows.mjs` to check the plume at three camera heights, in both directions and in daylight and darkness. The mean area above 15% opacity in the test grid behind the paw increased from 0.0217 to 0.0313 m². Peak opacity sampled over the toes rose from 0.086 to 0.096. These measure the projected texture in the test rig. The simulator films show how it blends with the actual floor. The smoke still requires 160 ms of sustained slip and the scratch lines fade more quietly beneath it.

The drawing layer follows the last submitted camera step. Worklets Core can update a shared object in place. Copy the two step numbers before writing the next pair or the renderer may lose its own acknowledgement. In two iPhone 17 simulator recordings the stroke stalled after about 59 points of edge travel. A repeat with the fix carried a bedroom eight into the kids’ room. The cat ran the extension and stopped at its new flag.

Run `npm run test:cat-trail:pan` to check a phone and both tablet orientations. In the 768 × 620 landscape case the second sample passes a kitchen marker. The marker needs its own height for picking. Retain the floor point from the same touch in case the planner rejects the landing. The largest distance from the planned input to the finger path fell from 10.86 to 0.85 points. Across six viewport sizes there were 336 pans over 23,520 frames, 199 room crossings and 252 landing taps. The largest finger-path error was 0.89 points. The overlay and the reported camera agreed to 0.01 points. When reports are deliberately delivered one frame late, the overlay can still trail the room by one step, up to 11.5 points on the tested tablets, down from 15.8. The pending travel limit scales with the frame interval and never reverses a move already queued. A cap of 16 points on all unreported travel cut short the slowest phone stroke over both sofas and the shelf. Allowing up to 18 points at 20 Hz retained all six versions of that stroke. These are simulated presentation schedules.

The extended replay starts beside the kids’ cabinet, crosses an occupied hall, follows the bedroom eight and returns to the cabinet. A 36-second iPhone 17 simulator recording averaged 50.6 captured frames per second, including the lead-in and finish. The camera now anticipates a pedestrian crossing and accounts for the bedroom wallpaper extending past the exterior corner. A comparison of the last turn showed the wall hiding part of the cat for about 0.14 seconds before the panel correction. The full body remained visible in the corresponding frames afterwards.

Run `node scripts/check-apartment-trail-traffic.mjs extension` to replay the same bends from a compact set of floor points. The longer reference measurement used all 460 saved points, empty rooms, the built-in cabinet and stationary residents at 30 Hz. The first 10 cm took 0.17 seconds, down from 0.40. A reversal can use 41 cm of lateral space if the wider arc clears the floor grid. A second check tries the previous 29 cm push when space is tight. The crossing hind paw accelerates as it hands off to the gallop. Lengthening the first lateral push from 235 to 390 ms raised the speed at the crossover from 0.61 to 0.99 m/s. The minimum speed outside the first and last 0.8 seconds of route time rose from 0.38 to 1.28 m/s. The closest pass to the start narrowed from 18.7 to 5.2 cm and the cat crossed at 1.87 m/s. The maximum distance between sampled movement after the join and the accepted preview was 5.1 screen points in either direction. A straight stroke crossing a solid wall still needs a route through the door.

The preview error excludes changes made to the drawing by the route planner. Of 460 raw samples, 435 lay on accessible floor. Their distance to the nearest replay sample had a median of 2.31 points, a 95th percentile of 5.63 and a maximum of 9.31. Including the 25 blocked samples raises the maximum to 81.98 points. The largest excursion in the second stroke lies outside the apartment outline. These nearest-point distances do not establish the order of visits at self-crossings.

At the flag the cat winds up for 20% of the turn while already moving through the checked arc. Its hips turn about 3 degrees during the first 30 Hz sample and 14 degrees per sample at peak speed. The rear paws step toward an idle stance, then push off at different times. Over the first 0.433 seconds the largest horizontal step between consecutive samples, including the airborne swing, fell from 276 to 124 mm at 30 Hz. The same measurement gave 62 mm at 60 Hz and 31 mm at 120 Hz. Measure planted movement from world-space paw transforms. A planted pad moves backwards relative to the advancing hips.

In the 460-point replay the first three sustained slides above 30 degrees of commanded skid lasted 0.43–0.57 s at 30 Hz. The last, shallower turn held for 0.40 s, up from 0.13 s. The command measures how far the rig tries to swing the hips. Against centred velocity, the actual chest-to-pelvis axis had median angles of 54°, 53°, 42° and 47° in those four windows. The lowest angle in the second cut rose from 14° to 24° after the shoulders started turning faster on a loaded reversal. In the compact extension test, 32 of 44 loaded samples had a lateral component greater than 0.64. The slalom test also measures the posed chest-to-pelvis axis against travel. On each mirrored hairpin all ten fully loaded samples showed a sideways component above 0.30. At 120 Hz the largest horizontal step of the outside pad between low contacts on the short reversal fell from 140 to 21 mm. The check uses pad centres below 31 mm from the floor on consecutive samples during a marked slide.

On the straight after the last doorway the camera used to pan with the approaching turn before switching sides. Opening the side view on the preceding stride reduced the longest rear view from 0.47 s to 0.10 s between 24.6 and 27 s. This measures the posed pelvis-to-chest direction within 20 degrees of directly away from the simulated camera at 30 Hz. At the preceding doorway, easing into the pan reduced the longest rear view from ten consecutive samples to four. These tests do not measure face visibility in the recording.

The day recording 424 showed two slow turns beside a resident. The night recording 435 had different traffic. Test the interaction separately with `node scripts/check-apartment-trail-traffic.mjs extension`. A waiting resident, two walkers already en route and a newly assigned walker changed goals without jumping. The minimum swept gap was 0.876 m. The low point in speed was the same in all four cases as in the compact replay without a walker. Seated people, people carrying an object and work at a fixture remain committed.

A later daylight run (443) slowed for several seconds at the kids’ room door. The replay connector crossed only once, too early for the repeated-loop check. With a resident at (−2.0, 3.29) the cat was held for 5.93 seconds in the first 9.4 seconds of a 30 Hz test. On the other side (−2.8, 3.29) the hold was 6.57 seconds. A new walker targeting (−1.9, 3.4) caused a 5.33 second hold. For a door on the sprint line, clear even a single pass and have an approaching resident step to the side of the jamb. All three compact replays finished with at least 0.865 m of clearance and no hold. The night recording 448 used different traffic. It verifies the visual result separately.

The loop camera can now open to 0.68 radians from the diagonal on a sustained retreat. Project the approach to a tall wall onto the horizontal screen axis. At the old angle a small gap in the image could represent metres along the two scaled sight lines. A moving test reproduces the earlier hidden nose at 20 Hz and checks clearance up to 120 Hz. On the last approach, use the wall tangent to show the braking paws. Crossing the same spot earlier does not trigger the finish pan.

On the four cuts, lifting the hips and lowering the chest under sustained load reduced the peak vertical gap from the pelvis up to the chest from 58 mm to 21 mm at 30 Hz. At the last cut the median torso angle measured 47° at both 30 and 120 Hz. The 20–120 Hz tests counted six to eight smoke impulses. All began during sustained slip.

Run `node scripts/check-apartment-trail-challenges.mjs greeting` to send Maple through the kids’ room door at four offsets. Two of these runs previously failed to finish. All four cleared the door without a traffic hold and kept at least 0.81 m of separation. The ground motor test checks the captured iOS worklet helpers after Babel transformation. A helper declared too late previously passed the Node simulation but crashed the device build.

Run `node scripts/check-apartment-trail-challenges.mjs doorLoop` for the dog and pedestrian arriving at the same exit. On a single floor leg the cat can take the quicker diagonal steps after a traffic diversion. The 1 s errand with 150 ms dispatch finished in 11.6 s instead of 11.8 s with three detours and 77 cm minimum separation. A subsequent jump still uses its own preparation time.

In this fixed-clock run, the outside hind pad stayed within 8 mm of contact height for 68 marked frames. The scuff follows the final posed pad within one pad radius and ends when the hind leg stretches out. The maximum horizontal distance between the mark centre and the pad fell from 14 cm to 2.9 cm. All seven smoke releases began on the outside paw. A floor cut now requires at least 2 radians of turn and 160 ms of continuous loaded slip. A planted pivot has a separate slip threshold. The renderer can retain the previous scuff endpoint over a brief extension, up to 75 ms between nearby samples, without depositing a mark during the gap. The tail of a puff can drift away from the contact. The measurements in the next two paragraphs describe the separate bedroom test.

The [turning reference](#straight-gaps-and-sudden-changes-of-direction-31-december-2026) informs the order of the foreleg catch and hind slide. The clearance, dust and camera timing are staging choices. On the 213-point eight at 30 Hz, the outside hind used to lift up to 40 mm over a skid mark. The final pose now skims within 9 mm through 45 marked samples. The opposite hind keeps its recovery arc. The nine dust contacts fall in four tight cuts. The broad lobes stay smoke-free. A turn along a wall has a shorter, staggered wrist adjustment. Using the same adjustment on an open slide limited one hind pad to 17 mm of travel, so the open finish retains its longer steps.

In the same run the camera now leads the runner on a straight and turns against a sustained bend. Between 1 and 14.6 seconds, the longest stretch with less than 40% of the spine’s horizontal length visible across the screen fell from 0.57 to 0.27 seconds. This is a bearing measurement from the chest and pelvis in the floor plane. It does not measure occlusion. Run `npm run test:cat-trail` for camera limits, wall clearance, wrist loading, the outside pad and the freehand replay. Check the actual simulator recording separately from the actor tests.

## Replaying a freehand eight, 1 January 2027

Run `node scripts/check-apartment-trail-traffic.mjs firstTurn` for the start and first reversal. The 213-point bedroom stroke starts beside the door and ends against the opposite wall. On replay the cat must turn around before running back across the saved start. With the diagonal steps overlapping the first push, the first 10 cm took 0.23–0.24 s at 30, 60 and 120 Hz and with uneven frame times, down from 0.34–0.37 s. At 30 Hz the actor crossed the start at 1.90 m/s. A faster pivot skipped a hind lift at 24 Hz, which the `slalom` check catches.

On interior retraces, use up to 19 cm of turning radius and allow room for the outside paw next to a wall. Doors, the saved start and the last braking stride have their own clearance checks. In `busyEight` the largest centre-to-ink error after the moving resident stepped aside was 9.7 screen points. This measures the run against the drawing in one direction. The final drawn point was inside wall clearance, 18.2 points from the nearest safe position on the run.

The portrait loop lens now reaches 2.28×. A shallow lift when the cat is running toward or away from the viewer helps separate the feet. At the end, a soft contact shadow fades with the height of the body above the floor. Smoke still requires 160 ms of continuous slip. A sweep releases the cloud earlier than a reversal. Check daylight and night separately.

The render runtime keeps one copy of the active route to avoid repeated reads through native array proxies. A changed command or detour replaces the entry. The shared route remains available when the renderer changes. In a simulator recording, the middle 13 seconds contained 725 presented frames with a 33 ms 95th-percentile interval. These are capture timings. The measurements above come from separate actor runs. Physical phone performance remains unmeasured.

## Loop framing and wall approach, 1 January 2027

The [Hot Soup turn sequence](https://youtu.be/_BDycvDO4Is?t=8) shows the forequarters leading and the rear paws catching up. The timing here is a game tuning choice. In the last braking stride against a wall, start steering 40–70 ms earlier and limit rotation to 3.65 rad/s. Reducing the rate alone put the coat 4.4 mm into the trim at 30 Hz. With the earlier turn, all 37 posed approaches in `node scripts/check-apartment-trail-traffic.mjs wallFinish` cleared the trim by at least 21 mm. The bedroom replay still crosses its start at 1.90 m/s at 30 Hz.

Repeated ground loops hold a 1.98× side lens through the flag, with the usual clearance over obstacles. The wake narrows toward the toes and trails the loaded paw by up to 135 mm with 25 mm of lateral freedom. The 213-sample replay had the same 32 emissions at 30 Hz before and after the braking change. Run `node scripts/check-native-shadows.mjs` and `node scripts/check-trail-camera.mjs` to check the pad gap, lens and replay transition.

On a loaded skid the pelvis now follows 40% of the usual gather cycle, holding the rest of its sideways displacement between footfalls. A stronger hold pushed the sideways hip measurement to 183 mm on broad loops. The final sweep measured 172–175 mm. In the 30 Hz bedroom test, the largest change of the projected chest-to-pelvis axis in the floor plane at the first hairpin fell from 22.4° to 20.4° per frame. On the turn beside the far wall it fell from 19.7° to 17.3°. A rear-on turn can still look like a pivot. The first turn covers 1.75 m in the 1.63–2.40 s sample window, with a minimum speed of 1.84 m/s. The lens pans into the turn at up to 1 rad/s while the pitch opens from 41° to about 48°. A full retrace facing the lens gets a smaller lift to reveal the rear paws.

The furniture draw list follows the padded screen edges. Horizontal displacement and the change in yaw padding share the existing 2.5% screen margin. A two-second turn with simultaneous panning at 60 Hz required 32 visibility passes, down from 100. The camera test covers all four far corners on both leads at 20, 30, 60 and 120 Hz. A zoom, resize, furniture edit or detail change still refreshes the list immediately.

To show the rear foot sweep seen in the turn sequence, project the outside hock onto the hard floor during a moving slide. Two fading strokes are a stylized cue. Leave 40 mm of the arc under the pad for the next sample to round off. Up to eight segments stay fixed in apartment coordinates for at most 340 ms. A pause or a gap of 360 mm breaks the stroke. Rugs suppress the effect. Smoke still requires 160 ms of sustained slip and a foot contact. Rebuild both textures with `node scripts/3d/build-contact-shadow.mjs --skid`.

A dog already greeting the cat can step aside on the first frame of a replay. When another nearby greeting starts during the run, the dog can turn to face the cat from its current position. In the second-greeting test, Maple receives another order at 1.63 s. At 24, 30 and 60 Hz the cat travelled 2 m in 1.95–1.97 s with at least 75 cm of separation between centres.

Braking probes skip extra lookaheads for the gaze and slide. In the last 0.8 s of the 30 Hz replay, the instrumented frame loop, including one reference sample per frame, called `catPathPoint` 492 times before the change and 344 after it with the same hip motion. The busiest frame went from 53 to 36 calls. The rear paws, chest and pelvis matched throughout that comparison. Device frame time needs a separate measurement.

## Trail playback and braking, 1 January 2027

Run `node scripts/check-apartment-trail-traffic.mjs busyEight` for the 213-sample bedroom figure eight with a resident on the return line. The cat leaves the flag, crosses the saved start, doubles back and finishes at the same flag. A short approach can fold back over its own braking line. Two curves now meet at a common tangent on the outside of the turn. The planner checks each segment before accepting the change. The actor can keep the incoming stride on that arc when the wider paw clearance and the live distance to the resident allow it.

At launch, a free adult who has finished an activity can walk clear of a repeated crossing. This requires a direct step in the same room and enough approach distance. In the 30 and 60 Hz bedroom simulations, the resident moved from (0.8, 1.1) to (1.16, −0.97). The cat kept the original route with at least 86 cm of separation and finished in 16.2 s. The camera accounts for the lower shoulder height when only the side of a person overlaps the cat. The fixed-person tests still exercise the fallback.

At the bedroom wall a greeting can target the cat’s old position, right on the finish flag. The dog can now yield during a greeting and the nearby resident accounts for the dog's position when choosing a side. Five runs including the greeting at 24, 30 and 60 Hz finished in 15.53–16.67 s with no traffic hold and at least 77 cm between centres.

On the unobstructed figure eight, measure from each replay position to the closest segment of the original 213-point stroke, excluding the automatic approach. Tighter arcs on retraced segments reduced the maximum deviation from 14.17 to 11.89 px and the 95th percentile from 10.16 to 8.59 px at 30 Hz. The minimum speed outside the first and last 0.8 s remained 1.84 m/s. In the opposite direction the farthest stroke sample was still 18.23 px from the run where the wall limits the approach. With a resident stepping aside the maximum deviation from the stroke was 11.93 px at 30 Hz and 12.00 px at 60 Hz.

If both sides of a return loop run through a resident, the planner first tries to translate the bend as a whole. It checks each shifted segment inside the same room and fades the displacement in and out along the stroke. If the loop does not fit, the shorter bypass remains available.

With the resident at (0.8, 1.1) in bedroom coordinates, the 24, 30 and 60 Hz runs took 17.75, 17.73 and 17.82 s. Minimum centre separation was 0.85 m. For heading changes above 60° in approximately 400 ms, the shortest path travelled was 78.0, 75.2 and 75.4 cm respectively, excluding the initial 1.5 s and final 0.75 s. The second and third bypasses sustained over 20° of hip slide in a running gait for 0.70–0.83 s and 0.87–0.92 s.

The 9 cm household grid can flag a flank beside a wall even when the posed cat fits. For a free centre more than 75 cm from doors, recheck marginal flanks against the apartment walls and furniture before ruling out a slide. A turn crossing ±π can also lose its sign. Follow the entry, middle and exit tangents to identify a continuing reversal. Full steering returns when the nearby residents have cleared the turn. On the third bypass the outside paw left marks for 0.33–0.37 s beside the wall. The closest posed vertex, including the whiskers and tail, cleared the trim by 32–44 mm.

The alternative placement at (1.1, −1.5) needed a tighter turn with 21.3 cm of travel at 30 Hz. The longest slide after its single detour lasted 0.97 s. The hips stayed beyond 20° in a running gait for 0.33 s below 0.6 m/s. Smoke still needs sustained grip loss and actual travel. These measurements come from the simulated rig. The daytime iPhone simulator recording has a 61.7 ms frame gap at the first reversal and does not establish physical device performance.

Run `node scripts/check-saved-trails.mjs` to test a replay from a shelf with a reader near the start. A symmetric turn rounded away the start by 85.6 mm and exceeded the 80 mm tolerance. Curving just the approach matches the outgoing tangent at the original gate. All 25 reader placements kept the landing and finish, with at least 73 cm of separation on approach and a minimum speed of 0.328 m/s within 1 cm of the gate at 60 Hz. A clear straight replay crossed at 3.50 m/s at 30, 60 and 120 Hz.

The unobstructed playback measurements below describe the same drawing without that resident. At 30 Hz the largest distance from a point on the accepted line to the nearest sampled position on the run was 56.5 px with the shorter bypass and 44.1 px with both turns retained. This distance does not measure the order of the turns. The test also checks each return slide independently.

On the last return, a person passes through the sightline. The side camera retains its lead on approach and starts descending once the cat is moving clear across the screen. At 16.90 s in the 30 Hz simulation this reduced the pitch from 75.7° to 70.3°. Wall clearance still takes priority.

The side camera now lowers the bathroom facade and the adjacent sills for playback. Drawing and ordinary room use retain their original walls. In the 38.91 m replay the pitch at the recess stayed at 28.33° across 20, 24, 30, 60 and 120 Hz. The camera can still rise to clear furniture or a resident. Run `node scripts/check-trail-camera.mjs` and `node scripts/check-apartment.mjs` after rebuilding the shell.

The same replay at 30 Hz crossed the saved start at 1.90 m/s. The minimum speed outside the opening and closing 0.8 s was 1.84 m/s. The median deviation from the approved line was 0.96 px and the maximum was 8.74 px on the join. The raw stroke can differ more where it enters a wall. These measurements cover one drawing.

The side camera uses the direction of the last strides to open the view when the cat runs away from the player. A sustained departure can raise the pitch by 13°. A running hairpin needs an earlier cue because the hips can cover the chest before the departure filter responds. The actor now sends a filtered signal for banked turns over 138° that pass through the direction away from the camera. Furniture and people can still raise the lens higher.

When a loop repeatedly heads away from the viewer, choose a base bearing during the initial zoom. Return to it between hairpins. The two back walls contribute in proportion to the distance travelled toward each. A balanced loop keeps the diagonal. The bedroom eight starts at 41° elevation after the zoom, with a bearing of 26.7° instead of 45°. This increases the horizontal projection of a one-metre X stride from 71 to 89 cm at world scale. The opposite room axis then appears shorter. The obstruction rays and dust follow the chosen bearing. Test both directions with a post and a person between the lens and the cat. Drawing and reduced motion keep the usual bearing.

Before adding the side bias, the 213-sample bedroom figure eight at 30 Hz reached 51.58° on the away-facing reversal. From 10.90 to 11.20 s of actor playback, the smallest chest-to-pelvis separation projected onto the camera plane increased from 181 to 204 mm. This measures the posed rig projected at world scale. A paw can still be hidden behind another limb. The camera test covers both directions at 20, 24, 30, 60 and 120 Hz.

On a clear straight approaching a wall, the last steps now follow a curve tangent to the wall. The flag stays fixed. The planner tests each segment and retains the old path where there is a bend, a nearby replay checkpoint or insufficient clearance. In the same replay at 30 Hz the path length changed from 38.91 to 38.97 m. During the last 0.7 s above 0.05 m/s the summed absolute distance perpendicular to the cat’s heading fell from 35.3 to 29.6 cm. The largest heading error fell from 82° to 58°. The remaining sideways travel is visible while braking. The join speed and minimum interior speed stayed at 1.90 and 1.84 m/s.

The wall curve, recovery reach and smoke are staging choices. The [turning reference](#straight-gaps-and-sudden-changes-of-direction-31-december-2026) shows the forequarters leading and the hindquarters sliding. The [walking measurements](#ground-propulsion-and-braking-28-december-2026) do not establish braking distances in an indoor sprint. The long diagonal stop in the alternating 15/30 Hz test exposed 352 mm of rear paw reach. Taking more of the excess reach at toe-off brought the maximum down to 311 mm across the two mirrored approaches. Check the posed skin, foot placement and terminal tangent with `node scripts/check-apartment-trail-traffic.mjs wallFinish`.

For a quick check after adjusting the stride or the slide, run `node scripts/check-apartment-trail-challenges.mjs return-busy-2.875-180ms return-busy-2.925-50ms` and `node scripts/check-apartment-trail-gaits.mjs`. The two four-door runs took 31.2 and 32.6 s with no traffic hold. The gait check also covers a slow doorway correction that must keep its grip. The full challenge run covered 215 timed runs and four drawings. In 173 runs the traffic controller never stopped the cat. The largest total hold was 0.37 s on `bath-maple-late-6.7`. The longest slow interval was 0.99 s on `bath-night-late-6.35`. In `doorLoop-0.75-50ms` the dog starts moving aside and receives another errand during the first stride. The cat previously spent 1.39 s below 0.1 m/s, including a 0.40 s wait and a planted 150° reversal. Keeping the first stride reserved through the initial turn lets the dog continue to yield on a fresh short sniff. The longest slow interval fell to 0.83 s, including the initial turn. The traffic hold fell to 0.17 s. In the same course a new destination could turn the dog back across the line even after the dog cleared it. For an unstarted short sniff, check both the dog and the new destination against the opening two metres. The distance to the waiting spot is measured across the planned stride so a second sidestep does not put the dog in the return arc. Ignore the opening segment after 1.6 s or 22 cm of travel from the start.

For the three sensitive start times run `node scripts/check-apartment-trail-challenges.mjs doorLoop-1-50ms doorLoop-1.25 doorLoop-1.5-250ms`. Use `doorLoop` for all 23 timings. Track total traffic hold separately from the longest interval below 0.1 m/s. The latter includes the planted turn that faces the cat down the lane. The maximum over 23 doorway runs fell from 1.38 to 0.83 s. Hold time on `doorLoop-1-50ms` fell from 0.40 to 0.08 s. The closest pass in these runs was 76 cm. At 150 ms dispatch, `doorLoop-1` took 12.1 s instead of 11.7 s with an extra detour, despite the shorter hold.

When a walker blocks the bathroom door, a new floor route can begin with a 176° reversal. Keep the two planted diagonal steps and shorten the pivot progressively above 135°. The prediction and playback use the same duration. In `bath-night-late-6.35` the longest slow interval fell from 1.20 to 0.99 s. At 6.5 s with either one or two new arrivals, it fell from 1.08 to 0.89 s. A more aggressive pivot added a second detour and a 1.31 s pause at the sofa. Check all three with `node scripts/check-apartment-trail-challenges.mjs bath-night-late-6.35 bath-night-late-6.5 bath-queue-6.5`.

At a wall the last hind adjustment of a short walk now aims under the resting hip. The wall finish test includes short diagonal approaches from both sides at four frame rates. Run `node scripts/check-native-shadows.mjs` to check the skid cloud at a tracked pad. Rebuild the shaded plume with `node scripts/3d/build-contact-shadow.mjs --skid`. The actor requires 160 ms of sustained slip before releasing a puff. A tracked foot primes a transparent quad on contact. Its smoke builds from 18 to 60 ms after release and starts dispersing at 80–160 ms depending on grip recovery. In the 30, 60 and 120 Hz open 180° reversals, the minimum speed ranged from 0.92 to 1.85 m/s with two or three puffs. The passage through a doorway reached 0.83 m/s. These measurements describe the game rig.

The braking solver reuses the current route pose and only probes the part of a step that can extend the 92 ms minimum swing. In that replay it made 105 additional route samples instead of 179. The two rear pads, chest and pelvis matched to within 0.001 mm. Run `node scripts/check-cat-ground-motor.mjs` for the worklet budget and `node scripts/check-apartment-trail-traffic.mjs wallFinish eight` for the posed wall approaches and the two lobes of the figure eight.

The final wall turn now peaks at 238°/s in the 30 Hz bedroom replay, down from 275°/s. The hind feet retain the previous support position and use the known wall tangent at the flag. After changing the turn timing, this reduced additional route samples from 95 to 45. Both hind pads, chest and pelvis matched at all 478 frames before and after the optimization. These counts measure work in the solver. Simulator frame times also include rendering and capture.

The longer four-door tour still needs a planted reversal beside the shower. A tested one-sided arc cleared the centreline but swept the tail through the shower. Keep the compact turn until both the posed body and the return through traffic clear. The finish reservation now also covers a dog walking to sniff the same tile. Verify the dog brakes, clears its predicted lane and resumes after the run with `node scripts/check-apartment-trail-challenges.mjs doors`.

## Replaying a trail, 31 December 2026

**Replay** starts where the cat stopped. **Keep drawing** adds strokes after the flag. **Start** then runs the full extended course. The bookmark opens **Saved trails**. Each account can store 20 named trails on this device. Names have a 30-character limit. Guests have a separate library.

The saved points describe the drawing in apartment coordinates. Furniture targets follow their supports. Replay checks the layout for moved furniture and fallen objects. It reuses the most recent approach only for the same drawing, unchanged layout and identical cat position. The actor checks live traffic on every run. The approach and any traffic detours stay out of the saved drawing. A clear, aligned join shares one acceleration ramp. A missing support or an unreachable start leaves the current drawing in place.

Run `node scripts/check-saved-trails.mjs` for persistence, repositioned furniture, crawls and approaches. In the clear corridor the minimum speed within 0.5 m of the saved start was 3.50 m/s at 30, 60 and 120 Hz. Run `node scripts/check-trail-screen.mjs` for the controls, including interrupted runs and seven-room extensions.

Run `node scripts/check-trail-pan-anchors.mjs` for edge scrolling. Repeat with `370 464` and `716 695` to cover wider views. The test checks the projection of markers and both strokes against the last reported camera frame. It also stalls the renderer for 600 ms and starts a new touch before the last report arrives. At 360 × 460, across 56 pans and 47 room crossings, projection error stayed below 0.01 px. Finger-to-ink error reached 0.86 px with timely reports. Delaying every camera report one frame raised that error to 13 px in side view and 12.5 px overhead.

Check presentation timing separately by recording a horizontal drag to the left edge in the bedroom. Track the start of the stroke against the back wall corner, allowing for perspective. In an iPhone 17 simulator recording, the time-weighted mean absolute offset during the same portion of the side-view pan (about 0.56 s) fell from about 32 to 2 screen points. A brief offset of 23 points remained. Frame delivery on physical devices can differ.

Run `node scripts/check-apartment-trail-traffic.mjs replay` to check the return past a reader between the sofa and shelf. The cat must visit the start before taking the returning branch of the figure eight. `node scripts/check-cat-reader-yield.mjs` also blocks the detour to exercise the reader stepping aside and resuming a task.

Run `node scripts/check-apartment-trail-challenges.mjs --bend-sweep` to vary the timing of the dog and walker on the 55.7 m return route. All 69 runs finished. In 62 the traffic controller never stopped the cat. The longest total hold in the other seven was 0.43 s. The separate pause measurement includes planted turns and jump preparation.

### Delayed passes and tight turns

Run `node scripts/check-apartment-trail-challenges.mjs dogApproaching return-busy-2.875-180ms return-busy-2.9-180ms return-busy-2.925-180ms`. The 56.6 m return crosses four doors in both directions. The three delayed runs use 50 ms in the JS queue and 180 ms between sampling the scene and publishing a result. A second set uses 50 ms for each stage.

The movement controller measures the time to publish even when no path is found. If a slow search proposes a long loop, the cat checks the crossing again while its swept collision brake remains active. A braking stride can meet a diversion at a right angle. On a final floor run, the planner now blends those tangents only if the new arc clears the room and the residents. It keeps replay checkpoints and jump approaches intact. A search reuses its occupancy grid and repeated forecasts, and the next search starts with fresh occupants.

In the 180 ms cases the longest total time held by traffic went from 1.76 s to zero. The slowest continuous stretch below 1 m/s while yielding still lasted 2.07 s. The separate pause measure includes the planted turn at the start. Capture simulator frame timing without running the challenge workers alongside the recording. The locations of the residents vary between real playbacks.

## Straight gaps and sudden changes of direction, 31 December 2026

The skid clouds tilt toward the side camera so the smoke has area in both views. `node scripts/check-native-shadows.mjs` checks the projected area through each puff's rotation. Verify contrast against the floor separately in a recording.

In [Hot Soup's Cats Drifting, 7.5–12 s](https://youtu.be/_BDycvDO4Is?t=8), the black cat reaches forward, lowers its haunches and turns its forequarters while the hind feet still travel sideways. The tail sweeps through a wide arc before the next push. The clip gives the order of those motions. Its playback rate and floor friction are unknown.

[Pongrácz (2024)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11519432/) found that domestic cats hesitated at low openings much more than at narrow upright openings. This experiment did not measure sprint speed. [Wilson et al. (2013)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3971710/) measured how cheetahs trade speed for turning capacity during pursuit. The game uses its own limits for the indoor cat.

The planner checks torso clearance before pacing a floor run. Losing the extra shoulder margin on a straight no longer forces a walking step. A confined bend reserves more grip for steering. Crawls, jumps and traffic reroutes keep their own timing. On a clear sprint, the change in heading across a stride and the predicted lean can start a slide even when the front feet have slowed for the apex. The hips swing around the shoulders while the route stays on the checked centreline. A narrow section excludes nearby cuts until the hind feet have cleared it. A later turn on the same stroke can still slide.

Run `node scripts/check-apartment-trail-traffic.mjs corners` for two furnished lanes and nineteen corner angles on both leads. At 60 Hz the planned 6.3 m lane took 2.85 s instead of 5.28 s and the 12.8 m lane took 4.71 s instead of 6.94 s. Both reached 3.50 m/s between the furniture.

The right-angle test measures the posed orange cat at 24, 30, 60 and 120 Hz. The pelvis moved 158–162 mm outside the chest and dipped 39–49 mm below it. The two peaks can occur on different frames. Slide yaw exceeded 0.08 radians for 0.66–0.69 s. At 60 Hz, withdrawing clearance at the apex or slowing the approach eliminated the slide. A restricted entry followed by an open corner still allowed it.

Run `node scripts/check-apartment-trail-traffic.mjs eight` for six mirrored figure eights at 30, 60 and 120 Hz and the rounded 65-point touch input from the iPhone 15 simulator. Draw a long eight in the clear strip between the two sofas. The cat crosses the middle at 3.50 m/s on the mirrored runs. Minimum speeds range from 2.09 to 2.19 m/s. Each loop has a continuous 1.84–1.97 s above 8° of yaw, peaking at 26.88–27.26°. The pelvis moves 165–168 mm sideways relative to the chest. The inner shoulder turns first and the hips stay out through successive hind contacts. A short connecting straight in the overview can keep the drift when the entry and exit both turn the same way. The crossing releases it. A separate replay puts a resident in the approach. After the bypass the test measures 25.05° of yaw and seven kicks in the far loop. The planner checks shoulder clearance along the detour against the floor grid.

On open floor the game raises the local corner speed limit by up to 44%. On the tightest clear hairpins this rises progressively to 136% above the ordinary limit as the rear paws slip. The shoulders can turn at up to 7.25 rad/s during an established slide on a tight open arc. This keeps the visible hip swing from cancelling out as the path turns faster than the ordinary 4.8 rad/s steering rate. These are gameplay choices. The approach and braking passes still apply. The test measures actual hind paw travel against the floor. In the twelve loops it found 9–10 stances per loop with more than 42 mm of sideways travel and 9–12 with over 24 mm of backwards travel. The two counts can include the same stance.

Run `node scripts/check-apartment-trail-traffic.mjs reversal` to compare a two-metre approach with shorter retraces, turns in a doorway and off-centre pivots. On the open two-metre approach the forequarters load before the full sideways swing. At 30, 60 and 120 Hz the minimum speed within 40 cm of the tip was 1.85–1.88 m/s. A short approach gives the cat less room to round the turn. On a straight retrace just through the door the cat can centre its arc in the opening. The circle advances enough to keep the off-centre point on the arc. On four mirrored lines at 30, 60 and 120 Hz, minimum speed rose from a planted pivot on the original two lines to 0.83 m/s across all twelve trials. Every trial checks fur, tail and whisker clearance against both posts. If an arc cannot fit, the planner can still use a planted turn.

Run `node scripts/check-apartment-trail-traffic.mjs slalom` for alternating turns and a replay that starts beside the bedroom partition. The outside paw can skid along that wall while the haunches tuck in and the tail rises. The check applies the actual skin weights at 24, 30, 60 and 120 Hz. The smallest measured gap to the wall face was 16 mm, including the tail and whiskers.

The same slalom test includes a short S that ends in a near reversal. The approach circle used to overlap the return circle, leaving no shared tangent. In both directions the revised planner passes within 5 mm of the tip at a minimum of 1.82 m/s in the surrounding 1.4 m. These are game distances and speeds. The planner still tests the approach, arc and exit against obstacles.

On the bedroom replay, sample the orange rig while turning from the flag. At 30 Hz the largest displacement between consecutive near-floor hind paw samples in the first 0.4 s fell from 113 mm to 2.6 mm. Each diagonal now finishes its pivot before its first forward step. The game uses two wider steps per diagonal for the 146° start, an animation choice. The test checks the actual paw locations at 24, 30, 60 and 120 Hz.

Run `node scripts/check-apartment-trail-traffic.mjs wallFinish` for two wall orientations and five approaches. An invalid touch inside the wall margin gets extra clearance before the flag is drawn when there is space. The cat turns parallel to the wall in its last braking stride. Across twenty trials at 30, 60, 120 Hz and alternating 15/30 Hz, the nearest vertex of the posed orange cat cleared the 117.5 mm trim by 25–35 mm. The old straight approach put the nose 43–48 mm beyond the partition centreline. A braking paw steps again when the hips travel sideways beyond its reach. In the 3.3 m approach, the greatest horizontal paw distance from the root dropped from 1.03 m to 0.322 m.

In a hard turn the hind paws can spin faster than the trunk advances. All four paws stay on one cycle. The outside hock reaches out while the inside foot catches. The reference supplies the pose sequence. Smoke is a game effect. A turn must load for at least 160 ms. On a running cut, only the outside hind paw can release dust during a slipping contact. Waiting for traffic, braking at the flag, rugs and reduced motion suppress new puffs.

The forequarters load as the entry tangent turns, before the pelvis has swung out. The 30, 60 and 120 Hz rig tests check the head, chest and lower wrist during full slides. The shoulder load does not trigger smoke. Eight reusable quads share one texture. The puff starts building 42 ms after contact. Fine dust carries more of the initial paw velocity and slows down within 35 cm of forward travel. Heavier particles spread near the release point. After a gap of 210 ms the plume fades over 130 ms. The billboard compresses in its own plane, with the centre less than 11 cm above the paw at 220 ms in the ground motor test. The centre drops as the puff shrinks. A later kick cannot brighten a fading plume. Run `node scripts/check-native-shadows.mjs` to check this handoff in the render callback.

Run `node scripts/check-apartment-trail-traffic.mjs freehand` for the two-sofa stroke reconstructed from the 31 December screenshots. The comparison uses the side camera, blue sofa, shelf and cream sofa, then a return along the left edge. A landing used to disable banking on the entire 11 m exit. The new path keeps the catch and makes the straight approach tangent to the wider turn. Jump approaches, doorways, switchbacks and detours retain compact arcs.

The test varies touch spacing with playback rate. It checks all three arrivals, running gait around the left bend, outward displacement of the posed hips and the final callback. The speeds are measured from actor positions in game time. Entry and exit are peak speeds on the adjoining straights. The apex column is the minimum inside the turn. Slide is the peak yaw command about the shoulders.

| Playback | Entry (m/s) | Apex (m/s) | Exit (m/s) | Slide |
|---|---:|---:|---:|---:|
| 30 Hz | 3.20 | 2.18 | 3.00 | 25.37° |
| 60 Hz | 3.22 | 2.18 | 3.02 | 25.54° |
| 120 Hz | 3.22 | 2.18 | 3.03 | 25.51° |

The last stride on the shelf now carries the whole departure angle when it fits the yaw budget. That removes a 328 ms pivot on this stroke. The longest interval on the shelf below both 0.1 m/s and 0.3 rad/s measured 167–208 ms. This includes the catch and push poses. A sharper departure still needs a planted pivot.

The earlier 60 Hz reconstruction reached 1.15 m/s and 0° at the bend. These are game measurements. The original screenshots give no timestamped input or exact room transforms.

The previous 60 Hz attempt with the wider line alone still slowed to 1.63 m/s. On open exits the planner now blends the grip used for broad sweeps and sharp cuts. It retains the braking allowance at a planted reversal. A second test starts on the sofa and carries a landing directly into a run. At 60 Hz the yaw stays at zero for the first 0.4 seconds after the landing step and peaks at 29.91° on the return.

To reproduce the angle comparison, draw two 2 m segments and vary their change of heading. The controller measures the entry and exit directions across a stride and remembers the recent sprint speed through a short braking step. A shallow steering correction can reach the same lean as a sharper cut at lower speed. The change of heading keeps that correction from triggering a full slide. Past 90° the hips still turn farther, with less extra travel per degree as the outside foot approaches full reach.

| Heading change | Left peak yaw at 60 Hz | Right peak yaw at 60 Hz |
|---|---:|---:|
| 15° | 0.34° | 0.35° |
| 30° | 9.63° | 9.71° |
| 45° | 13.03° | 13.06° |
| 60° | 17.34° | 17.30° |
| 90° | 26.56° | 26.51° |
| 120° | 28.76° | 28.78° |
| 135° | 30.04° | 30.28° |
| 150° | 31.37° | 31.39° |
| 165° | 31.63° | 31.65° |
| 179.9° | 31.66° | 31.67° |

These are peak slide angles around the shoulders. The motion of the supporting paws affects the exact peak. The test expects increasing yaw through 150° and a plateau above 150°.

Run `node scripts/check-cat-ground-motor.mjs` for acceleration and braking at two grip settings through a straight gap, and `node scripts/check-apartment-trail-challenges.mjs --shelf-sweep` for 30 positions of Alex beyond a shelf landing. These are simulation times. Device frame times require a separate measurement.

## Player apartment trails, 30 December 2026

The [latest stride study](../qa/apartment-agility-2026-12-30/README.md) compares the same apartment runs before and after the paw clearance changes. The forepaw reaches farthest in late swing. On the straight the hind paws pass outside the wrists as the spine gathers. In a bank, give the airborne limbs room along the direction of travel while retaining the planted contacts. On the second outside contact the hips lower as the rear leg takes weight. Check both turn directions, including at 90 Hz and at irregular 20–60 Hz intervals. The minimum same-side paw centre separation measures the posed rig and cannot rule out every mesh intersection.

Use **Top view** or **Side view** to change the camera during play, decorating or trail drawing. The home and decorating screens share the current angle. Playback starts in side view and has its own toggle. Closing playback restores the drawing angle and keeps the cat at its last resting place for this session, provided a furniture edit hasn't removed its support.

Tap the cat, choose **Create a trail**, draw and press **Start**. In either close view, start a stroke and hold near an edge to scroll into the next room. Move back towards the centre to stop scrolling. The orange line follows the finger. Lifting the finger reveals the planned path through doors and around obstacles. This avoids flashing large detours while passing a wall. Tapping at an edge keeps the camera still.

To extend a route, draw from the flag or tap the room name and continue in another room. **Apartment** shows the entire floor plan. The first sample after a room change can land beside the old doorpost. The planner skips that sample if it would make the cat double back into the opening. It keeps explicit taps and turns drawn within one stroke. In the overview the planner filters hand wobble within 2.5 display points before choosing floor and furniture targets. A tap on an arrow requests a landing. A stroke passing close to a distant arrow can continue down the aisle.

Open zones share one floor. Only physical partitions and obstacles force a detour. The planner tests smaller corner arcs at door jambs and retains the original corner if all arcs clip the wall. A clear strip beside a wall permits a faster approach. The clearance margins are gameplay choices. The bedroom wall regression covers 6.26 m in about 4.7 simulated seconds including the turns.

On a clear floor in the player apartment the game caps gallop at 3.5 m/s, the upper speed filmed in [Wisleder et al.](https://pubmed.ncbi.nlm.nih.gov/2340881/). Running takeoffs and the separate DEV trail harness use a 2.25 m/s ceiling. [Smith et al.](https://pubmed.ncbi.nlm.nih.gov/8359248/) observed both trotting and galloping at that speed. An aligned diagonal approach to the low sofa held at least 2.22 m/s in the last 90 ms before liftoff at 30, 60 and 120 simulated FPS. A short approach, a blocked run-up or an unsafe flight still requires a planted takeoff.

[Norgren et al. (1977)](https://www.sciencedirect.com/science/article/abs/pii/S0091677377922799) describe one suspension per stride in galloping cats. [Wetzel (1977)](https://www.sciencedirect.com/science/article/abs/pii/S0091677377923112) reports a swing around 200 ms. These abstracts do not establish exact contact time at 3.5 m/s. For the fast straight the procedural pads use the rotatory sequence described by [Van der Meché (1976)](https://repub.eur.nl/pub/26836/760428_Meche,%20Fransiscus%20Gerardus%20Antonius%20van%20de.pdf). The left hind lands first, then the right hind, right fore and left fore. [Smith et al.](https://pubmed.ncbi.nlm.nih.gov/8359248/) observed more than one gallop pattern. The chosen lead, timing and contact lengths here are animation parameters. At the cap each pad spends about 77 ms of a 256 ms stride on the floor and 179 ms in swing. The nominal unsupported fraction is 29%. In the posed orange cat it was 28.4–30.9% across 30, 60 and 120 Hz. The 25.6 N push, 19.2 N braking limit, head angle and banking are tuning for the model. The six-metre straight takes 2.77 s with gallop and 3.72 s with the shorter burst.

[Muybridge's running cat sequence](https://commons.wikimedia.org/wiki/File:A_cat_running._Photogravure_after_Eadweard_Muybridge,_1887._Wellcome_V0048771.jpg) shows the forward reach of the head, back extension and gathering of the hind legs. We used those poses as a visual reference. The head joint now reaches forward and down as speed builds. On a fast bend the outside hind foot slips diagonally for a short distance. Each contact has its own travel budget and the slip decays as the paw takes weight. On the two mirrored dining room turns the longest slip per stance was 61–70 mm, with 10–12° of outward pelvic yaw while loaded. The tail arches on collection, then follows the stride while the hips skid. The vertical motion fades as the cat regains its grip so that the tail can rise smoothly when braking. On entry the front feet finish taking weight while the recovering hind legs ease into the turn timing. On exit the forefeet can brace for a stop before the hind legs finish their last stride. In the 60 Hz replay the first slip lasts about 0.1 s. The next outside contact still slides as grip returns. On a short straight after the bend, the cat peaks at 2.94 m/s before slowing down. The pelvis settles below the chest at 2.11 m/s. Flexing the legs limits the upward rebound without shifting the planted feet. These distances and speeds are animation choices. Run `node scripts/check-apartment-trail-gaits.mjs` for the [pose and contact checks](../qa/apartment-dash-2026-12-30/README.md), including weight transfer while braking at 24 Hz and at uneven intervals. The first rear pad comes down about 70 ms into the stop. At the handoff the next leg can take weight up to 15 ms early if its swing began in midair.

Run `node scripts/check-apartment-trail-routes.mjs --sweep` for direct floor strokes, doorway crossings, wall grazes, obstacle detours, furniture and intentional returns. The sweep checks seven rooms from both angles, including when a camera move hides the old flag or carries a visible flag into another room. A new stroke from the cat replaces the route. Starting on the flag extends it. The live buffer leaves room for the origin within the 1024-point planning limit. If strokes together fill it, simplify between pinned landings and joins. Node timings measure planning and motion sampling. Measure frame pacing separately on a device with the full apartment visible.

Run `node scripts/check-apartment-trail-traffic.mjs` to replay the seven-room traffic tests. The `corners` section checks eleven bends from 30° to 165° and the distance to the drawn vertex. Clear floor permits a tangent arc with at most 18.5 cm of planned corner cutting before subdivision. For a tight turn the cat can approach up to 8.5 cm outside the line if the approach and exit are both clear. A near reversal still needs a planted pivot.

[Wilson et al.](https://pubmed.ncbi.nlm.nih.gov/24004493/) observed how cheetahs trade speed for turning capacity during pursuit. [Karayannidou et al.](https://pubmed.ncbi.nlm.nih.gov/19004997/) studied balance after lateral perturbations in standing and walking domestic cats. Neither study measures a pet cat sprinting around furniture. The game uses the general principle of sharing available force between cornering and acceleration. The lateral ceiling of 3.8 m/s² on clear bends, paw grip reserve and bank limit of 19.5° are animation choices.

In the open-arc simulation a 2 m radius permits 2.65 m/s at the apex, up from 1.99 m/s. The 0.25 m bend stays at 0.88 m/s. The gait checks reverse the turn, vary sampling density and restrict grip and clearance. Jump approaches and detours around moving residents keep their own braking limits. The kitchen test checks the posed mesh against the watering can, mug and bread basket, including the takeoff and landing on the adjacent surfaces.

On gentle open bends the planner estimates curvature over a stride to reduce speed changes from uneven freehand chords. The local traction and yaw limits still apply. The actor carries the trunk inward about the support line before solving the legs. The shoulders move farther inward than the hips. The tail extends outside the turn and the first hind paw starts to lift while the lead wrist takes weight. The distal tail joint uncurls at speed. The chain eases back to its ordinary carriage over about one stride while braking. The test samples the tip relative to the base at 1/30 s intervals across the gait transition. The one gathered suspension is preserved. These are animation choices for the orange cat's proportions.

The [dining room replay](../qa/apartment-trail-2026-12-29/apartment-trail-gaits-609.log) passes a 90° gesture through the screen projection and route planner. At 60 Hz the posed cat reached 2.71 m/s near the drawn midpoint and 2.73 m/s in reverse. The shoulders and hips shifted inward by about 54 mm on average, with the tail tip 104–128 mm outboard of its base. The chest takes more load as the lead wrist plants and eases back during the gathered flight. The neck reaches down and forward, keeping the head about 22° ahead of the heading in the bend. Its tilt stays 4.7–5.0° closer to level than the chest. The actor varies the planned lean with the stride, so the instantaneous chest rotation can slightly exceed the 19.5° planning limit. These are measurements of the game rig. The test also checks hind paw lift at extension, shoulder lead, planted paw drift and speed variation.

The `mixed` section alternates frame durations from 1/120 to 1/15 s. It delays dispatch by 20–300 ms and separately delays publication after sampling the scene by up to 400 ms. These are simulated delays. The three fixtures cover simultaneous blockers, an oncoming person with a dog at the turn, and a temporarily impassable office door. Each run checks swept separation, the finish, peak speed, total time, complete stops and cumulative time below 0.6 m/s including acceleration and braking.

The `chair` section moves and rotates the office chair while the drawn route starts in the bedroom. The `arrivals`, `furniture` and `transfers` sections cover the sofa, measured paw support on the backrest, a moving reader, and a shelf approached from another room. An occupied intermediate cushion can change. If the exact finish stays occupied, the cat stops after 15 seconds of continuous waiting. The anti-loop limit of eight changes applies locally. After travelling more than 2.5 m from the first diversion, the cat can plan around another obstruction. Every previous route revision stays invalid.

The [apartment test](../qa/apartment-trail-2026-12-29/traffic-apartment-603.log) replays the four recorded gestures from the living room floor to the sofa, bookshelf, floor and dining sofa. On the clear route the simulated actor finished in 17.23 s. With a dog walking toward the takeoff at 14 s, the cat changed course once and finished in 20.50 s. It can use the aisle outside the destination room to find a different takeoff. The `pivot` section puts a resident on the tip of a return and checks that the cat rounds it without skipping the turn.

The late crossing cases withhold the dog's next errand until it starts. With 80 ms of simulated dispatch latency, the 13.2, 13.55 and 13.6 s starts required one reroute each. The 13.65 and 14.4 s starts left the original jump clear. When the cat brakes before a jump, the replacement run-up accounts for the projected position at the end of the 2.15 s lookahead. If a walker currently blocks a side aisle, the cat can use the forecast 0.4 s ahead only when turning on planted paws takes at least that long. The first moving stride checks live positions again. A prediction expires if the walker stops.

The planner and the actor use the same turn duration. On a floor detour, a quick reversal saves up to 12% of the turn time. The effect fades out for turns below 90°. When a jump follows immediately, it also fades out as planned run-up speed approaches 1 m/s. A floor-only detour can rejoin the stroke at speed even when it slows much farther down the hall. Accelerating indiscriminately can put the cat back in front of the same walker. In the [two slow dispatch cases](../qa/apartment-trail-2026-12-29/traffic-arrivals-603.log) with 300 ms of simulated delay, cumulative time stopped for traffic was 0.97 s in each case.

The traffic clock counts a full stop separately from time spent pivoting or gathering for a jump. The straight 7 m dining sprint reached 3.5 m/s with the posed orange rig at 30, 60 and 120 simulated frames/s. Maximum measured pad drift during contact was 1.47 mm on that straight.

The `circuit` section continues the recorded sofa, shelf, kitchen island and office gestures to the children's bed, bedroom and dining sofa. The circuit covers about 84 m and includes twelve jumps. The planner allows up to 120 m of route and 100 seconds of planned motion, subject to the ink and sample limits. Run `node scripts/check-apartment-trail-challenges.mjs` for 199 moving-household scenarios, four drawing cases, eight yielding checks and 432 doorway returns. Add `--night-sweep` for 123 variations on two people approaching the bathroom basin. These simulations measure route execution independently of device frame rate.

Run `node scripts/check-cat-passage.mjs` to execute the serialized iOS traffic worklets. Reconstruct the nested helpers too. The TypeScript simulation alone can pass while a function declared below its caller is still missing on the render thread. Run `node scripts/check-apartment-trail-bed-turns.mjs` to compare the posed cat with the cottage bed rail. The rail is absent from the floor navigation grid.

Drawing and the first playback start in side view. Replay keeps the chosen angle. The follow camera eases magnification from the drawing lens to 1.5× and follows the floor under the cat, preserving the visible rise and fall of a jump. For runs up to 12 seconds, it samples at most 96 planned positions to choose a steady side angle during the initial zoom. The live clearance check can still raise it for taller obstacles or a reroute. The overhead follow angle is 80°. A close pass behind a tall partition can briefly raise the side camera to 89°. The office reversal test also checks the ray to a front foot 3 cm from the wall at 15, 30, 60 and 120 Hz. `node scripts/check-trail-camera.mjs` tests the sightline to the spine past five obstructions, 52,920 frames of turns and reversals, reduced motion, interrupted zooms, resize and replay. A clear ray to the spine does not guarantee visibility of all four paws.

The shell generator groups interior partitions and door trim in the `Partitions` mesh. The follow camera lowers it and the stepped returns to 5.5% of their height above the floor during playback. The same transform supplies the camera obstacles. Furniture, outside sills and collision boundaries keep their original dimensions. A diagonal approach to the bathroom recess raises the lens before the leading paw rounds the fixed corner. The camera can hold a steep angle for 60 ms while the line of sight crosses a corner. At the bedroom flag the last stride needs no extra lift in tests from 20 to 120 Hz. The camera estimates the stride separately from its pan so an abrupt reversal cannot make it anticipate an obstacle on the wrong side.

The drawing thread reads one command per frame. Worklets Core replaces properties of a shared object in place. Keeping the command in a child object lets a frame finish with the same route it started reading. The same applies to a detour. The figure-eight test publishes Start after the old command ID has been checked and before the pose is copied. A mixed command can otherwise consume the full run time travelling straight between the two endpoints.

The `eight` and `reversal` sections of `node scripts/check-apartment-trail-traffic.mjs` exercise closed replay and 180° turns at the bedroom door. A rendered start within a micrometre of the planned start retains the entire route. Projecting it to the nearest segment can silently skip a loop when the final sample happens to be closer. For the doorway, check both the path and the deformed coat. A centred retrace keeps moving, while an approach too close to a post uses a planted turn. The mesh checks sample the orange rig at 30 Hz during runs simulated at 30, 60 and 120 Hz.

Run `node scripts/check-apartment-trail-challenges.mjs switchback` for the 55 m sofa, shelf and bed course. It combines a blocked landing, a reversal through the bedroom doorway and a crossing dog. Check the actual door order and every support after the actor replans. The `doorLoop` group sends a walker towards the bedroom at thirteen different times with a dog inside the doorway. It checks full stops, time to finish, door order and separation throughout the loop. The `launch` group varies the dog's starting point in 15 runs with the cat facing away. It measures time to 2 m/s, including the initial turn. The household sees up to two metres of the first floor leg for 350 ms so a sniffing dog can step aside. This preview expires before a loop returns to the start. A nap, an airborne start and a route passing beside the dog have separate negative checks.

Run `node scripts/check-apartment-trail-challenges.mjs dogApproaching dogLeaving dogAndWalkerLeaving` for the four-room return with a dog on the finish. A dog sniffing for longer than 0.6 seconds can step aside early if the runner is approaching faster than 2.5 m/s and the projected path passes within 20 cm. The doorway suite includes a slow approach, a pass to one side and a retreat as negative controls.

The [six-room traffic replay](../qa/apartment-trail-2026-12-29/traffic-circuit-603.log) reached all seven targets in 64.46 simulated seconds with a minimum separation of 0.73 m between actor positions, one diversion and 0.33 s held. The office crossing tests start the walker between 14 and 16.25 seconds into the shorter route. Before stepping toward a real doorway, a person gives an incoming cat room for up to three seconds. The cat still accounts for the standing person. The dog retains its predicted path from the start. Run `node scripts/check-apartment-trail-challenges.mjs doors` for both directions at all four doors and the 432 drawn out-and-back paths.

Run `node scripts/check-apartment-trail-island.mjs` for the deformed orange coat at 24, 30, 60 and 120 FPS. The check samples both shelf exits from the first actor frame after contact to the first frame after launch. The turn starts earlier on a wider reversal, with the pad targets kept inside the narrow top. The two exits took 1.58–1.61 s without household traffic. A shifted sofa gave an 8.5° diagonal approach and a sharper reversal. With the new 10° limit for carrying forward velocity onto a straight board, the third exit took 1.67–1.70 s. The closest sole centre was 26.8 mm inside the edge in that layout. The desk clearance check includes the open laptop as a household prop as well as four decorations. Minimum sampled clearance was 79 mm to the laptop and 12 mm to the nearest speaker. In the kitchen the same test measures the coat against the twenty boxes on the island through the catch and drop, including the spice mills (minimum 75 mm in this layout). Vertex samples against bounds cannot certify continuous collision freedom.

When a drop leads straight into a long clear run, the first short step now overlaps landing recovery. The desk and both beds reached 1.5 m/s again within 0.59 s of floor contact. Near a doorway the full braking step stays available for someone entering from the other side. The shelf endpoints and the flight chords are unchanged. Run `node scripts/check-apartment-trail-traffic.mjs circuit` for the landing and first-step obstructions, including a dog at twelve angles around the floor contact. Their 15–120 FPS replays vary the planner response delay from zero to 240 ms.

The apartment overview keeps the accepted route visible with the player's stroke. At either zoom level the player's line stays visible during pauses and while crossing landing arrows. The apartment plans the new route once on release so a transient marker hit cannot flash a different path. The floor portions of a new stroke or extension can trigger a detour hint even if the route includes a jump. The distance threshold is 90 screen pixels in close-up and 32 in the overview. Manually selecting another room restores the continuation hint. Run `node scripts/check-trail-screen.mjs` to cover the displayed hints, holds, cancellation and 32 combinations of sample density, stroke speed and immediate or one-frame lift.

Run `node scripts/check-household-counter.mjs` for both residents at the island. They pause eating, withdraw their hands and resume after the crossing. At 30 FPS the number of frames with projected forearm proximity dropped from 18 to 4 for Alex and from 18 to 5 for Mia. A dish already on the counter stays in place. The view can still superimpose hands, dishes and the cat even when their depths differ.

Run `node scripts/check-trail-zigzag.mjs` to check torso tracking, planted pads and acceleration on consecutive 127° turns. At 24 FPS the moving heading target reduced the 95th percentile of the chest alignment error from 13.5° to 9.6°. At 144 FPS the peak error grew from 17.8° to 18.8° against a 20° limit. The earlier paw drift came from a gait switch that discarded the lift before the paw was replanted.

The apartment uses the same brisk furniture strides as the local trail. For long jumps, limit preparation to the solved push plus 60 ms on climbs above 2.1 rig units. Allow 214 ms after contact or 260 ms after a large drop. These are animation timings chosen for this rig. The flight time and impulse stay unchanged. The push table contains 17 samples of the hindlimb model. Run `node scripts/check-cat-takeoff.mjs --write` after changing those muscles, then `node scripts/check-cat-takeoff.mjs` to compare each sample and verify the resulting flights.

For a manual check, run from the living room through the dining area and into the bedroom. Stop near a doorway, then close and reopen the editor. Check that the next stroke starts at the cat. Repeat with a finish on the bed and close during the jump. The cat should land before normal activity resumes. A blocked passage should allow a safe stop and replay.

## Pace on short errands and running approaches, 28 December 2026

[Wisleder, Zernicke and Smith (1990)](https://pubmed.ncbi.nlm.nih.gov/2340881/) filmed three treadmill cats at 100 frames/s over 0.35–3.5 m/s. Hindlimb swing angles changed with gait. [Smith, Chung and Zernicke (1993)](https://pubmed.ncbi.nlm.nih.gov/8359248/) compared both trotting and galloping at 2.25 m/s in three cats. The same speed can support more than one gait. [Rybak et al., Figure 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC11473106/) show how support time decreases as belt speed increases. These treadmill observations leave the timing of a short indoor chase uncertain.

Use a faster first step on an open errand with at least 1.8 rig units of travel and a chord longer than 94% of the path. The first targets are 0.74 m/s for a trot and 0.80 m/s for a run. At 3.25 rig units (about 93 cm) play can request a run. Measured speed and stride phase select the visible gait. Over 0.93–1.00 m the model can make a brisk trot and brake without a brief gallop. Keep the walking approach for stationary jumps and confined passages. These thresholds are game tuning.

Run `node scripts/check-cat-agility.mjs` to sample the ground solver at 240 Hz and the native GLB at 30, 60 and 120 FPS. At 60 FPS the 1.8 m chase takes 2.06 s, down from 2.79 s, with 1.10 m in the running clip. Seed 43359 previously ran only 4 cm before the low jump. It now runs 93 cm as the approach takes 1.45 s instead of 2.07 s. The planner selects the takeoff point again, so the floor distances differ. The test also checks reduced grip, speed continuity at liftoff and two other shuffled approaches.

A late command can shorten the remaining floor path. Recompute the cruise time while retaining half the acceleration ramp for a flying start. If trimming removes the level pace needed during peak drive, finish the floor step, then push from rest. Plan that second pulse on the same flight before playback. The running push supplies vertical momentum and support against gravity. The stationary push also supplies horizontal momentum. Use `node scripts/check-cat-agility.mjs --all-rates` to check displaced starts on seeds 20041, 24612 and 43359 at all three frame rates. Each checks both the shortened 10 and 20 cm starts and the stationary fallback at 35 and 90 cm, including impulse and arrival.

## Reading turns and jumping in stride, 28 December 2026

### Observations and limits

* [Rivers et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC4169884/) recorded gaze during 958 corridor passages by three cats. On ladder rungs and irregular supports, gaze shifts landed about 1.1–1.6 strides ahead. [Volgushev et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC9241584/) used brief visual interruptions during ladder walking. The timing implicates information gathered from the middle of the preceding stance through swing onset in planning the next step. These tasks support anticipatory control. Neither measured the optimal look-ahead for sprinting around a corner.
* [Beloozerova and Sirota](https://pubmed.ncbi.nlm.nih.gov/8350266/) observed differences in swing duration between left and right turning in freely moving cats. [Zubair et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC4986613/) found no consistent stride-locked yaw across three cats walking straight. A paw exchange is therefore a poor reason to reset the direction of the head. [Karayannidou et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC2637002/) measured hindpaw shifts averaging 4.2 cm inward or 5.9 cm outward after lateral perturbations. Those treadmill corrections cannot supply ordinary cornering angles.
* [Lecomte et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC10401655/) studied stepping over 1, 5 and 9 cm barriers. A table jump is a different task. [Delsart et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC9569873/) measured propulsion when 32 cats with osteoarthritis jumped up 44 cm. [Kaya et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC2607386/) studied 35 jumps onto a 60 cm box by six male cats. [Zajac et al.](https://pubmed.ncbi.nlm.nih.gov/7241037/) report about 150 ms for maximal vertical takeoff. These results do not define a running start speed or a universal height at which cats stop to prepare.
* The [underpass study and mesh measurements](cat-underpass.md) describe the separate choice to duck between supports only when a full crossing fits.

### Decisions for the DEV trail

Use the time along the visible path to identify the upcoming turn even where the ink crosses itself. The heading blends tangents from 130 ms behind to 260 ms ahead. The gaze target leads by up to 480 ms. Signed curvature and speed set a bank of up to 0.20 rad via atan(v²κ/g). The chest leads, the pelvis follows and the visible loaded paws remain anchored. The time windows, bank cap, 2.25 m/s cap and sharp-turn thresholds are game tuning. Controlled feline sprint turning data were unavailable.

For a climb from the floor of at most 2.10 rig units (about 60 cm, covering the shop chairs and low tables), try a running takeoff on an aligned open stretch. Conserve horizontal velocity through liftoff. Use the hindlimb force pulse to supply vertical momentum plus support against gravity. The planner checks available acceleration, ground clearance, flight clearance and incline. Drawing speed has no effect on travel. The selected gait, curvature, traction and available stopping distance determine pace. A short approach, narrow gap, incompatible velocity or deliberate change of direction can require a supported launch. Higher climbs start shifting weight back during the final 290 ms of the approach. These are animation rules for this model. Real cats differ in skill and motivation.

On the low living-room table, the DEV sprint can start turning in flight when the next stride leads to another jump. Limit airborne alignment to 16°, take a diagonal step during impact recovery and leave at most 45° for the first supported stride. The centre of mass still follows the original ballistic path. On a long transfer to a surface over 2.1 rig units higher, the leading wrist reaches up to 0.27 rig units farther forward (about 7.7 cm), the second up to 0.24. Both return to the original target before contact. These are animation choices based on the sequence of collection, extension and forefoot landing. The cited feline studies do not establish these angles or wrist distances. The drawn-trail test checks the final posed lead paw relative to the chest, the flight yaw rate and contact stability at three frame rates.

At a DEV trail finish the cat briefly cocks its head after the ears turn and sweeps the tail tip. The head angles (up to 0.24 rad) and two-second release are stylized feedback. The gesture leaves the landing and pad targets alone. It yields to any new route or reduced motion.

Run `node scripts/check-drawn-trail.mjs`, `node scripts/check-trail-zigzag.mjs`, `node scripts/check-trail-curves.mjs` and `node scripts/check-trail-underpass.mjs`. They compare the preview with playback, sample the posed GLB, and test the running and prepared launches separately. The automated harness does not measure how enjoyable a route feels to children.

On an open sprint into a running jump, use an earlier second push when the chord covers more than 98% of a remaining path of at least three rig units after reserving the jump. The initial candidate still requires four units. The first target speed is 0.74 m/s. Start the next acceleration after at least 0.93 rig units, once the leading wrist has swung forward. On an already cleared straight run-up, the extra shoulder margin allows up to 1.25 m/s. The planning check uses the final rate after retiming and rejects a mismatch over 0.6%. The approach still respects grip, curvature and the required launch velocity. In the low-table example, test ground speed at 0.70 and 0.95 s as well as right before takeoff. These thresholds control game pacing.

## The shuffle screen

The DEV trail has a single shuffle button. Its five-digit number is the seed passed to `shuffleRoom` in the test harness. The example uses the normal planner, store scales, rotated placement bounds and verified jump links. Prefer aligned starts and connected landings. Reject examples with over 380 ms of accumulated stationary turns, seated pauses, support walks over 640 ms or an ordinary walk longer than 108% of its chord. These are selection rules for game examples. Hand-drawn tracks can still contain deliberate loops, reversals and rests.

Every third seed favours a descent to the floor or an underpass. If neither fits, the generator keeps a validated alternative. Every fifth seed tries aligning a desk with a low landing. Skip generated runs where a camera ray from the chest intersects furniture for over a third of the approach samples. Seed 64564 originally hid the approach behind a sofa.

The button prepares the next layout while the cat is idle. Prefer a different route type, first landing region and direction. If a button press has waited 700 ms for a new layout, retry with randomly selected seeds that previously found a route quickly on another side of the room. These seeds still run the placement, visibility and flight checks. The time limit switches the search strategy and does not guarantee a completed frame by that time. Drawing, replay and a new run suspend this work. Seed 01553 also exercises a hand-drawn continuation over a sofa where two projected surfaces overlap. The route should cross the cushion once and finish on the floor.

Run `node scripts/check-trail-shuffle.mjs` to validate furniture support, flight clearance, destinations and 3D playback across multiple room seeds. Run `node scripts/check-trail-screen.mjs` for gestures, interruption, cancellation and replay. The named rooms below remain deterministic regression fixtures only.

## Linked jumps on the shelf regression course

The course in **Līdz augšējam plauktam** uses a tall nursery chair, a low table, a wooden bookcase and two wall units. The wall units face each other across a room corner on perpendicular walls. In room coordinates the closest corners are 0.939 m apart and the landing points are 1.767 m apart horizontally, with a 0.190 m rise. The diagonal step along the board leaves a 1.687 m horizontal flight in the forward sprint. The numbers describe this game layout. The launch planner tests the clear gap, support footprint, room limits and muscle impulse in both directions. The pace, gaze and contact timings below are tuning for this playable model. None of the cited studies measured this sequence in a domestic cat.

* A fast crossing into an aligned launch or after a drop takes about 1.43 s across 1.69 m (1.18 m/s, a game pacing choice). The final crawl strides quicken. For an aligned low jump after a clear exit, solve the final pace weight so the horizontal velocity matches the ballistic launch (2.02 m/s on this course). The simulated 125 ms push overlaps the last stride. Sample the crawl at 1.055 and 0.52 rig units before liftoff. Recover the trailing hind paw first and keep a wrist braced until the other hind pad reaches the floor. At the start of the crawl, sample the loaded paws at one quarter stride. Move the left hind first, then the forepaw, while the other pair stays planted until its own swing. Measure slip from the first loaded frame of each stance, with a 0.5 mm limit over the opening 200 ms. During the final hind swing rotate the hock by up to 0.48 rad before solving the knee. This compensates for the low crawl pose with the paw planted forward. During this crossing and the supported turns, taper contact to zero at 0.48 mm clearance. Check the planned vertical load against the sum across all four paws during propulsion and require at least two loaded pads, including a hind pad, on the demo route. The contact tolerance and the 6.2 m/s frame-averaged paw speed bound are regression settings. The ordinary slow exploration speed remains available.
* In the DEV shelf course, the seat and backrest become translucent as the cat approaches floor level beneath the chair. At the closest point the seat face retains 24% opacity, its edge 61%, the legs 64% and the backrest 30%. The edge and face share the original vertices. In the sprint the head joint dips roughly 54 mm between entry and mid-crossing and rises as the cat clears the chair. Check its height above the floor and the lowest skinned vertex at 24, 30, 60 and 120 Hz. Run `node scripts/3d/build-trail-chair.mjs` after regenerating the shop chair to copy the geometry with a blendable shell. Both use the shop chair's collision data.
* A ballistic jump retains its calculated flight time. Each linked ascent keeps the simulated 125 ms push. The high bookcase receives an extra 60 ms of preparation. On the table the cat absorbs the impact just behind the wrists and advances over them during compression. Subtract the backward rock of the standing launch clip while preserving vertical flexion. Carry the chest and pelvis across the clip transition by starting their forward release 65 ms before the next gather. Test the torso for at most 2 mm of recoil through takeoff and forward speed above 0.45 m/s from first contact to liftoff. A short additional compression of 0.011 rig units (3.1 mm) releases as the forelegs take the load. This fills the dip in forward velocity before the clip change. Measure the average position of the final posed chest and pelvis along the next launch direction.
* During a delayed switch from preview to crawl, exclude the time spent waiting for the new command from the first weight transfer. Start the finish reaction when the actor can show it. Reproduce 105 ms and 113 ms frame gaps in the test and measure the actual head orientation over the first 300 ms of the reaction. These are delays observed in a simulator recording. For a recording check, include frames on both sides of the run and inspect the original timestamps before any frame-rate conversion.
* [McKinley et al.](https://pubmed.ncbi.nlm.nih.gov/6832259/) recorded five cats jumping down 0.6–1.2 m. Triceps activity began in bursts 73 ± 12 and 17 ± 8 ms before impact. Maximum elbow flexion displacement occurred 85 ± 7 ms after impact. This supports preparing for forepaw contact and absorbing the landing. The study did not measure horizontal turning on shelves. [Air righting](https://pubmed.ncbi.nlm.nih.gov/41734949/) concerns reorientation during a fall.
* The original two large turns rotated the whole rig by 84.30° and 54.32° during straight flights. Keep the horizontal chord and gravity unchanged. Allow up to 16° of yaw about room +Y relative to the flight bearing, measured from +Z towards +X. This is a game setting. The gaze leads into contact. The remaining yaw takes place on the support. In the sprint, recompute the outgoing bearing and the launch impulse after moving the takeoff point. The angular curve blends the ordinary 12% ramps with the integrated half-sine impact pulse. Its latter weight is v/(v + gT), where v is downward speed at contact and T is recovery time. This gives a stronger ease into and out of the turn on the steeper descent. A peak of 4.74 rad/s sets minimum recovery times of about 332 and 219 ms respectively. A long step also needs time to exchange the wrists. The 29 cm bookcase step uses a shorter wrist reach and 340 ms at 3 rig units per second. Other supported advances use 2.4 rig units per second. The full regression route takes 5.266 s. Check that the wrist stays below 2.5 m/s and the peak per-pad force stays below 55 N on the bookcase. The chest leans and turns ahead of the pelvis during the exchange. For linked sprints, carry the torso along the incoming bearing over the forepaws, capped at 0.13 rig units, then gather 0.085 rig units behind the next push on a pivot, 0.117 on a short step and 0.151 on a wide step. These are animation offsets. Measure the chest–pelvis midpoint along the incoming bearing after IK and check for 20–55 mm of forward reach past the support centre.
* The sprint turns on broad, clear shelves include a step of 1.02 rig units (29 cm) across the bookcase and 0.42 (12 cm) along the wall shelf. On a high bookcase, test a catch 0.28 rig units before the marker and a launch 0.74 beyond it. Plan both flights again and check clearance, aim and board margins before using the offset. The marker stays on the supported segment. The preview includes that segment. The body advances between 14% and 93% of recovery while each paw advances only during its own swing. The head begins leading at 32% of flight, with up to 1.15 radians of additional yaw shared between neck and head. In a tight turn both wrists angle toward the exit before contact. Hold both through the catch until the hind paws land. Transfer weight over 0.055 of the jump clip after hind contact, exchanging wrists at 42% and 71% of recovery time with an equal duration for each step. Keep at least two loaded pads during the entire bookcase step. In the contact solver, tiny residual errors near full leg extension are inside the pad tolerance. Taper weight smoothly across the last third of that tolerance. The tail trails the hips and then sweeps low toward the outside of the next stride. Distribute the arc over three joints, hold it for the first 95 ms of the next push and release it over 270 ms. The tail still receives the ordinary collision correction. Check the projected tip-to-pelvis distance in both axes during the sweep and require lateral extension on opposite sides at entry and departure. At the clip boundary use the terminal stance so a dropped frame cannot leave a wrist suspended during the next push. On a shallower turn both hind pads and the inside wrist can reach their final placement before loading, keeping both wrists down for peak impact. Check that the larger wrist load at peak combined forelimb force remains below 62% on the first wall shelf. During the turn check the peak force per wrist against 95 N and the paw speed against 3 m/s. These are regression limits for this game model. Check the actual head orientation on contact and project the chest–pelvis midpoint onto the departing flight bearing through the entire turn and next gather. Limit recoil to 2 mm in this course.
* The back stays compressed while the diagonal pairs replant. During a linked sprint the torso starts moving forward again in the last 70 ms of recovery and continues through the next gather. The tail sweeps against the supported turn. These visual adjustments leave the timing of the push and the flight unchanged.
* Each loaded pad holds its position until lifted. The vertical pulse is redistributed by visible contact. Compare the peak estimate of yaw momentum Iᵧω with the integrated grip ceiling Σ μrNΔt separately over each half of recovery. This necessary check cannot establish a full three-dimensional force solution. Yaw is still choreographed. The actor test measures the chest rise between clips with a 14 mm tolerance.

During the supported turn the pelvis lags until the trailing hind paw swings. Project the chest minus pelvis vector onto the lateral axis in the turn direction. The shoulders lead by about 41 mm on the bookcase and 24 mm on the first wall shelf in the forward sprint. The reverse route and walk have 7–13 mm of lead. It returns to zero before the next push. The standing launch clip used to move the torso back about 18 mm a second time after this turn. During a linked ascent, compensate for that crouch until takeoff. Test the final chest–pelvis midpoint for backwards motion along the launch heading, with a 3 mm tolerance. On the shallow shelf transfer the second wrist stays flexed a little longer around the apex. These are rig adjustments for readability.

Straightness is measured between touches before snapping. A line through a tunnel can miss the centred exit in projection. Only a verified jump link can join that exit straight to a marker. A straight swipe onto the aligned tabletop is tested against its top collider at landing height. A new outgoing chord starts as the finger leaves the landing area. The drawing surface intersects the upper boards at their own height and retains the original contact when filtering a previous endpoint. The cat uses a safe pad on that board. Intermediate checkmarks follow the actor clock, which pauses during the initial turn.

Run `node scripts/check-trail-shelf-run.mjs` for a loop reconstructed from a screenshot of the old room, noisy and partially drawn gestures, the reverse route, missing and narrow boards, airtime and the final posed skin against the scene colliders. The test samples skin vertices every frame at 24 FPS and at 30 Hz during playback at 30, 60 and 120 FPS. Additionally check the deformed skin and fur on every frame of the two crawl transitions against the floor, with a 0.2 mm numerical tolerance. Check pad loads on every frame of the forward sprint from the start of travel to the finish. This is a sampled collision check. It cannot certify every possible arrangement, motion between samples, or the player's subjective experience.

## Checking the complete route and the ordinary apartment

The shared running takeoff planner checks the approach, launch impulse and flight clearance for native room commands as well as drawn paths. Recompute the route length after splitting the run from the flight. Reserve the approach and landing together when a person crosses the room. A conflict can delay the start. Once airborne the cat keeps its horizontal bearing. Short, obstructed or high approaches can still require a standing launch. Run `node scripts/check-running-takeoff.mjs` and `node scripts/check-cat-passage.mjs` for the room cases.

On the DEV low-table example the diagonal stride now takes about 421 ms. The hindquarters lower during the last 290 ms, leaving a 125 ms thrust before the climb. The 633 ms flight remains independent of that stride. Measure the horizontal speed of the posed chest and pelvis midpoint continuously from the low catch through the second push. The support root alone can be stationary when the cat is bending over the wrists. On the short tabletop stride bridge both clip boundaries with a shoulder shift along the board and then the departing bearing. On the reference route the lowest measured speed is about 0.615 m/s at 120 Hz. Check for forward progress in each frame and at least 0.55 m/s at 30, 60 and 120 Hz, with and without initial alignment. On the chair crossing the shoulder and hip rolls follow alternating supports, with a twice-per-stride component for spinal flexion. The spine, scapulae and foot targets are checked together on the posed mesh. The numerical offsets and pace are animation choices.

In a linked sprint the shoulders continue over the planted pads through compression. The carry is 0.26 rig units on the running catch, 0.135 in a wide turn and 0.313 on the short shelf step. The pelvis catches up over the first 235 ms of flight. These offsets are animation tuning. To compare frame rates, interpolate the chest–pelvis midpoint at forepaw contact and hind paw lift. Counting only frames inside that interval can lose nearly two frame periods. At 24, 30, 60 and 120 Hz the measured advance is 244–247 mm, including the 120 mm root step. Check that the spread stays under 5 mm. The flight chord itself stays fixed when the body rotates.

The vase and books are loose objects on the full course. Their placement has no effect on the flight plan. During linked landings the next leap takes precedence over turning the head toward a falling object. Run `node scripts/check-trail-course-contacts.mjs` to compare each forepaw contact with a near miss, including the individual books separating and settling. Display the object at its contact position on the impact frame and integrate sliding on the next frame. The first-contact check compares the posed skin with the cylinder or box collider, allowing 3 mm between them. The bookcase pad test checks loaded joint centres against the actual top collider and requires 45 mm of edge margin.

The fifth stop can end the route or lead to another stroke. A drop can be feasible even when the reverse climb is impossible. Test the descending launch and clearance separately. The extended sprint takes about 6.56 s. During a deep drop onto the floor, the second wrist stays flexed as the lead wrist catches the body. The second pad settles about 38 ms later and carries no simulated load while clear of the surface. The stagger is an artistic choice. McKinley et al. measured elbow motion and muscle activity, not this interval between contacts. The optional floor finish is awarded on actor completion.

The turn into a deep drop starts with both front wrists angled toward the exit. Keep them loaded through the first 40% of the turn, then plant each in sequence. For this braced turn the half-sine contribution to angular travel is 27% of its usual value. The vertical impulse is unchanged. The pose at 120 Hz showed a minimum horizontal chest–pelvis speed of 0.51 m/s during the turn, with a peak yaw rate of 4.74 rad/s. An extra radius of clearance at the distal tail joints allows time to fold the tail away from a wall before a fast push-off. The attachment point uses its physical radius.

On clear floor, plan a shorter flight chord before takeoff and leave a straight braking stride ending at the drawn target. Match the first derivative of the braking curve to the incoming horizontal speed. If the shorter flight or the step is obstructed, keep the direct landing. The last approach in the reference course takes 340 ms. The posed trunk advances about 178 mm, including movement over the wrists. At 30, 60 and 120 Hz, the loaded pads in this step drifted less than 0.25 mm. All of these numbers describe the rendered model or its controls. They are not measurements of live cats.

The second wrist takes a progressively larger share over 32 ms. Normalize the contact weights to retain the planned vertical impulse. The paired forelimb load tends toward a 55/45 split before the rear legs absorb weight. `node scripts/check-cat-muscles.mjs` checks the transfer in 1 ms increments. On the DEV course, also replay intermediate finger positions over the wall. A projected floor point directly below the board can otherwise briefly send the preview back across the room.

Run `node scripts/check-trail-jitter.mjs` and `node scripts/check-trail-screen.mjs` for noisy straight lines, shallow curves, retracing and extensions from the raised flag. The first suite rotates synthetic strokes and varies point density. The second exercises the screen handlers. Neither establishes usability for children. For visual checks restart the simulator app with the current bundle and inspect both recordings at native speed and frame by frame. Check for moving shoulders through the crawl, uninterrupted turns, uninterrupted flight and compression at the floor. Simulator video and sampled mesh measurements cannot establish performance on physical devices or biological accuracy.

## Spinal motion and motor control, 28 December 2026

### Evidence

* [Passive torsion and air righting](https://pubmed.ncbi.nlm.nih.gov/41734949/) found lower thoracic torsional stiffness and a 47° neutral zone in the thoracic region. The lumbar region had no neutral zone. The measurements describe regional passive motion in five specimens, with righting observed in two cats. Applying 47° to each joint or to an ordinary stride would be inappropriate.
* [Lumbar EMG in seven cats](https://pubmed.ncbi.nlm.nih.gov/30184992/) reports two bursts per stride during alternating walking and trotting. Galloping involved reciprocal activity of the back and abdominal muscles. The game uses one reciprocal cycle for the running clip.
* [Rhythm and pattern formation](https://pubmed.ncbi.nlm.nih.gov/17925250/) and [locomotor circuitry](https://pubmed.ncbi.nlm.nih.gov/17936363/) motivate separating limb timing from motor recruitment. The papers describe models informed by experimental recordings. They do not provide a complete nervous system or the parameters for this character.

### Model and limits

The mechanical column has 27 vertebrae and a rigid sacrum. Each has three angular coordinates, angular velocity, mass, inertia and a fixed attachment length. The equations use small deviations from the authored pose. The attachment fixes translation, while the mass matrix includes translation of distal bodies. The joint springs couple C7 to T1 and T13 to L1 across skin branches. Axial muscles, paw forces and trunk balance supply torques. The implicit integration step is 1/120 s. Each axis is limited to ±0.065 rad of additional motion. Effective masses, stiffness, damping and safety limits are game estimates. The underlying body masses already include the spinal tissue.

Four coupled phase oscillators follow the stride and posture controller. Reciprocal extensor and flexor activity, paw contact, muscle stretch and velocity, tendon load and previous column bending influence all 40 muscle drives. This is a reduced sensorimotor loop. It omits individual action potentials, brain regions, sensory perception, learning and autonomic function. The route and authored pose still constrain movement.

At 60 FPS the angle between the L1 and L7 local Y axes in the orange coat ranged from 9.76–13.22° walking and 2.73–31.36° running before the change. With the coupled column it ranged from 9.91–13.23° and 2.88–31.23°. These are rig measurements during steady straight strides. They cannot establish biological accuracy. Run `node scripts/check-cat-cord.mjs` to check every axis under impulse, damping, relative twist, sensory responses and fixed joint lengths on all coats.

### Drawn turns

The DEV trail reads curvature over a shoulder-length interval for pacing and also limits speed at individual corners. The sprint lateral target of 1.8 m/s², 4.8 rad/s steering cap and extra clearance for sharp turns are tuning choices. Test them with `node scripts/check-trail-curves.mjs`. Its lateral estimate measures velocity times body yaw rate. A planted pivot contributes yaw even with zero translation. Tests separately measure motion of the root relative to the preview and of the preview relative to the original touch samples.

## Whole-body balance and fatigue, 28 December 2026

### Evidence and assumptions

* [Automatic postural responses after platform displacement](https://pubmed.ncbi.nlm.nih.gov/12122040/) reports 40–65 ms to hindlimb EMG onset in the control trials of two standing cats. The platform moved at 15 cm/s in 12 directions. The game samples postural feedback 50 ms in the past. This is a sensor-to-recruitment delay, with additional force and pose filtering. It is an approximation for running.
* [Loss of support under a single limb](https://pubmed.ncbi.nlm.nih.gov/3556481/) describes unloading its diagonally opposite partner and increased loading of the remaining pair, with 25–45 ms extensor EMG responses under increased load. [Reticular activity in four cats](https://pubmed.ncbi.nlm.nih.gov/19118108/) distinguishes the initial diagonal response from later three-limb support. The game uses a single delay and a continuous redistribution while three pads carry weight. The model omits the separate neural pathways and recovery steps.
* [Motor unit types in feline hindlimbs](https://pubmed.ncbi.nlm.nih.gov/3418525/) reports resistant soleus units and relatively fewer resistant units in gastrocnemius. [Fatigue in 22 motor units from five cats](https://pubmed.ncbi.nlm.nih.gov/15523515/) depended on activation pattern during electrical stimulation. These experimental conditions do not establish endurance for a freely running cat. The relative susceptibility, load rates and recovery times below are gameplay choices.

### Dynamics and coupling

The native actor reads 24 mass locations from the posed skeleton. The head and neck account for 14%, the chest, middle back and pelvis 50%, the tail 4% and each leg 8% of an assumed 4 kg. Local axes are lateral X, vertical Y and forward Z. Each frame recomputes the centre of mass and symmetric inertia tensor including products of inertia. Motion of the limbs and tail contributes angular momentum relative to the centre. The trunk rotates in response to the remaining angular momentum. External moments come from the contact arms crossed with the paw forces.

The solver integrates three translations and three rotations relative to the commanded trajectory in steps up to 1/120 s. Pressure redistribution depends on measured contacts, remaining force capacity and delayed tilt and rate signals. The gains decrease when the same paw force would rotate a tucked body too far. Ground forces respect unilateral contact and a friction cone. The contact forces drive the limb solver, the delayed response changes antagonist recruitment, and the next pose uses the resulting pitch, roll, yaw, translation and tail adjustment before paw IK. A neck correction stabilizes gaze. Unloaded running intervals use gravity and a spring on recontact. Planned jumps already include gravity and impact, so only residual forces and rotations are integrated there.

Each of the 40 units retains an unavailable fraction F. With normalized effort e above a 12% threshold, dF/dt = 0.072 s e² (1 − F) − [0.11 (1 − e)² + 0.009] F per second. Susceptibility s is 0.19 for soleus, 1.4 for gastrocnemius and 1 elsewhere. Only active tension scales with 1 − F. The game allows a 3.5% reserve before reducing ground pace. The first eight percentage points of additional capacity loss slow the pace by the same proportion. Beyond that point each extra point reduces pace by half a point, up to 28% in total. This approximation keeps a long series of landings from turning the rest of the run into a walk. It is a game tuning choice, not a measured feline fatigue curve. Fixed-time actions and committed flights retain their clocks. Rest restores force, pause freezes the state, and changing the model or enabling Reduce Motion clears it. Fatigue is local to the mounted actor.

The solver is constrained to the planned route and the authored skeleton. Bounds of 9 mm horizontally, 12 mm vertically and 0.065 rad limit secondary motion. The rendered leg, digit and back dynamics use constrained joint coordinates. It does not integrate a freely falling skeleton with independent rigid bodies at every vertebra, sense arbitrary external objects or simulate a biological nervous system. Walking force calibration below applies to the reference pulse before balance corrections.

### Reproduction

Run `node scripts/check-cat-body.mjs`. Remove each support separately, restore it, check convergence and test airborne tail motion at 30, 60 and 120 FPS. At 30 FPS the orange actor completed six consecutive 3.6 scene-unit runs with reversals. The final ground pace multiplier was 0.879 and returned to 1 after 18 s of idle playback. This measures a control multiplier, not mean speed including turns. See `scripts/check-cat-head-motion.mjs` and `scripts/check-cat-spine.mjs` for gaze, contact and recovery in all coats.

## Ground propulsion and braking, 28 December 2026

### Evidence and calibration

[Corbee et al., 2014](https://pubmed.ncbi.nlm.nih.gov/25155217/) studied ground reactions in 24 healthy cats walking over a force plate. The abstract reports a hindlimb propulsive peak of −1.08 ± 0.13 N/kg and impulse of −0.18 ± 0.03 N·s/kg. We compare absolute magnitudes for one hind paw. The model at 0.514 m/s gives 1.079 N/kg and 0.175 N·s/kg. These are calibration targets. The study does not validate our muscle parameters, friction coefficient, or faster gaits.

[Audet et al., 2026](https://pubmed.ncbi.nlm.nih.gov/42606919/) compared treadmill and overground locomotion in ten cats at 0.5–0.8 m/s. Stance time, support pattern and muscle activity depended on the task. Use overground recordings when studying room movement and distinguish muscle activation measurements from force. See the [stride and angle measurements](#leg-proportions-and-stride-28-december-2026) for the rig scale and walking references.

### Implementation

* `utils/cat-ground-motor.ts` estimates one loaded hind and fore stroke per gait at its reference cadence. It solves the muscle–tendon units at intervals no longer than 1/120 s. The foreleg lengthens under load early, the hind leg shortens later. Projecting the signed joint moments along each stroke gives the ground force. The working angular excursions, activation envelope, 65% active portion of stance and drives of 0.45, 0.68, 0.85 and 1 are rig assumptions.
* The two hindlimb impulses must replace an estimated fraction of forward momentum lost per cycle. The fractions for walk, trot, run and the DEV burst are 0.68, 0.297, 0.117 and 0.028. These are calibrated gait coefficients. The motor bounds speed by the available impulse divided by mass and loss fraction, subject to the preferred gait speed. Peak force divided by mass and paw grip bound acceleration and braking. The default mass is 4 kg and the assumed grip coefficient is 0.65.
* `catWalkTiming` applies these limits to a route in both directions. It slows before corners and stops, reserves a walking approach and allows time for force to build on short moves. Filament plays the resulting pace profile, selects the gait from speed, and advances the stride by distance. The display solver distributes normal, forward and lateral forces among contacting paws. It transfers load in turns, balances opposing drive and braking forces during cruise, and bounds the horizontal resultant at each paw. A released paw carries no load.
* This is a reduced stride model. The planner uses cached reference strokes. The displayed pose and real contacts affect the limb corrections. They do not feed a free-body solver that moves the cat off the validated route. The default cat and floor parameters are shared across coats and rooms. The test overrides for strength, mass and grip are simulation inputs. Crawl, supported pivots and very small placement adjustments retain their specific contact controls.

### Reproduction

Run `node scripts/check-cat-ground-motor.mjs` to exercise the Metro-compiled support and traction worklets with isolated globals. This catches a drawing-thread failure where a default argument referenced `CAT_MASS_KG` before the worklet restored its closure. The check also compares force, impulse, speed limits, braking and endpoint position at 30, 60 and 120 FPS. On a 3.8 m straight path, reducing simulated strength to 70% increased walking time from 7.575 to 10.708 s and running time from 4.329 to 5.903 s.

Run `node scripts/check-cat-gaits.mjs` and `node scripts/check-drawn-trail.mjs` for the displayed pads. In the 60 FPS running guide, the left hind paw moved 3.59 mm after visible touchdown at a gait transition. Retaining the last release position reduced maximum floor drift to 1.23 mm. The guide reached 2.137–2.158 m/s at 30–120 FPS. These rates are simulated. On an iPhone 15 simulator the five-jump DEV trail reached its finish in both speed modes and registered two knocked objects each time.

## Muscle-driven launch and ballistic flight, 28 December 2026

Room jumps, obstacle crossings and the DEV drawn trail use `planCatJump` in `utils/cat-takeoff.ts`. Previously navigation selected an arc and the actor inferred push-off from the arc. Now the planner simulates the hindlimb push first, aims within the available impulse and tests the resulting trajectory for clearance. It can change the takeoff point, use an intermediate support or reject a jump. The chosen launch stays fixed in the air.

### Evidence and calibration

[Zajac, Zomlefer and Levine, 1981](https://doi.org/10.1242/jeb.91.1.73) recorded cats jumping to maximum height from a force platform. The abstract describes preparation, a roughly 150 ms launch with similar forces from both hindlimbs, and recruitment of proximal extensors before distal extensors. The game models the two hindlimbs symmetrically and delays ankle extension relative to hip and knee extension. It uses a shared recruitment ramp, so it only approximates the measured sequence. The 125 ms push for apartment jumps is a game setting. No measured force trace was fitted.

The planner uses the same ten hindlimb muscle specifications and implicit tendon solver as the actor. It preloads a reference crouch over 50 ms, then takes 15 steps at 120 Hz. Estimated hip, knee, hock and digit excursions are 0.98, 1.23, 1.32 and −0.55 radians in the leg model’s local coordinates. Signed muscle moments contribute along a common extension coordinate. Dividing by 0.16 m of effective travel converts projected work to thrust. A dimensionless factor of 14 scales the local actuator bundles to whole-limb propulsion for this rig. Both that gain and the travel are tuning assumptions. Tendon tension already includes elastic recoil.

### Planning and playback

* Precompute 17 motor drives once on the planning thread. Interpolate the force samples and integrate them for the total impulse in N·s. The actor receives only the chosen launch. The planner uses a standard crouch, independent of the on-screen cat’s previous fibre states. Fatigue and feedback affect playback. The launch planner still solves for a fresh reference crouch.
* For horizontal distance `d`, rise `h`, flight time `T` and push time `P`, the required ground impulse has components `m d/T` and `m (h/T + g T/2 + g P)`. Find the minimum demand within the approach speed, clearance and contact-time limits. When possible, recruit an extra 1.4% of unused impulse for clearance. A low ceiling can require the economical solution. Reject demand beyond the simulated capacity.
* Resolve the delivered impulse along the aiming direction, divide by mass and subtract gravity during push-off. In flight, sample `p(t) = p₀ + v₀ t + (0, −g t²/2, 0)`. Navigation sweeps the equivalent chord with height `g T²/8`. Gravity is 9.81 m/s² in physical coordinates. Previews convert using the rig scale. Tall backrests borrow time from preparation and recovery. No additional force steers the cat in midair.
* The rendered root is a proxy for body translation. The articulated pose, planted paws and chest continue to use clip blending and constrained corrections. The planned vertical force samples load the actor before takeoff. An already prepared jump compresses the load into the remaining contact window while retaining net impulse. A half-sine pulse absorbs vertical impact through the forepaws and then the hind paws, ending by the next walking handoff. This model omits horizontal friction, run-up momentum, independent left/right takeoff and full-body forward dynamics.

### Verification

Run `node scripts/check-cat-takeoff.mjs` to integrate the ground loads independently and compare collision and playback positions. Run `node scripts/check-cat-muscles.mjs` to sample all three coats at 30, 60 and 120 FPS. In the 4 kg test jump, the simulated impulse was 17.94 N·s. Takeoff velocity was 1.65 m/s forward and 2.94 m/s upward. Flight lasted 0.462 s. With maximum strength reduced to 70%, the same target needed more recruitment and flight lasted 0.442 s. At 50% the target was unreachable. These numbers describe the model.

The local slow-motion recording `docs/qa/apartment-play/kaka-leciena-fizika.mp4` uses the orange GLB with recorded actor matrices. The force graph shows the vertical reaction. The caption gives the magnitude of the total ground impulse. The tendon trace comes from the displayed hindlimb. Height and distance track the root in physical coordinates.

## Muscle forces and elastic tendons, 28 December 2026

The native actor runs a constrained, muscle-driven correction after clip blending and contact placement. The animation supplies the moving reference posture. The launch planner above computes the flight before playback and checks the path against furniture. All three coats use the same physics. The standalone GLBs retain their baked deformation for previews and Reduce Motion.

### Model and evidence

There are 40 independently integrated muscle–tendon units. Each foreleg has eight, each hind leg ten, and each side of the trunk two. Digital flexors and extensors act on the four ground digits together. Fourteen groups also have weighted muscle meshes within the continuous coat. Other units contribute through joint moments. Each state contains activation, fibre length and velocity, tendon strain, tension, elastic energy and the rate of energy return.

* [Millard et al. on muscle–tendon dynamics](https://pmc.ncbi.nlm.nih.gov/articles/PMC3705831/) informs the damped equilibrium approach. Our implementation uses its own analytic curves. Muscle activation approaches excitation with a 15 ms rise or 50 ms decay. Each substep solves for fibre length along the line of pull, holding pennation thickness constant. A Gaussian active force–length curve, separate shortening and lengthening laws, passive tension and parallel damping balance a tension-only series tendon. The solver uses 18 bisections at intervals no longer than 1/120 s.
* [Cat soleus tendon and aponeurosis measurements](https://pubmed.ncbi.nlm.nih.gov/7723049/) report normalized tangent stiffness near 8 at 10% of maximum isometric force and around 30 above 40%. The fitted toe region uses `df/de = 2 + 60f` for normalized force `f` and strain `e`, transitioning to slope 30 at `f = 28/60`. Integrating this curve gives stored energy in joules. Tension is zero below slack length. We use this shape across groups as an approximation.
* [Cat ankle moment arms](https://pubmed.ncbi.nlm.nih.gov/8243576/) and [locomotor tendon work in three cats](https://pubmed.ncbi.nlm.nih.gov/8964771/) motivate distinct soleus, gastrocnemius and plantaris units. A signed moment arm sets both length change per radian and torque per newton. Two-joint units contribute to both joints. The model uses constant moment arms within the working range. It does not duplicate the measured three-dimensional paths.

### Inputs and limits

The reference cat weighs 4 kg and one rig unit represents 0.28548 m. The mass, fibre lengths, strengths, pennation, moment arms, recruitment and damping are tuning assumptions. Neither individual cat anatomy nor a measured force-plate trace is available. The model estimates support from clearance over the floor or furniture, with a 56% forelimb share at quiet stance. The planner supplies the takeoff pulse and vertical landing speed. Older clip previews without a launch record still infer both pulses from the clip. Ground reaction is zero in flight. Forelimbs accept the initial landing and hindlimbs take over part of the load after their touchdown.

Torques from the muscles and the estimated external forces drive damped angular corrections. One coupled coordinate bends the shoulder/hip, elbow/knee and wrist/hock around a fixed pad. A triangle solve restores the endpoint and pad orientation. The other coordinates affect the elevated digits and the trunk. The actor reads the final contact pose each frame, scales muscle envelopes along their own axes and keeps transverse scales proportional to the inverse square root of length. Pausing preserves state. A new asset and Reduce Motion clear it.

This is a reduced model for the game. It does not simulate every anatomical muscle, tendon wrapping, surface-specific friction, independent toe contacts or individual neurons. Predicted forces describe this rig and are unsuitable for veterinary use.

### Reproduction

Run `node scripts/check-cat-muscles.mjs` for equilibrium, tendon work, moment arms, support impulse, the actual actor callback on all coats, and pause/Reduce Motion. Add `--profile=/tmp/cat-force.json` for a 60 Hz frame trace with node matrices and synchronized forces. The test jumps forward 0.80 and up 0.33 scene units with a model scale of 0.30 and a total duration of 0.923 s.

Across 30, 60 and 120 FPS the highest individual tension was 117.98–121.21 N, the largest tendon strain was 7.26–7.42% and the greatest change to an elbow or knee position from the muscle correction was 5.25 mm. The maximum difference between pad matrices before and after that correction, divided by cat scale, was below 3 × 10⁻⁸. These are measurements from the JavaScript actor harness with the shipped GLBs. Blender renders use the recorded matrices. Test frame rates are simulated time steps, independent of physical phone performance.

## Spine, digits and muscle deformation, 28 December 2026

The three coats use the same articulation. Each skin has 194 joints, including 52 prop controls. The 94 new deformers comprise 28 spinal elements, 52 phalanges and 14 muscle controls. The existing tail has four moving segments plus a tip.

### Observations and choices

* [Thoracic and lumbar torsion](https://pubmed.ncbi.nlm.nih.gov/41734949/) compared passive spinal mechanics and observed cats righting themselves. The ribcage accepts more axial twist in this rig. Walking amplitudes are animation settings. The passive measurements do not establish walking limits.
* [Lumbar EMG in seven cats](https://pubmed.ncbi.nlm.nih.gov/30184992/) showed two bursts per cycle in walking and trotting and a different pattern in galloping. Back and abdominal activation follow two cycles per walk or trot and one per running stride. [Hindlimb muscle coordination](https://pubmed.ncbi.nlm.nih.gov/16310793/) motivates coupling hindlimb shortening to support and push-off.
* [X-ray observations of grasping](https://pubmed.ncbi.nlm.nih.gov/9875365/) informed the order of extension, spreading and closure. [Pad anatomy](https://pubmed.ncbi.nlm.nih.gov/19530159/) motivates a common soft support under the separate digital lobes. The pads have no pressure or tissue solver.

### How the rig works

The mid-back control carries two chains, T13 to T1 and L1 to L7 followed by one rigid sacrum. C7 to C1 follow the stabilized neck. Separate attachment frames preserve gaze and foot placement. The chains share the continuous skin. The runtime column couples these separate skin branches using the joint model above. When the path turns, the actor distributes filtered shoulder and pelvis rotation across T13, T9, T5, L1 and L4. Running and jumping add flexion in the baked poses.

Digits II through V have three phalanges on each paw. Each raised forepaw digit I has two, anchored at the wrist. The toes spread with stance load, curl in recovery and reopen before landing. The feather clip alternates reaches. The untargeted toy clip uses a right-paw swipe. If a toy lifts a supporting paw, the actor adds flexion in response to the extra clearance, then releases it as the paw returns.

Each side has triceps, biceps, quadriceps, hamstrings, gastrocnemius, longissimus and abdominal envelopes. Their lengths depend on joint angle, stride phase, support and jump effort. A length scale of `s` sets both transverse scales to `1/sqrt(s)`. This preserves the volume of each control before key interpolation. The blended skin can still change volume. These baked envelopes are the fallback pose. The native muscle and tendon solver above replaces their scales during live playback.

### Measurements and repeatable checks

`node scripts/check-cat-anatomy.mjs` samples 61 keyed poses and 60 intermediate poses per gait and jump. The angle between the long axes of L1 and L7 varies by 3.13° in walk and trot and 28.50° in run. This measures the range of an unsigned angle in the game. It is distinct from the chest-to-pelvis measure below. Maximum muscle control volume drift was approximately 0.001% at keys and 0.104% halfway between them. The check also tracks link lengths, digital spread and flexion, and the timing of both feather grasps.

`node scripts/check-native-cat-skin.mjs` verifies that each detail joint has weights on the continuous body. `node scripts/check-cat-spine.mjs` compares the live actor with and without torso corrections at 30, 60 and 120 FPS. `node scripts/check-cat-paw-contact.mjs` checks the extra lift and release against a hanging toy. Blender's `scripts/3d/check-cat-skin-deformation.py` samples actual skinned vertices, including the loaded digital pads and the inner elbow fold during washing. The lowest sole vertex on each loaded paw was within 0.14 mm of the floor in all three coats, using the apartment scale. This measurement excludes the first and last 3% of a stride around each contact transition. It measures the authored floor pose before runtime corrections.

## Articulated shoulders, wrists and hocks, 28 December 2026

The first limb revision added six deforming bones. On each side the front chain starts with a sliding scapula, then the upper arm, forearm, carpus and paw. The rear chain has the thigh, shin, hock and paw. The short segment below the hock represents the metatarsus. Neck, chest, spine, pelvis and tail retain their existing controls. The next revision added the detailed chains described above.

### Walking comparison

These are interior angles between adjacent segments in the exported GLB, sampled 60 times per stride. The first two columns of numbers come from [one representative animal in the gait study, table 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC6078300/). The ranges describe that example, with its marker positions and coordinate conventions. They are a reference for tuning this character.

| Left hind leg | Study range | Study excursion | Model range | Model excursion |
| --- | ---: | ---: | ---: | ---: |
| Knee | 106.5–143.7° | 37.2° | 101.4–144.0° | 42.6° |
| Hock | 105.8–129.8° | 24.0° | 106.4–131.2° | 24.8° |

The previous knee estimate used the paw as the endpoint of the shin. The new measurement uses the hock. Walking elbow angles range from 84.7 to 146.4°, with wrist angles of 114.1 to 168.3°. The upper blade swings through 18.5° in the profile plane. These forelimb values are game measurements. The [landing experiments](https://pmc.ncbi.nlm.nih.gov/articles/PMC6721424/) motivate tracking the wrist separately from the elbow. Landing excursions are specific to the task and drop height.

### Solving and testing

The solver chooses wrist or hock flexion from reach and the recovery phase. With that angle fixed, the law of cosines gives the distance from elbow or knee to pad. A second triangle places the elbow or knee. The wrist or hock bends to the opposite side. A blade rotates as it slides on the ribs and its lower tip follows the shoulder. Native contact correction keeps the animated distal bend and solves the position and orientation of the pad in its actual parent frame.

The first version retained an old shortcut that shortened the upper arm by 4.18 cm in an upward jump. The current jump and crawl solve folds without scaling leg bones. Soft compression remains available for deep seated and sleeping poses. The limb solver supplies the pose and joint angles to the secondary deformation model.

For an in-game comparison, `node scripts/check-cat-jumps.mjs --profile="$dir"` captures the orange actor at 60 FPS over the same sofa approach. Projecting the sampled lengths back to the apartment's 28.548 cm per rig unit gives the following values for the left limbs between takeoff and front contact. The profile uses a larger preview cat, so the conversion divides out the recorded scale first.

| Segment during ascent | Previous rig | Articulated rig |
| --- | ---: | ---: |
| Shoulder to elbow | 6.17–10.35 cm | 10.35 cm |
| Hip to knee | 5.05–10.64 cm | 10.79 cm |

The full jump check compares seven rendered segments on each side against the coat's idle pose at 30, 60 and 120 FPS on the reference sofa. The skin deformation check samples every baked frame of each jump and crawl to catch stretched seams at maximum flexion.

Run `node scripts/check-cat-biomechanics.mjs` to check bend directions, motion ranges, the timing of each pair of landing contacts and the lengths of seven segments per side against idle. The length tolerance on the sampled GLB poses is 0.01 cm. Run `node scripts/check-native-cat-skin.mjs` to check both parent chains and verify that the new bones have weights on the continuous body mesh. The native actor checks cited below measure contacts after runtime corrections.

## Leg proportions and stride, 28 December 2026

The stride and room scale below still apply. The two-link measurements document the model immediately before the articulated rig.

### Measurements from domestic cats

* [Standing limb measurements, tables 1 and 5](https://pmc.ncbi.nlm.nih.gov/articles/PMC3701551/) use floor to dorsal scapular rim in front and floor to iliac crest behind. The female group averaged 22.50 and 23.33 cm respectively. The male group averaged 24.94 and 25.61 cm. Ratios of the group means put the rear landmark about 3–4% higher. The rig uses joint pivots at different anatomical locations, so this is a guide to proportions only.
* [Three-dimensional gait analysis, table 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC6078300/) gives an example from one animal. Left hip flexion and extension covered 82.2–129.6°, the knee 106.5–143.7° and the hock 105.8–129.8°. The right knee covered 103.7–141.2°. The excursions of 37.2° and 37.5° at the knees are useful comparisons for walking. They do not define hard limits for other cats or other gaits.
* [Level walking in three cats](https://pmc.ncbi.nlm.nih.gov/articles/PMC4986613/) gave mean speeds of 0.49, 0.57 and 0.65 m/s in the dark. Across cats, 90% of strides measured 36–47 cm. A stride runs from contact to the next contact of the same paw. Stance occupied about 60% of a cycle.
* [Lumbar muscle activity in seven cats](https://pubmed.ncbi.nlm.nih.gov/30184992/) supports a relatively stable back in walking and trotting, with flexion and extension contributing to a galloping stride. [Treadmill recordings](https://pubmed.ncbi.nlm.nih.gov/8359248/) include both trot and gallop at 2.25 m/s and two gallop patterns at 4 m/s. These are experimental speeds. They do not establish maximum speed, a compulsory speed for changing gait or a safe speed for a corner.
* [Maximal vertical jumps](https://pubmed.ncbi.nlm.nih.gov/7241037/) had a variable preparation followed by about 150 ms of propulsion. Extensors near the hip activated before the more distal muscles. [Landing measurements, tables 1–3](https://pmc.ncbi.nlm.nih.gov/articles/PMC6721424/) from a 1 m drop show 60 ms between front and rear contact and mean excursions of 68.25° at the elbow, 49.86° at the wrist, 37.13° at the knee and 30.64° at the ankle. A short hop onto a cushion is a different task. We use the order of contacts without imposing these exact timings or excursions on every jump.

### Measurements from the game

The three coats share the revised silhouette, higher belly, narrower wrists and more flexed resting legs. In the orange idle clip the front pivot rose from 22.5–22.6 to 24.2–24.3 cm and the hip from 21.8–22.0 to 24.8–25.0 cm. Resting elbow angles changed from 165–167° to 135–136°, leaving room to reach. The head and paws retain their original size.

The table samples 60 poses per exported cycle at 28.548 cm per rig unit. Joint angles are the interior angles through three bone origins, with 180° straight. The back uses chest, spine and pelvis. The last column is the straight distance from chest to pelvis. The two-link hind leg combines shin and hock, so the knee angle is a proxy. Its walking excursion fell from 62.9° to 50.8°, still wider than the example above. The running pose exaggerates the gather and extension for visibility on a phone.

| Gait | Old stride → new | Elbow | Knee | Back | Chest to pelvis |
| --- | ---: | ---: | ---: | ---: | ---: |
| Walk | 30.3 → 36.1 cm | 93.9–152.6° | 99.7–150.5° | 173.4–175.1° | 23.7 cm |
| Trot | 31.4 → 36.3 cm | 88.1–131.3° | 99.1–143.6° | 175.1° | 23.7 cm |
| Run | 42.8 → 52.0 cm | 68.3–134.2° | 98.6–138.1° | 120.1–179.6° | 17.0–30.5 cm |

At 0.514 m/s a walking stride takes 0.703 s with 57% stance. Across coats at 30, 60 and 120 FPS the actor's head travelled 1.48–1.51 cm vertically with 2.87–3.22° of pitch and 66.0–72.9° of pitch lag. The wider stance and lifted recovery let the large paws pass each other. Standard running remains around 1.31 m/s. Only the DEV drawn trail enables a burst capped at 2.25 m/s on open floor. Its guide reached 2.181, 2.202 and 2.204 m/s at the three frame rates. Curves, narrow spaces and the approach to a stop constrain speed. Furniture keeps ordinary pacing.

No validated numerical limit for trunk bend or pivot speed was established from these sources. The game turns the head first, then the chest, then the pelvis about 50 ms later. A stationary 90° pivot takes 0.64 s and a 180° pivot takes 1.12 s in either direction. The shortest ordinary hop has 78 ms between front and rear contact. Open jumps use 9.81 m/s² at apartment scale where clearance permits. The timing and pose bounds are animation choices.

### Reproducing the checks

Run these commands from the repository root. The first reads the shipped GLBs and checks both sides of each coat. The other checks exercise paw volumes, runtime contacts, turns, flight and the drawn route with falling books and vase. These are automated samples, with the native renderer mocked for actor tests. Device playback remains a separate visual check.

```sh
node scripts/check-cat-biomechanics.mjs
node scripts/check-cat-stepping.mjs --all-skins
node scripts/check-cat-head-motion.mjs
node scripts/check-cat-turning.mjs
node scripts/check-cat-jumps.mjs
node scripts/check-cat-route-contacts.mjs
node scripts/check-cat-locomotion.mjs
node scripts/check-drawn-trail.mjs
```

## Apartment trail and airborne speed, 27 December 2026

Historical baseline. The 28 December model supersedes the earlier stride lengths, short-stride recommendation and lift-first traversal fallback below.

### What was measured

[Head movement during walking in the cat](https://pmc.ncbi.nlm.nih.gov/articles/PMC4986613/) reports mean speeds in the dark of 0.49, 0.57 and 0.65 m/s for three cats. Across cats, 90% of strides measured 36–47 cm. A stride covers consecutive touchdowns of the same paw. Stance occupied about 60% of the cycle. The authors report roughly 1.5 cm of vertical head travel and about 3° of pitch excursion. These observations describe level walking in that experiment.

At the current apartment scale one rig unit spans 0.28548 m. The orange GLB was sampled in the native actor harness at 60 FPS over the central 1.24 m of a straight 3.4 m journey. Speed is displacement per elapsed second. Excursions are peak to peak at the head bone. Stride and stance are the authored values at cruise.

| Gait | Speed, m/s | Stride, cm | Cycle, s | Stance | Head pitch | Vertical travel, cm |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Walk | 0.514 | 30.3 | 0.589 | 57% | 3.09° | 1.49 |
| Trot | 0.856 | 31.4 | 0.367 | 48% | 2.41° | 0.55 |
| Run | 1.309 | 42.8 | 0.326 | 32% | 5.03° | 1.23 |

The walk previously gave 4.21° of pitch and 0.81 cm of vertical head motion, with the peaks nearly simultaneous. The neck now adds a small rise during each forelimb swing and the skull rotates nose-up later. The pitch lag measured 67.6° against the 40–90° range in Figure 8. Across all three coats at 30, 60 and 120 FPS the rise was 1.48–1.50 cm, pitch 2.93–3.34° and lag 65.4–68.8°. Run `node scripts/check-cat-head-motion.mjs` to reproduce the measurements. The walk correction fades as the cat accelerates, leaving the trot and run as game-specific gaits.

[The pressure walkway study, tables 1, 5 and 6](https://pmc.ncbi.nlm.nih.gov/articles/PMC3701551/) reports 59–60% forelimb stance, mean forelimb lengths of 22.50 and 24.94 cm and a positive correlation between limb length and stride length (r = 0.68). The displayed cat has a shorter stride than the animals studied. Scaling just the longitudinal paw excursions to a 36 cm stride would crowd its large paws. With fore and hind pivots 0.83 units apart at rest, the estimated minimum longitudinal gap between same-side 0.37-unit paw boxes changes from +1.22 cm to −1.04 cm. This approximation disregards toe rotation and uses overlapping vertical and lateral bounds. It flags a risk and does not establish mesh intersection. Preserve the short stride and the existing four-paw turn solve. No validated biological turning-rate limit was found.

[Contributions of Limb Joints to Energy Absorption during Landing in Cats, tables 1 and 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC6721424/) reports a mean fore-to-hind contact interval of 60 ms from 1 m and 23 ms from 1.6 m. The height dependence matters. The starter sofa rises about 57 cm, outside the tested range. The game retains the forepaw-first pose. Ordinary hops use 12% of the clip between contacts, or 78 ms on a minimum-duration hop. On the high sofa crossing the current phase mapping gives about 137 ms going up and 115 ms going down. These timings serve the character and phone camera. The two higher laboratory drops give context for the direction of change only.

### Changes and reproduction

Open jumps now cover equal horizontal distances in equal flight times. The rise above the endpoint chord is at least gT²/8 when there is headroom, with T measured between hind takeoff and forepaw touchdown. At game scale 34.36 rig units/s² gives 9.81 m/s². A short 0.325 s flight needs 12.95 cm above the chord. The old 0.35-unit arc gave 9.99 cm and an effective 7.57 m/s². Larger preview rigs retain equivalent timing. The clip still bounds duration to 0.65–1.50 s.

The collision sweep uses the corresponding time of entry, exit and apex. The route planner tries a longer approach across tall backrests. Where there is insufficient clearance for constant horizontal velocity, the planner can still select a checked lift-first curve. Direct jumps under low furniture can retain a lower arc. During an open jump the torso carries through the support changes while the loaded feet stay anchored. In the trail an intermediate sit lasts 0.85 s and the cat looks toward its next stop before landing. These are pacing choices.

A mid-route hop used to start without preserving the loaded pads of the outgoing walk. On a 5.5 cm barrier at 60 FPS the orange model's left forepaw slipped 42.8 mm horizontally and its left hind paw slipped 32.4 mm. The actor now anchors the loaded paws, completes the swing of the free hind foot and holds each landing contact until the next step. In the same fixture the maximum 3D displacement during push-off measured 0.252 mm, with less than 0.001 mm during landing and 0.001 mm when resuming the walk. Across the barrier, rug edge and sofa at 30, 60 and 120 FPS the maximum was 0.855 mm. These figures measure rendered pad centres in the native actor harness. They do not measure slipping on an actual animal.

The blue sofa crossing initially covered 87.5 cm in 0.750 s with midpoint vertical acceleration of −15.83 m/s². Moving the takeoff farther back and allowing a deeper landing increases the span to 125.9 cm in 0.953 s. During flight the horizontal speed is 1.321 m/s and vertical acceleration is −9.81 m/s². Cushion compression now releases progressively. At 60 FPS the exit change in chest velocity dropped from 2.03 to 0.32 m/s. The tail bends ahead of the backrest. The minimum measured distance from its centreline to the tested backrest boxes was 33.42 mm. Individual paws still reach the rug while the torso transitions into support. The maximum frame-to-frame lift at the tested edge fell from 21.1 to 3.56 mm and the chest continued descending into contact.

Run `node scripts/check-cat-route-contacts.mjs` to reproduce the twelve orange-coat cases including the reverse sofa crossing. Run `node scripts/check-cat-locomotion.mjs` for constant horizontal velocity, gravity, raised edges, ceilings and seeded obstacle layouts. Use `node scripts/check-cat-jumps.mjs` and `node scripts/check-cat-landing-walk.mjs` for the three shipped coats at 30, 60 and 120 FPS. Run `node scripts/check-apartment-play.mjs` for the starter sofa, ball and themed layouts. On iPhone, choose the sofa then the orange ball in the apartment trail.

### Finger trails and falling props

The DEV trail maps a stroke onto free floor and four-paw landing surfaces. Aiming at a desk or cabinet can move the endpoint to a nearby safe spot. The line preview displays the planned path. The planner can use intermediate furniture to reach higher shelves. The current surface test reaches 69 marked surfaces across 28 layouts. Narrow, obstructed and low-clearance surfaces can be unavailable. Moving the furniture can change this count.

The moving cat and its paws sweep against free props. A hit can slide an object off an edge, rotate it and drop it with gravity of 9.81 m/s². Clearance checks reject blocked exits and load-bearing props stay in place. Books attached to the shelf mesh stay attached. The loose pile shares one flight path. In clear space the four bound volumes separate after crossing the edge. Each has its own angular lag, separation along the rotating normal, yaw and rebound around a shared half-turn. They settle on their covers at staggered positions. In a narrow gap they stay together. This scripted spread does not simulate collisions between individual volumes. With reduced motion the scene samples the body route at 30 Hz and shows the resting poses directly. Grazing paw contacts can differ in that mode.

The example follows the furniture from the floor onto the low table, across its top and up to the shelf. An earlier version doubled back, snapped through 25.65° on the first preparation frame and slid 52.5 mm backwards. The original reversal remains a separate test. Reversals use a supported pivot. A short tabletop still limits the pace while the body turns and loads for the higher jump.

Prop travel uses a pre-checked exit for each hit. With horizontal speed v at the edge and flight time T, the object moves vT in the air and another 0.3vT while braking to rest over 0.6T. This keeps speed continuous across the edge and first floor contact. The head follows a delayed approximation of the prop path from the initial push. A short tail flick follows the shift onto the forepaws. The camera holds the last landing until the props settle.

The surface test exercises taps, 8, 30 and 60 touch samples and a shaky swipe at both speeds. Tapping the highlighted arrow after landing starts a descent or a new climb while keeping fallen objects in place. The two example props have no target rings. The test compares 128 routes with and without loose objects to detect steering toward props. The moving actor is tested separately on the guide and curved paths.

Run `node scripts/check-trail-surfaces.mjs` for the room layouts, `node scripts/check-drawn-trail.mjs` for the orange actor at 30, 60 and 120 FPS, and `node scripts/check-trail-knock.mjs` for six loose models. In the test screen, choose “Kaķa nedarbi”, then drag from the cat over the vase to the books or tap “Parādi piemēru”.

## Jump direction and weight transfer, 13 December 2026

The first room pass improved the route through the air. In profile the shoulder and hip line still stayed close to level, the head rode at almost constant height relative to the moving root and a drop repeated the tucked pose of a climb. Revisit this with the same camera and a visible support edge.

| Reference | What to look for | Translation to the room actor |
| --- | --- | --- |
| [F. G. A. van der Meché, *Locomotion in the Cat*, figure 4.22](https://repub.eur.nl/pub/26836/760428_Meche%2C%20Fransiscus%20Gerardus%20Antonius%20van%20de.pdf#page=57) | The filmed climb onto a 50 cm platform includes upward drive, hindlimb extension and a brief interval of flexion in all four legs. | Raise the chest over the planted hind pads. Let the hocks trail into extension, then fold up and open the forelegs for contact. |
| [McKinley et al., jump downs](https://pubmed.ncbi.nlm.nih.gov/6832259/) and the [sequential drawings in figure 2](https://eurekamag.com/research/006/328/006328601.pdf#page=4) | In this drop task one foreleg often led, followed by both extending. Forelimb loading and hindlimb flexion followed. Free flight was brief relative to the entire movement. | Let one forepaw reach over the edge, then bring the other through. Keep the pelvis high, damp the rotation at the neck and preserve both forefoot contacts through compression. |
| [Daniel Fotheringham, five-step quadruped method](https://danielfotheringham.com/quad-blog-beta/method/five-step-quadruped-method/) and [Animation Mentor's jump blocking lesson](https://www.animationmentor.com/blog/tutorial-animate-a-jump-and-land/) | Track the head and chest first, then inspect the separate paths and timing of the limbs. | Check the torso in profile with the floor fixed. Look for an instant stop at touchdown or identical motion in all four paws. |

These are references for sequence and weight. The game has a short torso, oversized head and wide pads. The angles, timings and acceleration below are artistic settings for this rig. A long jump away from a sofa also needs more flight time than a near-vertical step down.

### Measurements

The orange actor on the standard 1.3× test sofa at 60 FPS gave these inclines. Measure the signed angle of the pelvis-to-chest line above horizontal, sampling the nearest frame by jump phase. The before column is the earlier December version.

| Sample | Before | After |
| --- | ---: | ---: |
| Rising, phase 0.30 | +15° | +31° |
| Descending, phase 0.56 | −11° | −34° |

In the separate iPhone 15 simulator sofa scene, the planned action duration including preparation and recovery fell from 1.012 s to 0.804 s on ascent and from 1.238 s to 0.984 s on descent. Both recordings used the same endpoints and arc heights. The simulator scene and the standard actor fixture have different sizes. Compare each with its own baseline.

### Reproduction

1. Compare the same up and down journey with `scripts/native/capture-real-cat.mjs --only sofa`. Check the preparatory pivot, the reach and the walk away. Compare timings from the jump event separately from time spent on a supported turn.
2. Run `node scripts/check-cat-jumps.mjs --poses` and inspect the actor's chest, pelvis and front pad positions. The test measures the rendered silhouette on all three coats at 30, 60 and 120 FPS. Check that the rear paws stay on the support during loading and the forepaws stay still after contact.
3. Use `node scripts/check-cat-locomotion.mjs` to check the torso travel through the two changes of support. The test combines the ballistic root with the body offset and compares the velocities on either side of contact. The clip still supplies the squash and recovery.
4. Run `node scripts/check-close-furniture-jumps.mjs` and `node scripts/check-cat-landing-walk.mjs` to cover turning during a transfer and first steps after impact.

For a closer look, use a fresh temporary directory for each version. The profile recorder saves the actual orange GLB with its 60 FPS pose samples. The renderer outputs every second frame. Play the two sequences separately at 30 FPS or at 12 FPS for 0.4× speed. Use `--baseline` on the recorder for a pre-change capture. This mode isolates the two jumps and omits the supported pivot between them.

```sh
dir=$(mktemp -d)
node scripts/check-cat-jumps.mjs --profile="$dir"
blender --background --python-exit-code 1 --python scripts/3d/render-cat-jumps.py -- --profile="$dir"
```

## Room gait and jump review, 13 December 2026

The complaint was a flurry of tentative steps on ordinary journeys. Compare the same trip at game speed and count how often **one** paw returns to the floor. A four-beat feline walk naturally has several contacts per cycle. Useful diagnostics are the time and distance between successive contacts of the same paw, any additional short lifts during blends, and whether each loaded pad stays still relative to its support.

### References to use at the animation desk

| What to inspect | Example or documentation | Application to this cat |
| --- | --- | --- |
| Walking rhythm | [Head movement during walking in the cat](https://pmc.ncbi.nlm.nih.gov/articles/PMC4986613/), [abstract](https://pubmed.ncbi.nlm.nih.gov/27339731/) | The three cats had stance near 60% of a cycle, with different rhythms for head roll and pitch. Use a longer supported passage, a small two-beat nod and a slower lateral weight shift. The study is a point of comparison. The game's speeds and scale are artistic choices. |
| Blocking the walk | [Steve Cady’s illustrated quadruped walk](https://www.animationmentor.com/blog/how-to-animate-quadruped-walk-cycles-with-a-jurassic-world-animator/) and [Don Kim’s contact and passing tutorial](https://www.animationmentor.com/blog/tutorial-how-to-animate-a-quadruped-walk-cycle/) | Compare the extended and passing poses, then shoulder and hip extremes separately. The forepaw must leave room for the following hind paw. Let the shoulder slide with reach so the elbow retains bend. Kim demonstrates with a dog. Use feline timing for the cat. |
| Fast travel | [Muybridge’s 24 photographs of a running cat, plate 720](https://www.loc.gov/pictures/item/98514094/) and [Animation Mentor’s creature locomotion examples](https://www.animationmentor.com/blog/5-tips-to-make-the-perfect-creature-animation-locomotion-recipe/) | Freeze a side view at collection and extension. The back, legs and tail should make the two poses distinguishable at room size. Give diagonal trot pairs enough fore–aft separation and show a longer reach per running bound. |
| Character and transitions | [Micah Breitweiser on animating Little Kitty, Big City](https://www.gamedeveloper.com/art/deep-dive-how-little-kitty-big-city-rejects-realism-to-achieve-authenticity) and [BlueTwelve on iterating movement in Stray](https://www.unrealengine.com/developer-interviews/28-people-and-two-cats-inside-the-making-of-stray) | Review the continuous curve through the body between poses. Let gaze and ears lead the corner, then let the tail finish. Watch an actual turn, chase, change of mind and arrival at normal speed before judging individual poses. |
| Foot placement in games | [Epic’s distance matching](https://dev.epicgames.com/documentation/en-us/unreal-engine/distance-matching-in-unreal-engine) and [stride warping](https://dev.epicgames.com/documentation/en-us/unreal-engine/pose-warping-in-unreal-engine) | Drive the cycle with traveled distance. Keep the matching limb travel, contact timing and phase through speed changes. BrainPet implements this in its Blender exporter and Filament actor. |
| Leaving and meeting a support | [Zajac et al. on hindlimb propulsion](https://pubmed.ncbi.nlm.nih.gov/7241037/) and [Xu et al. on landing from different heights](https://www.frontiersin.org/journals/veterinary-science/articles/10.3389/fvets.2022.836043/full) | Separate preparation from push. Let the torso move forward as the hind pads drive. Gather during flight, extend the forelegs, load the shoulders and let the hips settle later. Use deeper shoulder flexion for a downward jump. Neither experimental setup sets a universal timing for a sofa hop. |

### What changed and how to reproduce it

At each gait's existing cruise speed, the following values are for a straight path. One rig unit in the room equals `world.catScale` world units. The walk cycle now takes about 0.59 seconds and each pad stays loaded for 57% of that cycle.

| Gait | Speed in rig units/s | Old → new distance per cycle | Old → new seconds per cycle | Fewer cycles at equal distance |
| --- | ---: | ---: | ---: | ---: |
| Walk | 1.8 | 0.80 → 1.06 | 0.444 → 0.589 | 24.5% |
| Trot | 3.0 | 0.86 → 1.10 | 0.287 → 0.367 | 21.8% |
| Run | 4.6 | 1.20 → 1.50 | 0.261 → 0.326 | 20.0% |

Longer strides alone crowded the mittens. The native walk now has earlier fore contacts, longer recovery, and a shoulder and hip glide in the direction of each reaching paw. The trot separates the tracks along the body. The running pairs spend less of each bound in support. The actor matches the new positions when changing gait, blends over 160 ms, and can merge a late correction into the scheduled swing. Tight bends can shorten the walk to 0.48 rig units. A tiny reposition can still use a smaller first step. The low crawl keeps its own compact path.

For a direct move from standing within half a stride, each diagonal pair steps once to the final stance. The hind paw follows the forepaw slightly later. This already blends from the last rendered pose, so a second recovery blend would suppress the first lift at 30 FPS. On a rug, preserving the standing support plane through lift-off keeps the first part of the swing visible.

The jump parabola has height `rise * t + 4 * arc * t * (1 - t)` above launch. Its apex occurs at `0.5 + rise / (8 * arc)`. A high upward jump used to reach its destination almost at the apex. The planner tries a collision-checked arc with a short visible descent, retaining the lower option under obstacles. The direct jump's pose clock follows part of the apex shift so a climb gathers later and a drop unfolds earlier. Its correction and slope vanish at lift-off and first contact. The physical clock still controls collisions, completion, contact and room handoff.

### Observations from the room

The before and after iPhone 15 simulator captures cover locomotion and sofa commands. Replaying the same three recorded paths independently in the orange actor at 60 FPS, from rest at 45° each time, gave the following cycle counts. These integrate the distance moved each frame divided by the current stride in world units. Fractional cycles describe progress through the gait. Extra lifts are measured separately from the paw positions.

| Route | Before | After |
| --- | ---: | ---: |
| Investigate the plant | 9.25 | 6.63 |
| Approach the bowl | 11.67 | 8.82 |
| Return home | 12.05 | 8.66 |

On the plant route the four paws lifted 10, 10, 9 and 10 times before the change and 7 times each afterward. On the bowl route the cat switched from walk to trot to run and back. Some additional placements remain during these transitions for reach and clearance. The straight walking test checks for zero corrections at cruise. Short direct moves of 0.12, 0.35 and 0.49 rig units gave one lift per paw through arrival on all three coats at 30, 60 and 120 FPS.

Run `node scripts/check-cat-stepping.mjs --all-skins` for actual landings, spacing, cadence and pad clearance. Run `node scripts/check-cat-locomotion.mjs` for apex and contact-window invariants and `node scripts/check-cat-gaits.mjs --poses` for blended motion. For a visual reference, record `locomotion,sofa` with `scripts/native/capture-real-cat.mjs` in a development simulator. See the [animation guide](../cat-animations.md#contextual-walking-trotting-and-running) for the GLB comparison. Keep disposable captures outside the repository.

## Earlier review, 23 October 2026


This review covers room pathfinding, walking/trotting/running, moving turns, jumps between supports, crawling, planted paws, secondary motion, interruptions and room handoffs. The game already implements much of the relevant animation practice. The changes from this study address predictive speed control and gaze, plus the acceleration discontinuities at the beginning and end of a walk.

## What the references support

| Primary source | Relevant finding | Decision for BrainPet |
| --- | --- | --- |
| [BlueTwelve, making Stray](https://www.unrealengine.com/developer-interviews/28-people-and-two-cats-inside-the-making-of-stray), 2022, and [the studio's PlayStation account](https://blog.playstation.com/?p=367025) | Animator and programmer repeatedly refined basic movement, jumps and transitions using real cats as reference. The published accounts describe priorities, not a reproducible navigation algorithm. | Judge complete journeys and interruptions. Keep dependable landing targets and exact completion while refining how the cat gets there. We do not claim to reproduce Stray's solver. |
| [Little Kitty, Big City animator Micah Breitweiser](https://www.gamedeveloper.com/art/deep-dive-how-little-kitty-big-city-rejects-realism-to-achieve-authenticity), 2024 | Frame-by-frame reference, whole-body rhythm and adaptation to the character's proportions matter more than literal realism. The pose between key poses contributes to the impression of weight. | Keep the stylized cat and its authored gait/jump poses. Improve the timing between poses and the head's anticipation instead of adding exaggerated motion everywhere. |
| [Little Kitty, Big City creator Matt T. Wood](https://www.gamedeveloper.com/design/how-little-kitty-big-city-was-designed-to-steal-hearts-and-fish), 2024 | Wood describes combining handmade animation with dynamic bone movement to obtain curved feline motion in changing situations. | Continue the existing hybrid of authored clips, procedural spine/head/tail motion and contact correction. Give the head a farther route target than the body. |
| [Craig Reynolds, steering behaviors](https://www.red3d.com/cwr/steer/gdc99/) and [arrival demonstration](https://www.red3d.com/cwr/steer/Arrival.html), 1999 | Steering separates navigation intent from the means of locomotion. Arrival accounts for limited agility and reduces speed before reaching the goal. | Propagate upcoming corner and clearance restrictions backward along the safe path. Speed up gradually after passing the restriction. Collision-safe geometry still determines where the cat may move. |
| [Tobias Karlsson, On All Fours](https://www.gdcvault.com/play/1023433/On-All-Fours-Creating-Realistic), GDC 2016 | The session abstract explains why a circle alone poorly describes an elongated quadruped in narrow passages. | Audit whole-body traversal and conservative clearance, not only root positions. Existing swept crawl/jump tests remain essential. The full talk was unavailable during this review because GDC Vault redirected to maintenance; no undocumented algorithm is inferred from it. |
| [Epic, distance matching](https://dev.epicgames.com/documentation/en-us/unreal-engine/distance-matching-in-unreal-engine) and [stride warping](https://dev.epicgames.com/documentation/unreal-engine/pose-warping-in-unreal-engine) | Animation playback or stride can follow actual displacement, including distance to a landing surface. | Retain the game's distance-driven gait phase. Slower travel must also slow the paw cycle; independently easing only the visible root would cause skating. |
| [Epic, motion warping](https://dev.epicgames.com/documentation/en-us/unreal-engine/motion-warping-in-unreal-engine) | Target alignment belongs to defined animation windows. | Preserve supported launch alignment, the validated flight envelope and explicit landing recovery. New gaze anticipates floor turns without moving the root or changing a landing target. |
| [Daniel Holden, Spring-It-On](https://www.theorangeduck.com/page/spring-roll-call), 2021 | Fixed per-frame interpolation depends on frame rate. Exponential damping and spring formulations offer time-based smoothing and transition continuity. | Keep exponential damping for gaze and secondary motion. For scheduled root travel, integrate cubic velocity ramps analytically so starts and stops have continuous acceleration and still finish at the scheduled endpoint. This polynomial is our implementation choice, not Holden's spring algorithm. |
| [Xu et al., adaptive feline landings](https://www.frontiersin.org/journals/veterinary-science/articles/10.3389/fvets.2022.836043/full), 2022 | Cats adjust landing posture and absorb impact through limb flexion; forelimb and hindlimb contact occur in sequence. | Retain hind-leg propulsion, gathered flight, forepaw reach, shoulder compression and later hind-paw contact. Test both ascent and descent, then the supported transition into walking. Biological sequencing informs the pose, but our amplitudes and timings are stylized. |

## Audit of the game

| System | Existing behavior and review result |
| --- | --- |
| Room navigation | Grid search, line-of-sight simplification, collision-checked corner rounding and moving-route joins. Planning occurs when a route changes. Keep collision checks on every rounded chord. |
| Gaits | Task-dependent maximum pace, clearance/curvature restrictions, distance phase and gait hysteresis. The gap was that a local restriction could demand a large speed change within one sample interval. |
| Starts and stops | The integrated linear velocity ramp preserved position and velocity, but switched acceleration abruptly at launch, cruise and arrival. |
| Turning and attention | Supported turns already step their paws. Moving gaze used the same short prediction as the body, making the head mostly react to an existing heading error. |
| Jumps | Shared collision/playback trajectory, arc-dependent duration, separate takeoff and touchdown windows, supported alignment and landing-to-walk recovery. Preserve these and rerun the shipped-rig tests. |
| Contacts and spine | World-space paw contacts, corrective steps before overextension, and spine offsets that preserve limb/gaze frames. Any timing change must pass the actual contact checks. |
| Other room behaviors | Crawling uses head/body clearance; rubbing and jumps defer interruption to safe exits. Resting looks, ear reactions, tail balance and waking already have separate clocks and gating. |
| Lifecycle | The renderer owns completion. Room entry carries gait, speed, phase, spine and tail state. Pause and Reduce Motion affect the whole pose. Preserve these contracts. |

## Implemented changes

`utils/native-cat-locomotion.ts` now integrates a cubic velocity transition during acceleration and braking. Its area matches the previous ramp, so the existing duration and doorway exit-rate calculation remain valid. Initial and final rates still carry momentum across route replacements and room thresholds. A zero-length ramp returns finite linear progress.

After computing local curvature and clearance limits, `catWalkTiming` makes backward and forward passes over the path. Each pass can only lower speed. Because playback interpolates time per distance, the planner bounds the acceleration of that interpolation, including its faster endpoint. A short bisection solves the bound when necessary. This work runs during route preparation, never per rendered frame. Braking uses 6 and acceleration uses 5 world units per second squared multiplied by cat scale. These are game settings, not measured feline physiology.

The native actor keeps its existing 100 ms body prediction and samples a separate gaze target 350 ms ahead. Head yaw is limited to about 22 degrees and fades near arrival. Existing exponential damping smooths direction changes. Supported stepping turns and crawls retain their own pose handling; Reduce Motion disables the additional gaze. Direct floor routes and walking legs inside traversal routes use the same prediction.

No animation assets or rig weights changed. The existing jump mechanics remain in place and were revalidated with the new approach/departure timing.

### Walking direction changes

The follow-up review found that standing departures always used a supported pivot when their heading changed by more than 0.35 radians. The pivot schedules four individual paw placements for each 45-degree increment, so a half-turn can take sixteen placements before walking. That is useful for precise support alignment but looks hesitant on open floor.

Standing idle/completed-walk departures now use the collision-checked steering path when the trip is at least 2.5 cat-scale units. Moving route replacements also support reversals on trips of at least 3.5 cat-scale units. A reversal uses two cubic curves with a shared sideways tangent; a single cubic can fold back into a cusp for a destination directly behind the cat. If furniture blocks the preferred shoulder, the planner tries the opposite side. Every new chord and the join back to the original route must clear the normal body envelope. The requested endpoint is unchanged; timing is recomputed for the actual curve.

These departures use the ordinary distance-driven gait and planted-paw correction. Standing starts accelerate from zero; moving replacements retain speed and foot phase. Seated poses, short repositioning, perches, jumps, contact passes, complex traversal routes and blocked curves retain supported alignment. Reduce Motion keeps its existing behavior. Zero-time redraws of unchanged commands now retain the displayed pose instead of re-solving contact IK on resume.

Run `node scripts/3d/record-cat-turns.mjs` to capture quarter and half turns for `render-cat-gaits.py -- --walking-turns`. The locomotion checks cover obstacle avoidance.

### Supported pivot footwork

The plush mesh exposed excessive reach in the earlier 90-degree paw placements. Supported pivots now alternate diagonal support in placements of at most 30 degrees. The same 0.64-second quarter-turn and 1.12-second half-turn clocks drive the faster cadence. The body lowers by at most 0.055 rig units rather than 0.18. The rhythm check also measures the rendered shoulder-to-paw reach, body drop and separation between paired mittens, with limits of 0.22, 0.07 and 0.30 rig units respectively. Planted paw positions and sole headings remain fixed.

Walking curves now use a local stride limit derived from path curvature, with a minimum stride of 0.36 rig units. The actor preserves phase while changing stride and restores normal stride gradually after the corner. Path timing also limits angular speed. Contact correction remains active after the first step even while stride length is reduced, and lifts a supporting paw before its shoulder crosses too far sideways. Torso steering bend is capped at 0.22 radians before the spine response. Standing curved departures choose the inside forepaw as the lead, avoiding the previous right-turn crowding caused by always choosing the left lead.

The turn-to-walk regression exposed the authored walk's concentrated quintic swing after its first touchdown. Supported-turn departures now spread 40% of that quintic swing into a cubic profile, preserving endpoints and stance velocity while lowering peak paw speed. This applies through subsequent walking swings so there is no correction discontinuity at the end of launch. Straight starts retain the authored gait. Idle-to-walk commands also retain pose recovery so residual head and tail motion cannot pop when the first step starts.

The production-actor checks cover all three coats at 30/60/120 FPS, exact arrival, continuous touchdown, interruptions, pause/resume and Reduce Motion. Walking-turn regressions now measure paw side ordering, mitten footprint clearance and lateral reach throughout both standing and moving turns.

## Measurement and review

A controlled 12-body-length straight running route has a narrow patch at its midpoint. At cat scale 0.4, the original local pace field demanded a peak acceleration magnitude of 68.57 body lengths per second squared. The new field peaks at 6.00. The full scheduled duration changes from 4.161 to 4.678 seconds. These are analytical measurements of the planned local pace field, not physical-device performance or a claim that every runtime transition is bounded by the same number. Incoming route momentum and the outer start/stop ramp also affect actual acceleration.

The rendered sequence (preview removed) uses the shipped orange skin and matrices from the native actor. The [metrics](../qa/cat-motion/2026-10-23/metrics.json) retain the numeric results. Rendered frames show the gaze leading the bend and the paws remaining supported as the body turns. They do not substitute for a native renderer or physical-device performance test.

Reproduce the isolated sequence with:

```sh
node scripts/3d/record-cat-turns.mjs
/Applications/Blender.app/Contents/MacOS/Blender --background --threads 2 \
  --python-exit-code 1 --python scripts/3d/render-cat-gaits.py -- --anticipation
```

The renderer writes frames under `/tmp/brainpet-anticipation-review`. Detailed validation results are recorded in [the QA note](../qa/cat-motion/2026-10-23/README.md).

### Jump follow-up

A native before/after review found that the short airborne phase still resembled a raised standing pose. The authored jump clips now separate the hind-driven launch, tucked flight and reaching poses more clearly. Both pairs of paws fold beneath the torso, the wrists/hocks unfold before contact, and the tail trails the launch with delayed tip recovery. The existing root arc and fore/hind contact schedule remain intact. This applies the whole-body silhouette and sequencing principles above; amplitudes are adjusted for our short stylized cat and checked in the existing simulator. See the jump recording in `docs/qa/cat-motion/2026-10-23/`.

### Connecting the actions

The next pass applies those principles to complete sequences. The approach aims into the takeoff and begins loading during the last step; jump playback continues that same pose. Landing gaze anticipates the next route, and a short recovery step gives the support feet time to release before a walking curve. Smaller jumps use lighter authored actions rather than blending the airborne skeleton toward an idle stance. Small supported turns use shorter timing and lower paw clearance, while keeping diagonal support. Clearance failures retain the existing supported fallback. See the connected-movement section in the QA record for measurements and native recordings.

## Cartoon leg and gait review, 15 November 2026

The visual target is a rounded cartoon companion. Evaluate appealing silhouettes, readable weight changes and smooth action transitions; an anatomical similarity percentage does not measure those qualities. Keep the large head, compact torso, coat designs and rounded paws. The reported problem is the appearance of the leg bends, especially while moving.

### Reference findings and application

- [Micah Breitweiser, Little Kitty, Big City animation breakdown](https://www.gamedeveloper.com/art/deep-dive-how-little-kitty-big-city-rejects-realism-to-achieve-authenticity) describes using continuous body curves and expressive poses with a simple skeleton and foot IK. Our application is to refine the existing character's silhouette and movement, with visibly different support and swing poses. Increasing rig complexity alone does not establish appeal.
- [Matt T. Wood on Little Kitty, Big City's development](https://www.gamedeveloper.com/design/how-little-kitty-big-city-was-designed-to-steal-hearts-and-fish) describes combining handmade animation with dynamic bone motion. Our baked paw poses and runtime body, gaze and tail responses already use that division. Changes must be reviewed with the runtime overlays active, rather than only in the authoring scene.
- [Don Kim's quadruped walk tutorial](https://www.animationmentor.com/blog/tutorial-how-to-animate-a-quadruped-walk-cycle/) distinguishes the front paw's ankle/toe break from the rear foot, and connects support shifts to the shoulders and hips. The tutorial uses a dog; we apply its posing workflow to our cat rather than adopting its gait literally. The exported cat previously discarded the paw rotations calculated by its controls. Walk, trot and run now retain the airborne curl and return to level pads during stance.
- [Steve Cady's quadruped workflow](https://www.animationmentor.com/blog/how-to-animate-quadruped-walk-cycles-with-a-jurassic-world-animator/) starts with full-stride and passing poses, then refines the body before secondary movement. Review our side and three-quarter views at contact, passing and extension, followed by complete journeys. A smoother interpolation curve alone cannot rescue a poor pose.
- [Kitbull director Rosana Sullivan's interview](https://www.animationscoop.com/interview-writer-director-rosana-sullivan-and-producer-kathryn-hendrickson-discuss-pixars-kitbull/) emphasizes eyes and body language for a simplified character. Preserve our face and readable head direction while adjusting the legs; the character's expression is part of the result.

These are animation references, not imported meshes, rigs or clips. The game's character remains original. No numerical match to another game's animation has been measured.

### Implementation and review criteria

The leg mesh now distinguishes the fuller upper leg, tapered lower leg and round paw. The front elbow and rear knee sit slightly higher, and skin-weight blending follows the revised bend height. The two-segment authoring solver also respects the minimum reachable distance for unequal limb lengths.

Walking uses a slightly higher body position and less lateral roll. This reduces the permanently crouched, deeply folded appearance without changing navigation speed or the footfall sequence. The paw swing matches the stance's velocity and acceleration at its endpoints. Front paws curl more than rear paws during the airborne part of the stride; support pads remain level. Runtime foot placement, gaze and tail follow-through remain active.

Acceptance checks cover the shipped skins, pose deformation, walking/trotting/running support contacts, starts and stops, turning, jumps, resting, interruptions, pause and Reduce Motion. Native review must exercise actual furniture and toy commands. Inspect the legs both at normal game size and in close-up. Review captures stay in temporary storage.

### Validation outcome

All three rebuilt coats pass the gait, spine, start/stop/restart, fluid motion, paw contact, jump, landing, sleep and wake checks at 30/60/120 FPS. The exported mesh check samples all 62 clips per coat, with 41 samples through each sleep entry and wake, and reports no stretched seams or support penetration in those resting poses. Regression checks now catch lowered bend proportions and discarded airborne paw rotation. Type checking, lint, `animations:check`, asset verification and the startup suite also pass.

The iPhone 15 simulator on iOS 27.2 was used for normal Home-screen commands: toy play, bed approach/settle/wake, sofa approach/jump, and jump-down into toy play. Recorded frames were reviewed alongside close-up side views driven by the actual actor matrices. The startup portrait was recaptured with production `NativeCatDisplay`, and all shop previews and branding were regenerated. Temporary capture code and review media were removed. This is a simulator and pose review; physical-device performance and numerical similarity to another game's animation were not measured.

## Plush stepping audit, 15 November 2026

The follow-up uses the production actor harness at 60 FPS, not only sampled clips. It records straight walk/trot/run requests, a 0.6-body-length reposition, moving quarter/half turns and a supported quarter-turn followed by walking. Here one body length is explicitly 1.6 rig units, with world scale 0.4. A three-body-length run request reaches only trot under the existing acceleration planner; a longer diagonal runway additionally exercises actual running. Navigation timing and exact endpoints are not changed to force a run on the short route.

The dominant walk defect was a false rescue step. A valid forepaw contact reaches about 0.685 rig units on a 0.695-unit limb. The previous 0.022 reserve rejected it at 0.673 and inserted a 0.14-second hop immediately after touchdown. The recorded straight journey contains 41 corrective swings and 22 swings shorter than 0.15 units. For example, left forepaw frames 59–67 lift again but travel only 0.0046 units; their pad stays almost level. The release check also measured three-dimensional displacement, so increasing legitimate vertical clearance could itself trigger another rescue. Planted-contact sliding was already negligible and was not the cause of the strange gait.

The authored positive wrist rotation pointed the toes down during recovery. That leaves the front edge of a 0.37-long mitten close to the floor even when its ankle lifts. The new trajectory peels the heel before lifting the toes, with nominal ankle arcs of 0.105/0.115/0.160 for walk/trot/run. A 0.02-unit fore/hind airborne separation bias vanishes with zero velocity and acceleration at support. Shorter trot/run strides and revised running contacts address same-side crowding. Conservative oriented boxes use the supplied 0.30 width, 0.37 length, 0.20 height and ankle offset; their overlap is not a mesh-intersection measurement.

The runtime now distinguishes supported overreach from natural release, ignores vertical lift when testing horizontal contact disagreement, and releases stale blend contacts before they produce delayed catch-up steps. The existing supported-pivot angle increments, body drop, route curvature calculation and navigation timing remain unchanged. Short launch height and paw rotation scale down together. The walking-turn footprint assertion remains intact; its failure message now identifies skin, frame rate and turn case.

This pass exports orange only. Grey and white must be rebuilt before treating cross-coat gait checks as current. All review scripts, raw frame recordings and rendered comparison media live outside the repository in the task's `scratchpad/astra-steps` directory. The before and after matrices should be rendered on the same current orange mesh to avoid mistaking concurrent collar/model edits for an animation change. This audit does not certify the owner's above-96 quality threshold or physical-device playback.

### Measured outcome and remaining limits

All 2,208 matched before/after frames retain exactly the same root position and heading. Whole-journey corrective swing counts change as follows:

| Journey | Before | After |
| --- | ---: | ---: |
| Straight walk | 41 | 0 |
| Trot request | 26 | 7 |
| Long run, including acceleration/braking | 38 | 13 |
| Short reposition | 3 | 0 |
| Moving 90-degree turn | 47 | 14 |
| Moving 180-degree turn | 77 | 27 |
| Pivot followed by walking | 33 | 0 |

The new orange-only regression passes at 30/60/120 FPS. Over 240 samples per authored cycle, the conservative mitten boxes clear each other by at least 0.0161, 0.0225 and 0.0531 rig units for walk, trot and run. Their corners also remain above the floor within the 0.005 export/IK tolerance. Steady walk recovery now lifts fore toes about 24 degrees and hind toes about 18 degrees, instead of pointing them downward. Walk chest bob remains 0.0305 units peak-to-peak while head bob is 0.0096; the fix does not claim a body-motion improvement.

There are remaining defects, not a completed above-96 acceptance. The short reposition retains two small right-forepaw height excursions: frames 19–21 peak at 0.0190 units and frames 38–43 at 0.0167. The half-turn retains three forepaw adjustments shorter than 0.15 units. At long-run frame 175, during the return to trot, the enclosing same-side paw boxes nearly touch, with a 0.000093-unit negative separation. That is not proof of rounded-mesh penetration, but it leaves no conservative clearance margin. Gathered running limbs still look crowded in the side strip. One-frame contact-boundary velocity changes also remain appreciable; the recordings do not support claiming perfectly soft contacts.

All 22 requested check scripts were run. Nineteen pass. The default gait and starting checks stop on stale grey clips; both pass separately with `--orange`, without weakening assertions. `check-cat-jump-anatomy` stops on the new orange `jumpOff` tail-trail assertion: the sampled displacement is -0.1544, against a required displacement below -0.30. This pass changes no jump or tail posing code and leaves that assertion intact. The new stepping regression passes, as do the full all-coat turning and walking-turn checks after the short-step and lateral-release fixes. A final all-coat export and review are still required.


## Locomotion load and silhouette pass, 15 November 2026

This pass records 2,497 production-actor frames at 60 FPS. The fixtures include walk, trot, a short run request that reaches only trot, a diagonal runway that reaches run, starts and stops, a short reposition, moving 90/180-degree turns, and stationary 90/180-degree pivots followed by walking. Scale is 0.4. Measurements below use the actual world matrices, with heights divided by scale and angles relative to idle bone axes. Steady gait samples exclude blends and use at least 90% of nominal speed. Ranges are maximum minus minimum, not amplitudes.

The implementation improves the motion but does not meet the owner's above-96 acceptance threshold. The scores below are the implementer's visual judgment of recorded actor poses and rendered strips, not an independent review or a physical-device performance assessment.

### What changed

| File | Change and reason |
| --- | --- |
| `utils/native-cat-spine.ts` | Separate fore/hind load waves in walk, a shared diagonal loading wave in trot, and staggered run landing loads. Reduce trot axial twist so its diagonal spring differs from walking. The authored clip owns the run's principal chest/pelvis pitch; runtime retains a small filtered middle-back response. |
| `utils/native-cat-turn.ts` | Explicit shoulder and pelvis preparation at 100/150 ms, a small supporting-side shift, and up to 0.24 radians of toe-up recovery. Root timing, 30-degree placements, diagonal support and the 0.055 maximum crouch remain intact. |
| `components/pet/native/NativeCatActor.tsx` | Apply the pivot sequence while retaining incoming torso yaw during interruptions. Counter 85% of neck translation. Carry natural release discrepancies through the existing swing, preserve its vertical clearance, and retain actual rescue steps when a stale blend contact threatens spacing. Tight curves add at most 0.0099 units of body settling; lateral release occurs at 0.12 units, bounded by the unchanged footprint/reach checks. Rescue steps also roll their toes upward. |
| `utils/native-cat-gaits.ts` | Release near the beginning of authored lift at 0.0015 units and acquire contacts at 0.001. Natural-release corrections use the remaining swing interval, capped at 140 ms, without an added lift. Genuine rescue lift scales with displacement. |
| `scripts/3d/cat_gaits.py` | Trot compresses on diagonal contact and rises during passing. Run forepaw lift is 0.18 units and hind lift 0.145, separating the gathered limbs vertically while retaining the existing ankle roll and stride. |
| `scripts/3d/game_cat.py`, restricted `pose()` lines | Run gather is centered at phase 0.65. Chest/pelvis bend by +0.22/-0.26 radians, translate toward one another, and form a rounded middle back. Extension opens that shape with a smaller hollow. Gait head offsets compensate for chest movement and allow a small gathered head dip. |
| `scripts/check-cat-turning.mjs` | The previous assertion required flat airborne pivot soles. It now checks the exact toe-up recovery orientation with the same tolerance, retaining the original planted orientation. |
| `docs/cat-animations.md` and this study | Record ownership of authored versus runtime motion, measurements, validation and remaining limits. |

Stride lengths, stance fractions, footfall offsets, navigation speeds and clip durations retain their incoming values. Orange was exported under the shared lock; the exporter also regenerated its normal stills. Grey and white remain stale until the owner's final export. No jump, coat, face, sleep, acting or collar authoring was edited by this pass. Other agents' concurrent edits remain in the shared workspace.

### Torso measurements

Vertical travel in rig units:

| Gait | Chest before → after | Pelvis before → after | Head before → after |
| --- | ---: | ---: | ---: |
| walk | 0.0305 → 0.0568 | 0.0122 → 0.0327 | 0.0096 → 0.0169 |
| trot | 0.0177 → 0.0580 | 0.0192 → 0.0516 | 0.0281 → 0.0026 |
| run | 0.0308 → 0.0457 | 0.0641 → 0.0707 | 0.0437 → 0.0347 |

Angular travel in degrees. Chest/pelvis values are paired in that order:

| Gait | Pitch before → after | Roll before → after | Yaw before → after | Head pitch before → after |
| --- | ---: | ---: | ---: | ---: |
| walk | 6.29 / 3.87 → 6.20 / 4.49 | 13.46 / 6.76 → 13.46 / 6.76 | 11.88 / 5.60 → 11.64 / 5.51 | 1.69 → 1.27 |
| trot | 5.35 / 3.31 → 2.26 / 2.02 | 11.67 / 5.69 → 4.94 / 2.53 | 9.49 / 4.08 → 3.75 / 1.49 | 1.07 → 0.30 |
| run | 14.34 / 9.91 → 22.93 / 32.08 | 1.49 / 0.61 → 0.52 / 0.21 | 1.35 / 0.37 → 0.43 / 0.12 | 1.82 → 1.86 |

The phase plots and their expandable table include absolute chest, hip and head heights, chest/hip pitch, roll and yaw, and head pitch in eighth-cycle bins. The plotted height curves subtract each bone's cycle mean so their vertical excursions can be compared.

Pivot onset is the first 60 FPS sample exceeding two degrees from its initial orientation:

| Pivot | Head/chest/pelvis onset before, ms | Head/chest/pelvis onset after, ms | Head lead after, ms |
| --- | ---: | ---: | ---: |
| 90° | 33 / 100 / 117 | 33 / 133 / 183 | 100 |
| 180° | 50 / 133 / 183 | 50 / 133 / 183 | 83 |

The pelvis starts about 50 ms after the chest in both fixtures. Pivot toe-up recovery reaches about 13.75 degrees, compared with effectively zero before. The quarter-turn still takes 0.64 seconds and the half-turn 1.12 seconds.

### Contacts and continuity

A natural-release correction carries a horizontal offset through a swing that already exists. It is counted separately below from an added rescue lift. Total correction events include both categories; separating them must not be mistaken for removing every correction.

| Journey | Added rescue lifts before → after | Natural-release carries after | Total correction events before → after | Worst contact-boundary velocity change before → after, rig units/s |
| --- | ---: | ---: | ---: | ---: |
| walk | 0 → 0 | 0 | 0 → 0 | 3.96 → 3.34 |
| trot | 7 → 7 | 0 | 7 → 7 | 6.02 → 6.07 |
| run-long | 13 → 9 | 5 | 13 → 14 | 7.28 → 7.29 |
| short | 0 → 0 | 0 | 0 → 0 | 2.62 → 2.32 |
| turn90 | 14 → 10 | 4 | 14 → 14 | 4.28 → 3.89 |
| turn180 | 27 → 17 | 9 | 27 → 26 | 4.01 → 3.39 |
| pivot-walk | 0 → 0 | 0 | 0 → 0 | 3.96 → 3.34 |
| pivot180-walk | 0 → 0 | 0 | 0 → 0 | 3.96 → 3.34 |

All 2,497 matched frames retain exactly the same root position and heading. Maximum movement of a retained contact in these recordings is 0.00000111 rig units. Contact-boundary values use the same 0.008-unit height classification and 60 FPS finite differences as the earlier audit. Trot and run remain abrupt at some boundaries; this pass does not claim those contacts are solved.

The walk fixture's steady same-side mitten-box clearance is 0.0169 rig units; the minimum across its entire journey is 0.0113. The trot fixture's steady same-side mitten-box clearance is 0.0227 rig units; the minimum across its entire journey is 0.0088. The run-long fixture's steady same-side mitten-box clearance is 0.0365 rig units; the minimum across its entire journey is 0.0134. The boxes use the supplied mitten dimensions and orientations; they are conservative bounds, not a rounded-mesh intersection test.

The turn90 fixture still has a minimum same-side box separation of -0.0390 at frame 120. The turn180 fixture still has a minimum same-side box separation of 0.0013 at frame 11. The short reposition retains small right-forepaw excursions of 0.0133 units at frames 19–21, 0.0167 units at frames 38–43. These and the remaining moving-turn adjustments prevent a finished-quality claim.

### Visual judgment

| Motion | Score / 100 | What still holds it back |
| --- | ---: | --- |
| Walk | 92 | Readable alternating loads and planted paws, but some contact changes remain brisk. |
| Trot | 91 | A clearer diagonal spring and steady head; gathered mittens still obscure portions of the leg rhythm. |
| Run | 90 | Gather and extension now differ in back shape and limb collection; fast contacts and gathered-paw crowding still need work. |
| Starts/stops | 90 | Exact arrival and retained first contacts; short repositioning still contains small ankle excursions. |
| Moving turns | 88 | Fewer added hops, but repeated corrections and conservative same-side paw overlap remain. |
| Pivots | 92 | Head/shoulder/hip sequencing and toe recovery are readable; the fast supporting-side transfer remains subtle. |

### Reproduction and review files

All temporary scripts, recordings, phase data, check logs and strips are in `/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/`.

- [Interactive phase plots and before/after gait strips](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/review.html)
- [Before actor matrices](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/before.json)
- [After actor matrices](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/after.json)
- [Before gait side strips](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/before-side.png)
- [After gait side strips](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/after-side.png)
- [Before pivot top strips](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/before-pivot.png)
- [After pivot top strips](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/after-pivot.png)
- [Before start/stop/reposition/moving-turn strips](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/before-motion/strip.png)
- [After start/stop/reposition/moving-turn strips](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/after-motion/strip.png)
- [Final check results](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/checks-final.json)

The before and after gait strips use the same final orange mesh. The recordings remain the original before/after actor matrices; the render does not substitute clip-only poses. Review media and throwaway scripts are outside the repository.


### Final validation for this pass

All 23 requested check scripts pass on the final implementation. `check-cat-gaits` and `check-cat-starting` use `--orange`; the other scripts use their normal coat selection. TypeScript and lint pass. Earlier intermediate failures were resolved or disappeared after the concurrent authoring changes were exported; they are not counted as final failures. Grey and white still need the owner's final export for the revised authored gait poses. The known old `check-close-furniture-jumps` failure was not part of the requested rerun list.

| Check | Result |
| --- | --- |
| [check-cat-stepping](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-stepping.log) | Pass |
| [check-cat-starting --orange](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-starting.log) | Pass |
| [check-cat-paw-contact](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-paw-contact.log) | Pass |
| [check-cat-pivot-rhythm](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-pivot-rhythm.log) | Pass |
| [check-cat-motion-flow](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-motion-flow.log) | Pass |
| [check-cat-anticipation](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-anticipation.log) | Pass |
| [check-cat-command-motion](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-command-motion.log) | Pass |
| [check-cat-locomotion](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-locomotion.log) | Pass |
| [check-cat-jumps](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-jumps.log) | Pass |
| [check-cat-exploration](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-exploration.log) | Pass |
| [check-furniture-perches](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-furniture-perches.log) | Pass |
| [check-native-room](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-native-room.log) | Pass |
| [check-cat-gaits --orange](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-gaits.log) | Pass |
| [check-cat-restarting](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-restarting.log) | Pass |
| [check-cat-turning](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-turning.log) | Pass |
| [check-cat-walking-turns](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-walking-turns.log) | Pass |
| [check-cat-landing-walk](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-landing-walk.log) | Pass |
| [check-cat-fluid-motion](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-fluid-motion.log) | Pass |
| [check-cat-command-attention](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-command-attention.log) | Pass |
| [check-cat-spine](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-spine.log) | Pass |
| [check-cat-jump-anatomy](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-cat-jump-anatomy.log) | Pass |
| [check-furniture-transfers](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-furniture-transfers.log) | Pass |
| [check-catalog-furniture-jumps](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/check-catalog-furniture-jumps.log) | Pass |
| [npx tsc --noEmit](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/tsc.log) | Pass |
| [npm run lint](/private/tmp/claude-501/-Users-aigarspeda-Desktop-BrainPet/be927aa4-9b0a-49f8-9660-819e605e64f9/scratchpad/astra-loco2/lint.log) | Pass |

The affected gait, stepping, motion-flow, restart and spine checks were repeated after the final forepaw contact adjustment. Pivot recovery assertions retain their original tolerances. No assertion was loosened to obtain a pass. No commits, branches or pushes were made, and temporary review files remain outside the repository.
