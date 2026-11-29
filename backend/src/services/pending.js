import { pendingPayloadSchema } from '../schemas.js';
import { InvalidStateError, NotFoundError, ValidationError, VersionConflictError } from '../errors.js';

/** Human-readable, deterministic review text derived only from the payload. */
export function buildSummary(payload) {
  const lines = [];
  for (const action of payload.actions ?? []) {
    switch (action.type) {
      case 'add_stock': lines.push(`Add ${action.quantityBase ?? '?'} ${action.unit ?? '?'} to product ${action.productId ?? '?'}`); break;
      case 'create_order': lines.push(`Create order for customer ${action.customerId ?? '?'} with ${action.items.length} line(s)`); break;
      case 'cancel_order': lines.push(`Cancel order ${action.orderId ?? '?'}`); break;
      case 'create_delivery': lines.push(`Schedule delivery ${action.scheduledFor ?? '?'}`); break;
      case 'mark_delivery_done': lines.push(`Mark delivery ${action.deliveryId ?? '?'} done`); break;
      case 'mark_delivery_missed': lines.push(`Mark delivery ${action.deliveryId ?? '?'} missed`); break;
      case 'check_stock': lines.push(`Check stock of product ${action.productId ?? '?'}`); break;
      case 'list_orders': lines.push('List orders'); break;
      case 'list_deliveries': lines.push('List deliveries'); break;
      default: break;
    }
  }
  return lines.join('; ') || 'No actions';
}

function expiresAt(mode, cfg, now) {
  const minutes = mode === 'short' ? cfg.shortDraftMinutes : cfg.largeDraftHours * 60;
  return new Date(now.getTime() + minutes * 60000).toISOString();
}

export function pendingOut(row) {
  return {
    id: row.id,
    businessId: row.businessId,
    status: row.status,
    mode: row.mode,
    summary: row.summary,
    payload: row.payload,
    version: row.version,
    transcriptId: row.transcriptId ?? null,
    autoConfirmEligible: Boolean(row.autoConfirmEligible),
    createdAt: row.createdAt,
    expiresAt: row.expiresAt ?? null,
  };
}

export async function createPending(repo, ctx, input) {
  const { businessId, mode = 'large', transcriptId = null, autoConfirmEligible = false, cfg } = input;
  if (!['short', 'large'].includes(mode)) throw new InvalidStateError('mode must be short or large');
  const payload = pendingPayloadSchema.parse(input.payload);
  const now = new Date();
  return repo.addPending({
    businessId,
    payload,
    summary: buildSummary(payload),
    mode,
    status: 'pending',
    autoConfirmEligible,
    transcriptId,
    version: 1,
    expiresAt: expiresAt(mode, cfg, now),
    createdAt: now.toISOString(),
  }, ctx);
}

export async function getPending(repo, businessId, id, ctx) {
  return repo.getPending(businessId, id, ctx);
}

export async function requirePending(repo, businessId, id, ctx) {
  const row = await repo.getPending(businessId, id, ctx);
  if (!row) throw new NotFoundError('pending action not found');
  return row;
}

export async function listPending(repo, businessId, status = null, ctx) {
  return repo.listPending(businessId, status, ctx);
}

/** Optimistic concurrency: a stale expectedVersion is a 409, never a silent overwrite. */
export async function patchPending(repo, ctx, businessId, id, input) {
  const row = await requirePending(repo, businessId, id, ctx);
  if (row.status !== 'pending') throw new InvalidStateError(`draft is ${row.status}, not editable`);
  if (row.version !== input.expectedVersion) {
    throw new VersionConflictError(`draft version is ${row.version}, expected ${input.expectedVersion}`);
  }
  let payload;
  try {
    payload = pendingPayloadSchema.parse(input.payload);
  } catch (error) {
    throw new ValidationError(`invalid payload: ${error.message}`);
  }
  return repo.updatePending(businessId, id, {
    payload,
    summary: input.summary ?? buildSummary(payload),
    version: row.version + 1,
  }, ctx);
}

export async function rejectPending(repo, ctx, businessId, id) {
  const row = await requirePending(repo, businessId, id, ctx);
  if (row.status !== 'pending') throw new InvalidStateError(`draft is ${row.status}, cannot reject`);
  return repo.updatePending(businessId, id, { status: 'rejected' }, ctx);
}

export async function markCommitted(repo, ctx, businessId, id) {
  await repo.updatePending(businessId, id, { status: 'committed' }, ctx);
}
