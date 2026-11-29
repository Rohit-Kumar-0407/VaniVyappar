import { UnauthorizedError } from '../errors.js';

/** Bearer middleware. businessId always comes from the verified token, never from the request body. */
export function requireAuth(authService) {
  return async (req, _res, next) => {
    try {
      const header = req.get('authorization') ?? '';
      const match = /^Bearer\s+(.+)$/iu.exec(header);
      if (!match) throw new UnauthorizedError('missing bearer token');
      req.auth = await authService.authenticate(match[1]);
      next();
    } catch (error) {
      next(error);
    }
  };
}
