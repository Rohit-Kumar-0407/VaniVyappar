import { ValidationError } from '../errors.js';

/** Confirm and undo always require a client-generated key (legacy minimum length: 8). */
export function requireIdempotencyKey(req, _res, next) {
  const key = req.get('Idempotency-Key');
  if (typeof key !== 'string' || key.trim().length < 8) {
    next(new ValidationError('Idempotency-Key header is required (at least 8 characters)'));
    return;
  }
  req.idempotencyKey = key.trim();
  next();
}
