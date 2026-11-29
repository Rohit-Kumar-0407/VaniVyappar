import type { ActionPayload, FieldCandidate, FieldState, ParseResult, PendingOut } from '../types/api';

export interface ReviewField {
  key: string;
  label: string;
  state: FieldState;
  value: unknown;
  candidates: FieldCandidate[];
  /** Path inside the typed action payload; fields without a safe path are read-only. */
  path?: string;
  hint?: string;
}

export function humanize(key: string): string {
  const withSpaces = key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  return withSpaces.charAt(0).toUpperCase() + withSpaces.slice(1);
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    return value.map(formatValue).join(', ') || '—';
  }
  if (typeof value === 'object') {
    const json = JSON.stringify(value);
    return json.length > 160 ? `${json.slice(0, 157)}…` : json;
  }
  return '—';
}

export function candidateLabel(candidate: FieldCandidate): string {
  if (candidate.label) return candidate.label;
  return formatValue(candidate.value);
}

function pathForField(
  key: string,
  index: number,
  payload: ActionPayload | undefined,
): string | undefined {
  const action = payload?.actions[index];
  if (!action) return undefined;
  switch (key.toLowerCase()) {
    case 'customer':
    case 'customerid':
      return action.customerId !== undefined ? `actions.${index}.customerId` : undefined;
    case 'delivery_date':
    case 'deliverydate':
      return action.deliveryDate !== undefined ? `actions.${index}.deliveryDate` : undefined;
    case 'delivery_time':
    case 'deliverytime':
      return action.deliveryTime !== undefined ? `actions.${index}.deliveryTime` : undefined;
    case 'product':
    case 'productid':
      return action.productId !== undefined ? `actions.${index}.productId` : undefined;
    case 'order':
    case 'orderid':
      return action.orderId !== undefined ? `actions.${index}.orderId` : undefined;
    default:
      return undefined;
  }
}

/** Parsed fields first (with their true state), then the deterministic typed actions. */
export function buildReviewFields(pending: PendingOut | null, parse: ParseResult | null): ReviewField[] {
  const fields: ReviewField[] = [];
  if (parse) {
    parse.intents.forEach((intent, intentIndex) => {
      Object.entries(intent.fields).forEach(([key, field]) => {
        fields.push({
          key: `parsed-${intentIndex}-${key}`,
          label: humanize(key),
          state: field.state,
          value: field.value,
          candidates: field.candidates ?? [],
          path: pathForField(key, intentIndex, pending?.payload),
          hint: intent.issues && intent.issues.length > 0 ? intent.issues.join('; ') : undefined,
        });
      });
    });
  }
  if (pending) {
    pending.payload.actions.forEach((action, index) => {
      const pairs: Array<[string, unknown]> = [
        ['customerId', action.customerId],
        ['productId', action.productId],
        ['quantityBase', action.quantityBase],
        ['unit', action.unit],
        ['items', action.items],
        ['deliveryDate', action.deliveryDate],
        ['deliveryTime', action.deliveryTime],
        ['orderId', action.orderId],
        ['deliveryId', action.deliveryId],
      ];
      pairs.forEach(([key, value]) => {
        if (value === undefined) return;
        fields.push({
          key: `action-${index}-${key}`,
          label: `${humanize(action.type)} · ${humanize(key)}`,
          state: 'filled',
          value,
          candidates: [],
          path: `actions.${index}.${key}`,
        });
      });
    });
  }
  return fields;
}

function setAtPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.').filter((part) => part !== '');
  if (parts.length === 0) return;
  let cursor = target;
  parts.forEach((part, index) => {
    if (index === parts.length - 1) {
      cursor[part] = value;
      return;
    }
    const next = cursor[part];
    if (typeof next !== 'object' || next === null) {
      cursor[part] = {};
    }
    cursor = cursor[part] as Record<string, unknown>;
  });
}

/** Payloads are plain JSON, so a JSON round-trip is a safe immutable clone. */
export function applyPatches<T>(source: T, patches: Record<string, unknown>): T {
  const clone = JSON.parse(JSON.stringify(source)) as T;
  const root = clone as Record<string, unknown>;
  Object.entries(patches).forEach(([path, value]) => setAtPath(root, path, value));
  return clone;
}
