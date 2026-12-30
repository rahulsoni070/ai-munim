import { useEffect, useRef, useState } from 'react';
import { post } from '../api.js';
import AnswerCard from '../components/AnswerCard.jsx';
import EngineNote from '../components/EngineNote.jsx';
import { Button, ErrorNote, inputStyle, PageTitle } from '../components/ui.jsx';

const EXAMPLES = [
  'Is hafte sabse zyada kya bika?',
  'Aaj kitna becha?',
  'GST on biscuits?',
  'Ramesh ne 100 diye',
  'Remind everyone above 500',
];

// The tools of the Python agent, in simple words
const STEP_NAMES = {
  run_sql: 'read your register',
  search_gst: 'searched the GST list',
  make_reminders: 'made reminders',
  propose_sale: 'prepared a bill',
  propose_payment: 'prepared a payment',
  propose_stock: 'prepared stock',
};

export default function AskPage() {
  const [turns, setTurns] = useState([]); // { question, cards, reply }
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const bottom = useRef(null);

  useEffect(() => { if (turns.length || busy) bottom.current?.scrollIntoView({ block: 'end' }); }, [turns, busy]);

  async function ask(question) {
    setBusy(true);
    setError(null);
    setMessage('');
    try {
      const history = turns.slice(-3).flatMap((turn) => [
        { role: 'user', text: turn.question },
        { role: 'assistant', text: (turn.reply || turn.cards.map((c) => c.text).join(' ')).slice(0, 1000) },
      ]);
      const answer = await post('/ai/chat', { message: question, history });
      setTurns([...turns, { question, ...answer }]);
    } catch (problem) {
      setError(problem);
      setMessage(question); // give the words back, so nothing must be typed again
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle title="Ask Munim" />
      <EngineNote />
      <div aria-live="polite" className="space-y-5">
        {turns.length === 0 && !busy && (
          <div>
            <p>Ask about your shop, or tell me what happened. I always show a card first, and save only after you approve.</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {EXAMPLES.map((example) => (
                <li key={example}><Button kind="plain" className="font-normal" onClick={() => ask(example)}>{example}</Button></li>
              ))}
            </ul>
          </div>
        )}
        {turns.map((turn, index) => (
          <article key={index} className="space-y-2">
            <p className="ml-auto w-fit max-w-[85%] rounded-xl bg-bahi px-4 py-2 text-white">{turn.question}</p>
            {turn.reply && <AnswerCard card={{ type: 'text', text: turn.reply }} />}
            {turn.cards.map((card, i) => <AnswerCard key={i} card={card} />)}
            {turn.trail?.length > 0 && <p className="text-sm text-ink-soft">Steps: {turn.trail.map((s) => STEP_NAMES[s.tool] ?? s.tool).join(' → ')}</p>}
          </article>
        ))}
        {busy && <p role="status" className="text-ink-soft">Checking your register…</p>}
        <ErrorNote error={error} />
        <div ref={bottom} className="scroll-mb-40" />
      </div>
      <form
        onSubmit={(e) => { e.preventDefault(); if (message.trim() && !busy) ask(message.trim()); }}
        className="sticky bottom-14 mt-5 flex gap-2 bg-page py-3 md:bottom-0"
      >
        <input aria-label="Your question" className={inputStyle} value={message} maxLength={500}
          onChange={(e) => setMessage(e.target.value)} placeholder="Ask in Hindi, Hinglish or English" />
        <Button type="submit" disabled={busy || !message.trim()}>Ask</Button>
      </form>
    </>
  );
}
