import { Link } from 'react-router';
import { formatRupees } from '@ai-munim/shared';
import { Card, Empty, ErrorNote, LinkButton, Loading, PageTitle } from '../components/ui.jsx';
import { useLoad } from '../hooks.js';

export default function HomePage() {
  const { data, error } = useLoad('/dashboard');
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

        <Card>
          <h2 className="text-lg font-bold">Last 7 days</h2>
          <WeekChart days={data.days} />
        </Card>

        <Card>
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

        <Card className="md:col-span-2">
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

function WeekChart({ days }) {
  const highest = Math.max(...days.map((d) => d.salesPaise), 1);
  return (
    <ul className="mt-3 flex h-44 items-end gap-2">
      {days.map((d, index) => (
        <li key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
          <span className="num text-xs text-ink-soft">{formatShort(d.salesPaise)}</span>
          <span aria-hidden="true" className={`w-full rounded-t ${index === days.length - 1 ? 'bg-bahi' : 'bg-bahi/35'}`}
            style={{ height: `${Math.max((d.salesPaise / highest) * 75, 1)}%` }} />
          <span className="text-xs">{weekday.format(new Date(d.day))}</span>
        </li>
      ))}
    </ul>
  );
}

// ₹1,240 fits badly over a thin bar, so show 1.2k
const formatShort = (paise) => (paise >= 100_000 ? `${(paise / 100_000).toFixed(1)}k` : String(Math.round(paise / 100)));
