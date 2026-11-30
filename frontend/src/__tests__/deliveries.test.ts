import { describe, expect, it } from 'vitest';
import { enrichDeliveries, getDateRangeFromPreset } from '../utils/deliveries';

describe('deliveries utility', () => {
  it('enriches deliveries with human-readable numbers and priority', () => {
    const result = enrichDeliveries([
      { id: 'd1', status: 'scheduled', customerName: 'Rahul Sharma', address: 'Main Road' },
      { id: 'd2', status: 'in_transit' },
      { id: 'd3', status: 'delivered' },
    ]);
    expect(result).toHaveLength(3);
    expect(result[0].deliveryNumber).toBe(1);
    expect(result[1].deliveryNumber).toBe(2);
    expect(result[0].priority).toBe('high');
    expect(result[1].priority).toBe('low');
    expect(result[2].priority).toBe('medium');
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
