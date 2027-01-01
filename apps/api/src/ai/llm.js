// The only file that calls an AI model.
//
// Gemini, OpenRouter, Groq and others all accept the same "OpenAI style" request.
// So changing the provider means changing .env, not the code.
import OpenAI from 'openai';
import { config } from '../config.js';
import { withShop } from '../db.js';
import { HttpError } from '../lib/httpError.js';

const providers = [];
if (config.LLM_API_KEY) {
  providers.push(makeProvider(config.LLM_BASE_URL, config.LLM_API_KEY, config.LLM_MODEL));
  if (config.LLM_FALLBACK_MODEL) {
    // The fallback can be another model at the same company, or a different company.
    providers.push(
      makeProvider(
        config.LLM_FALLBACK_BASE_URL ?? config.LLM_BASE_URL,
        config.LLM_FALLBACK_API_KEY ?? config.LLM_API_KEY,
        config.LLM_FALLBACK_MODEL,
      ),
    );
  }
}

function makeProvider(baseURL, apiKey, model) {
  return { model, client: new OpenAI({ baseURL, apiKey, maxRetries: 0 }) };
}

// No key? Then the app runs on simple hand-written rules (see rules.js), and says so on the screen.
export const hasModel = providers.length > 0;
export const engineName = hasModel ? providers[0].model : 'rules (no AI model)';
export const fastEngineName = hasModel ? providers.at(-1).model : engineName; // reads typed sales

// Ask for JSON, check it with a zod schema, and return it.
// If the answer has the wrong shape, tell the model what was wrong and try once more.
//
// `limitMs` is for EVERYTHING together, so the user never waits longer than this.
// The first model gets at most 60% of it, so the backup still has time to answer.
// `fastFirst` starts with the small, quick backup model. Good for short, simple jobs.
export async function askForJson({ user, feature, system, messages, schema, limitMs = 20_000, fastFirst = false }) {
  let lastError;
  const deadline = Date.now() + limitMs;
  const order = fastFirst ? [...providers].reverse() : providers;
  for (const [index, provider] of order.entries()) {
    const stopAt = index < order.length - 1 ? Date.now() + limitMs * 0.6 : deadline;
    let conversation = [{ role: 'system', content: system }, ...messages];
    for (let attempt = 1; attempt <= 2; attempt++) {
      const timeoutMs = Math.round(stopAt - Date.now());
      if (timeoutMs < 500) break; // no time left for this model
      let text;
      try {
        text = await callModel({ provider, user, feature, conversation, timeoutMs });
        return { data: schema.parse(JSON.parse(stripFence(text))), model: provider.model };
      } catch (error) {
        lastError = error;
        if (text === undefined) break; // the call itself failed: go to the next provider
        conversation = [
          ...conversation,
          { role: 'assistant', content: text },
          { role: 'user', content: `That was not valid. Problem: ${String(error.message).slice(0, 300)}. Reply again with only the correct JSON.` },
        ];
      }
    }
  }
  console.error(`AI failed for ${feature}:`, String(lastError?.message).slice(0, 200));
  throw new HttpError(503, 'ai_unavailable', 'The AI is not answering right now. Please try again. Sale, Udhaar and Items still work.');
}

async function callModel({ provider, user, feature, conversation, timeoutMs }) {
  const started = Date.now();
  let usage;
  let ok = false;
  try {
    const reply = await provider.client.chat.completions.create({
      model: provider.model,
      messages: conversation,
      response_format: { type: 'json_object' },
      max_tokens: 4000,
      ...(config.LLM_REASONING_EFFORT && { reasoning_effort: config.LLM_REASONING_EFFORT }),
    }, { timeout: timeoutMs });
    usage = reply.usage;
    const choice = reply.choices[0];
    if (choice?.finish_reason === 'length') throw new Error('The answer was cut off');
    if (!choice?.message?.content) throw new Error('The answer was empty');
    ok = true;
    return choice.message.content;
  } finally {
    // Write down the cost and speed. If this fails, the user should not notice.
    await logCall({ user, feature, model: provider.model, usage, latencyMs: Date.now() - started, ok }).catch((e) =>
      console.error('Could not save the AI log:', e.message),
    );
  }
}

export async function logCall({ user, feature, model, usage, latencyMs, ok }) {
  if (!user.shopId) return; // the eval script runs without a shop
  return withShop(user.shopId, (db) =>
    db.query(
      `INSERT INTO llm_calls (shop_id, user_id, feature, model, input_tokens, output_tokens, latency_ms, ok)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [user.shopId, user.userId, feature, model, usage?.prompt_tokens ?? null, usage?.completion_tokens ?? null, latencyMs, ok],
    ),
  );
}

// Some models wrap JSON in ```json ... ``` even when told not to.
const stripFence = (text) => text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
