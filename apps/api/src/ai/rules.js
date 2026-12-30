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

  for (const part of clean.split(/,|\+|\n|;|\baur\b|\band\b/)) {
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
