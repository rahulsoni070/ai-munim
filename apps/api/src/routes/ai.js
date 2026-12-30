import { Router } from 'express';
import { z } from 'zod';
import { engineName, hasModel } from '../ai/llm.js';
import { parseSale } from '../ai/parseSale.js';
import { aiLimit } from '../middleware/rateLimit.js';

const textSchema = z.object({ text: z.string().trim().min(1, 'Type something first').max(500) });

export function createAiRouter() {
  const router = Router();

  // The website uses this to show "no AI key" honestly.
  router.get('/engine', (req, res) => res.json({ engine: engineName, usesModel: hasModel }));

  router.use(aiLimit());

  router.post('/parse-sale', async (req, res) => {
    const { text } = textSchema.parse(req.body);
    res.json({ draft: await parseSale(req.user, text) });
  });

  return router;
}
