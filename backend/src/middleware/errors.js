import { ZodError } from 'zod';
import { DomainError } from '../errors.js';

/** Deterministic failure codes from docs/API.md, always {detail: string}. */
export function errorHandler(error, _req, res, _next) {
  if (error instanceof DomainError) {
    res.status(error.status).json({ detail: error.message });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({ detail: `validation: ${error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ')}` });
    return;
  }
  if (error?.code === 'LIMIT_FILE_SIZE' || error?.name === 'MulterError') {
    res.status(400).json({ detail: `invalid upload: ${error.message}` });
    return;
  }
  if (error?.name === 'CastError' || error?.name === 'ValidationError') {
    res.status(400).json({ detail: `invalid resource: ${error.message}` });
    return;
  }
  console.error('unhandled error:', error);
  res.status(500).json({ detail: 'internal server error' });
}

export function notFoundHandler(_req, res) {
  res.status(404).json({ detail: 'not found' });
}
