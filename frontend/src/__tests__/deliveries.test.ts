import { describe, expect, it } from 'vitest';
import { enrichDeliveries, getDateRangeFromPreset, DEMO_DELIVERIES } from '../utils/deliveries';

describe('deliveries utility', () => {
  it('returns demo deliveries with human-readable numbers Delivery #1, Delivery #2 and priority', () => {
    const result = enrichDeliveries([]);
    expect(result.length).toBeGreaterThan(0);
    expect(result[0].deliveryNumber).toBe(1);
    expect(result[1].deliveryNumber).toBe(2);
    expect(result.some((d) => d.priority === 'high')).toBe(true);
    expect(result.some((d) => d.priority === 'medium')).toBe(true);
    expect(result.some((d) => d.priority === 'low')).toBe(true);
  });

  it('contains customer name and delivery address', () => {
    expect(DEMO_DELIVERIES[0].customerName).toContain('Rahul Sharma');
    expect(DEMO_DELIVERIES[0].address).toBeDefined();
  });

  it('computes correct date range for presets', () => {
    const todayRange = getDateRangeFromPreset('today');
    expect(todayRange.from).toBe(todayRange.to);

    const monthRange = getDateRangeFromPreset('this_month');
    expect(monthRange.from).toMatch(/^\d{4}-\d{2}-01$/);

    const yearRange = getDateRangeFromPreset('this_year');
    expect(yearRange.from).toMatch(/^\d{4}-01-01$/);
  });
});
