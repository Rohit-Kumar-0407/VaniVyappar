import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getInventory } from '../services/inventory.js';
import { listOrders } from '../services/orders.js';
import { listDeliveries } from '../services/deliveries.js';

export function inventoryRouter({ repo, authService }) {
  const router = Router();
  router.get('/', requireAuth(authService), async (req, res, next) => {
    try {
      res.json(await getInventory(repo, req.auth.businessId));
    } catch (error) { next(error); }
  });
  return router;
}

export function ordersRouter({ repo, authService }) {
  const router = Router();
  router.get('/', requireAuth(authService), async (req, res, next) => {
    try {
      const { status, customerId } = req.query;
      res.json(await listOrders(repo, req.auth.businessId, {
        status: status ?? null,
        customerId: customerId ?? null,
      }));
    } catch (error) { next(error); }
  });
  return router;
}

export function deliveriesRouter({ repo, authService }) {
  const router = Router();
  router.get('/', requireAuth(authService), async (req, res, next) => {
    try {
      const { from, to } = req.query;
      res.json(await listDeliveries(repo, req.auth.businessId, { from: from ?? null, to: to ?? null }));
    } catch (error) { next(error); }
  });
  return router;
}

/** Daily counts and warnings, all derived from tenant-scoped reads. */
export function summaryRouter({ repo, authService, cfg }) {
  const router = Router();
  router.get('/daily', requireAuth(authService), async (req, res, next) => {
    try {
      const date = String(req.query.date ?? new Date().toLocaleDateString('en-CA', { timeZone: cfg.timezone }));
      if (!/^\d{4}-\d{2}-\d{2}$/u.test(date)) {
        res.status(400).json({ detail: 'date must be YYYY-MM-DD' });
        return;
      }
      const businessId = req.auth.businessId;
      const [orders, deliveries, movements, inventory] = await Promise.all([
        listOrders(repo, businessId),
        listDeliveries(repo, businessId),
        repo.listStockMovements(businessId),
        getInventory(repo, businessId),
      ]);
      const created = orders.filter((o) => String(o.createdAt ?? '').startsWith(date));
      const scheduled = deliveries.filter((d) => String(d.scheduledFor ?? '').startsWith(date));
      const changed = movements.filter((m) => String(m.occurredAt ?? '').startsWith(date));
      res.json({
        date,
        orders: { count: created.length, byStatus: countBy(created.map((o) => o.status)) },
        deliveries: { count: scheduled.length, byStatus: countBy(scheduled.map((d) => d.status)) },
        stockMovements: { count: changed.length, byReason: countBy(changed.map((m) => m.reason)) },
        warnings: inventory.filter((row) => row.low).map((row) => `low stock: ${row.name ?? row.productId} (${row.available})`),
      });
    } catch (error) { next(error); }
  });
  return router;
}

function countBy(values) {
  return values.reduce((acc, value) => {
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});
}
