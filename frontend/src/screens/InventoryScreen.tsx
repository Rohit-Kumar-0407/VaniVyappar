import { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext';
import * as api from '../services/api';
import { errorMessage } from '../utils/errors';

interface InventoryScreenProps {
  onOpenImport: () => void;
}

export function InventoryScreen({ onOpenImport }: InventoryScreenProps) {
  const { cache, setCache } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getInventory()
      .then((rows) => {
        if (active) setCache('inventory', rows);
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
  }, [setCache]);

  const rows = cache.inventory ?? [];

  return (
    <section className="screen" aria-labelledby="inventory-heading">
      <div className="section-heading section-heading--row">
        <div>
          <h2 id="inventory-heading">Inventory</h2>
          <p className="muted">Quantities are decimal strings; no floating-point money.</p>
        </div>
        <div className="heading-actions">
          <button type="button" className="button button--outline" onClick={onOpenImport}>
            Import products
          </button>
          <button type="button" className="button button--ghost" onClick={() => void refresh()} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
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
              <th>Product</th>
              <th>Variant</th>
              <th>On hand</th>
              <th>Reserved</th>
              <th>Available</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty-row">
                  No inventory records yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.productId}>
                  <td>{row.name}</td>
                  <td>{row.variant ?? '—'}</td>
                  <td>{row.onHand}</td>
                  <td>{row.reserved}</td>
                  <td>{row.available}</td>
                  <td>
                    <span className={`tag${row.low ? ' tag--warn' : ''}`}>
                      {row.low ? 'Low stock' : 'OK'}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  function refresh() {
    setError(null);
    setLoading(true);
    return api
      .getInventory()
      .then((rows) => setCache('inventory', rows))
      .catch((cause: unknown) => setError(errorMessage(cause)))
      .finally(() => setLoading(false));
  }
}
