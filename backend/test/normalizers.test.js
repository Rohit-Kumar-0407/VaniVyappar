import {
  normalizeText, parseNumber, normalizeUnit, normalizeQuantity, parseDateTimeExpr, transliterate,
} from '../src/services/normalizers.js';

const product = {
  productUnits: [
    { unit: 'carton', factorToBase: '10' },
    { unit: 'dozen', factorToBase: '12' },
    { unit: 'packet', factorToBase: '1' },
  ],
};

describe('normalizers', () => {
  test.each([
    ['2', '2'],
    ['12.500', '12.500'],
    ['२', '2'],
    ['do', '2'],
    ['teen', '3'],
    ['चार', '4'],
    ['पाँच', '5'],
    ['बारह', '12'],
    ['do sau', '200'],
    ['dedh sau', '150'],
    ['paanch hazaar', '5000'],
    ['pachchis', '25'],
    ['aadha', '0.5'],
  ])('parseNumber(%s) = %s', (input, expected) => {
    expect(parseNumber(input).value).toBe(expected);
  });

  test('unparseable quantity is blank, never zero', () => {
    expect(parseNumber('unknown').value).toBeNull();
    expect(parseNumber('').value).toBeNull();
  });

  test('normalizeText strips honorifics and punctuation', () => {
    expect(normalizeText('Rahul bhai, Ji!')).toBe('rahul');
    expect(normalizeText('२ carton')).toBe('2 carton');
  });

  test('transliteration is deterministic for Devanagari', () => {
    expect(transliterate('पाँच')).toBe('paanch');
    expect(transliterate('तीन')).toBe('tiin');
  });

  test.each([
    ['peti', 'carton'],
    ['cartons', 'carton'],
    ['kilo', 'kg'],
    ['लीटर', 'liter'],
    ['पैकेट', 'packet'],
    ['boxes', 'box'],
    ['banana', null],
  ])('normalizeUnit(%s) = %s', (input, expected) => {
    expect(normalizeUnit(input)).toBe(expected);
  });

  test('normalizeQuantity applies product conversion with decimal strings', () => {
    const result = normalizeQuantity('do', 'carton', product);
    expect(result.state).toBe('filled');
    expect(result.quantity).toBe('2');
    expect(result.quantityBase).toBe('20.000000');
    expect(typeof result.quantityBase).toBe('string');
  });

  test('no conversion for a spoken unit returns blank with a candidate, never a default', () => {
    const result = normalizeQuantity('teen', 'liter', product);
    expect(result.state).toBe('blank');
    expect(result.quantityBase).toBeNull();
    expect(result.candidates).toHaveLength(1);
  });

  test('scheduling resolves kal to a future business date', () => {
    const now = new Date('2026-01-01T04:00:00.000Z'); // 09:30 IST
    const result = parseDateTimeExpr('kal', { now, timeZone: 'Asia/Kolkata' });
    expect(result.state).toBe('filled');
    expect(new Date(result.value) > now).toBe(true);
    expect(result.value.slice(0, 10)).toBe('2026-01-02');
  });

  test('before 6 pm is a window end in the future', () => {
    const now = new Date('2026-01-01T04:00:00.000Z');
    const result = parseDateTimeExpr('before 6 pm', { now, timeZone: 'Asia/Kolkata' });
    expect(result.state).toBe('filled');
    expect(result.value).toBe('2026-01-01T12:30:00.000Z');
  });

  test('ambiguous wall-clock hour returns blank with two candidates', () => {
    const result = parseDateTimeExpr('18 baje', { now: new Date('2026-01-01T04:00:00.000Z') });
    expect(result.state).toBe('blank');
    expect(result.candidates).toHaveLength(2);
  });

  test('undecidable expression returns blank with today/tomorrow candidates', () => {
    const result = parseDateTimeExpr('sometime', { now: new Date('2026-01-01T04:00:00.000Z') });
    expect(result.state).toBe('blank');
    expect(result.candidates.map((c) => c.label)).toEqual(['today', 'tomorrow']);
  });
});
