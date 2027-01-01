import { useEffect, useRef, useState } from 'react';
import { post } from '../api.js';
import AnswerCard from '../components/AnswerCard.jsx';
import EngineNote from '../components/EngineNote.jsx';
import Icon from '../components/Icons.jsx';
import VoiceInput from '../components/VoiceInput.jsx';
import { Button, ErrorNote, inputStyle, PageTitle } from '../components/ui.jsx';
import { useSaved } from '../hooks.js';
import { canSpeak, speak, stopSpeaking } from '../voice.js';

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

// What to read aloud: the sentence, or a short version of the cards.
function answerForEars({ reply, cards }) {
  if (reply) return reply;
  return cards.map((card) => {
    if (card.type === 'approval') {
      return `${card.changes.map((c) => c.title + (c.label ? `. ${c.label}: ${c.from} to ${c.to}` : `. Total ${c.total}`)).join('. ')}. Please check, then tap Approve.`;
    }
    if (card.type === 'table' && card.rows.length > 1) return `${card.text}. First is ${card.rows[0][card.columns[0].name]}.`;
    return card.text;
  }).join('. ');
}

// `turns` is the chat: [{ question, reply, cards, trail }]. It is kept in App.jsx.
export default function AskPage({ turns, setTurns }) {
  const [message, setMessage] = useState('');
  const [waitingFor, setWaitingFor] = useState(null); // the question we are waiting on
  const [error, setError] = useState(null);
  const [readAloud, setReadAloud] = useSaved('munim-read-aloud', 'off');
  const [speaking, setSpeaking] = useState(null); // the turn that is being read
  const bottom = useRef(null);
  const onPage = useRef(true);

  useEffect(() => {
    if (turns.length || waitingFor) bottom.current?.scrollIntoView({ block: 'end' });
  }, [turns.length, waitingFor]);

  useEffect(() => {
    onPage.current = true;
    return () => { onPage.current = false; stopSpeaking(); }; // leaving the page stops the voice
  }, []);

  function read(answer, index) {
    if (speaking === index) return stopSpeaking(); // its onend sets speaking to null
    speak(answerForEars(answer), () => setSpeaking((now) => (now === index ? null : now)));
    setSpeaking(index);
  }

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
      if (readAloud === 'on' && onPage.current) read(answer, turns.length);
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
      <PageTitle title="Ask Munim">
        {canSpeak && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input type="checkbox" className="h-5 w-5 accent-bahi" checked={readAloud === 'on'}
              onChange={(e) => { setReadAloud(e.target.checked ? 'on' : 'off'); if (!e.target.checked) stopSpeaking(); }} />
            Read answers aloud
          </label>
        )}
      </PageTitle>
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
            <div className="flex flex-wrap items-center gap-x-3 px-1 text-sm text-ink-soft">
              {canSpeak && (
                <button type="button" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 font-medium text-bahi transition-colors hover:bg-bahi-soft" onClick={() => read(turn, t)}>
                  <Icon name={speaking === t ? 'stop' : 'speaker'} className="h-5 w-5" />{speaking === t ? 'Stop' : 'Listen'}
                </button>
              )}
              {turn.trail?.length > 0 && <p>What I did: {stepsText(turn.trail)}</p>}
            </div>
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
        className="sticky bottom-16 -mx-4 mt-5 -mb-5 space-y-2 border-t border-line bg-page px-4 py-3 md:bottom-0"
      >
        <VoiceInput value={message} onText={setMessage} disabled={Boolean(waitingFor)} />
        <div className="flex gap-2">
        <input aria-label="Your question" className={inputStyle} value={message} maxLength={500}
          onChange={(e) => setMessage(e.target.value)} placeholder="Hindi, Hinglish or English" />
        <Button type="submit" disabled={Boolean(waitingFor) || !message.trim()}>Ask</Button>
        </div>
      </form>
    </div>
  );
}

const Question = ({ text }) => (
  <p className="ml-auto w-fit max-w-[85%] rounded-xl bg-bahi px-4 py-2 break-words text-white">{text}</p>
);
