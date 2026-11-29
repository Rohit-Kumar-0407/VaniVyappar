import Decimal from 'decimal.js';

/** JSON-safe values for append-only audit rows. */
export function jsonable(value) {
  if (value === null || value === undefined || ['string', 'number', 'boolean'].includes(typeof value)) return value;
  if (Decimal.isDecimal(value)) return value.toFixed();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(jsonable);
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [String(k), jsonable(v)]));
  }
  return String(value);
}

/** Append one immutable audit record. Called for transcripts, drafts, commits and undos. */
export function logAudit(repo, ctx, fields) {
  return repo.addAudit({
    businessId: fields.businessId,
    action: fields.action,
    entityType: fields.entityType,
    entityId: fields.entityId ?? null,
    before: jsonable(fields.before ?? null),
    after: jsonable(fields.after ?? null),
    actor: fields.actor ?? null,
    commitId: fields.commitId ?? null,
    pendingActionId: fields.pendingActionId ?? null,
    transcriptId: fields.transcriptId ?? null,
  }, ctx);
}
