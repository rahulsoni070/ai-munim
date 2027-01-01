import { useEffect, useRef, useState } from 'react';
import { billTotal, formatRupees, lineToItem, saleSchema } from '@ai-munim/shared';
import { post } from '../api.js';
import { useAuth } from '../auth.jsx';
import BillTable, { emptyLine, lineFromDraft } from '../components/BillTable.jsx';
import EngineNote from '../components/EngineNote.jsx';
import VoiceInput from '../components/VoiceInput.jsx';
import { Button, Card, Empty, ErrorNote, Field, inputStyle, LinkButton, Loading, PageTitle } from '../components/ui.jsx';
import { formatDayTime } from '../format.js';
import { useLoad } from '../hooks.js';

const MODES = [['cash', 'Cash'], ['upi', 'UPI'], ['udhaar', 'Udhaar']];

// Step 1: type.  Step 2: check the bill.  Step 3: save.
export default function SalePage() {
  const [text, setText] = useState('');
  const [bill, setBill] = useState(null);
  const [busy, setBusy] = useState(null); // null, 'reading' or 'saving'
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null); // { totalPaise, udhaarOf }
  const billCard = useRef(null);
  const recent = useLoad('/sales');
  const udhaar = useLoad('/udhaar');

  // On a phone the bill opens below the keyboard, so bring it into view.
  useEffect(() => {
    if (bill?.requestId) billCard.current?.scrollIntoView({ block: 'start' });
  }, [bill?.requestId]);

  function startBill(draft) {
    setSaved(null);
    setBill({
      requestId: crypto.randomUUID(), // stays the same if the user taps Save twice
      lines: draft ? draft.items.map(lineFromDraft) : [emptyLine()],
      customerName: draft?.customerName ?? '',
      paymentMode: draft?.paymentMode ?? 'cash',
      aiFailed: draft?.aiFailed ?? false,
    });
  }

  async function run(what, work) {
    setBusy(what);
    setError(null);
    try {
      await work();
    } catch (problem) {
      setError(problem);
    } finally {
      setBusy(null);
    }
  }

  const readText = (event) => {
    event.preventDefault();
    return run('reading', async () => {
      const { draft } = await post('/ai/parse-sale', { text });
      if (!draft.items.length) throw new Error('No item found in that line. Try “2 maggi 28”, or fill the bill by hand.');
      startBill(draft);
    });
  };

  const save = () =>
    run('saving', async () => {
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
      const { sale: result } = await post('/sales', check.data).catch((problem) => {
        // Same requestId, so a second tap can't save this bill twice.
        if (['slow', 'database_slow', 'offline'].includes(problem.code)) throw new Error('Could not reach the register. Tap Save sale again. The bill can’t be saved twice.');
        throw problem;
      });
      setSaved({ totalPaise: result.totalPaise, udhaarOf: sale.paymentMode === 'udhaar' ? sale.customerName : null });
      setBill(null);
      setText('');
      window.scrollTo({ top: 0 }); // the green note is at the top
      recent.reload();
      udhaar.reload(); // the green note reads the new balance from here
    });

  const total = bill && billTotal(bill.lines);

  return (
    <>
      <PageTitle title="New sale" />
      <EngineNote />
      <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-4">
          {saved && <SavedNote saved={saved} customers={udhaar.data?.customers} />}
          <Card>
            <form onSubmit={readText}>
              <label htmlFor="sale-text" className="text-lg font-semibold">What did you sell?</label>
              <p className="text-ink-soft">Speak or type it your way. Prices are optional for items in your list.</p>
              <textarea id="sale-text" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }}
                className={`${inputStyle} mt-2 resize-none text-lg`} placeholder="2 maggi 28, ek parle g 10, Ramesh udhaar" />
              <VoiceInput value={text} onText={setText} separator=", " disabled={busy} />
              <div className="mt-3 flex gap-2">
                <Button type="submit" className="flex-1 md:flex-none md:px-8" disabled={busy || !text.trim()}>{busy === 'reading' ? 'Reading…' : 'Make bill'}</Button>
                {!bill && <Button kind="plain" className="flex-1 md:flex-none" disabled={Boolean(busy)} onClick={() => startBill(null)}>Fill by hand</Button>}
              </div>
            </form>
          </Card>

          {!bill && <ErrorNote error={error} />}

        {bill && (
          <Card>
            <h2 ref={billCard} className="mb-3 scroll-mt-6 text-lg font-bold md:scroll-mt-24">Check the bill</h2>
            {bill.aiFailed && <p className="mb-3 border-l-4 border-thread bg-white px-3 py-2 text-sm">The AI did not answer in time, so simple rules read this line. Please check it carefully.</p>}
            <BillTable lines={bill.lines} onChange={(lines) => setBill({ ...bill, lines })} />

            <fieldset className="mt-3">
              <legend className="text-sm font-medium">Paid by</legend>
              <div className="mt-1 flex gap-2">
                {MODES.map(([value, label]) => (
                  <label key={value} className={`flex min-h-11 flex-1 items-center justify-center rounded-lg border font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-bahi ${bill.paymentMode === value ? 'border-bahi bg-bahi-soft text-bahi' : 'border-line hover:border-ink-soft hover:bg-page'}`}>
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
                <Button className="flex-1" onClick={save} disabled={busy || !bill.lines.length}>{busy === 'saving' ? 'Saving…' : 'Save sale'}</Button>
                <Button kind="plain" disabled={Boolean(busy)} onClick={() => { setBill(null); setError(null); }}>Discard</Button>
              </div>
            </div>
          </Card>
        )}
        </div>

        <RecentSales recent={recent} onChange={udhaar.reload} />
      </div>
    </>
  );
}

// "Saved. ₹38 added to Ramesh's udhaar. Baaki ₹525"
function SavedNote({ saved, customers }) {
  const customer = customers?.find((c) => c.name.toLowerCase() === saved.udhaarOf?.toLowerCase());
  return (
    <div role="status" className="rounded-xl bg-paid-soft px-4 py-3 text-paid">
      <p className="text-lg font-semibold">✓ Saved. Bill total {formatRupees(saved.totalPaise)}.</p>
      {customer && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>{customer.name} now owes <strong className="num">{formatRupees(customer.balancePaise)}</strong>.</p>
          <LinkButton kind="paid" to={`/udhaar/${customer.id}`} className="text-sm">Open udhaar</LinkButton>
        </div>
      )}
    </div>
  );
}

const MODE_NAME = Object.fromEntries(MODES);

function RecentSales({ recent, onChange }) {
  const { isOwner } = useAuth();
  const [asking, setAsking] = useState(null); // the sale we are about to cancel
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const popup = useRef(null);

  useEffect(() => {
    if (asking) popup.current?.showModal(); // a real pop-up: Escape closes it, and the page behind is locked
  }, [asking]);

  async function cancel() {
    setError(null);
    setBusy(true);
    try {
      await post(`/sales/${asking.id}/cancel`);
      popup.current?.close();
      recent.reload();
      onChange();
    } catch (problem) {
      setError(problem);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-bold">Recent sales</h2>
      <ErrorNote error={recent.error} />
      {!recent.data && !recent.error && <Loading />}
      {recent.data?.sales.length === 0 && <Empty>No sales yet. Your first one will show here.</Empty>}
      <ul className="divide-y divide-line">
        {recent.data?.sales.map((sale) => (
          <li key={sale.id} className={`flex items-start justify-between gap-3 py-3 ${sale.cancelledAt ? 'text-ink-soft' : ''}`}>
            <div className="min-w-0">
              <p className={`break-words ${sale.cancelledAt ? 'line-through' : ''}`}>{sale.items}</p>
              <p className="text-sm text-ink-soft">
                {formatDayTime(sale.soldAt)}, {MODE_NAME[sale.paymentMode]}{sale.customer && `, ${sale.customer}`}{sale.cancelledAt && ', cancelled'}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className={`num font-semibold ${sale.cancelledAt ? 'line-through' : ''}`}>{formatRupees(sale.totalPaise)}</p>
              {isOwner && !sale.cancelledAt && (
                <Button kind="plain" className="mt-1 px-3 text-sm lg:min-h-9 lg:py-1" aria-label={`Cancel sale: ${sale.items}`}
                  onClick={() => { setError(null); setAsking(sale); }}>Cancel sale</Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {asking && (
        <dialog ref={popup} aria-labelledby="cancel-title" onClose={() => setAsking(null)}
          onCancel={(event) => busy && event.preventDefault()}
          className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl bg-white p-5 text-ink shadow-xl backdrop:bg-black/50">
          <h3 id="cancel-title" className="text-lg font-bold">Cancel this sale?</h3>
          <p className="mt-2 flex items-baseline justify-between gap-3">
            <span className="break-words">{asking.items}</span>
            <strong className="num shrink-0">{formatRupees(asking.totalPaise)}</strong>
          </p>
          <p className="text-sm text-ink-soft">{formatDayTime(asking.soldAt)}, {MODE_NAME[asking.paymentMode]}{asking.customer && `, ${asking.customer}`}</p>
          <p className="mt-2 text-sm">
            {asking.paymentMode === 'udhaar' && asking.customer ? `${asking.customer}’s udhaar goes down by this amount. ` : ''}
            The sale stays in the list, marked as cancelled.
          </p>
          <ErrorNote error={error} />
          <div className="mt-4 flex gap-2">
            <Button kind="plain" className="flex-1" autoFocus disabled={busy} onClick={() => popup.current?.close()}>No, keep it</Button>
            <Button className="flex-1" disabled={busy} onClick={cancel}>{busy ? 'Cancelling…' : 'Yes, cancel it'}</Button>
          </div>
        </dialog>
      )}
    </Card>
  );
}
