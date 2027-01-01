import { changeLine, formatRupees, lineMaths } from '@ai-munim/shared';
import { paiseToInput } from '../format.js';
import { inputStyle } from './ui.jsx';

// The editable bill. A line filled by hand asks for the price of ONE. See packages/shared/src/bill.js.
export const emptyLine = (each = true) => ({ key: crypto.randomUUID(), name: '', qty: '1', rupees: '', note: '', each, base: null });

export const lineFromDraft = (item) => ({
  key: crypto.randomUUID(),
  name: item.name,
  qty: String(item.qty),
  rupees: paiseToInput(item.amountPaise),
  note: item.note,
  each: false, // "2 maggi 28": 28 is for both
  base: item.amountPaise === null ? null : { paise: item.amountPaise, qty: item.qty }, // so a new quantity gives a new amount
});

export default function BillTable({ lines, onChange }) {
  // One bill uses one meaning, so the heading is always right.
  const each = lines[0]?.each ?? true;
  const change = (key, field, value) =>
    onChange(lines.map((line) => (line.key === key ? changeLine(line, field, value) : line)));
  const remove = (key) => onChange(lines.filter((line) => line.key !== key));

  return (
    <div>
      <div className="grid grid-cols-[1fr_3.5rem_5rem_2rem] gap-2 text-sm font-medium text-ink-soft" aria-hidden="true">
        <span>Item</span><span>Qty</span><span className="text-right">{each ? 'Price of 1' : 'Amount'}</span><span />
      </div>
      <ul className="mt-1 space-y-2">
        {lines.map((line, index) => (
          <li key={line.key}>
            <div className="grid grid-cols-[1fr_3.5rem_5rem_2rem] gap-2">
              <input aria-label={`Item ${index + 1} name`} className={inputStyle} value={line.name}
                onChange={(e) => change(line.key, 'name', e.target.value)} />
              <input aria-label={`Item ${index + 1} quantity`} inputMode="decimal" className={`${inputStyle} num`} value={line.qty}
                onChange={(e) => change(line.key, 'qty', e.target.value)} />
              <input aria-label={`Item ${index + 1} ${each ? 'price of one' : 'amount'} in rupees`} inputMode="decimal"
                className={`${inputStyle} num text-right ${line.rupees === '' ? 'border-bahi' : ''}`} value={line.rupees}
                onChange={(e) => change(line.key, 'rupees', e.target.value)} />
              <button type="button" aria-label={`Remove ${line.name || `item ${index + 1}`}`} onClick={() => remove(line.key)}
                className="min-h-11 rounded-lg text-xl text-ink-soft hover:bg-bahi-soft hover:text-bahi">×</button>
            </div>
            <LineMaths line={line} />
            {line.note && <p className="mt-0.5 text-sm text-ink-soft">{line.note}</p>}
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => onChange([...lines, emptyLine(each)])} className="mt-2 -ml-2 min-h-11 rounded-lg px-2 font-semibold text-bahi transition-colors hover:bg-bahi-soft">
        + Add item
      </button>
    </div>
  );
}

function LineMaths({ line }) {
  const maths = lineMaths(line);
  if (!maths) return null;
  return (
    <p className="num mt-0.5 text-sm text-ink-soft">
      {maths.qty} × {formatRupees(maths.onePaise)} = <strong>{formatRupees(maths.amountPaise)}</strong>
    </p>
  );
}
