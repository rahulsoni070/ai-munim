import { useEffect, useRef, useState } from 'react';
import { useSaved } from '../hooks.js';
import { canListen, LANGUAGES, listen } from '../voice.js';
import Icon from './Icons.jsx';

// The mic button with its language choice and messages.
// It only fills the text box. It never presses Make bill, Ask, Save or Approve.
export default function VoiceInput({ value, onText, separator = ' ', disabled }) {
  const [lang, setLang] = useSaved('munim-voice-language', LANGUAGES[0].code);
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState(null);
  const mic = useRef(null);

  useEffect(() => () => mic.current?.cancel(), []); // leaving the page stops the mic
  useEffect(() => {
    // The person tapped Make bill or Ask while the mic was on: late words must not come in any more.
    if (!disabled || !mic.current) return;
    mic.current.cancel();
    mic.current = null;
    setListening(false);
  }, [disabled]);

  if (!canListen) {
    return <p className="text-sm text-ink-soft">To speak instead of typing, open this page in Chrome or Safari.</p>;
  }

  function toggle() {
    if (listening) return mic.current?.stop();
    const before = value.trim(); // speaking again adds to the text, so a long bill can be said in parts
    setNote(null);
    setListening(true);
    let words = '';
    mic.current = listen({
      lang,
      onWords: (text) => {
        words = text;
        onText((before ? before + separator + text : text).slice(0, 500));
      },
      onEnd: (problem) => {
        setListening(false);
        mic.current = null;
        if (words) setNote({ ok: true, text: 'Check the words. You can change them, or tap the mic to add more.' });
        else if (problem) setNote({ ok: false, text: problem });
      },
    });
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={toggle} disabled={disabled} aria-pressed={listening}
          className={`inline-flex min-h-12 items-center gap-2 rounded-full px-5 font-semibold transition-colors disabled:opacity-50 ${listening ? 'bg-bahi text-white' : 'border-2 border-bahi bg-white text-bahi hover:bg-bahi-soft'}`}>
          <Icon name={listening ? 'stop' : 'mic'} className={`h-6 w-6 ${listening ? 'animate-pulse motion-reduce:animate-none' : ''}`} />
          {listening ? 'Stop' : 'Speak'}
        </button>
        <select aria-label="Language you speak" value={lang} disabled={listening} onChange={(e) => setLang(e.target.value)}
          className="min-h-12 rounded-lg border border-line bg-white px-2">
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
      </div>
      {listening && <p role="status" className="text-sm text-ink-soft">Listening… Your browser turns the sound into words (Chrome uses Google for this). We never store the sound.</p>}
      {note && !listening && (value || !note.ok) && <p role={note.ok ? 'status' : 'alert'} className={`text-sm ${note.ok ? 'text-paid' : 'text-bahi-dark'}`}>{note.text}</p>}
    </div>
  );
}
