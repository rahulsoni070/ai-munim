import assert from 'node:assert/strict';
import { test } from 'node:test';
import { billTotal, changeLine, lineMaths, lineToItem } from '@ai-munim/shared';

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

// "2 maggi 28" after Make bill. Then the user types in the boxes.
const read = (qty, paise) => ({ name: 'Maggi', qty: String(qty), rupees: paise === null ? '' : String(paise / 100), each: false, base: paise === null ? null : { paise, qty } });
const type = (start, ...steps) => steps.reduce((l, [field, value]) => changeLine(l, field, value), start);
const amount = (l) => lineToItem(l).amountPaise;

test('a new quantity gives a new amount: 2 for 28, changed to 5, is 70', () => {
  const five = type(read(2, 2800), ['qty', '5']);
  assert.equal(amount(five), 7000);
  assert.deepEqual(lineMaths(five), { qty: 5, onePaise: 1400, amountPaise: 7000 });
  assert.equal(amount(type(five, ['qty', '2'])), 2800);
});

test('clearing the quantity box and typing again is safe', () => {
  assert.equal(amount(type(read(2, 2800), ['qty', ''], ['qty', '0'], ['qty', '1'], ['qty', '10'])), 14000);
  assert.equal(amount(type(read(2, 2800), ['qty', 'x'], ['qty', '5'])), 7000);
});

test('an amount typed by the user is the new price to count from', () => {
  assert.equal(amount(type(read(2, 2800), ['rupees', '30'], ['qty', '4'])), 6000);
  assert.equal(amount(type(read(2, 2800), ['qty', '5'], ['rupees', '65'])), 6500);
  assert.equal(amount(type(read(2, 2800), ['rupees', ''], ['qty', '5'])), null);
  assert.equal(amount(type(read(2, 2800), ['qty', ''], ['rupees', '30'], ['qty', '3'], ['qty', '6'])), 6000);
});

test('rounding never adds up, and kilos work', () => {
  assert.equal(amount(type(read(3, 1000), ['qty', '6'])), 2000);
  assert.equal(amount(type(read(3, 1000), ['qty', '1'], ['qty', '2'], ['qty', '3'])), 1000);
  assert.equal(lineMaths(read(3, 1000)), null); // 3.33 each is not exact, so it is not shown
  assert.equal(amount(type(read(1, 4500), ['qty', '0.5'])), 2250);
});

test('a line without a price stays empty, and by-hand lines keep the price of one', () => {
  assert.equal(amount(type(read(2, null), ['qty', '5'])), null);
  const byHand = type({ name: 'Apple', qty: '2', rupees: '14', each: true, base: null }, ['qty', '5']);
  assert.deepEqual([byHand.rupees, amount(byHand)], ['14', 7000]);
});
