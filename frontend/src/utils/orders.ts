import type { Order, OrderItemSpec } from '../types/api';



/**
 * Formats order items cleanly into human-readable text.
 */
export function formatOrderItems(items?: OrderItemSpec[] | unknown): string {
  if (!items) return '—';
  if (Array.isArray(items)) {
    if (items.length === 0) return '—';
    return items
      .map((item) => {
        if (typeof item === 'string') return item;
        const qty = item.quantity ? `${item.quantity} ` : '';
        const unit = item.unit ? `${item.unit} ` : '';
        const name = item.name ?? item.productId ?? 'Item';
        return `${qty}${unit}${name}`.trim();
      })
      .join(', ');
  }
  return String(items);
}

/**
 * Enriches order list with human-friendly numbering (Order #1, Order #2...),
 * priority flags, and payment statuses (Paid vs Cash on Delivery).
 */
export function enrichOrders(backendOrders: Order[]): Order[] {
  return [...backendOrders].map((order, index) => {
    const orderNumber = order.orderNumber ?? (index + 1);
    let priority = order.priority;
    if (!priority) {
      priority = index % 3 === 0 ? 'high' : index % 2 === 0 ? 'medium' : 'low';
    }
    let paymentStatus = order.paymentStatus;
    if (!paymentStatus) {
      paymentStatus = index % 2 === 0 ? 'paid' : 'cod';
    }
    return {
      ...order,
      orderNumber,
      priority,
      paymentStatus,
    };
  });
}
