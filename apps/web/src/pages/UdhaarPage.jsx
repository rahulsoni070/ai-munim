import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { formatRupees, phoneSchema, reminderLink } from '@ai-munim/shared';
import { patch, post } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Button, Card, Empty, ErrorNote, Field, LinkButton, Loading, PageTitle } from '../components/ui.jsx';
import { formatDay, formatDayTime, rupeesToPaise } from '../format.js';
import { useLoad } from '../hooks.js';

export function UdhaarPage() {
  const { data, error } = useLoad('/udhaar');
  const total = data?.customers.reduce((sum, c) => sum + c.balancePaise, 0);

  return (
    <>
      <PageTitle title="Udhaar">
        {data && <p className="text-ink-soft">Total baaki <strong className="num text-2xl text-bahi">{formatRupees(total)}</strong></p>}
      </PageTitle>
      <ErrorNote error={error} />
      {!data && !error && <Loading />}
      {data && (
        <Card>
          {data.customers.length === 0 && (
            <div className="pb-4 text-center">
              <Empty>Nobody owes you money right now. When you save a sale on udhaar, the name shows here.</Empty>
              <LinkButton to="/sale">New sale</LinkButton>
            </div>
          )}
          <ul className="divide-y divide-line">
            {data.customers.map((c) => (
              <li key={c.id}>
                <Link to={`/udhaar/${c.id}`} className="-mx-4 flex min-h-14 items-center justify-between gap-3 px-4 py-2 hover:bg-page">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{c.name}</span>
                    <span className="text-sm text-ink-soft">{c.lastPaidAt ? `Last paid ${formatDay(c.lastPaidAt)}` : 'No payment yet'}</span>
                  </span>
                  <span className="num shrink-0 text-lg font-bold">{formatRupees(c.balancePaise)} <span aria-hidden="true" className="pl-1 font-normal text-ink-soft">›</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

const KIND = { udhaar: 'Udhaar', payment: 'Paid', cancel: 'Sale cancelled' };

export function CustomerPage() {
  const { id } = useParams();
  const { session } = useAuth();
  const { data, error, reload } = useLoad(`/customers/${id}`);
  const customer = data?.customer;

  if (!customer) return error ? <ErrorNote error={error} /> : <Loading />;
  const link = reminderLink({ ...customer, customer: customer.name, shopName: session.shopName });

  return (
    <>
      <Link to="/udhaar" className="-ml-2 inline-flex min-h-11 w-fit items-center rounded-lg px-2 font-medium text-bahi transition-colors hover:bg-bahi-soft">← All udhaar</Link>
      <PageTitle title={customer.name}>
        <p className="text-ink-soft">Baaki <strong className="num text-3xl text-bahi">{formatRupees(customer.balancePaise)}</strong></p>
      </PageTitle>

      <div className={`grid items-start gap-4 ${customer.balancePaise > 0 ? 'lg:grid-cols-[2fr_3fr]' : ''}`}>
        {customer.balancePaise > 0 && (
          <Card className="space-y-4">
            <PaymentForm customer={customer} onSaved={reload} />
            {link
              ? <a href={link} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center rounded-lg border border-paid px-4 font-semibold text-paid transition-colors hover:bg-paid-soft">Remind on WhatsApp</a>
              : <PhoneForm id={customer.id} onSaved={reload} />}
          </Card>
        )}
        <Card>
          <h2 className="text-lg font-bold">Register</h2>
          <ul className="divide-y divide-line">
            {customer.entries.map((e) => (
              <li key={e.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block font-medium">{KIND[e.kind]}{e.items && <span className="font-normal text-ink-soft">: {e.items}</span>}</span>
                  <span className="text-sm text-ink-soft">{formatDayTime(e.createdAt)}</span>
                </span>
                <span className="num shrink-0 text-right">
                  <span className={`block font-semibold ${e.amountPaise < 0 ? 'text-paid' : ''}`}>
                    {e.amountPaise < 0 ? '−' : '+'}{formatRupees(Math.abs(e.amountPaise))}
                  </span>
                  <span className="text-sm text-ink-soft">baaki {formatRupees(e.balancePaise)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

function PaymentForm({ customer, onSaved }) {
  const [rupees, setRupees] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const amountPaise = rupeesToPaise(rupees);
    if (!amountPaise) return setError(new Error('Enter how many rupees they paid.'));
    setBusy(true);
    setError(null);
    try {
      await post(`/customers/${customer.id}/payments`, { amountPaise });
      setRupees('');
      onSaved();
    } catch (problem) {
      setError(problem);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex items-end gap-2">
        <Field className="flex-1" label={`${customer.name} paid (rupees)`} inputMode="decimal" value={rupees} onChange={(e) => setRupees(e.target.value)} />
        <Button type="submit" kind="paid" disabled={busy}>{busy ? 'Saving…' : 'Save payment'}</Button>
      </div>
      <ErrorNote error={error} />
    </form>
  );
}

function PhoneForm({ id, onSaved }) {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    const check = phoneSchema.safeParse({ phone });
    if (!check.success) return setError(check.error.issues[0]);
    try {
      await patch(`/customers/${id}`, check.data);
      onSaved();
    } catch (problem) {
      setError(problem);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex items-end gap-2">
        <Field className="flex-1" label="Mobile number for reminders" type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Button type="submit" kind="plain">Save number</Button>
      </div>
      <ErrorNote error={error} />
    </form>
  );
}
