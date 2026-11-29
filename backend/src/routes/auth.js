import { Router } from 'express';
import { loginSchema, refreshSchema } from '../schemas.js';

export function authRouter({ authService, rateLimiter }) {
  const router = Router();

  router.post('/login', async (req, res, next) => {
    try {
      const body = loginSchema.parse(req.body);
      rateLimiter.checkAndRecord(body.phone);
      const result = await authService.login(body);
      rateLimiter.clear(body.phone);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  router.post('/refresh', async (req, res, next) => {
    try {
      const body = refreshSchema.parse(req.body);
      res.json(await authService.refresh(body));
    } catch (error) {
      next(error);
    }
  });

  return router;
}
