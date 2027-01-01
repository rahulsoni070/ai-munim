import { useState } from 'react';
import { formatRupees } from '@ai-munim/shared';
import { post } from '../api.js';
import { Button, ErrorNote, LinkButton } from './ui.jsx';

// The API sends typed cards. Each type has its own small component here.
// onDecide('approved' or 'cancelled') tells the chat what the owner chose.
export default function AnswerCard({ card, onDecide }) {
  const Body = { table: TableCard, gst: GstCard, reminders: RemindersCard, approval: ApprovalCard }[card.type];
  return (
    <div className={`rounded-xl border bg-white p-4 ${card.type === 'approval' && !card.decision ? 'border-thread ring-2 ring-thread/40' : 'border-line'}`}>
      {card.type !== 'approval' && <p className={Body ? 'font-semibold' : ''}>{card.text}</p>}
      {Body && <Body card={card} onDecide={onDecide} />}
    </div>
  );
}

function showCell(value, kind) {
  if (value === null) return '-';
  if (kind === 'rupees') return formatRupees(Math.round(Number(value) * 100));
  if (kind === 'number') return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 });
  return String(value);
}

function TableCard({ card }) {
  const right = (kind) => (kind === 'rupees' || kind === 'number' ? 'text-right num' : '');
  return (
    <>
      {card.rows.length > 1 && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line text-left text-sm text-ink-soft">
                {card.columns.map((c) => <th key={c.name} className={`py-1 pr-3 font-medium ${right(c.kind)}`}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {card.rows.map((row, index) => (
                <tr key={index} className="border-b border-line last:border-0">
                  {card.columns.map((c) => <td key={c.name} className={`py-1.5 pr-3 ${right(c.kind)}`}>{showCell(row[c.name], c.kind)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <details className="mt-2 text-sm text-ink-soft">
        <summary className="cursor-pointer py-1.5 hover:text-ink">See the query behind this</summary>
        <p>This ran on your own register, and it can only read:</p>
        <pre className="mt-1 rounded bg-page p-2 text-xs whitespace-pre-wrap">{card.sql}</pre>
      </details>
    </>
  );
}

function GstCard({ card }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {card.entries.map((entry) => (
        <li key={entry.description} className="flex gap-4 py-3">
          <strong className="num w-14 shrink-0 text-2xl leading-tight text-bahi">{entry.gstPercent}%</strong>
          <span className="min-w-0 space-y-1">
            <a className="block font-medium text-bahi underline underline-offset-2" href={entry.source.url} target="_blank" rel="noreferrer">
              Official list, page {entry.source.page}
            </a>
            <span className="block text-sm text-ink-soft">{entry.source.title}</span>
            <details className="text-sm">
              <summary className="cursor-pointer py-1">{shorten(entry.description)}</summary>
              <p className="text-ink-soft">{entry.description}</p>
            </details>
          </span>
        </li>
      ))}
    </ul>
  );
}

// The official text is long. Show its start, and the rest on a tap.
const shorten = (text) => (text.length > 70 ? `${text.slice(0, 70).replace(/\s+\S*$/, '')}…` : text);

function RemindersCard({ card }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {card.people.map((person) => (
        <li key={person.id} className="flex min-h-12 items-center justify-between gap-3 py-2">
          <span>{person.name} <span className="num text-ink-soft">{formatRupees(person.balancePaise)}</span></span>
          {person.link
            ? <a href={person.link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-paid px-4 text-sm font-semibold text-paid transition-colors hover:bg-paid-soft">Open WhatsApp</a>
            : <LinkButton kind="plain" to={`/udhaar/${person.id}`} className="shrink-0 text-sm">Add number</LinkButton>}
        </li>
      ))}
    </ul>
  );
}

function ApprovalCard({ card, onDecide }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function decide(choice, decision) {
    setBusy(true);
    setError(null);
    try {
      await post(`/ai/actions/${card.id}/${choice}`);
      onDecide(decision);
    } catch (problem) {
      setError(problem);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!card.decision && <p className="mb-2 text-sm font-medium text-ink-soft">{card.text}. Nothing is saved yet.</p>}
      <div className={`divide-y divide-line ${card.decision === 'cancelled' ? 'opacity-50' : ''}`}>
        {card.changes.map((change, index) => <Change key={index} change={change} />)}
      </div>
      <div className="mt-3 space-y-2">
        <ErrorNote error={error} />
        {!card.decision && (
          <div className="flex gap-2">
            <Button kind="paid" className="flex-1 md:flex-none md:px-8" disabled={busy} onClick={() => decide('approve', 'approved')}>{busy ? 'Saving…' : 'Approve'}</Button>
            <Button kind="plain" className="flex-1 md:flex-none" disabled={busy} onClick={() => decide('cancel', 'cancelled')}>Cancel</Button>
          </div>
        )}
        {card.decision === 'approved' && <p role="status" className="font-semibold text-paid">✓ Approved and saved.</p>}
        {card.decision === 'cancelled' && <p role="status" className="text-ink-soft">Cancelled. Nothing was saved.</p>}
      </div>
    </>
  );
}

// One thing that will change: a bill with its lines, or a number before and after.
function Change({ change }) {
  return (
    <div className="py-2 first:pt-0">
      <p className="text-lg font-semibold">{change.title}</p>
      {change.rows && (
        <ul className="mt-1">
          {change.rows.map((row) => (
            <li key={row.name} className="flex justify-between gap-3"><span>{row.name}</span><span className="num">{row.value}</span></li>
          ))}
          <li className="mt-1 flex justify-between gap-3 border-t border-line pt-1 font-bold"><span>Total</span><span className="num">{change.total}</span></li>
        </ul>
      )}
      {change.label && (
        <p className="num mt-1 flex flex-wrap items-baseline gap-x-2">
          <span className="text-ink-soft">{change.label}</span>
          <span className="text-lg text-ink-soft line-through">{change.from}</span>
          <span aria-hidden="true">→</span><span className="sr-only">becomes</span>
          <strong className="text-2xl">{change.to}</strong>
        </p>
      )}
    </div>
  );
}
