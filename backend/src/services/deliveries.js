import { dec, q6, nowIso } from '../utils.js';
import { NotFoundError } from '../errors.js';
import { fulfillLine } from './orders.js';

export async function listDeliveries(repo, businessId, filters = {}, ctx) {
  return repo.listDeliveries(businessId, filters, ctx);
}

export async function getDelivery(repo, businessId, deliveryId, ctx) {
  return repo.getDelivery(businessId, deliveryId, ctx);
}

/** Schedule a delivery for an order, defaulting its lines to the order's lines. */
export async function createDelivery(repo, ctx, businessId, input) {
  const { orderId, scheduledFor, windowEnd = null, notes = null, items = null } = input;
  const order = await repo.getOrder(businessId, orderId, ctx);
  if (!order) throw new NotFoundError('order not found');
  const lines = items ?? order.items.map((item) => ({
    orderItemId: item.id,
    quantityBase: item.quantityBase,
  }));
  return repo.addDelivery({
    businessId,
    orderId,
    scheduledFor,
    windowEnd,
    status: 'scheduled',
    notes,
    items: lines.map((line) => ({ orderItemId: line.orderItemId, quantityBase: q6(line.quantityBase) })),
    createdAt: nowIso(),
  }, ctx);
}

/** Mark done with per-line quantities: reservations become sales; short lines stay reserved. */
export async function markDeliveryDone(repo, ctx, businessId, deliveryId, lineQuantities = {}, options = {}) {
  const delivery = await repo.getDelivery(businessId, deliveryId, ctx);
  if (!delivery) throw new NotFoundError('delivery not found');
  if (delivery.status === 'done') return delivery;

  let anyPartial = false;
  for (const line of delivery.items) {
    const quantity = lineQuantities[line.orderItemId] ?? line.quantityBase;
    await fulfillLine(repo, ctx, businessId, line.orderItemId, dec(quantity), options);
    if (dec(quantity).lessThan(dec(line.quantityBase))) anyPartial = true;
  }
  const updatedOrder = await repo.getOrder(businessId, delivery.orderId, ctx);
  if (updatedOrder) {
    await repo.updateOrder(
      businessId,
      delivery.orderId,
      { status: anyPartial ? 'partially_fulfilled' : 'fulfilled' },
      ctx,
    );
  }
  return repo.updateDelivery(businessId, deliveryId, { status: 'done' }, ctx);
}

export async function markDeliveryMissed(repo, ctx, businessId, deliveryId, options = {}) {
  const delivery = await repo.getDelivery(businessId, deliveryId, ctx);
  if (!delivery) throw new NotFoundError('delivery not found');
  if (delivery.status === 'missed') return delivery;
  void options;
  return repo.updateDelivery(businessId, deliveryId, { status: 'missed' }, ctx);
}
