import { Router } from 'express';
import { staffSchema } from '@ai-munim/shared';
import { requireOwner } from '../middleware/auth.js';
import { addStaff, listStaff } from '../services/authService.js';

export const staffRouter = Router();
staffRouter.use(requireOwner);

staffRouter.get('/', async (req, res) => {
  res.json({ staff: await listStaff(req.user.shopId) });
});

staffRouter.post('/', async (req, res) => {
  res.status(201).json({ member: await addStaff(req.user.shopId, staffSchema.parse(req.body)) });
});
