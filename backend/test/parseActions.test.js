import { parseActions } from '../src/services/parseActions.js';
import { MemoryRepository } from '../src/repositories/memory.js';
import { config } from '../src/config.js';

const businessId = '11111111-1111-1111-1111-111111111111';
const NOW = new Date('2026-01-01T04:00:00.000Z');

const field = (value, state = 'needs_check') => ({ value, state, candidates: [], raw_span: null });
const makeParse = (intents) => ({ language: 'hi_en', intents });

describe('parseActions', () => {
  let repo;
  let products;
  let customers;

  beforeEach(async () => {
    repo = new MemoryRepository();
    [products, customers] = await Promise.all([
      repo.listProducts(businessId),
      repo.listCustomers(businessId),
    ]);
  });

  const run = (parse) => parseActions({ repo, businessId, parse, config, now: NOW });

  test('create_order resolves aliases, unit conversion and scheduling deterministically', async () => {
    const result = await run(makeParse([{
      type: 'create_order',
      issues: [],
      fields: {
        customer: field('Rahul Traders'),
        items: field([{ product: 'chawal', quantity: 'do', unit: 'carton' }]),
        delivery_date: field('kal'),
        delivery_time: field('subah'),
      },
    }]));
    expect(result.mutating).toBe(true);
    expect(result.warnings).toEqual([]);
    const action = result.actions[0];
    expect(action.type).toBe('create_order');
    expect(action.customerId).toBe(customers[0].id);
    expect(action.items[0].productId).toBe(products[2].id);
    expect(action.items[0].quantityBase).toBe('20.000000');
    expect(action.deliveryDate).toMatch(/^2026-01-02T/u);
    expect(action.deliveryTime).toBe('subah');
  });

  test('ambiguous customer is blank with candidates and never guessed', async () => {
    const result = await run(makeParse([{
      type: 'create_order',
      issues: [],
      fields: {
        customer: field('Rahul'),
        items: field([{ product: 'chawal', quantity: 'ek', unit: 'packet' }]),
      },
    }]));
    expect(result.actions[0].customerId).toBeNull();
    expect(result.actions[0].needsCheck).toContain('customer');
    expect(result.warnings.join(' ')).toMatch(/unresolved customer "Rahul"/u);
    expect(result.warnings.join(' ')).toMatch(/Rahul Traders.*Rahul Trading Co\./u);
  });

  test('unknown product and unparseable quantity become blank/needsCheck', async () => {
    const result = await run(makeParse([{
      type: 'add_stock',
      issues: [],
      fields: {
        product: field('unknown masala'),
        quantity: field('banana'),
        unit: field('carton'),
      },
    }]));
    const action = result.actions[0];
    expect(action.productId).toBeNull();
    expect(action.quantityBase).toBeNull();
    expect(action.needsCheck).toEqual(expect.arrayContaining(['product', 'quantityBase']));
    expect(result.warnings.join(' ')).toMatch(/unresolved product/u);
    expect(result.warnings.join(' ')).toMatch(/unresolved quantity/u);
  });

  test('ambiguous alias reports both candidates', async () => {
    const result = await run(makeParse([{
      type: 'add_stock',
      issues: [],
      fields: {
        product: field('tel'),
        quantity: field('do'),
        unit: field('carton'),
      },
    }]));
    expect(result.actions[0].productId).toBeNull();
    expect(result.warnings.join(' ')).toContain('Cooking Oil');
  });

  test('read-only intents produce results and no draft', async () => {
    const result = await run(makeParse([{
      type: 'check_stock',
      issues: [],
      fields: { product: field('chawal'), low_flag: field(null, 'blank') },
    }, {
      type: 'list_orders',
      issues: [],
      fields: { status: field('confirmed'), customer: field(null, 'blank') },
    }]));
    expect(result.mutating).toBe(false);
    expect(result.actions).toEqual([]);
    expect(result.results.map((r) => r.type)).toEqual(['check_stock', 'list_orders']);
  });

  test('order and delivery references resolve only when deterministic', async () => {
    const order = await repo.addOrder({
      businessId,
      customerId: customers[0].id,
      status: 'confirmed',
      createdAt: NOW.toISOString(),
      items: [],
    });
    const delivery = await repo.addDelivery({
      businessId,
      orderId: order.id,
      status: 'scheduled',
      scheduledFor: '2026-01-02T09:00:00.000Z',
      items: [],
      createdAt: NOW.toISOString(),
    });

    const result = await run(makeParse([
      {
        type: 'cancel_order',
        issues: [],
        fields: { customer: field('Rahul Traders'), order_ref: field(null, 'blank') },
      },
      {
        type: 'mark_delivery_missed',
        issues: [],
        fields: { delivery_id: field(delivery.id) },
      },
    ]));
    expect(result.actions[0].orderId).toBe(order.id);
    expect(result.actions[1].deliveryId).toBe(delivery.id);
    expect(result.warnings).toEqual([]);
  });

  test('unsupported edit_order yields a warning and never an invented action', async () => {
    const result = await run(makeParse([{
      type: 'edit_order',
      issues: [],
      fields: {
        order_ref: field('number 12'),
        customer: field(null, 'blank'),
        product: field('namak'),
      },
    }]));
    expect(result.mutating).toBe(false);
    expect(result.actions).toEqual([]);
    expect(result.warnings.join(' ')).toMatch(/unsupported mutating intent "edit_order"/u);
    expect(result.warnings.join(' ')).toMatch(/unresolved product/u);
  });
});
