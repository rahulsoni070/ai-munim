// Talks to the Python AI service (services/ai). Used only when AI_SERVICE_URL is set.
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { logCall } from './llm.js';

export const usesAiService = Boolean(config.AI_SERVICE_URL);

// Returns the answer, or null when Python can't answer. Then the caller uses the v1 engine.
export async function askAiService(user, path, body) {
  // A one-minute pass that says who is asking and for which shop. Python trusts only this.
  const pass = jwt.sign({ shopId: user.shopId, role: user.role }, config.AI_SERVICE_SECRET, {
    subject: user.userId,
    audience: 'munim-ai',
    expiresIn: '60s',
  });
  try {
    const res = await fetch(new URL(`/v1/${path}`, config.AI_SERVICE_URL), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${pass}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const answer = await res.json();
    await Promise.all(
      answer.usage.map((call) =>
        logCall({
          user,
          feature: `v2-${path}`,
          model: call.model,
          usage: { prompt_tokens: call.input, completion_tokens: call.output },
          latencyMs: call.ms,
          ok: call.ok,
        }),
      ),
    ).catch((error) => console.error('Could not save the AI log:', error.message));
    return answer;
  } catch (error) {
    console.error(`Python AI service failed for ${path}, using v1:`, error.message);
    return null;
  }
}
