import { dec, q6, nowIso } from '../utils.js';
import { pendingPayloadSchema, unresolvedFields } from '../schemas.js';
import {
  IdempotencyConflictError, InvalidStateError, NotFoundError, UndoNotPossibleError, ValidationError,
} from '../errors.js';
import { logAudit } from './audit.js';
import { InsufficientStock, adjustInventory, applyMovement, ensureInventory, getInventory } from './inventory.js';
import { createOrder, cancelOrder } from './orders.js';
import { createDelivery, getDelivery, markDeliveryDone, markDeliveryMissed } from './deliveries.js';
import { markCommitted } from './pending.js';

const snapshot = (row) => ({ onHand: String(row.onHand), reserved: String(row.reserved) });

async function inventoryRow(repo, ctx, businessId, productId) {
  return repo.getInventory(businessId, productId, ctx);
}

async function applyAction(repo, ctx, businessId, action, actor, commitId) {
  switch (action.type) {
    case 'add_stock': {
      const row = await ensureInventory(repo, businessId, action.productId, ctx);
      const before = snapshot(row);
      const qty = dec(action.quantityBase);
      await adjustInventory(repo, businessId, row, qty, 0, ctx);
      await applyMovement(repo, businessId, {
        productId: action.productId, onHandDelta: qty, reservedDelta: 0,
        reason: 'receipt', actor, commitId,
      }, ctx);
      const after = snapshot(await inventoryRow(repo, ctx, businessId, action.productId));
      return {
        text: `Added ${q6(qty)} ${action.unit} to product ${action.productId}`,
        undo: { type: 'add_stock', productId: action.productId, quantityBase: q6(qty) },
        audits: [{ action: 'add_stock', entityType: 'inventory', entityId: row.id, before, after }],
      };
    }

    case 'create_order': {
      const customer = await repo.findCustomerById(businessId, action.customerId, ctx);
      if (!customer) throw new NotFoundError('customer not found');
      const order = await createOrder(repo, ctx, businessId, {
        customerId: action.customerId,
        items: action.items.map((item) => ({
          productId: item.productId, quantityBase: item.quantityBase, unit: item.unit,
        })),
        actor, commitId,
      });
      let text = `Created order ${order.id} for customer ${action.customerId}`;
      if (action.deliveryDate) text += `; delivery date ${action.deliveryDate}`;
      if (action.deliveryTime) text += ` at ${action.deliveryTime}`;
      return {
        text,
        undo: { type: 'create_order', orderId: order.id },
        audits: [{ action: 'create_order', entityType: 'order', entityId: order.id, before: null, after: { status: order.status, items: action.items.length } }],
      };
    }

    case 'cancel_order': {
      const order = await repo.getOrder(businessId, action.orderId, ctx);
      if (!order) throw new NotFoundError('order not found');
      if (order.status === 'cancelled') return { text: `Order ${order.id} was already cancelled`, undo: null, audits: [] };
      const previousStatus = order.status;
      const items = order.items.map((item) => ({ orderItemId: item.id, reservedBase: String(item.reservedBase) }));
      await cancelOrder(repo, ctx, businessId, order.id, { actor, commitId });
      return {
        text: `Cancelled order ${order.id}`,
        undo: { type: 'cancel_order', orderId: order.id, previousStatus, items },
        audits: [{ action: 'cancel_order', entityType: 'order', entityId: order.id, before: { status: previousStatus }, after: { status: 'cancelled' } }],
      };
    }

    case 'create_delivery': {
      const order = await repo.getOrder(businessId, action.orderId, ctx);
      if (!order) throw new NotFoundError('order not found');
      const delivery = await createDelivery(repo, ctx, businessId, {
        orderId: action.orderId,
        scheduledFor: action.scheduledFor,
        windowEnd: action.windowEnd,
        notes: action.notes,
      });
      return {
        text: `Scheduled delivery ${delivery.id} for ${action.scheduledFor}`,
        undo: { type: 'create_delivery', deliveryId: delivery.id },
        audits: [{ action: 'create_delivery', entityType: 'delivery', entityId: delivery.id, before: null, after: { status: delivery.status } }],
      };
    }

    case 'mark_delivery_done': {
      const delivery = await getDelivery(repo, businessId, action.deliveryId, ctx);
      if (!delivery) throw new NotFoundError('delivery not found');
      if (delivery.status === 'done') return { text: `Delivery ${delivery.id} was already done`, undo: null, audits: [] };
      const previousDeliveryStatus = delivery.status;
      const order = await repo.getOrder(businessId, delivery.orderId, ctx);
      if (!order) throw new NotFoundError('order not found');
      const previousOrderStatus = order.status;
      const lines = [];
      for (const line of delivery.items) {
        const item = order.items.find((i) => i.id === line.orderItemId);
        if (!item) throw new NotFoundError('order item not found');
        const quantity = action.quantities[line.orderItemId] ?? line.quantityBase;
        lines.push({
          orderItemId: item.id,
          productId: item.productId,
          quantity: String(quantity),
          previousReservedBase: String(item.reservedBase),
        });
      }
      await markDeliveryDone(
        repo, ctx, businessId, delivery.id,
        Object.fromEntries(lines.map((line) => [line.orderItemId, line.quantity])),
        { actor, commitId },
      );
      return {
        text: `Marked delivery ${delivery.id} done (${lines.length} line(s))`,
        undo: {
          type: 'mark_delivery_done', deliveryId: delivery.id,
          previousDeliveryStatus, previousOrderStatus, lines,
        },
        audits: [{ action: 'mark_delivery_done', entityType: 'delivery', entityId: delivery.id, before: { status: previousDeliveryStatus }, after: { status: 'done' } }],
      };
    }

    case 'mark_delivery_missed': {
      const delivery = await getDelivery(repo, businessId, action.deliveryId, ctx);
      if (!delivery) throw new NotFoundError('delivery not found');
      if (delivery.status === 'missed') return { text: `Delivery ${delivery.id} was already missed`, undo: null, audits: [] };
      const previousStatus = delivery.status;
      await markDeliveryMissed(repo, ctx, businessId, delivery.id, { actor, commitId });
      return {
        text: `Marked delivery ${delivery.id} missed`,
        undo: { type: 'mark_delivery_missed', deliveryId: delivery.id, previousStatus },
        audits: [{ action: 'mark_delivery_missed', entityType: 'delivery', entityId: delivery.id, before: { status: previousStatus }, after: { status: 'missed' } }],
      };
    }

    case 'check_stock': {
      const rows = await getInventory(repo, businessId, ctx, action.productId);
      const row = rows[0];
      const text = row
        ? `Product ${action.productId}: on_hand=${row.onHand}, reserved=${row.reserved}, available=${row.available}`
        : `No stock row for product ${action.productId}`;
      return { text, undo: null, audits: [] };
    }

    case 'list_orders': {
      const orders = await repo.listOrders(businessId, { status: action.status, customerId: action.customerId }, ctx);
      return { text: `${orders.length} order(s) matched`, undo: null, audits: [] };
    }

    case 'list_deliveries': {
      const deliveries = await repo.listDeliveries(businessId, { from: action.dateFrom, to: action.dateTo }, ctx);
      return { text: `${deliveries.length} delivery/deliveries matched`, undo: null, audits: [] };
    }

    default:
      throw new ValidationError(`unsupported action type: ${action.type}`);
  }
}

/** Apply a reviewed draft atomically. Replaying an idempotency key is a no-op. */
export async function commitPending(repo, ctx, pending, options) {
  const { idempotencyKey, actor = null } = options;
  const businessId = pending.businessId;
  const existing = await repo.findCommitByKey(businessId, idempotencyKey, ctx);
  if (existing) {
    if (existing.pendingActionId === pending.id) return existing;
    throw new IdempotencyConflictError('idempotency key already used for a different draft');
  }
  const other = await repo.findCommitByPending(businessId, pending.id, ctx);
  if (other) throw new IdempotencyConflictError('draft was already committed with a different idempotency key');
  const idem = await repo.getIdempotency(businessId, idempotencyKey, 'confirm', ctx);
  if (idem && idem.resourceId !== pending.id) {
    throw new IdempotencyConflictError('idempotency key already used for a different draft');
  }
  if (pending.status !== 'pending') throw new InvalidStateError(`draft is ${pending.status}, cannot commit`);

  let payload;
  try {
    payload = pendingPayloadSchema.parse(pending.payload);
  } catch (error) {
    throw new ValidationError(`invalid payload: ${error.message}`);
  }
  if (!payload.actions.length) throw new ValidationError('draft has no actions to commit');
  const unresolved = payload.actions.flatMap((a) => unresolvedFields(a).map((f) => `${a.type}.${f}`));
  if (unresolved.length) throw new ValidationError(`cannot commit: unresolved fields ${unresolved.join(', ')}`);

  const commit = await repo.addCommit({
    businessId,
    pendingActionId: pending.id,
    idempotencyKey,
    status: 'applied',
    appliedAt: nowIso(),
    undoneAt: null,
    summary: { text: '', results: [], undo: [], actionCount: 0 },
  }, ctx);

  const results = [];
  for (const action of payload.actions) {
    results.push(await applyAction(repo, ctx, businessId, action, actor, commit.id));
  }

  const summary = {
    text: results.map((r) => r.text).join('; ') || 'No actions applied',
    results: payload.actions.map((a, i) => ({ type: a.type, text: results[i].text })),
    undo: results.filter((r) => r.undo).map((r) => r.undo),
    actionCount: results.length,
  };
  await repo.updateCommit(businessId, commit.id, { summary }, ctx);
  for (const result of results) {
    for (const audit of result.audits) {
      await logAudit(repo, ctx, {
        businessId, ...audit, actor, commitId: commit.id,
        pendingActionId: pending.id, transcriptId: pending.transcriptId,
      });
    }
  }
  await markCommitted(repo, ctx, businessId, pending.id);
  await repo.addIdempotency({ businessId, key: idempotencyKey, scope: 'confirm', resourceId: pending.id, result: { commitId: commit.id } }, ctx);
  return repo.getCommit(businessId, commit.id, ctx);
}

// ---------------------------------------------------------------------------
// Undo: reverse the stored recipe. Any changed state -> 409 'cannot undo: ...'.
// ---------------------------------------------------------------------------

async function undoAddStock(repo, ctx, businessId, spec, actor, commitId) {
  const row = await inventoryRow(repo, ctx, businessId, spec.productId);
  if (!row) throw new UndoNotPossibleError('inventory row no longer exists');
  const before = snapshot(row);
  try {
    await adjustInventory(repo, businessId, row, dec(spec.quantityBase).negated(), 0, ctx);
  } catch (error) {
    if (error instanceof InsufficientStock) throw new UndoNotPossibleError(String(error.message));
    throw error;
  }
  await applyMovement(repo, businessId, {
    productId: spec.productId, onHandDelta: dec(spec.quantityBase).negated(), reservedDelta: 0,
    reason: 'undo_receipt', actor, commitId,
  }, ctx);
  await logAudit(repo, ctx, {
    businessId, action: 'undo_add_stock', entityType: 'inventory', entityId: row.id,
    before, after: snapshot(await inventoryRow(repo, ctx, businessId, spec.productId)), actor, commitId,
  });
}

async function undoCreateOrder(repo, ctx, businessId, spec, actor, commitId) {
  const order = await repo.getOrder(businessId, spec.orderId, ctx);
  if (!order) throw new UndoNotPossibleError('order no longer exists');
  if (order.status === 'cancelled') throw new UndoNotPossibleError('order was already cancelled after the commit');
  const previous = order.status;
  await cancelOrder(repo, ctx, businessId, order.id, { actor, commitId });
  await logAudit(repo, ctx, {
    businessId, action: 'undo_create_order', entityType: 'order', entityId: order.id,
    before: { status: previous }, after: { status: 'cancelled' }, actor, commitId,
  });
}

async function undoCancelOrder(repo, ctx, businessId, spec, actor, commitId) {
  const order = await repo.getOrder(businessId, spec.orderId, ctx);
  if (!order || order.status !== 'cancelled') throw new UndoNotPossibleError('order is not in the cancelled state');
  const itemSpecs = new Map(spec.items.map((i) => [i.orderItemId, i]));
  for (const item of order.items) {
    const entry = itemSpecs.get(item.id);
    if (!entry) throw new UndoNotPossibleError('order item snapshot missing');
    const expected = dec(entry.reservedBase);
    if (expected.lessThanOrEqualTo(0) || !dec(item.reservedBase).isZero()) {
      throw new UndoNotPossibleError('order item changed since the commit');
    }
    const row = await inventoryRow(repo, ctx, businessId, item.productId);
    if (!row) throw new UndoNotPossibleError('inventory row no longer exists');
    const before = snapshot(row);
    try {
      await adjustInventory(repo, businessId, row, 0, expected, ctx);
    } catch (error) {
      if (error instanceof InsufficientStock) throw new UndoNotPossibleError(String(error.message));
      throw error;
    }
    await applyMovement(repo, businessId, {
      productId: item.productId, onHandDelta: 0, reservedDelta: expected,
      reason: 'undo_cancel', actor, commitId, refId: order.id,
    }, ctx);
    const items = order.items.map((i) => (i.id === item.id ? { ...i, reservedBase: q6(expected) } : i));
    order.items = items;
    await repo.updateOrder(businessId, order.id, { items }, ctx);
    await logAudit(repo, ctx, {
      businessId, action: 'undo_cancel_order', entityType: 'inventory', entityId: row.id,
      before, after: snapshot(await inventoryRow(repo, ctx, businessId, item.productId)), actor, commitId,
    });
  }
  await repo.updateOrder(businessId, order.id, { status: spec.previousStatus }, ctx);
  await logAudit(repo, ctx, {
    businessId, action: 'undo_cancel_order', entityType: 'order', entityId: order.id,
    before: { status: 'cancelled' }, after: { status: spec.previousStatus }, actor, commitId,
  });
}

async function undoCreateDelivery(repo, ctx, businessId, spec, actor, commitId) {
  const delivery = await repo.getDelivery(businessId, spec.deliveryId, ctx);
  if (!delivery) throw new UndoNotPossibleError('delivery no longer exists');
  if (delivery.status !== 'scheduled') throw new UndoNotPossibleError('delivery is no longer scheduled');
  await repo.deleteDelivery(businessId, delivery.id, ctx);
  await logAudit(repo, ctx, {
    businessId, action: 'undo_create_delivery', entityType: 'delivery', entityId: delivery.id,
    before: { status: delivery.status, orderId: delivery.orderId }, after: null, actor, commitId,
  });
}

async function undoDeliveryDone(repo, ctx, businessId, spec, actor, commitId) {
  const delivery = await repo.getDelivery(businessId, spec.deliveryId, ctx);
  if (!delivery || delivery.status !== 'done') throw new UndoNotPossibleError('delivery is not in the done state');
  for (const line of spec.lines) {
    const itemOrder = (await repo.listOrders(businessId, {}, ctx))
      .find((o) => o.items.some((i) => i.id === line.orderItemId));
    const item = itemOrder?.items.find((i) => i.id === line.orderItemId);
    if (!item) throw new UndoNotPossibleError('order item no longer exists');
    const qty = dec(line.quantity);
    const previous = dec(line.previousReservedBase);
    if (!dec(item.reservedBase).equals(previous.minus(qty))) {
      throw new UndoNotPossibleError('order item changed since the commit');
    }
    const row = await inventoryRow(repo, ctx, businessId, item.productId);
    if (!row) throw new UndoNotPossibleError('inventory row no longer exists');
    const before = snapshot(row);
    try {
      await adjustInventory(repo, businessId, row, qty, qty, ctx);
    } catch (error) {
      if (error instanceof InsufficientStock) throw new UndoNotPossibleError(String(error.message));
      throw error;
    }
    await applyMovement(repo, businessId, {
      productId: item.productId, onHandDelta: qty, reservedDelta: qty,
      reason: 'undo_sale', actor, commitId, refId: item.id,
    }, ctx);
    const items = itemOrder.items.map((i) => (i.id === item.id ? { ...i, reservedBase: q6(previous) } : i));
    await repo.updateOrder(businessId, itemOrder.id, { items }, ctx);
    await logAudit(repo, ctx, {
      businessId, action: 'undo_delivery_done', entityType: 'inventory', entityId: row.id,
      before, after: snapshot(await inventoryRow(repo, ctx, businessId, item.productId)), actor, commitId,
    });
  }
  await repo.updateOrder(businessId, delivery.orderId, { status: spec.previousOrderStatus }, ctx);
  await repo.updateDelivery(businessId, delivery.id, { status: spec.previousDeliveryStatus }, ctx);
  await logAudit(repo, ctx, {
    businessId, action: 'undo_delivery_done', entityType: 'delivery', entityId: delivery.id,
    before: { status: 'done' }, after: { status: spec.previousDeliveryStatus }, actor, commitId,
  });
}

async function undoDeliveryMissed(repo, ctx, businessId, spec, actor, commitId) {
  const delivery = await repo.getDelivery(businessId, spec.deliveryId, ctx);
  if (!delivery || delivery.status !== 'missed') throw new UndoNotPossibleError('delivery is not in the missed state');
  const previous = delivery.status;
  await repo.updateDelivery(businessId, delivery.id, { status: spec.previousStatus }, ctx);
  await logAudit(repo, ctx, {
    businessId, action: 'undo_delivery_missed', entityType: 'delivery', entityId: delivery.id,
    before: { status: previous }, after: { status: spec.previousStatus }, actor, commitId,
  });
}

const UNDO_HANDLERS = {
  add_stock: undoAddStock,
  create_order: undoCreateOrder,
  cancel_order: undoCancelOrder,
  create_delivery: undoCreateDelivery,
  mark_delivery_done: undoDeliveryDone,
  mark_delivery_missed: undoDeliveryMissed,
};

export async function undoCommit(repo, ctx, options) {
  const { businessId, commitId, idempotencyKey, actor = null } = options;
  const commit = await repo.getCommit(businessId, commitId, ctx);
  if (!commit) throw new NotFoundError('commit not found');
  const summary = commit.summary ?? {};
  if (commit.status === 'undone') {
    if (idempotencyKey && summary.undoKey === idempotencyKey) return commit;
    throw new IdempotencyConflictError('commit was already undone');
  }
  if (commit.status !== 'applied') throw new InvalidStateError(`commit is ${commit.status}, cannot undo`);
  if (idempotencyKey && summary.undoKey && summary.undoKey !== idempotencyKey) {
    throw new IdempotencyConflictError('undo idempotency key mismatch');
  }
  const idem = await repo.getIdempotency(businessId, idempotencyKey, 'undo', ctx);
  if (idem && idem.resourceId !== commitId) {
    throw new IdempotencyConflictError('idempotency key already used for a different undo');
  }

  for (const spec of [...(summary.undo ?? [])].reverse()) {
    const handler = UNDO_HANDLERS[spec.type];
    if (!handler) throw new UndoNotPossibleError(`no undo recipe for ${spec.type}`);
    await handler(repo, ctx, businessId, spec, actor, commit.id);
  }

  const nextSummary = idempotencyKey && !summary.undoKey ? { ...summary, undoKey: idempotencyKey } : summary;
  await repo.updateCommit(businessId, commit.id, { status: 'undone', undoneAt: nowIso(), summary: nextSummary }, ctx);
  await repo.addIdempotency({ businessId, key: idempotencyKey, scope: 'undo', resourceId: commitId, result: { commitId } }, ctx);
  await logAudit(repo, ctx, {
    businessId, action: 'undo_commit', entityType: 'commit', entityId: commit.id,
    before: { status: 'applied' }, after: { status: 'undone' }, actor, commitId: commit.id,
  });
  return repo.getCommit(businessId, commit.id, ctx);
}

export async function getCommit(repo, businessId, id, ctx) {
  return repo.getCommit(businessId, id, ctx);
}

export async function listCommits(repo, businessId, limit = 50, ctx) {
  return repo.listCommits(businessId, limit, ctx);
}
