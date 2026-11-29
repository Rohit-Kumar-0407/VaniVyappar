import { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext';
import * as api from '../services/api';
import { errorMessage } from '../utils/errors';

export function DeliveriesScreen() {
  const { cache, setCache } = useApp();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params: { from?: string; to?: string } = {};
    if (from) params.from = from;
    if (to) params.to = to;
    api
      .getDeliveries(params)
      .then((rows) => {
        if (active) setCache('deliveries', rows);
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
  }, [from, to, setCache]);

  const rows = cache.deliveries ?? [];

  return (
    <section className="screen" aria-labelledby="deliveries-heading">
      <div className="section-heading section-heading--row">
        <div>
          <h2 id="deliveries-heading">Deliveries</h2>
          <p className="muted">Filter by scheduled date range.</p>
        </div>
        <div className="heading-actions">
          <label className="filter-field">
            <span>From</span>
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label className="filter-field">
            <span>To</span>
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
        </div>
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
              <th>Delivery</th>
              <th>Customer</th>
              <th>Order</th>
              <th>Scheduled</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="empty-row">
                  {loading ? 'Loading deliveries…' : 'No deliveries found.'}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.id}</td>
                  <td>{row.customerName ?? row.customerId ?? '—'}</td>
                  <td>{row.orderId ?? '—'}</td>
                  <td>{row.scheduledDate ?? row.scheduledTime ?? '—'}</td>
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
