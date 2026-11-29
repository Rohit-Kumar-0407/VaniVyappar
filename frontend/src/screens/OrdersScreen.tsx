import { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext';
import * as api from '../services/api';
import type { Order } from '../types/api';
import { errorMessage } from '../utils/errors';
import { formatValue } from '../utils/review';

export function OrdersScreen() {
  const { cache, setCache } = useApp();
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getOrders(status === '' ? {} : { status })
      .then((rows) => {
        if (active) setCache('orders', rows);
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status, setCache]);

  const rows: Order[] = cache.orders ?? [];

  return (
    <section className="screen" aria-labelledby="orders-heading">
      <div className="section-heading section-heading--row">
        <div>
          <h2 id="orders-heading">Orders</h2>
          <p className="muted">Created only after an explicit Submit tap.</p>
        </div>
        <label className="filter-field">
          <span>Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
      </div>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      <div className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Items</th>
              <th>Delivery date</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="empty-row">
                  {loading ? 'Loading orders…' : 'No orders found.'}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.id}</td>
                  <td>{row.customerName ?? row.customerId ?? '—'}</td>
                  <td>{formatValue(row.items ?? [])}</td>
                  <td>{row.deliveryDate ?? '—'}</td>
                  <td>{row.status ?? '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
