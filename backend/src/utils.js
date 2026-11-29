import { randomUUID } from 'node:crypto';
import Decimal from 'decimal.js';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export { Decimal, randomUUID };

/** Decimal strings everywhere; no JSON numbers for quantities. */
export const dec = (v) => new Decimal(v === null || v === undefined || v === '' ? 0 : String(v));

export const q6 = (v) => dec(v).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6);

export const asDecimalString = (v) => (v === null || v === undefined ? null : String(v));

export const nowIso = () => new Date().toISOString();

/** JSON-safe copy: Date -> ISO, ObjectId/_id -> id string. */
export function plain(value) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'object' && typeof value.toObject === 'function') return plain(value.toObject());
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && '_bsontype' in value) return String(value);
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === '_id') out.id = String(v);
      else if (k === '__v') continue;
      else out[k] = plain(v);
    }
    return out;
  }
  return value;
}

export const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/** Reject non-finite / malformed decimal strings in payloads. */
export function isDecimalString(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const d = new Decimal(value);
    return d.isFinite();
  } catch {
    return false;
  }
}
