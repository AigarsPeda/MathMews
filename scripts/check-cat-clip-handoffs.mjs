/** Sample the same render callback and GLB transforms used by the room and puzzle portrait. */
import assert from 'node:assert/strict';
import { actorState, deferCatNotifications, drawCat, enableActorCrossfade, flushCatNotifications, load, openSkin, render, resetCatActor } from './check-cat-turning.mjs';

const { createBoxPlayScenario, createPuzzleReactionSegment } = load('@/pet-display/registry/cat-model-registry');
openSkin('orange');
enableActorCrossfade();
resetCatActor();
const advance = seconds => {
  for (let i = 0; i < Math.round(seconds * 60); i++) drawCat(1 / 60);
};
let revision = 0;
function play(assetKey, options) {
  render({ active: true, activityKey: String(++revision), playback: {
    kind: 'segment', segment: { assetKey, loop: false, ...options },
  } });
  drawCat(0);
}

play('wash');
advance(1.15);
play('wash');
advance(.05);
play('sleep');
advance(1 / 60);
play('puzzleHighPawBrief', createPuzzleReactionSegment('puzzleHighPaw', true));
advance(.8);
assert.ok(actorState().complete, 'The reaction completes after interrupting care');

play('sleepy');
advance(1.7);
const settlingTime = actorState().clipTime;
play('sleepy', { reverse: true });
advance(.3);
assert.ok(Math.abs(actorState().clipTime - (settlingTime - .3)) < .001, 'Waking reverses the unfinished settle');

resetCatActor();
const box = createBoxPlayScenario(['box1', 'box2', 'box3']);
render({ active: true, playback: { kind: 'scenario', steps: box.steps } });
drawCat(0);
advance(7.5);
assert.equal(actorState().index, box.steps.length - 1, 'Box play reaches the exit step');

// The JS callback queue may deliver a finished reaction after the next tap.
resetCatActor();
let completions = 0, steps = 0;
const reaction = { kind: 'segment', segment: createPuzzleReactionSegment('puzzleHighPaw', true) };
const feedback = { active: true, playback: reaction, onAnimationComplete: () => completions++, onStepComplete: () => steps++ };
render({ ...feedback, activityKey: 'first' }); drawCat(0);
deferCatNotifications();
for (let i = 0; i < 46; i++) drawCat(1 / 60);
render({ ...feedback, activityKey: 'replay' }); drawCat(0);
flushCatNotifications();
assert.equal(completions + steps, 0, 'An old completion cannot cut the replay short');
for (let i = 0; i < 46; i++) drawCat(1 / 60);
assert.equal(completions, 1);
assert.equal(steps, 1);
console.log('Verified interrupted care, box play and replay completion without stale callbacks.');
