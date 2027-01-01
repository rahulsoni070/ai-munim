import { Router } from 'express';
import { loginSchema, signupSchema } from '@ai-munim/shared';
import { config } from '../config.js';
import { loginLimit, signupLimit } from '../middleware/rateLimit.js';
import * as auth from '../services/authService.js';

const COOKIE = 'munim_refresh';
const cookieOptions = {
  httpOnly: true, // JavaScript on the page can't read it
  secure: config.NODE_ENV === 'production', // HTTPS only
  sameSite: 'strict', // other websites can't make the browser send it
  path: '/api/auth', // sent only to these routes
};

function sendSession(res, status, { accessToken, refreshToken, session }) {
  res.cookie(COOKIE, refreshToken, { ...cookieOptions, maxAge: config.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000 });
  res.status(status).json({ accessToken, session });
}

// A function, so that every app (and every test) gets its own fresh rate-limit counters.
export function createAuthRouter() {
  const authRouter = Router();

  authRouter.post('/signup', signupLimit(), async (req, res) => {
    sendSession(res, 201, await auth.signup(signupSchema.parse(req.body)));
  });

  authRouter.post('/login', loginLimit(), async (req, res) => {
    sendSession(res, 200, await auth.login(loginSchema.parse(req.body)));
  });

  authRouter.post('/refresh', async (req, res) => {
    sendSession(res, 200, await auth.refresh(req.cookies[COOKIE]));
  });

  authRouter.post('/logout', async (req, res) => {
    await auth.logout(req.cookies[COOKIE]);
    res.clearCookie(COOKIE, cookieOptions).status(204).end();
  });

  return authRouter;
}
