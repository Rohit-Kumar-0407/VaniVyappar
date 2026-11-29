import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireIdempotencyKey } from '../middleware/idempotency.js';
import { pendingPatchSchema } from '../schemas.js';
import { listPending, patchPending, pendingOut, rejectPending, requirePending } from '../services/pending.js';
import { commitPending } from '../services/commit.js';

export function pendingRouter({ repo, authService }) {
  const router = Router();
  const auth = requireAuth(authService);

  router.get('/', auth, async (req, res, next) => {
    try {
      const rows = await listPending(repo, req.auth.businessId, req.query.status ?? null);
      res.json(rows.map(pendingOut));
    } catch (error) { next(error); }
  });

  router.get('/:id', auth, async (req, res, next) => {
    try {
      const row = await requirePending(repo, req.auth.businessId, req.params.id);
      res.json(pendingOut(row));
    } catch (error) { next(error); }
  });

  router.patch('/:id', auth, async (req, res, next) => {
    try {
      const body = pendingPatchSchema.parse(req.body);
      const row = await repo.transaction((ctx) => patchPending(repo, ctx, req.auth.businessId, req.params.id, body));
      res.json(pendingOut(row));
    } catch (error) { next(error); }
  });

  router.post('/:id/reject', auth, async (req, res, next) => {
    try {
      const row = await repo.transaction((ctx) => rejectPending(repo, ctx, req.auth.businessId, req.params.id));
      res.json(pendingOut(row));
    } catch (error) { next(error); }
  });

  router.post('/:id/confirm', auth, requireIdempotencyKey, async (req, res, next) => {
    try {
      const commit = await repo.transaction(async (ctx) => {
        const draft = await requirePending(repo, req.auth.businessId, req.params.id, ctx);
        return commitPending(repo, ctx, draft, {
          idempotencyKey: req.idempotencyKey,
          actor: req.auth.userId,
        });
      });
      res.json({ commit });
    } catch (error) { next(error); }
  });

  return router;
}
