// Throw this anywhere, and the error handler turns it into a clean JSON reply.
//   throw new HttpError(404, 'customer_not_found', 'No customer with that name.');
export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
