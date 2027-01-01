import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardHeadline, oneVoice, pickVoice, spokenAnswer } from '@ai-munim/shared';

const col = (name, kind, label = name) => ({ name, kind, label });
const best = (rows, title = 'Is hafte sabse zyada bikne wala item') => ({
  type: 'table', title, text: title, rows, columns: [col('item', 'text', 'Item'), col('total_qty', 'number', 'Total qty'), col('sales_rupees', 'rupees', 'Sales')],
});
const maggi = { item: 'Maggi', total_qty: '45.000', sales_rupees: '630.00' };
const asked = (question, ...cards) => spokenAnswer({ question, reply: '', cards });

test('one row becomes a sentence without column names', () => {
  assert.equal(cardHeadline(best([maggi])), 'Is hafte sabse zyada bikne wala item: Maggi, 45 sold, ₹630');
  assert.equal(cardHeadline({ ...best([maggi, maggi]), text: 'Two' }), 'Two');
});

test('a Hindi question is answered in Hindi letters, with the same numbers', () => {
  const { hindi, english } = asked('Is hafte sabse zyada kya bika?', best([maggi]));
  assert.equal(hindi, 'इस हफ़्ते सबसे ज़्यादा बिकने वाला आइटम: मैगी, 45 बिके, 630 रुपये।');
  assert.equal(english, 'Is hafte sabse zyada bikne wala item: Maggi, 45 sold, 630 rupees.');
});

test('a title with an unknown word is left out, and an unknown name is kept', () => {
  const { hindi } = asked('kya bika', best([{ ...maggi, item: 'Kurkure', sales_rupees: '22.50' }], 'Hamari dukaan ka hero'));
  assert.equal(hindi, 'Kurkure, 45 बिके, 22 रुपये 50 पैसे।');
});

test('a long table: the first three, then look at the screen', () => {
  const { hindi } = asked('kya bika', best(['Maggi', 'Anda', 'Atta', 'Chini'].map((item) => ({ ...maggi, item }))));
  assert.match(hindi, /मैगी.*फिर अंडा.*फिर आटा.*स्क्रीन पर/);
  assert.doesNotMatch(hindi, /चीनी/);
});

test('an English question stays in English', () => {
  assert.equal(asked('Best sellers this week?', best([maggi], 'Best sellers')).hindi, null);
  assert.equal(asked('GST on biscuits?', { type: 'gst', text: 'Biscuits: 5% GST', entries: [] }).english, 'Biscuits: 5% GST');
});

test('a payment card is read with the old and the new udhaar', () => {
  const card = { type: 'approval', changes: [{ title: 'Ramesh paid ₹1,100', label: "Ramesh's udhaar", from: '₹1,482', to: '₹382' }] };
  assert.equal(asked('Ramesh ne 1100 diye', card).hindi, 'रमेश ने 1100 रुपये दिए। उधार 1482 से 382 रुपये हो जाएगा। देख लीजिए, फिर अप्रूव दबाइए।');
  assert.match(asked('Ramesh paid 1100', card).english, /1482 rupees to 382 rupees/);
});

test('the most natural voice of the right language wins', () => {
  const voices = [['Lekha', 'hi-IN'], ['Google हिन्दी', 'hi-IN'], ['Rishi', 'en-IN'], ['Samantha (Enhanced)', 'en-US']].map(([name, lang]) => ({ name, lang }));
  assert.equal(pickVoice(voices, 'hi-IN').name, 'Google हिन्दी');
  assert.equal(pickVoice([...voices, { name: 'Lekha (Enhanced)', lang: 'hi_IN' }], 'hi-IN').name, 'Lekha (Enhanced)');
  assert.equal(pickVoice(voices, 'en-IN').name, 'Rishi');
  assert.equal(pickVoice([], 'hi-IN'), null);
});

test('one voice reads Hindi and English, and it never changes during a visit', () => {
  const voice = (name, lang) => ({ name, lang, voiceURI: name });
  const first = [voice('Rishi', 'en-IN'), voice('Lekha', 'hi-IN')];
  assert.equal(oneVoice(first, null).name, 'Lekha');
  assert.equal(oneVoice([voice('Google हिन्दी', 'hi-IN'), ...first], 'Lekha').name, 'Lekha'); // more voices came later
  assert.equal(oneVoice([voice('Rishi', 'en-IN')], 'Lekha').name, 'Rishi'); // no Hindi voice at all
  assert.equal(oneVoice([], null), null);
});
