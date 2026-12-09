import assert from 'node:assert/strict';
import test from 'node:test';
import { lvCount, ruForm } from './count-forms.mjs';
import { russianText } from './russian-content.mjs';

test('Russian agreement follows the referenced slot, including reordered slots and decimals', () => {
  for (const [input, expected] of [[1, 'ход'], [2, 'хода'], [5, 'ходов'], [11, 'ходов'], [14, 'ходов'], [20, 'ходов'], [21, 'ход'], [24, 'хода'], [25, 'ходов'], [101, 'ход'], [112, 'ходов'], [2.5, 'хода']]) {
    const translated = russianText('Reach the bottom-right exit with 56 in exactly ' + input + ' moves. Start with 41.');
    assert.ok(translated.endsWith(String(input).replace('.', ',') + ' ' + expected + '.'), translated);
  }
  assert.equal(ruForm('1,0', 'литр', 'литра', 'литров'), 'литра');
});

test('Latvian singular recurs after each ten except eleven', () => {
  for (const n of [1, 21, 101]) assert.equal(lvCount(n, 'bumbiņa', 'bumbiņas'), 'bumbiņa');
  for (const n of [0, 2, 11, 20, 111]) assert.equal(lvCount(n, 'bumbiņa', 'bumbiņas'), 'bumbiņas');
});
