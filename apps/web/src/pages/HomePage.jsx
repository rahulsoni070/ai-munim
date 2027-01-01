import { Link } from 'react-router';
import { formatRupees } from '@ai-munim/shared';
import { Card, Empty, ErrorNote, Loading, PageTitle } from '../components/ui.jsx';
import { useLoad } from '../hooks.js';

export default function HomePage() {
  const { data, error } = useLoad('/dashboard');
  if (!data) return error ? <ErrorNote error={error} /> : <Loading />;

  return (
    <>
      <PageTitle title="Today">
        <Link to="/sale" className="inline-flex min-h-11 items-center rounded-lg bg-bahi px-4 font-semibold text-white hover:bg-bahi-dark">New sale</Link>
      </PageTitle>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="md:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <div>
              <p className="text-ink-soft">Sales today</p>
              <p className="num text-4xl font-bold">{formatRupees(data.today.salesPaise)}</p>
              <p className="text-sm text-ink-soft">
                {data.today.bills} {data.today.bills === 1 ? 'bill' : 'bills'}, {formatRupees(data.today.udhaarPaise)} of it on udhaar
              </p>
            </div>
            <Link to="/udhaar" className="hover:underline">
              <p className="text-ink-soft">Total udhaar baaki</p>
              <p className="num text-2xl font-bold text-bahi">{formatRupees(data.udhaarTotalPaise)}</p>
            </Link>
          </div>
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
                <span className="num shrink-0"><span className="text-ink-soft">{item.qty} sold · </span><strong>{formatRupees(item.salesPaise)}</strong></span>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="md:col-span-2">
          <h2 className="text-lg font-bold">Running low</h2>
          {data.lowStock.length === 0 && <Empty>Nothing is running low. Add stock counts in Items to track this.</Empty>}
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
