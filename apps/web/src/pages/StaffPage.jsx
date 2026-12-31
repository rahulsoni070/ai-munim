import { useState } from 'react';
import { staffSchema } from '@ai-munim/shared';
import { post } from '../api.js';
import { Button, Card, ErrorNote, Field, Loading, PageTitle } from '../components/ui.jsx';
import { useLoad } from '../hooks.js';

export default function StaffPage() {
  const { data, error, reload } = useLoad('/staff');
  const [problem, setProblem] = useState(null);

  async function add(event) {
    event.preventDefault();
    const form = event.target;
    const check = staffSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!check.success) return setProblem(check.error.issues[0]);
    setProblem(null);
    try {
      await post('/staff', check.data);
      form.reset();
      reload();
    } catch (failure) {
      setProblem(failure);
    }
  }

  return (
    <>
      <PageTitle title="Staff" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-bold">Add a helper</h2>
          <p className="mb-3 text-ink-soft">They can save sales and payments. They can't see Home or Ask, cancel a sale, or change prices.</p>
          <form onSubmit={add} className="space-y-3">
            <Field label="Name" name="name" autoComplete="off" />
            <Field label="Email" name="email" type="email" autoComplete="off" />
            <Field label="Password to give them" name="password" type="password" autoComplete="new-password" hint="At least 8 characters" />
            <ErrorNote error={problem} />
            <Button type="submit">Add helper</Button>
          </form>
        </Card>
        <Card>
          <ErrorNote error={error} />
          {!data && !error && <Loading />}
          <ul className="divide-y divide-line">
            {data?.staff.map((person) => (
              <li key={person.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0"><span className="block font-semibold">{person.name}</span><span className="block truncate text-sm text-ink-soft">{person.email}</span></span>
                <span className="shrink-0 capitalize text-ink-soft">{person.role}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
