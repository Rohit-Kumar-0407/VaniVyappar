import { normalizeText, transliterate } from './normalizers.js';

/** Deterministic entity resolution. Exact -> alias -> fuzzy, with a margin rule; never auto-creates. */

/** Normalize a spoken name into a comparable phonetic key (Devanagari -> Roman). */
export function nameKey(text = '') {
  let out = normalizeText(text);
  out = transliterate(out);
  out = out.replace(/[^a-z0-9\s]/gu, '').replace(/\s+/gu, ' ').trim();
  return out;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(
        row[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = row;
  }
  return prev[b.length];
}

/** rapidfuzz-style normalized Levenshtein ratio (0..100). */
export function similarityRatio(a, b) {
  if (!a && !b) return 100;
  const distance = levenshtein(a, b);
  return ((a.length + b.length - distance) / (a.length + b.length)) * 100;
}

const blank = (score = 0, candidates = []) => ({
  id: null, label: null, score, state: 'blank', candidates,
});

const labelOf = (c) => c.label ?? c.name ?? '';
const candidateOf = (c, score) => ({ id: c.id, label: labelOf(c), score });

export function resolveEntity(spoken, candidates = [], margin = 0.15) {
  if (spoken === null || spoken === undefined || String(spoken).trim() === '') return blank();
  const key = nameKey(spoken);
  if (!key) return blank();

  const keyed = candidates.map((c) => ({
    ...c,
    _key: c.nameKey ? nameKey(c.nameKey) : nameKey(labelOf(c)),
  }));

  const exact = keyed.filter((c) => c._key === key);
  if (exact.length === 1) {
    return { id: exact[0].id, label: labelOf(exact[0]), score: 1, state: 'filled', candidates: [] };
  }
  if (exact.length > 1) {
    return blank(1, exact.map((c) => candidateOf(c, 1)));
  }

  const aliasHits = keyed.filter((c) => (c.aliases ?? []).some((a) => nameKey(a) === key));
  if (aliasHits.length === 1) {
    return { id: aliasHits[0].id, label: labelOf(aliasHits[0]), score: 0.95, state: 'filled', candidates: [] };
  }
  if (aliasHits.length > 1) {
    return blank(0.95, aliasHits.map((c) => candidateOf(c, 0.95)));
  }

  const scored = keyed
    .map((c) => ({ ...candidateOf(c, 0), score: Number((similarityRatio(key, c._key) / 100).toFixed(4)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  if (!scored.length) return blank();
  const top = scored[0];
  const second = scored[1] ?? null;
  if (top.score >= 0.9 && (!second || top.score - second.score >= margin)) {
    return { id: top.id, label: top.label, score: top.score, state: 'filled', candidates: [] };
  }
  return blank(top.score, second ? [top, second] : [top]);
}

export const resolveProduct = (spoken, products, margin = 0.15) => resolveEntity(spoken, products, margin);
export const resolveCustomer = (spoken, customers, margin = 0.15) => resolveEntity(spoken, customers, margin);

const normalizeOrders = (orders) => [...orders].sort(
  (a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')),
);

/**
 * Resolve an order reference by customer + optional number / 'latest' / 'pending'.
 * Multiple open orders -> blank with candidates (newest first). Never guesses.
 */
export function resolveOrderRef({ ref = null, customerId = null, orders = [] }) {
  const scoped = customerId ? orders.filter((o) => o.customerId === customerId) : orders;
  const nowSorted = normalizeOrders(scoped);
  const text = normalizeText(ref ?? '');

  if (/\b(latest|recent|naya|nayi)\b/u.test(text)) {
    if (!nowSorted.length) return blank();
    return { id: nowSorted[0].id, label: nowSorted[0].number ?? nowSorted[0].id, score: 0.95, state: 'filled', candidates: [] };
  }
  if (/\b(pending|open|baaki)\b/u.test(text)) {
    const open = nowSorted.filter((o) => ['confirmed', 'pending', 'partially_fulfilled'].includes(o.status));
    if (open.length === 1) {
      return { id: open[0].id, label: open[0].number ?? open[0].id, score: 0.95, state: 'filled', candidates: [] };
    }
    if (open.length > 1) {
      return blank(0.95, open.map((o) => ({ id: o.id, label: o.number ?? o.id, score: 0.95 })));
    }
    return blank();
  }
  const digits = text.match(/\d+/u)?.[0] ?? null;
  if (digits) {
    const hits = nowSorted.filter((o) => String(o.number ?? '') === digits || String(o.id).endsWith(digits));
    if (hits.length === 1) {
      return { id: hits[0].id, label: hits[0].number ?? hits[0].id, score: 1, state: 'filled', candidates: [] };
    }
    if (hits.length > 1) return blank(1, hits.map((o) => ({ id: o.id, label: o.number ?? o.id, score: 1 })));
    return blank();
  }
  if (customerId) {
    const open = nowSorted.filter((o) => ['confirmed', 'pending', 'partially_fulfilled'].includes(o.status));
    const pool = open.length ? open : nowSorted;
    if (pool.length === 1) {
      return { id: pool[0].id, label: pool[0].number ?? pool[0].id, score: 0.8, state: 'filled', candidates: [] };
    }
    if (pool.length > 1) return blank(0.8, pool.map((o) => ({ id: o.id, label: o.number ?? o.id, score: 0.8 })));
  }
  return blank();
}

/** Resolve a delivery by spoken id / 'latest' / linked order; ambiguous -> blank + candidates. */
export function resolveDeliveryRef({ ref = null, orderId = null, deliveries = [] }) {
  const scoped = orderId ? deliveries.filter((d) => d.orderId === orderId) : deliveries;
  const sorted = [...scoped].sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
  const text = normalizeText(ref ?? '');
  const exact = sorted.filter((d) => d.id === ref || String(d.id).endsWith(text));
  if (exact.length === 1) {
    return { id: exact[0].id, label: exact[0].id, score: 1, state: 'filled', candidates: [] };
  }
  if (exact.length > 1) return blank(1, exact.map((d) => ({ id: d.id, label: d.id, score: 1 })));
  if (/\b(latest|recent)\b/u.test(text) && sorted.length) {
    return { id: sorted[0].id, label: sorted[0].id, score: 0.9, state: 'filled', candidates: [] };
  }
  if (sorted.length === 1) {
    return { id: sorted[0].id, label: sorted[0].id, score: 0.8, state: 'filled', candidates: [] };
  }
  if (sorted.length > 1) return blank(0.8, sorted.map((d) => ({ id: d.id, label: d.id, score: 0.8 })));
  return blank();
}
