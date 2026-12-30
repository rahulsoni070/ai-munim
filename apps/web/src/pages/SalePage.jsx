import { useState } from 'react';
import { formatRupees, saleSchema } from '@ai-munim/shared';
import { post } from '../api.js';
import { useAuth } from '../auth.jsx';
import BillTable, { emptyLine, lineFromDraft, lineToItem } from '../components/BillTable.jsx';
import EngineNote from '../components/EngineNote.jsx';
import { Button, Card, Empty, ErrorNote, Field, inputStyle, Loading, PageTitle } from '../components/ui.jsx';
import { formatDayTime } from '../format.js';
import { useLoad } from '../hooks.js';

const MODES = [['cash', 'Cash'], ['upi', 'UPI'], ['udhaar', 'Udhaar']];

// Step 1: type.  Step 2: check the bill.  Step 3: save.
export default function SalePage() {
  const [text, setText] = useState('');
  const [bill, setBill] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const recent = useLoad('/sales');
  const udhaar = useLoad('/udhaar');

  function startBill(draft) {
    setBill({
      requestId: crypto.randomUUID(), // stays the same if the user taps Save twice
      lines: draft ? draft.items.map(lineFromDraft) : [emptyLine()],
      customerName: draft?.customerName ?? '',
      paymentMode: draft?.paymentMode ?? 'cash',
    });
  }

  async function run(work) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (problem) {
      setError(problem);
    } finally {
      setBusy(false);
    }
  }

  const readText = (event) => {
    event.preventDefault();
    setSaved(null);
    return run(async () => {
      const { draft } = await post('/ai/parse-sale', { text });
      if (!draft.items.length) throw new Error('No item found in that line. Try “2 maggi 28”, or fill the bill by hand.');
      startBill(draft);
    });
  };

  const save = () =>
    run(async () => {
      const sale = {
        requestId: bill.requestId,
        paymentMode: bill.paymentMode,
        customerName: bill.customerName.trim() || null,
        rawText: text.trim() || null,
        items: bill.lines.map(lineToItem),
      };
      if (sale.items.some((item) => item.amountPaise === null)) throw new Error('Enter the rupees for every item.');
      const check = saleSchema.safeParse(sale);
      if (!check.success) throw new Error(check.error.issues[0].message);
      const { sale: result } = await post('/sales', check.data);
      setSaved(result.totalPaise);
      setBill(null);
      setText('');
      recent.reload();
      udhaar.reload();
    });

  const total = bill?.lines.reduce((sum, line) => sum + (lineToItem(line).amountPaise ?? 0), 0);

  return (
    <>
      <PageTitle title="New sale" />
      <EngineNote />
      <div className="space-y-4">
        <Card>
          <form onSubmit={readText}>
            <label htmlFor="sale-text" className="font-medium">Type the sale the way you say it</label>
            <textarea id="sale-text" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }}
              className={`${inputStyle} mt-1 text-lg`} placeholder="2 maggi 28, ek parle g 10, Ramesh udhaar" />
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="submit" disabled={busy || !text.trim()}>{busy && !bill ? 'Reading…' : 'Make bill'}</Button>
              {!bill && <Button kind="plain" onClick={() => startBill(null)}>Fill by hand</Button>}
            </div>
          </form>
        </Card>

        {saved !== null && (
          <p role="status" className="rounded-lg bg-paid-soft px-3 py-2 font-medium text-paid">Saved. Bill total {formatRupees(saved)}.</p>
        )}
        {!bill && <ErrorNote error={error} />}

        {bill && (
          <Card>
            <h2 className="mb-3 text-lg font-bold">Check the bill</h2>
            <BillTable lines={bill.lines} onChange={(lines) => setBill({ ...bill, lines })} />

            <fieldset className="mt-3">
              <legend className="text-sm font-medium">Paid by</legend>
              <div className="mt-1 flex gap-2">
                {MODES.map(([value, label]) => (
                  <label key={value} className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg border font-medium has-focus-visible:outline-2 has-focus-visible:outline-bahi ${bill.paymentMode === value ? 'border-bahi bg-bahi-soft text-bahi' : 'border-line'}`}>
                    <input type="radio" name="mode" className="sr-only" checked={bill.paymentMode === value}
                      onChange={() => setBill({ ...bill, paymentMode: value })} />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>

            <Field className="mt-3" label={bill.paymentMode === 'udhaar' ? 'Customer (needed for udhaar)' : 'Customer (optional)'}
              list="customers" value={bill.customerName} onChange={(e) => setBill({ ...bill, customerName: e.target.value })} />
            <datalist id="customers">{udhaar.data?.customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>

            <div className="mt-4 flex items-baseline justify-between border-t border-line pt-3">
              <span className="font-medium">Total</span>
              <span className="num text-3xl font-bold">{formatRupees(total)}</span>
            </div>
            <div className="mt-3 space-y-2">
              <ErrorNote error={error} />
              <div className="flex gap-2">
                <Button className="flex-1" onClick={save} disabled={busy || !bill.lines.length}>{busy ? 'Saving…' : 'Save sale'}</Button>
                <Button kind="plain" onClick={() => { setBill(null); setError(null); }}>Discard</Button>
              </div>
            </div>
          </Card>
        )}

        <RecentSales recent={recent} onChange={udhaar.reload} />
      </div>
    </>
  );
}

function RecentSales({ recent, onChange }) {
  const { isOwner } = useAuth();
  const [asking, setAsking] = useState(null); // the sale we are about to cancel
  const [error, setError] = useState(null);

  async function cancel(id) {
    setError(null);
    try {
      await post(`/sales/${id}/cancel`);
      setAsking(null);
      recent.reload();
      onChange();
    } catch (problem) {
      setError(problem);
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-bold">Recent sales</h2>
      <ErrorNote error={error ?? recent.error} />
      {!recent.data && !recent.error && <Loading />}
      {recent.data?.sales.length === 0 && <Empty>No sales yet. Your first one will show here.</Empty>}
      <ul className="divide-y divide-line">
        {recent.data?.sales.map((sale) => (
          <li key={sale.id} className={`flex items-start justify-between gap-3 py-3 ${sale.cancelledAt ? 'text-ink-soft line-through' : ''}`}>
            <div className="min-w-0">
              <p className="break-words">{sale.items}</p>
              <p className="text-sm text-ink-soft">
                {formatDayTime(sale.soldAt)} · {sale.paymentMode === 'upi' ? 'UPI' : sale.paymentMode}{sale.customer && ` · ${sale.customer}`}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="num font-semibold">{formatRupees(sale.totalPaise)}</p>
              {isOwner && !sale.cancelledAt && (asking === sale.id ? (
                <span className="flex gap-2 text-sm">
                  <button type="button" className="min-h-8 font-semibold text-bahi" onClick={() => cancel(sale.id)}>Yes, cancel it</button>
                  <button type="button" className="min-h-8" onClick={() => setAsking(null)}>Keep</button>
                </span>
              ) : (
                <button type="button" className="min-h-8 text-sm text-ink-soft underline" onClick={() => setAsking(sale.id)}>Cancel sale</button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
