import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseActions, isMutatingIntent } from '../src/services/parseActions.js';
import { resolveProduct, resolveCustomer } from '../src/services/entity.js';
import { MemoryRepository } from '../src/repositories/memory.js';
import { config } from '../src/config.js';
import { mlParseFromGolden } from './helpers/goldenParser.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(here, 'fixtures', 'golden.jsonl');
const cases = fs.readFileSync(fixturePath, 'utf8')
  .trim()
  .split(/\r?\n/u)
  .map((line) => JSON.parse(line));

const businessId = '11111111-1111-1111-1111-111111111111';
const NOW = new Date('2026-01-01T04:00:00.000Z');
const DRAFTABLE = new Set([
  'add_stock', 'create_order', 'cancel_order', 'create_delivery',
  'mark_delivery_done', 'mark_delivery_missed',
]);

describe('golden parse-to-action suite', () => {
  test('fixture contains at least 60 hand-written cases', () => {
    expect(cases.length).toBeGreaterThanOrEqual(60);
    expect(cases.every((c) => c.source === 'handwritten')).toBe(true);
  });

  test.each(cases)('$id: $text', async (goldenCase) => {
    const repo = new MemoryRepository();
    const [products, customers] = await Promise.all([
      repo.listProducts(businessId),
      repo.listCustomers(businessId),
    ]);
    const parse = mlParseFromGolden(goldenCase);
    const resolved = await parseActions({
      repo, businessId, parse, config, now: NOW,
    });

    const intents = goldenCase.clauses.map((clause) => clause.intent);
    const draftable = intents.filter((intent) => DRAFTABLE.has(intent));

    // Pending is created only for mutating, supported intents.
    expect(resolved.mutating).toBe(draftable.length > 0);
    if (!draftable.length) expect(resolved.actions).toEqual([]);

    const productIds = new Set(products.map((p) => p.id));
    const customerIds = new Set(customers.map((c) => c.id));
    for (const action of resolved.actions) {
      for (const idField of ['productId', 'customerId', 'orderId', 'deliveryId']) {
        const id = action[idField];
        if (id === null || id === undefined) continue;
        if (idField === 'productId') expect(productIds.has(id)).toBe(true);
        else if (idField === 'customerId') expect(customerIds.has(id)).toBe(true);
        // No orders/deliveries exist in this fresh tenant: any id would be guessed.
        else throw new Error(`${goldenCase.id}: guessed ${idField} ${id}`);
      }
      if (action.needsCheck?.length) {
        expect(resolved.warnings.length).toBeGreaterThan(0);
      }
    }

    const warnings = resolved.warnings.join(' | ');
    for (const clause of goldenCase.clauses) {
      for (const span of clause.spans ?? []) {
        if (span.label === 'PRODUCT' && resolveProduct(span.text, products).state === 'blank') {
          expect(warnings).toMatch(/unresolved product/u);
        }
        if (span.label === 'CUSTOMER' && resolveCustomer(span.text, customers).state === 'blank') {
          expect(warnings).toMatch(/unresolved customer/u);
        }
      }
      if (isMutatingIntent(clause.intent) && !DRAFTABLE.has(clause.intent)) {
        expect(warnings).toMatch(/unsupported mutating intent/u);
      }
    }
  });
});
