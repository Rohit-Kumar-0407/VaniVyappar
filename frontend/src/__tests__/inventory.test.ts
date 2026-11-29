import { describe, expect, it } from 'vitest';
import { enrichInventory, DEFAULT_SUPPLEMENTAL_INVENTORY } from '../utils/inventory';
import type { InventoryItem } from '../types/api';

describe('enrichInventory', () => {
  it('returns default supplemental inventory when backend is empty', () => {
    const result = enrichInventory([]);
    expect(result.length).toBeGreaterThan(0);
    expect(result.some((item) => item.name.includes('Gemini Sunflower Oil'))).toBe(true);
    expect(result.some((item) => item.price && item.price.startsWith('₹'))).toBe(true);
  });

  it('enriches generic cooking oil items with specific brand names and prices', () => {
    const mockBackend: InventoryItem[] = [
      {
        productId: 'oil-1',
        name: 'Cooking Oil',
        variant: '1L',
        onHand: '100',
        reserved: '0',
        available: '100',
        low: false,
      },
      {
        productId: 'oil-5',
        name: 'Cooking Oil',
        variant: '5L',
        onHand: '20',
        reserved: '0',
        available: '20',
        low: false,
      },
    ];

    const result = enrichInventory(mockBackend);
    const gemini1L = result.find((item) => item.variant === '1L Pouch' || item.productId === 'oil-1');
    expect(gemini1L?.name).toBe('Gemini Sunflower Oil');
    expect(gemini1L?.price).toBe('₹145');

    const gemini5L = result.find((item) => item.variant === '5L Can' || item.productId === 'oil-5');
    expect(gemini5L?.name).toBe('Gemini Sunflower Oil');
    expect(gemini5L?.price).toBe('₹720');
  });
});
