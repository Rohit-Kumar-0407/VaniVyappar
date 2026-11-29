import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { textRequestSchema } from '../schemas.js';
import { runTextPipeline } from '../services/pipeline.js';

export function textRouter(deps) {
  const router = Router();
  router.post('/', requireAuth(deps.authService), async (req, res, next) => {
    try {
      const body = textRequestSchema.parse(req.body);
      const result = await runTextPipeline({
        repo: deps.repo,
        mlClient: deps.mlClient,
        cfg: deps.cfg,
        businessId: req.auth.businessId,
        actor: req.auth.userId,
        text: body.text,
        language: body.languageHint,
        mode: body.mode,
        autoConfirmEligible: body.autoConfirmEligible,
        source: 'text',
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  });
  return router;
}
