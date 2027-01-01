// Who may do what. The rules are CODE, not a line in an AI prompt,
// so nobody can talk the AI out of them.
import { config } from '../config.js';
import { HttpError } from '../lib/httpError.js';

export function checkUdhaarAllowed({ role, amountPaise }) {
  const limit = config.STAFF_UDHAAR_LIMIT_RUPEES;
  if (role !== 'owner' && amountPaise > limit * 100) {
    throw new HttpError(403, 'owner_needed', `Udhaar above ₹${limit} needs the owner. Ask them to save this sale.`);
  }
}
