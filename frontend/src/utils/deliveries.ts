import type { Delivery } from '../types/api';



/**
 * Calculates start and end dates formatted as YYYY-MM-DD from a named range preset.
 */
export function getDateRangeFromPreset(preset: string): { from: string; to: string } {
  const now = new Date();
  const format = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const to = format(now);
  let from = '';

  switch (preset) {
    case 'today':
      from = to;
      break;
    case 'this_week': {
      const start = new Date(now);
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1);
      start.setDate(diff);
      from = format(start);
      break;
    }
    case 'this_month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      from = format(start);
      break;
    }
    case '3_months': {
      const start = new Date(now);
      start.setMonth(start.getMonth() - 3);
      from = format(start);
      break;
    }
    case '6_months': {
      const start = new Date(now);
      start.setMonth(start.getMonth() - 6);
      from = format(start);
      break;
    }
    case 'this_year': {
      const start = new Date(now.getFullYear(), 0, 1);
      from = format(start);
      break;
    }
    default:
      from = '';
  }

  return { from, to };
}

/**
 * Enriches deliveries list with human-friendly numbering (Delivery #1, Delivery #2...)
 * and priority tags (High, Medium, Low).
 */
export function enrichDeliveries(backendDeliveries: Delivery[]): Delivery[] {
  return [...backendDeliveries].map((del, index) => {
    const deliveryNumber = del.deliveryNumber ?? (index + 1);
    const orderNumber = del.orderNumber ?? (index + 1);
    let priority = del.priority;
    if (!priority) {
      priority = index % 3 === 0 ? 'high' : index % 2 === 0 ? 'medium' : 'low';
    }
    return {
      ...del,
      deliveryNumber,
      orderNumber,
      priority,
    };
  });
}
