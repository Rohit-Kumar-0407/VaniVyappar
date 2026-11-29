import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.js';
import { ValidationError } from '../errors.js';
import { parseCsv, parseXlsx, rowsToProducts } from '../services/productImport.js';

export function importRouter({ repo, authService }) {
  const router = Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

  router.post('/products', requireAuth(authService), upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) throw new ValidationError('file is required');
      const name = String(req.file.originalname ?? '').toLowerCase();
      let rows;
      if (name.endsWith('.csv')) rows = parseCsv(req.file.buffer.toString('utf8'));
      else if (name.endsWith('.xlsx')) rows = parseXlsx(req.file.buffer);
      else throw new ValidationError('file must be CSV or XLSX');

      const { products, errors } = rowsToProducts(req.auth.businessId, rows);
      if (!products.length) { res.json({ created: 0, updated: 0, errors }); return; }
      const counts = await repo.upsertProducts(req.auth.businessId, products);
      res.json({ ...counts, errors });
    } catch (error) { next(error); }
  });
  return router;
}
