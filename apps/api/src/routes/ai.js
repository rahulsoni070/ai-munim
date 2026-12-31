import { Router } from 'express';
import { z } from 'zod';
import { toHinglish } from '@ai-munim/shared';
import { usesAiService } from '../ai/aiService.js';
import { engineName, hasModel } from '../ai/llm.js';
import { parseSale } from '../ai/parseSale.js';
import { chat } from '../ai/planner.js';
import { withShop } from '../db.js';
import { requireOwner } from '../middleware/auth.js';
import { aiLimit } from '../middleware/rateLimit.js';
import { approveAction, cancelAction } from '../services/actionService.js';

// Hindi letters (typed or spoken) become Hinglish first, so "रमेश" finds the customer "Ramesh".
const textSchema = z.object({ text: z.string().trim().min(1, 'Type something first').max(500) });
const chatSchema = z.object({
  message: z.string().trim().min(1, 'Type a question first').max(500),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(1000) })).max(8).default([]),
});

export function createAiRouter() {
  const router = Router();

  // The website uses this to show "no AI key" honestly.
  router.get('/engine', (req, res) => res.json({ engine: engineName, usesModel: hasModel || usesAiService }));

  // ✋ The two buttons on an Approve card. They use no AI, so they come before the AI limit.
  router.post('/actions/:id/approve', requireOwner, async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    await withShop(req.user.shopId, (db) => approveAction(db, req.user, id));
    res.json({ ok: true });
  });
  router.post('/actions/:id/cancel', requireOwner, async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    await withShop(req.user.shopId, (db) => cancelAction(db, id));
    res.json({ ok: true });
  });

  router.use(aiLimit());

  router.post('/parse-sale', async (req, res) => {
    const { text } = textSchema.parse(req.body);
    res.json({ draft: await parseSale(req.user, toHinglish(text)) });
  });

  router.post('/chat', requireOwner, async (req, res) => {
    const { message, history } = chatSchema.parse(req.body);
    res.json(await chat(req.user, toHinglish(message), history));
  });

  return router;
}
