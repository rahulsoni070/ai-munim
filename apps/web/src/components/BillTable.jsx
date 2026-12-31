import { paiseToInput, rupeesToPaise } from '../format.js';
import { inputStyle } from './ui.jsx';

// The editable bill. Each line keeps the TEXT in the boxes, so half-typed numbers are fine.
export const emptyLine = () => ({ key: crypto.randomUUID(), name: '', qty: '1', rupees: '', note: '' });

export const lineFromDraft = (item) => ({
  key: crypto.randomUUID(),
  name: item.name,
  qty: String(item.qty),
  rupees: paiseToInput(item.amountPaise),
  note: item.note,
});

export const lineToItem = (line) => ({
  name: line.name.trim(),
  qty: Number(line.qty),
  amountPaise: rupeesToPaise(line.rupees),
});

export default function BillTable({ lines, onChange }) {
  const change = (key, field, value) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, [field]: value } : line)));
  const remove = (key) => onChange(lines.filter((line) => line.key !== key));

  return (
    <div>
      <div className="grid grid-cols-[1fr_3.5rem_5rem_2rem] gap-2 text-sm font-medium text-ink-soft" aria-hidden="true">
        <span>Item</span><span>Qty</span><span className="text-right">Rupees</span><span />
      </div>
      <ul className="mt-1 space-y-2">
        {lines.map((line, index) => (
          <li key={line.key}>
            <div className="grid grid-cols-[1fr_3.5rem_5rem_2rem] gap-2">
              <input aria-label={`Item ${index + 1} name`} className={inputStyle} value={line.name}
                onChange={(e) => change(line.key, 'name', e.target.value)} />
              <input aria-label={`Item ${index + 1} quantity`} inputMode="decimal" className={`${inputStyle} num`} value={line.qty}
                onChange={(e) => change(line.key, 'qty', e.target.value)} />
              <input aria-label={`Item ${index + 1} rupees`} inputMode="decimal"
                className={`${inputStyle} num text-right ${line.rupees === '' ? 'border-bahi' : ''}`} value={line.rupees}
                onChange={(e) => change(line.key, 'rupees', e.target.value)} />
              <button type="button" aria-label={`Remove ${line.name || `item ${index + 1}`}`} onClick={() => remove(line.key)}
                className="min-h-11 rounded-lg text-xl text-ink-soft hover:bg-bahi-soft hover:text-bahi">×</button>
            </div>
            {line.note && <p className="mt-0.5 text-sm text-ink-soft">{line.note}</p>}
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => onChange([...lines, emptyLine()])} className="mt-2 min-h-11 font-semibold text-bahi">
        + Add item
      </button>
    </div>
  );
}
