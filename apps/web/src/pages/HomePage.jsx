import { useState } from 'react';
import { Link } from 'react-router';
import { formatRupees } from '@ai-munim/shared';
import { Button, Card, Empty, ErrorNote, LinkButton, Loading, PageTitle } from '../components/ui.jsx';
import { useLoad } from '../hooks.js';

export default function HomePage() {
  const { data, error } = useLoad('/dashboard');
  const [picked, setPicked] = useState(6); // which of the 7 days is open. 6 = today
  if (!data) return error ? <ErrorNote error={error} /> : <Loading />;

  const isNew = data.days.every((d) => d.salesPaise === 0) && data.udhaarTotalPaise === 0;
  if (isNew) return <Welcome />;

  return (
    <>
      <PageTitle title="Today">
        <LinkButton to="/sale">New sale</LinkButton>
      </PageTitle>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="grid grid-cols-2 divide-x divide-line md:col-span-2">
          <div className="pr-4">
            <p className="text-ink-soft">Sales today</p>
            <p className="num text-3xl font-bold md:text-4xl">{formatRupees(data.today.salesPaise)}</p>
            <p className="text-sm text-ink-soft">
              {data.today.bills} {data.today.bills === 1 ? 'bill' : 'bills'}, {formatRupees(data.today.udhaarPaise)} on udhaar
            </p>
          </div>
          <Link to="/udhaar" className="group pl-4">
            <p className="text-ink-soft">Total udhaar baaki</p>
            <p className="num text-3xl font-bold text-bahi md:text-4xl">{formatRupees(data.udhaarTotalPaise)}</p>
            <p className="text-sm text-bahi underline-offset-2 group-hover:underline">See who owes you</p>
          </Link>
        </Card>

        <Card className="md:order-1">
          <h2 className="text-lg font-bold">Last 7 days</h2>
          <p className="text-sm text-ink-soft">Tap a day to see what was sold.</p>
          <WeekChart days={data.days} picked={picked} onPick={setPicked} />
        </Card>

        {/* On a phone this sits right under the chart. On a laptop it is the wide card below. */}
        <DaySales className="md:order-3 md:col-span-2" days={data.days} picked={picked} onPick={setPicked} />

        <Card className="md:order-2">
          <h2 className="text-lg font-bold">Best sellers this week</h2>
          {data.topItems.length === 0 && <Empty>No sales this week yet.</Empty>}
          <ol className="mt-1 divide-y divide-line">
            {data.topItems.map((item) => (
              <li key={item.name} className="flex justify-between gap-3 py-2">
                <span className="truncate">{item.name}</span>
                <span className="num shrink-0"><strong>{item.qty} sold</strong><span className="inline-block w-20 text-right text-ink-soft">{formatRupees(item.salesPaise)}</span></span>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="md:order-4 md:col-span-2">
          <h2 className="text-lg font-bold">Running low</h2>
          {data.lowStock.length === 0 && <Empty>Nothing is running low. To track this, add stock counts in Items.</Empty>}
          <ul className="mt-2 flex flex-wrap gap-2">
            {data.lowStock.map((p) => (
              <li key={p.id} className="rounded-full border border-line px-3 py-1">{p.name} <strong className="num text-bahi">{p.stockQty} left</strong></li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

// A brand-new shop: show what to do first, not a page of zeros.
function Welcome() {
  const steps = [
    { text: 'Save your first sale. Type it the way you speak.', to: '/sale', button: 'New sale' },
    { text: 'Add your items with price and stock. Then you can type only names.', to: '/items', button: 'Add items' },
    { text: 'Working with a helper? Give them their own login.', to: '/staff', button: 'Add a helper' },
  ];
  return (
    <>
      <PageTitle title="Namaste! Your register is ready" />
      <ol className="space-y-3">
        {steps.map((step, index) => (
          <li key={step.to}>
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 basis-56 text-lg">{step.text}</p>
              <LinkButton kind={index === 0 ? 'main' : 'plain'} to={step.to}>{step.button}</LinkButton>
            </Card>
          </li>
        ))}
      </ol>
    </>
  );
}

const weekday = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' });

const shortDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayName = (days, index) => {
  const date = new Date(days[index].day);
  return `${index === days.length - 1 ? 'Today' : weekday.format(date)}, ${shortDay.format(date)}`;
};

function WeekChart({ days, picked, onPick }) {
  const highest = Math.max(...days.map((d) => d.salesPaise), 1);
  return (
    <ul className="mt-3 flex h-44 items-stretch gap-1">
      {days.map((d, index) => (
        <li key={d.day} className="flex-1">
          <button type="button" aria-pressed={index === picked} aria-label={`${dayName(days, index)}: ${formatRupees(d.salesPaise)}`}
            onClick={() => onPick(index)}
            className={`group flex h-full w-full flex-col items-center justify-end gap-1 rounded-lg px-1 pb-1 transition-colors ${index === picked ? 'bg-bahi-soft' : 'hover:bg-page'}`}>
            <span className="num text-xs text-ink-soft">{formatShort(d.salesPaise)}</span>
            <span className={`w-full rounded-t transition-colors ${index === picked ? 'bg-bahi' : 'bg-bahi/35 group-hover:bg-bahi/55'}`}
              style={{ height: `${Math.max((d.salesPaise / highest) * 75, 1)}%` }} />
            <span className={`text-xs ${index === picked ? 'font-bold text-bahi' : ''}`}>{weekday.format(new Date(d.day))}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// What was sold on the chosen day. The total is the same number as the bar.
function DaySales({ days, picked, onPick, className }) {
  const day = days[picked];
  return (
    <Card className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div aria-live="polite">
          <h2 className="text-lg font-bold">Sales: {dayName(days, picked)}</h2>
          <p className="text-ink-soft">
            <strong className="num text-ink">{formatRupees(day.salesPaise)}</strong> from {day.bills} {day.bills === 1 ? 'bill' : 'bills'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button kind="plain" className="text-sm" disabled={picked === 0} onClick={() => onPick(picked - 1)}>← Previous</Button>
          <Button kind="plain" className="text-sm" disabled={picked === days.length - 1} onClick={() => onPick(picked + 1)}>Next →</Button>
        </div>
      </div>
      {day.items.length === 0 && <Empty>No sales on this day.</Empty>}
      <ul className="mt-2 md:grid md:grid-cols-2 md:gap-x-8">
        {day.items.map((item) => (
          <li key={item.name} className="flex justify-between gap-3 border-t border-line py-2">
            <span className="min-w-0 break-words">{item.name}</span>
            <span className="num shrink-0"><span className="text-ink-soft">{item.qty} sold</span><strong className="inline-block w-20 text-right">{formatRupees(item.salesPaise)}</strong></span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ₹1,240 fits badly over a thin bar, so show 1.2k
const formatShort = (paise) => (paise >= 100_000 ? `${(paise / 100_000).toFixed(1)}k` : String(Math.round(paise / 100)));
