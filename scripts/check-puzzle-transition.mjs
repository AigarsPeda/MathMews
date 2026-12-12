/** New content remains readable and gets one arrival after layout. */
import assert from 'node:assert/strict';
import { mountMotion } from './puzzles/motion-test.mjs';

const arrival = mountMotion('PuzzleContentTransition');
let layouts = 0;
const tree = arrival.render({ children: 'Question', onLayout: () => layouts++ });
const style = tree.props.style.at(-1);
const resize = height => tree.props.onLayout({ nativeEvent: { layout: { height } } });
assert.equal(arrival.requests.length, 0, 'Mounting must not consume the animation');
assert.ok(style().opacity >= .8 && style().opacity < 1);
const distance = style().transform[0].translateX;
assert.ok(distance > 0);
resize(400);
resize(500);
assert.equal(layouts, 2);
assert.equal(arrival.requests.length, 1, 'Resizing does not restart the transition');
assert.equal(arrival.requests[0].reduceMotion, 'system');
assert.ok(arrival.requests[0].duration > 0);
assert.equal(style().opacity, 1);
assert.equal(style().transform[0].translateX, 0);
arrival.requests[0].shared.set(.5);
assert.equal(style().transform[0].translateX, distance / 2);
assert.deepEqual(Object.keys(style()), ['opacity', 'transform']);

const strip = mountMotion('PuzzleContentTransition').render({ children: 'Strip', slide: false });
assert.equal(strip.props.style.at(-1)().transform[0].translateX, 0, 'Full-width models start in place');
const reduced = mountMotion('PuzzleContentTransition', { reduced: true }).render({ children: 'Question' });
const frame = reduced.props.style.at(-1)();
assert.equal(frame.transform[0].translateX, 0);
assert.equal(frame.opacity, 1);
console.log('Verified readable first frame, one layout-ready arrival, UI-safe transforms, resize and Reduce Motion.');
