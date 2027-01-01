import { useState } from 'react';
import { formatRupees } from '@ai-munim/shared';
import { patch, post } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Button, Card, Empty, ErrorNote, Field, Loading, PageTitle } from '../components/ui.jsx';
import { paiseToInput, rupeesToPaise } from '../format.js';
import { useLoad } from '../hooks.js';

// Text from the form -> numbers for the API
function readForm(form) {
  const pricePaise = rupeesToPaise(form.get('price'));
  if (pricePaise === null) throw new Error('Enter the price in rupees.');
  const stock = form.get('stock').trim();
  if (stock !== '' && !(Number(stock) >= 0)) throw new Error('Stock must be a number.');
  return { pricePaise, stockQty: stock === '' ? null : Number(stock) };
}

export default function ItemsPage() {
  const { isOwner } = useAuth();
  const { data, error, reload } = useLoad('/products');
  const [editing, setEditing] = useState(null);

  return (
    <>
      <PageTitle title="Items" />
      <ErrorNote error={error} />
      {!data && !error && <Loading />}
      <div className={`grid items-start gap-4 ${isOwner ? 'lg:grid-cols-[2fr_3fr]' : ''}`}>
        {isOwner && data && (
          <Card>
            <h2 className="mb-2 text-lg font-bold">Add an item</h2>
            <ItemForm withName button="Add item" onSave={(item) => post('/products', item)} onDone={reload} />
          </Card>
        )}
        {data && (
          <Card>
            {data.products.length === 0 && <Empty>No items yet. New items are also added by themselves when you sell them.</Empty>}
            <ul className="divide-y divide-line">
              {data.products.map((p) => (
                <li key={p.id} className="py-2">
                  <div className="flex min-h-11 items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.name}</span>
                      <Stock item={p} />
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="num font-semibold">{formatRupees(p.pricePaise)}</span>
                      {isOwner && (
                        <Button kind="plain" className="min-w-20 text-sm lg:min-h-9 lg:py-1" aria-expanded={editing === p.id}
                          aria-label={`${editing === p.id ? 'Close' : 'Change'} ${p.name}`} onClick={() => setEditing(editing === p.id ? null : p.id)}>
                          {editing === p.id ? 'Close' : 'Change'}
                        </Button>
                      )}
                    </span>
                  </div>
                  {editing === p.id && (
                    <ItemForm item={p} button="Save changes" onSave={(change) => patch(`/products/${p.id}`, change)}
                      onDone={() => { setEditing(null); reload(); }} />
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}

function Stock({ item }) {
  if (item.stockQty === null) return <span className="text-sm text-ink-soft">Stock not tracked</span>;
  const low = item.stockQty <= item.lowStockAt;
  return <span className={`text-sm ${low ? 'font-semibold text-bahi' : 'text-ink-soft'}`}>{item.stockQty} in stock{low && ', running low'}</span>;
}

function ItemForm({ item, withName, button, onSave, onDone }) {
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    const formElement = event.target;
    const form = new FormData(formElement);
    setError(null);
    try {
      const values = readForm(form);
      if (withName) values.name = form.get('name').trim();
      await onSave(values);
      formElement.reset();
      onDone();
    } catch (problem) {
      setError(problem);
    }
  }

  return (
    <form onSubmit={submit} className={`space-y-2 ${item ? 'pt-2 pb-3' : ''}`}>
      <div className="grid grid-cols-2 items-end gap-2">
        {withName && <Field className="col-span-2" label="Name" name="name" />}
        <Field label="Price (rupees)" name="price" inputMode="decimal" defaultValue={item ? paiseToInput(item.pricePaise) : ''} />
        <Field label="Stock (optional)" name="stock" inputMode="decimal" defaultValue={item?.stockQty ?? ''} />
        <Button type="submit" className="col-span-2">{button}</Button>
      </div>
      <ErrorNote error={error} />
    </form>
  );
}
