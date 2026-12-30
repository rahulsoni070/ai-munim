import { ZodError } from 'zod';
import { HttpError } from '../lib/httpError.js';

export function notFound(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: 'This address does not exist.' } });
}

// Express knows this is the error handler because it takes 4 arguments.
// In Express 5, an error thrown inside an async route arrives here by itself.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: { code: error.code, message: error.message } });
  }
  if (error instanceof ZodError) {
    const first = error.issues[0];
    const where = first.path.length ? `${first.path.join('.')}: ` : '';
    return res.status(400).json({ error: { code: 'invalid_input', message: where + first.message } });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'invalid_json', message: 'The request is not valid JSON.' } });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'too_large', message: 'The request is too large.' } });
  }

  // Unknown error: log the details for us, but never show them to the user.
  console.error(error);
  res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong. Please try again.' } });
}
