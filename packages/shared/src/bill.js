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

export const billTotal = (lines) => lines.reduce((sum, line) => sum + (lineToItem(line).amountPaise ?? 0), 0);
