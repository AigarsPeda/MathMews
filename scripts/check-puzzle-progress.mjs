/** Saved progress, interrupted updates and resizing on the real puzzle rail. */
import assert from 'node:assert/strict';
import { mountMotion } from './puzzles/motion-test.mjs';

const bar = mountMotion('PuzzleProgress');
const render = (count, options) => bar.render({
  steps: [1, 2, 3, 4].map(step => step <= count), label: 'Puzzle progress', ...options,
});
const resize = (tree, width) => tree.props.onLayout({ nativeEvent: { layout: { width } } });
const material = tree => tree.props.children[0].props.children[0];
const offset = node => {
  const style = node.props.style.at(-1)();
  assert.deepEqual(Object.keys(style), ['transform'], 'The animation keeps layout fixed');
  return style.transform[0].translateX;
};

const saved = render(2);
assert.equal(saved.props.accessibilityRole, 'progressbar');
assert.equal(saved.props.accessibilityValue.now, 2);
assert.equal(saved.props.accessibilityValue.max, 4);
assert.equal(bar.requests[0].from, .5);
assert.equal(material(saved), null, 'No full bar flashes before measurement');
resize(saved, 200);
const measured = render(2);
assert.equal(offset(material(measured)), -100);
resize(measured, 320);
assert.equal(offset(material(render(2))), -160, 'Resize preserves the saved ratio');

const next = render(3);
assert.equal(bar.requests[0].to, .75);
assert.ok(bar.requests[0].duration > 0 && bar.requests[0].duration < 600);
assert.ok(bar.requests.every(request => request.reduceMotion === 'system'));
bar.requests[0].shared.set(.625);
const [rail, badge] = next.props.children;
const fill = material(next);
assert.equal(rail.props.pointerEvents, 'none');
assert.equal(fill.props.style[1].width, 320);
assert.equal(offset(fill) + 320, offset(badge) + badge.props.style[0].width / 2, 'The paw tracks the visible fill');

render(4);
assert.equal(bar.requests[0].from, .625, 'An interrupted update continues from the visible fill');
assert.equal(bar.requests[0].to, 1);
const resume = mountMotion('PuzzleProgress');
for (const count of [2, 0, 7, 10]) {
  const card = resume.render({ steps: Array.from({ length: 10 }, (_, i) => i < count), size: 'slim', animated: false });
  assert.equal(card.props.onLayout, undefined);
  assert.equal(material(card).props.style.at(-1).width, `${count * 10}%`, 'Saved fraction is correct on the first frame and when switching topics');
  assert.equal(card.props.children[0].props.children[1][6].props.style.at(-1).left, '70%');
  assert.equal(card.props.accessibilityValue.now, count);
  assert.equal(resume.requests.length, 0);
}
assert.equal(offset(material(render(1, { size: 'regular', animated: false }))), -234);
assert.equal(bar.requests.length, 0);
render(0, { steps: [] });
assert.equal(bar.requests[0].to, 0);
console.log('Verified saved puzzle progress, accessible values, resize, paw alignment, instant updates and Reduce Motion.');
