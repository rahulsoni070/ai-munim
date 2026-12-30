import { useState } from 'react';
import { Link } from 'react-router';
import { formatRupees } from '@ai-munim/shared';
import { post } from '../api.js';
import { Button, ErrorNote } from './ui.jsx';

// The API sends typed cards. Each type has its own small component here.
export default function AnswerCard({ card }) {
  const Body = { table: TableCard, gst: GstCard, reminders: RemindersCard, approval: ApprovalCard }[card.type];
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <p className={Body ? 'font-semibold' : ''}>{card.text}</p>
      {Body && <Body card={card} />}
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
        <summary className="cursor-pointer py-1">How I found this</summary>
        <p>This exact query ran on your shop's register:</p>
        <pre className="mt-1 rounded bg-page p-2 text-xs whitespace-pre-wrap">{card.sql}</pre>
      </details>
    </>
  );
}

function GstCard({ card }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {card.entries.map((entry) => (
        <li key={entry.description} className="flex gap-3 py-2">
          <strong className="num w-12 shrink-0 text-lg text-bahi">{entry.gstPercent}%</strong>
          <span className="min-w-0 text-sm">
            <span className="block">{entry.description}</span>
            <a className="text-bahi underline underline-offset-2" href={entry.source.url} target="_blank" rel="noreferrer">
              {entry.source.title}, page {entry.source.page}
            </a>
          </span>
        </li>
      ))}
    </ul>
  );
}

function RemindersCard({ card }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {card.people.map((person) => (
        <li key={person.id} className="flex min-h-12 items-center justify-between gap-3 py-1">
          <span>{person.name} <span className="num text-ink-soft">{formatRupees(person.balancePaise)}</span></span>
          {person.link
            ? <a href={person.link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-paid underline">Open WhatsApp</a>
            : <Link to={`/udhaar/${person.id}`} className="inline-flex min-h-11 items-center text-bahi underline">Add number</Link>}
        </li>
      ))}
    </ul>
  );
}

function ApprovalCard({ card }) {
  const [state, setState] = useState('open'); // open, busy, approved, cancelled
  const [error, setError] = useState(null);

  async function decide(choice, nextState) {
    setState('busy');
    setError(null);
    try {
      await post(`/ai/actions/${card.id}/${choice}`);
      setState(nextState);
    } catch (problem) {
      setError(problem);
      setState('open');
    }
  }

  return (
    <>
      <ol className="mt-2 list-decimal space-y-1 pl-5">{card.lines.map((line) => <li key={line}>{line}</li>)}</ol>
      <div className="mt-3 space-y-2">
        <ErrorNote error={error} />
        {(state === 'open' || state === 'busy') && (
          <div className="flex gap-2">
            <Button kind="paid" disabled={state === 'busy'} onClick={() => decide('approve', 'approved')}>{state === 'busy' ? 'Saving…' : 'Approve'}</Button>
            <Button kind="plain" disabled={state === 'busy'} onClick={() => decide('cancel', 'cancelled')}>Cancel</Button>
          </div>
        )}
        {state === 'approved' && <p role="status" className="font-semibold text-paid">Approved and saved.</p>}
        {state === 'cancelled' && <p role="status" className="text-ink-soft">Cancelled. Nothing was saved.</p>}
      </div>
    </>
  );
}
