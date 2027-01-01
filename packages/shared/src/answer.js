// Turns an answer card into a sentence: one for the screen, one for the ears.
// Every number comes straight from the rows. This code only puts words around them.
import { formatRupees } from './money.js';

const plain = (value) => String(Math.round(Number(value) * 1000) / 1000);
const isDate = (column) => column.kind === 'date';
const dateText = (value, locale) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(String(value).slice(0, 10)));

// 630.5 -> "630 rupees 50 paise". Voices often read ₹ and decimals badly.
function money(value, words) {
  const paise = Math.round(Number(value) * 100);
  const rest = Math.abs(paise) % 100;
  return `${Math.trunc(paise / 100)} ${words.rupees}${rest ? ` ${rest} ${words.paise}` : ''}`;
}

// ---------- the screen ----------

// "Is hafte sabse zyada bikne wala item: Maggi, 45 sold, ₹630"
export function cardHeadline(card) {
  if (card.type !== 'table' || card.rows.length !== 1 || card.columns.length < 2) return card.text;
  const parts = rowParts(card, card.rows[0], {
    money: (v) => formatRupees(Math.round(Number(v) * 100)),
    number: (v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 3 }),
    ...ENGLISH,
  });
  return parts.length ? `${card.title}: ${parts.join(', ')}` : card.text;
}

const ENGLISH = {
  date: (v) => dateText(v, 'en-IN'),
  name: (v) => v,
  sold: (n) => `${n} sold`,
  stock: (n) => `${n} in stock`,
  bills: (n) => `${n} ${n === '1' ? 'bill' : 'bills'}`,
  udhaar: (m) => `${m} udhaar`,
  other: (label, v) => `${label.toLowerCase()} ${v}`,
};

// One row as short parts, in the order of the columns. Empty cells are left out.
function rowParts(card, row, say) {
  const manyAmounts = card.columns.filter((c) => c.kind === 'rupees').length > 1;
  return card.columns.filter((c) => row[c.name] !== null && row[c.name] !== undefined).map((c) => {
    const value = row[c.name];
    if (isDate(c)) return say.date(value);
    if (c.kind === 'rupees') {
      if (/balance|udhaar|baaki/.test(c.name)) return say.udhaar(say.money(value));
      return manyAmounts ? say.other(c.label, say.money(value)) : say.money(value);
    }
    if (c.kind === 'number') {
      const n = say.number(value);
      if (/stock/.test(c.name)) return say.stock(n);
      if (/qty|quantity|sold/.test(c.name)) return say.sold(n);
      if (/^(bills?|bill_count|total_bills|number_of_bills)$/.test(c.name)) return say.bills(n);
      return say.other(c.label, n);
    }
    return say.name(String(value));
  });
}

// ---------- the ears ----------

// A Hindi voice reads हिंदी letters well and English letters badly. So for a Hindi question we speak in Hindi letters,
// but only when we know every fixed word. Names we do not know stay as they are.
const TO_HINDI = new Map(Object.entries({
  is: 'इस', hafte: 'हफ़्ते', mahine: 'महीने', saal: 'साल', aaj: 'आज', kal: 'कल', ka: 'का', ki: 'की', ke: 'के', ko: 'को', se: 'से', mein: 'में', me: 'में', par: 'पर', aur: 'और', sabse: 'सबसे',
  zyada: 'ज़्यादा', jyada: 'ज़्यादा', kam: 'कम', bikne: 'बिकने', bika: 'बिका', bike: 'बिके', biki: 'बिकी', wala: 'वाला', wale: 'वाले', wali: 'वाली', item: 'आइटम', items: 'आइटम', saman: 'सामान', samaan: 'सामान', cheez: 'चीज़',
  bikri: 'बिक्री', becha: 'बेचा', kul: 'कुल', total: 'टोटल', sale: 'सेल', sales: 'सेल', udhaar: 'उधार', udhar: 'उधार', baaki: 'बाकी', baki: 'बाकी', grahak: 'ग्राहक', customer: 'ग्राहक', bill: 'बिल', stock: 'स्टॉक',
  pichle: 'पिछले', din: 'दिन', hua: 'हुआ', hui: 'हुई', kamai: 'कमाई', list: 'लिस्ट', top: 'टॉप',
  maggi: 'मैगी', parle: 'पारले', g: 'जी', anda: 'अंडा', chini: 'चीनी', bread: 'ब्रेड', amul: 'अमूल', milk: 'मिल्क', good: 'गुड', day: 'डे', atta: 'आटा', tata: 'टाटा', salt: 'सॉल्ट', surf: 'सर्फ', excel: 'एक्सेल', fortune: 'फॉर्च्यून', oil: 'ऑयल', chai: 'चाय', patti: 'पत्ती', rice: 'राइस', apple: 'एप्पल',
  ramesh: 'रमेश', suresh: 'सुरेश', mohan: 'मोहन', lal: 'लाल', sunita: 'सुनीता', devi: 'देवी', priya: 'प्रिया', deepak: 'दीपक', sharma: 'शर्मा', kumar: 'कुमार',
}));
const inHindi = (text) => {
  const words = text.trim().split(/\s+/).map((w) => (/^\d+$/.test(w) ? w : TO_HINDI.get(w.toLowerCase().replace(/[?.,:!]/g, ''))));
  return words.every(Boolean) ? words.join(' ') : null;
};
const nameInHindi = (name) => inHindi(name) ?? name;

const HINDI_WORDS = /\b(kya|kitn[aei]|hafte|mahine|aaj|kal|bik[aei]|becha|bikri|sabse|zyada|kaun|kisne|kiska|ne|ko|ka|ki|ke|hai|hain|diye|diya|aaya|aaye|batao|dikhao|kis|kab)\b/i;
export const isHindiQuestion = (text) => /[\u0900-\u097F]/.test(text) || HINDI_WORDS.test(text);

const HINDI = {
  money: (v) => money(v, { rupees: 'रुपये', paise: 'पैसे' }),
  number: plain,
  date: (v) => dateText(v, 'hi-IN-u-nu-latn'),
  name: nameInHindi,
  sold: (n) => `${n} बिके`,
  stock: (n) => `स्टॉक में ${n}`,
  bills: (n) => `${n} बिल`,
  udhaar: (m) => `${m} उधार`,
  other: (label, v) => `${nameInHindi(label)} ${v}`,
};
const SPOKEN_ENGLISH = { ...ENGLISH, money: (v) => money(v, { rupees: 'rupees', paise: 'paise' }), number: plain };

// "₹1,540" -> "1540 rupees", for sentences that were already written.
const withoutSymbols = (text, rupees = 'rupees') => text
  .replace(/₹\s?([\d,.]*\d)/g, (_, amount) => `${amount.replaceAll(',', '')} ${rupees}`)
  .replace(/→/g, ' to ').replace(/[*_#`]/g, '');
const amountOf = (text) => text.replace(/[₹,]/g, '');

function cardInHindi(card) {
  if (card.type === 'table') {
    const title = inHindi(card.title);
    if (!card.rows.length) return `${title ? `${title}: ` : ''}कोई रिकॉर्ड नहीं मिला।`;
    const rows = card.rows.slice(0, 3).map((row) => rowParts(card, row, HINDI).join(', ')).filter(Boolean);
    if (!rows.length) return null;
    const more = card.rows.length > 3 ? ' बाकी स्क्रीन पर देखिए।' : '';
    return `${title ? `${title}: ` : ''}${rows.join('। फिर ')}।${more}`;
  }
  if (card.type === 'reminders') {
    return card.people.length === 1 ? `${nameInHindi(card.people[0].name)} का रिमाइंडर तैयार है।` : `${card.people.length} रिमाइंडर तैयार हैं।`;
  }
  if (card.type === 'gst' && card.entries.length === 1) {
    return `${card.entries[0].gstPercent} प्रतिशत जीएसटी। यह सरकारी सूची के पेज ${card.entries[0].source.page} पर है।`;
  }
  if (card.type === 'approval') {
    const changes = card.changes.map((change) => {
      const paid = change.title.match(/^(.+) paid (₹[\d,.]+)$/);
      if (paid) return `${nameInHindi(paid[1])} ने ${amountOf(paid[2])} रुपये दिए। उधार ${amountOf(change.from)} से ${amountOf(change.to)} रुपये हो जाएगा।`;
      const arrived = change.title.match(/^([\d.]+) (.+) arrived$/);
      if (arrived) return `${arrived[1]} ${nameInHindi(arrived[2])} आए। स्टॉक ${change.from} से ${change.to} हो जाएगा।`;
      if (change.total) return `नया बिल, कुल ${amountOf(change.total)} रुपये।`;
      return null;
    });
    return changes.every(Boolean) ? `${changes.join(' ')} देख लीजिए, फिर अप्रूव दबाइए।` : null;
  }
  return null;
}

function cardInEnglish(card) {
  if (card.type === 'approval') {
    const changes = card.changes.map((c) => c.title + (c.label ? `. ${c.label}: ${c.from} to ${c.to}` : `. Total ${c.total}`));
    return withoutSymbols(`${changes.join('. ')}. Please check, then tap Approve.`);
  }
  if (card.type === 'table' && card.rows.length) {
    const rows = card.rows.slice(0, 3).map((row) => rowParts(card, row, SPOKEN_ENGLISH).join(', ')).filter(Boolean);
    if (rows.length) return `${card.title}: ${rows.join('. Then ')}.${card.rows.length > 3 ? ' The rest is on the screen.' : ''}`;
  }
  return withoutSymbols(card.text);
}

// { hindi, english }. `hindi` is null when we can't say the whole answer well in Hindi.
export function spokenAnswer({ question = '', reply, cards }) {
  if (reply) {
    const hindi = /[\u0900-\u097F]/.test(reply) ? withoutSymbols(reply, 'रुपये') : null;
    return { hindi, english: withoutSymbols(reply) };
  }
  const hindi = isHindiQuestion(question) ? cards.map(cardInHindi) : [null];
  return { hindi: hindi.every(Boolean) ? hindi.join(' ') : null, english: cards.map(cardInEnglish).join(' ') };
}

// The best voice that is installed. Enhanced and Premium voices sound most like a person.
export function pickVoice(voices, lang) {
  const score = (v) => (/enhanced|premium|natural|neural/i.test(v.name) ? 3 : /google/i.test(v.name) ? 2 : v.default ? 1 : 0);
  return voices.filter((v) => v.lang.replace('_', '-') === lang).sort((a, b) => score(b) - score(a))[0] ?? null;
}

// ONE voice for everything, so the speaker never changes in the middle of a talk.
// The Hindi voice reads English answers too. An English voice is used only when there is no Hindi one.
// `used` is the voiceURI we already spoke with: keep it, even if the browser finds more voices later.
export function oneVoice(voices, used) {
  return voices.find((v) => used && v.voiceURI === used) ?? pickVoice(voices, 'hi-IN') ?? pickVoice(voices, 'en-IN');
}
