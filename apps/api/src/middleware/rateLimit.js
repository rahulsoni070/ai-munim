// Speed limits. The counts live in this server's memory, which is fine for ONE server.
// With several servers, move the counts to a shared store such as Redis.
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { config } from '../config.js';

const reply = (message) => ({ error: { code: 'too_many_requests', message } });
const shared = { standardHeaders: 'draft-8', legacyHeaders: false };

// Everything: 300 requests a minute from one address.
export const generalLimit = () =>
  rateLimit({ ...shared, windowMs: 60_000, limit: 300, message: reply('Too many requests. Wait a minute.') });

// Login: 5 WRONG passwords in 15 minutes for one email from one address.
// A correct login doesn't count, so a normal user never notices this.
export const loginLimit = () =>
  rateLimit({
    ...shared,
    windowMs: 15 * 60_000,
    limit: 5,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.email ?? '').trim().toLowerCase()}`,
    message: reply('Too many wrong passwords. Try again in 15 minutes.'),
  });

// Signup: 10 new accounts an hour from one address. (Tests sign up many users, so they get more.)
export const signupLimit = () =>
  rateLimit({
    ...shared,
    windowMs: 60 * 60_000,
    limit: config.NODE_ENV === 'test' ? 1000 : 10,
    message: reply('Too many signups. Try again later.'),
  });

// AI calls cost money: 20 a minute for each user.
export const aiLimit = () =>
  rateLimit({
    ...shared,
    windowMs: 60_000,
    limit: 20,
    keyGenerator: (req) => req.user.userId,
    message: reply('Too many AI questions. Wait a minute.'),
  });
