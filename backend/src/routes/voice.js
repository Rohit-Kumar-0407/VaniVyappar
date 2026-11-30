import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.js';
import { textRequestSchema } from '../schemas.js';
import { runTextPipeline } from '../services/pipeline.js';
import { ValidationError } from '../errors.js';

export function voiceRouter(deps) {
  const router = Router();
  // Memory storage only: audio bytes are never written to disk or to MongoDB.
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: deps.cfg.maxAudioBytes } });

  router.post('/', requireAuth(deps.authService), upload.single('audio'), async (req, res, next) => {
    let audio = req.file?.buffer ?? null;
    try {
      if (!audio) throw new ValidationError('audio file is required');
      const hint = String(req.body.languageHint ?? 'hi');
      const textRequest = textRequestSchema.parse({
        text: 'x', // placeholder; replaced by the Deepgram transcript below
        mode: req.body.mode ?? 'large',
        languageHint: hint,
        autoConfirmEligible: String(req.body.autoConfirmEligible ?? 'false') === 'true',
      });
      const stt = await deps.stt.transcribe(audio, hint);
      const text = stt.textFormatted || stt.textRaw;
      const result = await runTextPipeline({
        repo: deps.repo,
        mlClient: deps.mlClient,
        cfg: deps.cfg,
        businessId: req.auth.businessId,
        actor: req.auth.userId,
        text,
        language: stt.language,
        mode: textRequest.mode,
        autoConfirmEligible: textRequest.autoConfirmEligible,
        source: 'voice',
      });
      res.json(result);
    } catch (error) {
      next(error);
    } finally {
      audio = null; // release the buffer; no copy is retained
      if (req.file) req.file.buffer = null;
    }
  });
  return router;
}
