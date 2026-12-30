import test from 'node:test';
import assert from 'node:assert';
import { blocks, rank, STEP } from './logic.js';
test('time blocks', () => {
  assert.equal(blocks(10 * STEP, 12 * STEP, 0).length, 2);
  assert.equal(blocks(12 * STEP, 10 * STEP, 0), null);
});
test('nearest suitable bay', () => {
  const s = [{ type: 'car', distance: 9 }, { type: 'car', distance: 2 }, { type: 'car', distance: 1, ev: true }];
  assert.equal(rank(s, { type: 'car' })[0].distance, 2);
});
