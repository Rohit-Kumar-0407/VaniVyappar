import { describe, expect, it } from 'vitest';
import { formatDateDDMMYY, formatQuantity } from '../utils/format';

describe('formatQuantity', () => {
  it('formats whole numbers without decimal places', () => {
    expect(formatQuantity('100.000')).toBe('100');
    expect(formatQuantity('200.0000')).toBe('200');
    expect(formatQuantity('50')).toBe('50');
    expect(formatQuantity(100)).toBe('100');
    expect(formatQuantity('0.0000')).toBe('0');
  });

  it('preserves meaningful decimal numbers without trailing zeros', () => {
    expect(formatQuantity('100.500')).toBe('100.5');
    expect(formatQuantity('25.2500')).toBe('25.25');
    expect(formatQuantity('0.75')).toBe('0.75');
    expect(formatQuantity('10.05')).toBe('10.05');
  });

  it('handles empty or non-numeric values gracefully', () => {
    expect(formatQuantity(null)).toBe('0');
    expect(formatQuantity(undefined)).toBe('0');
    expect(formatQuantity('')).toBe('0');
    expect(formatQuantity('N/A')).toBe('N/A');
  });
});

describe('formatDateDDMMYY', () => {
  it('formats YYYY-MM-DD into dd/mm/yy format', () => {
    expect(formatDateDDMMYY('2026-11-29')).toBe('29/11/26');
    expect(formatDateDDMMYY('2026-05-04')).toBe('04/05/26');
    expect(formatDateDDMMYY('2025-01-15')).toBe('15/01/25');
  });

  it('handles null, undefined, or empty values', () => {
    expect(formatDateDDMMYY(null)).toBe('');
    expect(formatDateDDMMYY(undefined)).toBe('');
    expect(formatDateDDMMYY('')).toBe('');
  });
});
