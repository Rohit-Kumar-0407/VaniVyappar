import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireIdempotencyKey } from '../middleware/idempotency.js';
import { getCommit, listCommits, undoCommit } from '../services/commit.js';
import { NotFoundError } from '../errors.js';

export function commitsRouter({ repo, authService }) {
  const router = Router();
  const auth = requireAuth(authService);

  router.get('/', auth, async (req, res, next) => {
    try {
      const limit = Number.parseInt(req.query.limit ?? '50', 10) || 50;
      res.json(await listCommits(repo, req.auth.businessId, Math.min(limit, 200)));
    } catch (error) { next(error); }
  });

  router.get('/:id', auth, async (req, res, next) => {
    try {
      const commit = await getCommit(repo, req.auth.businessId, req.params.id);
      if (!commit) throw new NotFoundError('commit not found');
      res.json(commit);
    } catch (error) { next(error); }
  });

  router.post('/:id/undo', auth, requireIdempotencyKey, async (req, res, next) => {
    try {
      const commit = await repo.transaction((ctx) => undoCommit(repo, ctx, {
        businessId: req.auth.businessId,
        commitId: req.params.id,
        idempotencyKey: req.idempotencyKey,
        actor: req.auth.userId,
      }));
      res.json({ commit });
    } catch (error) { next(error); }
  });

  return router;
}
