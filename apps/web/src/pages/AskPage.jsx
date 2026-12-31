import { useEffect, useRef, useState } from 'react';
import { post } from '../api.js';
import AnswerCard from '../components/AnswerCard.jsx';
import EngineNote from '../components/EngineNote.jsx';
import { Button, ErrorNote, inputStyle, PageTitle } from '../components/ui.jsx';

const EXAMPLES = [
  { title: 'Ask', lines: ['Is hafte sabse zyada kya bika?', 'Aaj kitna becha?', 'GST on biscuits?'] },
  { title: 'Tell', lines: ['Ramesh ne 100 diye', '10 maggi stock aaya'] },
  { title: 'Remind', lines: ['Remind everyone above 500'] },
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

// ["run_sql", "run_sql", "search_gst"] -> "read your register (2 times), searched the GST list"
function stepsText(trail) {
  const counts = new Map();
  for (const { tool } of trail) counts.set(tool, (counts.get(tool) ?? 0) + 1);
  return [...counts].map(([tool, n]) => (STEP_NAMES[tool] ?? tool) + (n > 1 ? ` (${n} times)` : '')).join(', ');
}

// `turns` is the chat: [{ question, reply, cards, trail }]. It is kept in App.jsx.
export default function AskPage({ turns, setTurns }) {
  const [message, setMessage] = useState('');
  const [waitingFor, setWaitingFor] = useState(null); // the question we are waiting on
  const [error, setError] = useState(null);
  const bottom = useRef(null);

  useEffect(() => {
    if (turns.length || waitingFor) bottom.current?.scrollIntoView({ block: 'end' });
  }, [turns.length, waitingFor]);

  async function ask(question) {
    setWaitingFor(question);
    setError(null);
    setMessage('');
    try {
      const history = turns.slice(-3).flatMap((turn) => [
        { role: 'user', text: turn.question },
        { role: 'assistant', text: (turn.reply || turn.cards.map((c) => c.text).join(' ')).slice(0, 1000) },
      ]);
      const answer = await post('/ai/chat', { message: question, history });
      setTurns((old) => [...old, { question, ...answer }]);
    } catch (problem) {
      setError(problem);
      setMessage(question); // give the words back, so nothing must be typed again
    } finally {
      setWaitingFor(null);
    }
  }

  // Remember Approve or Cancel on the card itself, so it still shows after a visit to another tab.
  const decide = (turnIndex, cardIndex, decision) =>
    setTurns((old) => old.map((turn, t) => (t !== turnIndex ? turn : {
      ...turn,
      cards: turn.cards.map((card, c) => (c === cardIndex ? { ...card, decision } : card)),
    })));

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col">
      <PageTitle title="Ask Munim" />
      <EngineNote />
      <div aria-live="polite" className="flex-1 space-y-6">
        {turns.length === 0 && !waitingFor && (
          <div className="space-y-5">
            <p className="text-lg">Namaste! Ask about your shop, or tell me what happened. <strong>I save nothing until you tap Approve.</strong></p>
            {EXAMPLES.map((group) => (
              <section key={group.title}>
                <h2 className="mb-2 font-semibold text-ink-soft">{group.title}</h2>
                <ul className="flex flex-wrap gap-2">
                  {group.lines.map((line) => (
                    <li key={line}><Button kind="plain" className="font-normal" onClick={() => ask(line)}>{line}</Button></li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {turns.map((turn, t) => (
          <article key={t} className="space-y-2">
            <Question text={turn.question} />
            {turn.reply && <p className="rounded-xl bg-white px-4 py-3 text-lg">{turn.reply}</p>}
            {turn.cards.map((card, c) => <AnswerCard key={c} card={card} onDecide={(decision) => decide(t, c, decision)} />)}
            {turn.trail?.length > 0 && <p className="px-1 text-sm text-ink-soft">What I did: {stepsText(turn.trail)}</p>}
          </article>
        ))}
        {waitingFor && (
          <div className="space-y-2">
            <Question text={waitingFor} />
            <p role="status" className="w-fit animate-pulse rounded-xl bg-white px-4 py-3 text-ink-soft motion-reduce:animate-none">Checking your register…</p>
          </div>
        )}
        <ErrorNote error={error} />
        <div ref={bottom} className="scroll-mb-40" />
      </div>
      <form
        onSubmit={(e) => { e.preventDefault(); if (message.trim() && !waitingFor) ask(message.trim()); }}
        className="sticky bottom-16 -mx-4 mt-5 -mb-5 flex gap-2 border-t border-line bg-page px-4 py-3 md:bottom-0"
      >
        <input aria-label="Your question" className={inputStyle} value={message} maxLength={500}
          onChange={(e) => setMessage(e.target.value)} placeholder="Hindi, Hinglish or English" />
        <Button type="submit" disabled={Boolean(waitingFor) || !message.trim()}>Ask</Button>
      </form>
    </div>
  );
}

const Question = ({ text }) => (
  <p className="ml-auto w-fit max-w-[85%] rounded-xl bg-bahi px-4 py-2 break-words text-white">{text}</p>
);
