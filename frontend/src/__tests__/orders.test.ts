import { describe, expect, it } from 'vitest';
import { enrichOrders, formatOrderItems } from '../utils/orders';

describe('orders utility', () => {
  it('enriches orders with human-readable numbers, priority and payment status', () => {
    const result = enrichOrders([
      { id: 'o1', status: 'pending' },
      { id: 'o2', status: 'confirmed' },
    ]);
    expect(result).toHaveLength(2);
    expect(result[0].orderNumber).toBe(1);
    expect(result[1].orderNumber).toBe(2);
    expect(result[0].priority).toBe('high');
    expect(result[0].paymentStatus).toBe('paid');
    expect(result[1].paymentStatus).toBe('cod');
  });

  it('formats order items into clear readable string', () => {
    const formatted = formatOrderItems([
      { name: 'Gemini Sunflower Oil', quantity: '20', unit: 'packets' },
      { name: 'Madhur Crystal Sugar', quantity: '5', unit: 'bags' },
    ]);
    expect(formatted).toContain('Gemini Sunflower Oil');
    expect(formatted).toContain('Madhur Crystal Sugar');
  });
});
