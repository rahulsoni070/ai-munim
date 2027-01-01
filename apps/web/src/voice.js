// Voice, using what is already inside the browser. No key, no extra package.
//
//   listen()  sound -> words      (the browser does this. Chrome sends the sound to Google for it)
//   speak()   words -> sound      (the phone's or laptop's own voice)
//
// Our app never receives or stores the sound. It gets only the words.
import { toHinglish } from '@ai-munim/shared';

export const LANGUAGES = [
  { code: 'hi-IN', label: 'Hindi / Hinglish' },
  { code: 'en-IN', label: 'English' },
];

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
export const canListen = Boolean(Recognition);
export const canSpeak = 'speechSynthesis' in window;

const PROBLEMS = {
  'not-allowed': 'The microphone is blocked. Allow it in your browser settings for this site, or type instead.',
  'service-not-allowed': 'Voice is switched off in this browser. On an iPhone or Mac, turn on Siri or Dictation. Or type instead.',
  'audio-capture': 'No microphone was found. Connect one, or type instead.',
  'no-speech': 'I did not hear anything. Tap the mic and speak a little closer.',
  'network': 'Voice needs the internet, and it did not answer. Try again, or type instead.',
  'language-not-supported': 'This browser does not know this language. Try the other one, or type instead.',
};

// Starts listening. Returns two functions: stop() keeps the words, cancel() forgets them.
//   onWords(text)  again and again while the person speaks
//   onEnd(problem) once. problem is null when words were heard
export function listen({ lang, onWords, onEnd }) {
  stopSpeaking(); // or the mic hears our own answer

  const mic = new Recognition();
  mic.lang = lang;
  mic.interimResults = true; // show words while the person is still speaking
  mic.continuous = false; // stop by itself after a pause

  let heard = '';
  let problem = null;
  let cancelled = false;
  mic.onresult = (event) => {
    if (cancelled) return;
    const spoken = [...event.results].map((result) => result[0].transcript.trim()).join(' ');
    heard = toHinglish(spoken).trim();
    if (heard) onWords(heard);
  };
  mic.onerror = (event) => {
    if (event.error !== 'aborted') problem = PROBLEMS[event.error] ?? 'Voice did not work this time. Try again, or type instead.';
  };
  mic.onend = () => { if (!cancelled) onEnd(heard ? null : problem); };

  try {
    mic.start();
  } catch {
    onEnd(PROBLEMS['not-allowed']);
    return { stop() {}, cancel() {} };
  }
  return {
    stop: () => mic.stop(),
    cancel: () => { cancelled = true; mic.abort(); },
  };
}

// "₹1,540" -> "1540 rupees", because some voices read the ₹ sign wrongly or skip it.
const forEars = (text) => text.replace(/₹\s?([\d,.]*\d)/g, (_, amount) => `${amount.replaceAll(',', '')} rupees`).replace(/→/g, ' to ');

export function speak(text, onEnd = () => {}) {
  if (!canSpeak || !text) return onEnd();
  stopSpeaking();
  const words = new SpeechSynthesisUtterance(forEars(text));
  // Our Hinglish is in English letters, and an Indian English voice reads that best.
  words.lang = /[\u0900-\u097F]/.test(text) ? 'hi-IN' : 'en-IN';
  const voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === words.lang);
  if (voice) words.voice = voice;
  words.onend = onEnd;
  words.onerror = onEnd;
  speechSynthesis.speak(words);
}

export function stopSpeaking() {
  if (canSpeak) speechSynthesis.cancel();
}
