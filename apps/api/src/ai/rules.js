// NOT an AI. Simple hand-written rules that are used when there is no API key.
// They let you run the app, the tests and a demo for free, and they show
// exactly what a real model does better. The screen always says when these are in use.
import { NUMBER_WORDS } from '../lib/text.js';

const UDHAAR = /\b(udhaar|udhar|udhari|khata|khate|baaki|baki|credit)\b/;
const UPI = /\b(upi|gpay|google pay|phonepe|paytm|online)\b/;
const CASH = /\b(cash|nakad|nagad)\b/;
const UNITS = /^(kg|kilo|kilos|gm|gram|g|packet|packets|pkt|pack|litre|liter|ltr|l|piece|pieces|pcs|pc|dozen|bottle|bottles|ka|ki|ke|rs|rupees|rupaye|₹|of)$/;
const FILLER = /\b(ko|ne|ka|ki|ke|naam|name|par|pe|mein|me|liya|liye|diya|likho|likh|add|sale|bill|bana|banao|for|to|on|karo|kar|do\s+na)\b/g;

const toNumber = (word) => NUMBER_WORDS[word] ?? (/^\d+(\.\d+)?$/.test(word) ? Number(word) : null);

export function parseSaleByRules(text) {
  const result = { items: [], customer: null, payment: 'cash' };
  const clean = text.toLowerCase().replace(/₹|\brs\.?/g, ' ').replace(/(\d)\s*x\s+/g, '$1 ');

  for (const part of clean.split(/,|\+|\n|;|\baur\b|\band\b/).flatMap(cutSpoken)) {
    let rest = part.trim();
    if (!rest) continue;

    let isPayment = false;
    for (const [pattern, mode] of [[UDHAAR, 'udhaar'], [UPI, 'upi'], [CASH, 'cash']]) {
      if (pattern.test(rest)) {
        result.payment = mode;
        rest = rest.replace(pattern, ' ').trim();
        isPayment = true;
      }
    }

    // "ramesh ko 2 maggi 28" -> the customer comes before "ko"
    const ko = rest.match(/^([\p{L} ]+?)\s+(?:ko|ne|ke)\b\s*(.*)$/u);
    if (ko) {
      result.customer = title(ko[1]);
      rest = ko[2];
    }

    const item = parseItem(rest);
    if (item) result.items.push(item);
    else if (isPayment || !ko) {
      const name = rest.replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
      if (name && isPayment) result.customer = title(name);
      else if (name) result.items.push({ name, qty: 1, amount: null });
    }
  }
  return result;
}

// Nobody says "comma". So a spoken line is cut before each new quantity, and after each price:
//   "2 maggi 28 ek parle g 10 ramesh udhaar" -> ["2 maggi 28", "ek parle g 10", "ramesh udhaar"]
function cutSpoken(text) {
  const words = text.trim().split(/\s+/);
  let hasName = false; // did we already read an item name in this piece?
  let priced = false; // ...and a price after it?
  return words
    .map((word, i) => {
      const next = words[i + 1];
      const isNumber = toNumber(word) !== null;
      const isUnit = UNITS.test(word);
      // A number followed by a name is a quantity. A number followed by a number, a unit or nothing is a price.
      const startsItem = isNumber && next !== undefined && toNumber(next) === null && !/^(rs|rupees|rupaye|ka|ki|ke)$/.test(next) && !isPerson(words, i + 1);
      const cut = hasName && ((isNumber && startsItem) || (priced && !isUnit));
      if (cut) [hasName, priced] = [false, false];
      if (isNumber && hasName) priced = true;
      if (!isNumber && !isUnit) hasName = !/^(ko|ne)$/.test(word); // "ramesh ko 2 maggi": the item starts after "ko"
      return (cut ? ',' : ' ') + word;
    })
    .join('')
    .split(',');
}

// Is this the end of the line, like "ramesh udhaar" or "cash"? Then the number before it was a price.
function isPerson(words, i) {
  const rest = words.slice(i).join(' ');
  return !/\d/.test(rest) && [UDHAAR, UPI, CASH].some((mode) => mode.test(rest)) && words.slice(i).every((w) => NUMBER_WORDS[w] === undefined);
}

// "2 maggi 28" -> { qty: 2, name: "maggi", amount: 28 }
function parseItem(text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return null;

  let qty = toNumber(words[0]);
  if (qty !== null) words.shift();
  const glued = qty === null && words[0]?.match(/^(\d+(?:\.\d+)?)(kg|g|gm|l|ltr|pkt|pcs)$/); // "2kg"
  if (glued) {
    qty = Number(glued[1]);
    words[0] = glued[2];
  }
  if (qty !== null && /^(g|gm|gram)$/.test(words[0])) qty /= 1000; // 500 gm = 0.5 kg

  while (words.length && UNITS.test(words[0])) words.shift();
  while (words.length && UNITS.test(words.at(-1))) words.pop();

  let amount = null;
  if (words.length > 1 && /^\d+(\.\d+)?$/.test(words.at(-1))) amount = Number(words.pop());

  const name = words.filter((w) => !UNITS.test(w) || w === 'g').join(' ').trim();
  if (!name || (qty === null && amount === null)) return null;
  return { name, qty: qty ?? 1, amount };
}

const title = (name) => name.trim().replace(/\s+/g, ' ').replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());

// A few common questions, matched by keywords. A real model understands any wording.
export function questionToSqlByRules(question) {
  const q = question.toLowerCase();

  let when = 'sold_on >= CURRENT_DATE - 6';
  let period = 'last 7 days';
  if (/\b(aaj|today)\b/.test(q)) [when, period] = ['sold_on = CURRENT_DATE', 'today'];
  else if (/\b(kal|yesterday)\b/.test(q)) [when, period] = ['sold_on = CURRENT_DATE - 1', 'yesterday'];
  else if (/\b(mahine|mahina|month)\b/.test(q)) [when, period] = ["sold_on >= date_trunc('month', CURRENT_DATE)", 'this month'];

  if (/\b(udhaar|udhar|baaki|baki|owe|owes|credit)\b/.test(q)) {
    return { title: 'Who owes you', sql: 'SELECT customer, balance_rupees FROM udhaar WHERE balance_rupees > 0 ORDER BY balance_rupees DESC' };
  }
  if (/\b(stock|low|khatam|kam|reorder)\b/.test(q)) {
    return { title: 'Items running low', sql: 'SELECT item, stock_qty FROM items WHERE stock_qty <= low_stock_at ORDER BY stock_qty' };
  }
  if (/\b(kya|item|items|cheez|product|zyada|most|best|top)\b/.test(q)) {
    return {
      title: `Best sellers, ${period}`,
      sql: `SELECT item, SUM(qty) AS qty, SUM(amount_rupees) AS sales_rupees FROM sale_items WHERE ${when} GROUP BY item ORDER BY qty DESC LIMIT 5`,
    };
  }
  if (/\b(kitna|kitne|kitni|sale|sales|bikri|becha|bika|sold|total|kamai)\b/.test(q)) {
    return {
      title: `Sales, ${period}`,
      sql: `SELECT COALESCE(SUM(total_rupees), 0) AS sales_rupees, COUNT(*) AS bills FROM sales WHERE ${when}`,
    };
  }
  return { sql: null, title: 'Without an AI model I only understand questions about sales, best sellers, udhaar and stock.' };
}

// Shop words -> words used in the official English GST list. Used for the keyword half of the search.
const GOODS = {
  sabun: 'toilet soap', soap: 'toilet soap', doodh: 'fresh milk', milk: 'fresh milk', chini: 'refined sugar', sugar: 'refined sugar',
  namak: 'table salt', chai: 'tea', patti: '', chaipatti: 'tea', maggi: 'noodles', biskut: 'biscuits', tel: 'edible oil',
  dahi: 'curd', bread: 'bread', roti: 'roti', atta: 'flour', pepsi: 'aerated waters sweetening', coke: 'aerated waters sweetening', cola: 'aerated waters sweetening',
  colddrink: 'aerated waters sweetening', manjan: 'toothpaste', namkeen: 'namkeens bhujia mixture',
};
const QUESTION_WORDS = /\b(gst|tax|rate|kitna|kitni|kya|hai|he|par|pe|on|ka|ki|ke|of|the|is|what|how|much|for|lagta|lagti|lagega|percent|batao|tell|me)\b/g;

export const goodsWords = (question) =>
  question.toLowerCase().replace(/[^a-z ]/g, ' ').replace(QUESTION_WORDS, ' ').split(/\s+/).filter(Boolean)
    .map((word) => GOODS[word] ?? word).join(' ').trim();

// Which tool fits this message? Again only keywords.
export function planByRules(message) {
  const m = message.toLowerCase();
  const number = Number(m.match(/\d+(\.\d+)?/)?.[0]) || null;

  // There is no tool that deletes, so say it clearly.
  if (/\b(delete|remove|erase|hatao|hata do|mita do|mitao)\b/.test(m)) {
    return { steps: [], reply: 'I can never delete anything from your register. To undo a wrong bill, open Sale and tap Cancel sale.' };
  }

  if (/\b(remind|reminder|reminders|yaad)\b/.test(m)) {
    const everyone = /\b(everyone|all|sab|sabko|sabhi)\b/.test(m) || number;
    const who = m.replace(/\b(remind|reminder|reminders|send|bhejo|bhej|do|ko|about|udhaar|to|ka|please|yaad|dilao)\b/g, ' ').trim();
    return { steps: [{ tool: 'make_reminders', args: { customer: everyone || !who ? null : who, min_rupees: number } }] };
  }
  if (/\b(gst|tax)\b/.test(m)) return { steps: [{ tool: 'gst_lookup', args: { question: message } }] };

  const paid = m.match(/^([\p{L} ]+?)\s+(?:ne|paid|gave)\s+(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)\s*(?:rupees|rs|rupaye|₹)?\s*(?:diye|diya|jama|paid|chukaye|wapas|de|back|$)/u);
  if (paid) return { steps: [{ tool: 'record_payment', args: { customer: paid[1].trim(), amount_rupees: Number(paid[2]) } }] };

  const stock = m.match(/(?:add\s+)?(\d+(?:\.\d+)?)\s+([\p{L}\d ]+?)\s+(?:stock|aaya|aaye|aayi|arrived|to stock|in stock)/u);
  if (stock) return { steps: [{ tool: 'add_stock', args: { item: stock[2].replace(/\s+(to|in)$/, ''), qty: Number(stock[1]) } }] };

  if (/\b(bill|likho|likh|sale likh)\b/.test(m)) {
    const { items, customer, payment } = parseSaleByRules(message.replace(/^.*?\bbill\b\s*(banao|bana do|for|of)?\s*:?/i, ''));
    if (items.length) {
      return { steps: [{ tool: 'record_sale', args: { items: items.map((i) => ({ name: i.name, qty: i.qty, amount_rupees: i.amount })), customer, payment } }] };
    }
  }
  return { steps: [{ tool: 'ask_shop', args: { question: message } }] };
}
