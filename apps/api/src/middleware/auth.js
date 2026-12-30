import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from '../lib/httpError.js';

// Who is calling? Puts { userId, shopId, role } on req.user.
// Everything later uses req.user.shopId, never a shop id sent by the browser or the AI.
export function requireLogin(req, res, next) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'no_token', 'Please log in.');
  try {
    const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] });
    req.user = { userId: payload.sub, shopId: payload.shopId, role: payload.role };
  } catch {
    throw new HttpError(401, 'bad_token', 'Your login has expired.');
  }
  next();
}

// Is this person allowed? Use after requireLogin.
export function requireOwner(req, res, next) {
  if (req.user.role !== 'owner') throw new HttpError(403, 'owner_only', 'Only the shop owner can do this.');
  next();
}
