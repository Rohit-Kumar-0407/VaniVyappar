import { dec, q6, randomUUID, nowIso } from '../utils.js';
import { NotFoundError } from '../errors.js';
import { adjustInventory, applyMovement, ensureInventory } from './inventory.js';

/** Create a confirmed order, reserving up to available stock and backordering the shortfall. */
export async function createOrder(repo, ctx, businessId, input) {
  const { customerId, items = [], actor = null, commitId = null } = input;
  const customer = await repo.findCustomerById(businessId, customerId, ctx);
  if (!customer) throw new NotFoundError('customer not found');

  const order = await repo.addOrder({
    businessId,
    customerId,
    status: 'confirmed',
    createdVia: 'voice',
    createdAt: nowIso(),
    items: [],
  }, ctx);

  // Lock/upsert in ascending product-id order to avoid deadlocks (Python prototype behaviour).
  const productIds = [...new Set(items.map((it) => it.productId))].sort();
  const rows = new Map();
  for (const productId of productIds) {
    rows.set(productId, await ensureInventory(repo, businessId, productId, ctx));
  }

  const lines = [];
  for (const item of items) {
    const quantity = dec(item.quantityBase);
    const row = rows.get(item.productId);
    const available = dec(row.onHand).minus(dec(row.reserved));
    const reserved = DecimalMin(quantity, available);
    const backordered = quantity.minus(reserved);
    if (reserved.greaterThan(0)) {
      const updated = await adjustInventory(repo, businessId, row, 0, reserved, ctx);
      rows.set(item.productId, updated);
      await applyMovement(repo, businessId, {
        productId: item.productId, onHandDelta: 0, reservedDelta: reserved,
        reason: 'reservation', actor, commitId, refId: order.id,
      }, ctx);
    }
    lines.push({
      id: randomUUID(),
      productId: item.productId,
      quantity: q6(quantity),
      unit: item.unit ?? null,
      quantityBase: q6(quantity),
      reservedBase: q6(reserved),
      backorderedBase: q6(backordered),
    });
  }
  return repo.updateOrder(businessId, order.id, { items: lines }, ctx);
}

const DecimalMin = (a, b) => (a.lessThanOrEqualTo(b) ? a : b);

export async function getOrder(repo, businessId, orderId, ctx) {
  return repo.getOrder(businessId, orderId, ctx);
}

export async function listOrders(repo, businessId, filters = {}, ctx) {
  return repo.listOrders(businessId, filters, ctx);
}

/** Cancel an order and release every reservation. Idempotent for already-cancelled orders. */
export async function cancelOrder(repo, ctx, businessId, orderId, options = {}) {
  const order = await repo.getOrder(businessId, orderId, ctx);
  if (!order) throw new NotFoundError('order not found');
  if (order.status === 'cancelled') return order;

  const items = [];
  for (const item of order.items) {
    const reserved = dec(item.reservedBase);
    if (reserved.greaterThan(0)) {
      const row = await repo.getInventory(businessId, item.productId, ctx);
      if (row) {
        const updated = await adjustInventory(repo, businessId, row, 0, reserved.negated(), ctx);
        void updated;
        await applyMovement(repo, businessId, {
          productId: item.productId, onHandDelta: 0, reservedDelta: reserved.negated(),
          reason: 'release', actor: options.actor ?? null, commitId: options.commitId ?? null, refId: order.id,
        }, ctx);
      }
    }
    items.push({ ...item, reservedBase: q6(0) });
  }
  return repo.updateOrder(businessId, order.id, { status: 'cancelled', items }, ctx);
}

/** Convert a reserved quantity into a sale for one order line. */
export async function fulfillLine(repo, ctx, businessId, orderItemId, deliveredQty, options = {}) {
  const order = await repo.listOrders(businessId, {}, ctx);
  const target = order.flatMap((o) => o.items.map((item) => ({ order: o, item })))
    .find((entry) => entry.item.id === orderItemId);
  if (!target) throw new NotFoundError('order item not found');

  const qty = DecimalMin(dec(deliveredQty), dec(target.item.reservedBase));
  if (qty.greaterThan(0)) {
    const row = await repo.getInventory(businessId, target.item.productId, ctx);
    if (row) {
      await adjustInventory(repo, businessId, row, qty.negated(), qty.negated(), ctx);
      await applyMovement(repo, businessId, {
        productId: target.item.productId, onHandDelta: qty.negated(), reservedDelta: qty.negated(),
        reason: 'sale', actor: options.actor ?? null, commitId: options.commitId ?? null, refId: target.order.id,
      }, ctx);
    }
    const items = target.order.items.map((item) => item.id === orderItemId
      ? { ...item, reservedBase: q6(dec(item.reservedBase).minus(qty)) }
      : item);
    await repo.updateOrder(businessId, target.order.id, { items }, ctx);
  }
  return { order: target.order, itemId: orderItemId, delivered: q6(qty) };
}
