import assert from 'node:assert/strict';
import { test } from 'node:test';
import { billTotal, lineToItem } from '@ai-munim/shared';

const line = (name, qty, rupees, each) => ({ name, qty, rupees, each });

test('by hand, the price is for ONE: 5 apples at 14 make 70', () => {
  assert.deepEqual(lineToItem(line('Apple', '5', '14', true)), { name: 'Apple', qty: 5, amountPaise: 7000 });
  assert.equal(lineToItem(line('Chini', '0.5', '45.50', true)).amountPaise, 2275);
});

test('in a typed line, the number is for the whole line: 28 + 10 = 38', () => {
  assert.equal(billTotal([line('Maggi', '2', '28', false), line('Parle G', '1', '10', false)]), 3800);
});

test('a half-filled line counts as nothing yet', () => {
  assert.equal(lineToItem(line('Apple', '5', '', true)).amountPaise, null);
  assert.equal(lineToItem(line('Apple', 'x', '14', true)).amountPaise, null);
  assert.equal(billTotal([line('Apple', '5', '', true)]), 0);
});
