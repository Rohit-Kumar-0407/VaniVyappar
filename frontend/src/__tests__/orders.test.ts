import { describe, expect, it } from 'vitest';
import { enrichOrders, formatOrderItems, DEMO_ORDERS } from '../utils/orders';

describe('orders utility', () => {
  it('returns demo orders with human-readable numbers Order #1, Order #2, priority and payment status', () => {
    const result = enrichOrders([]);
    expect(result.length).toBeGreaterThan(0);
    expect(result[0].orderNumber).toBe(1);
    expect(result[1].orderNumber).toBe(2);
    expect(result.some((o) => o.priority === 'high')).toBe(true);
    expect(result.some((o) => o.paymentStatus === 'paid')).toBe(true);
    expect(result.some((o) => o.paymentStatus === 'cod')).toBe(true);
  });

  it('formats order items into clear readable string', () => {
    const formatted = formatOrderItems(DEMO_ORDERS[0].items);
    expect(formatted).toContain('Gemini Sunflower Oil');
    expect(formatted).toContain('Madhur Crystal Sugar');
  });
});
