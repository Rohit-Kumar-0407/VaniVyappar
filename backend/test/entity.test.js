import { nameKey, resolveEntity, resolveProduct, resolveCustomer, resolveOrderRef, resolveDeliveryRef, similarityRatio } from '../src/services/entity.js';
import { MemoryRepository } from '../src/repositories/memory.js';

const businessId = '11111111-1111-1111-1111-111111111111';

describe('entity resolution', () => {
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

  test('nameKey transliterates Devanagari and strips honorifics', () => {
    expect(nameKey('Rahul bhai')).toBe('rahul');
    expect(nameKey('बासमती')).toBe('basamatii');
  });

  test('similarityRatio is a normalized Levenshtein ratio', () => {
    expect(similarityRatio('chawal', 'chawal')).toBe(100);
    expect(similarityRatio('abc', 'abd')).toBeCloseTo(83.33, 1);
  });

  test('unique alias resolves to the known product id', () => {
    const match = resolveProduct('chawal', products);
    expect(match.state).toBe('filled');
    expect(match.id).toBe(products[2].id);
  });

  test('ambiguous alias returns blank with both candidates and never an id', () => {
    const match = resolveProduct('tel', products);
    expect(match.state).toBe('blank');
    expect(match.id).toBeNull();
    expect(match.candidates).toHaveLength(2);
    expect(match.candidates.map((c) => c.label)).toEqual(['Cooking Oil', 'Cooking Oil']);
  });

  test('ambiguous spoken name (two identical variants) is blank', () => {
    const match = resolveProduct('cooking oil', products);
    expect(match.state).toBe('blank');
    expect(match.candidates).toHaveLength(2);
  });

  test('unknown product is blank with ranked candidates, never a guess', () => {
    const match = resolveProduct('sunflower oil', products);
    expect(match.state).toBe('blank');
    expect(match.id).toBeNull();
    expect(match.candidates.length).toBeGreaterThan(0);
  });

  test('null spoken value is blank', () => {
    expect(resolveEntity(null, products).state).toBe('blank');
  });

  test('unique customer alias resolves; unknown customer is blank', () => {
    expect(resolveCustomer('rahul company', customers).id).toBe(customers[1].id);
    expect(resolveCustomer('Mehta sahab', customers).state).toBe('blank');
  });

  test('margin rule refuses a fuzzy match when two candidates are close', () => {
    const candidates = [
      { id: 'a', label: 'abcdefgh', nameKey: 'abcdefgh' },
      { id: 'b', label: 'abcdefff', nameKey: 'abcdefff' },
    ];
    const match = resolveEntity('abcdeffg', candidates, 0.15);
    expect(match.state).toBe('blank');
    expect(match.candidates).toHaveLength(2);
  });

  test('order reference: single open order resolves, multiple are blank newest first', async () => {
    const customerId = customers[0].id;
    const first = await repo.addOrder({ businessId, customerId, status: 'confirmed', createdAt: '2026-01-01T00:00:00.000Z', items: [] });
    const second = await repo.addOrder({ businessId, customerId, status: 'confirmed', createdAt: '2026-01-02T00:00:00.000Z', items: [] });
    const orders = await repo.listOrders(businessId);
    expect(resolveOrderRef({ customerId, orders }).state).toBe('blank');
    expect(resolveOrderRef({ customerId, orders }).candidates[0].id).toBe(second.id);
    expect(resolveOrderRef({ ref: 'latest', customerId, orders }).id).toBe(second.id);
    await repo.updateOrder(businessId, first.id, { status: 'cancelled' });
    const updated = await repo.listOrders(businessId);
    expect(resolveOrderRef({ customerId, orders: updated }).id).toBe(second.id);
  });

  test('delivery reference: ambiguous latest deliveries stay blank', () => {
    const deliveries = [
      { id: 'd1', orderId: 'o1', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'd2', orderId: 'o1', createdAt: '2026-01-02T00:00:00.000Z' },
    ];
    const match = resolveDeliveryRef({ deliveries });
    expect(match.state).toBe('blank');
    expect(match.candidates).toHaveLength(2);
    expect(resolveDeliveryRef({ ref: 'latest', deliveries }).id).toBe('d2');
  });
});
