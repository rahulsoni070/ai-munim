// The lines of a bill while the user is still typing. Boxes hold TEXT, so half-typed numbers are fine.
//
// `rupees` can mean two things, and the screen always says which:
//   each = true   the price of ONE (bill filled by hand): 5 x 14 = 70
//   each = false  the amount for the whole line ("2 maggi 28" means 28 for both)

// "10.50" -> 1050, "" or "abc" -> null
export function rupeesToPaise(text) {
  const clean = String(text).trim();
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}

export function lineToItem(line) {
  const qty = Number(line.qty);
  const typed = rupeesToPaise(line.rupees);
  const amountPaise = typed !== null && line.each ? Math.round(typed * qty) : typed;
  return { name: line.name.trim(), qty, amountPaise: Number.isFinite(amountPaise ?? 0) ? amountPaise : null };
}

const validQty = (text) => {
  const qty = Number(text);
  return String(text).trim() !== '' && qty > 0 && Number.isFinite(qty) ? qty : null;
};

export const paiseToInput = (paise) => (paise === null ? '' : String(paise / 100));

// The user typed in one box of a line.
//
// In a "whole line" bill the amount must follow the quantity: 2 for 28, changed to 5, is 70.
// `base` remembers the last amount we were TOLD, and the quantity it was for. Every new amount is
// counted from there, so rounding never adds up: 2 -> 5 -> 2 gives 28 again.
export function changeLine(line, field, value) {
  const next = { ...line, [field]: value };
  if (line.each || field === 'name') return next;

  const qty = validQty(next.qty);
  const typed = rupeesToPaise(next.rupees);
  if (field === 'qty' && qty && line.base) {
    next.rupees = paiseToInput(Math.round((line.base.paise * qty) / line.base.qty));
  } else if (field === 'rupees' || !line.base) {
    next.base = qty && typed !== null ? { paise: typed, qty } : null;
  }
  return next;
}

// "5 x 14 = 70" to show under a line. Nothing when the price of one is not exact (3 for 10).
export function lineMaths(line) {
  const qty = validQty(line.qty);
  const { amountPaise } = lineToItem(line);
  if (!qty || qty === 1 || !amountPaise) return null;
  const onePaise = line.each ? rupeesToPaise(line.rupees) : Math.round(amountPaise / qty);
  return Math.round(onePaise * qty) === amountPaise ? { qty, onePaise, amountPaise } : null;
}

export const billTotal = (lines) => lines.reduce((sum, line) => sum + (lineToItem(line).amountPaise ?? 0), 0);
