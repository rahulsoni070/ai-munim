// Turn text into 768 numbers ("a vector"), so that similar texts get similar numbers.
// The local way must give the SAME numbers as db/gst/embeddings.py, because the GST list
// was stored by Python and the question is turned into a vector here.
import OpenAI from 'openai';
import { config } from '../config.js';

const SIZE = 768;
const LOCAL_NAME = 'local-spelling-v1';
export const embedModel = config.EMBED_MODEL ?? LOCAL_NAME;

export async function embed(text) {
  if (embedModel === LOCAL_NAME) return embedLocal(text);
  const client = new OpenAI({ apiKey: config.LLM_API_KEY, baseURL: config.LLM_BASE_URL, timeout: 15_000 });
  const reply = await client.embeddings.create({ model: embedModel, input: text, dimensions: SIZE });
  return reply.data[0].embedding;
}

export function embedLocal(text) {
  const vector = new Array(SIZE).fill(0);
  for (let word of text.toLowerCase().normalize('NFKC').match(/[a-z]{3,}/g) ?? []) {
    if (word.length > 3 && word.endsWith('s')) word = word.slice(0, -1); // biscuits -> biscuit
    vector[hash(word) % SIZE] += 3;
    for (let i = 0; i < word.length - 2; i++) vector[hash(`#${word.slice(i, i + 3)}`) % SIZE] += 1;
  }
  const length = Math.hypot(...vector) || 1;
  return vector.map((v) => v / length);
}

// FNV-1a: a tiny, fast way to turn text into a number.
function hash(text) {
  let value = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) value = Math.imul(value ^ byte, 0x01000193) >>> 0;
  return value;
}
