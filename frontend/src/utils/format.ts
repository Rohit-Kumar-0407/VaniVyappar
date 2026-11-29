/**
 * Formats a decimal quantity string cleanly for shopkeepers.
 * Removes trailing zeros after decimal point, showing e.g. "100" instead of "100.000",
 * but preserving fractional precision when present, e.g. "100.5" or "100.25".
 */
export function formatQuantity(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '0';
  const str = String(value).trim();
  if (isNaN(Number(str))) return str;
  if (str.includes('.')) {
    return str.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
  }
  return str;
}

/**
 * Formats a date string (e.g. "2026-11-29" or ISO) into dd/mm/yy format (e.g. "29/11/26").
 */
export function formatDateDDMMYY(dateStr?: string | null): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) {
    const [, year, month, day] = ymdMatch;
    return `${day}/${month}/${year.slice(-2)}`;
  }
  const date = new Date(trimmed);
  if (!isNaN(date.getTime())) {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = String(date.getFullYear()).slice(-2);
    return `${day}/${month}/${year}`;
  }
  return dateStr;
}
