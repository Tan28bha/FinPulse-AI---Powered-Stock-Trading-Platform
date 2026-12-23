import { useState } from 'react';
import { ListOrdered, RefreshCw } from 'lucide-react';
import type { Order, OrderStatus, OrderType } from '../types/trading';

interface OrdersViewProps {
  orders: Order[];
  loading: boolean;
  onRefresh: () => void;
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

export function OrdersView({ orders, loading, onRefresh }: OrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [sideFilter, setSideFilter] = useState<'ALL' | OrderType>('ALL');

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
    if (sideFilter !== 'ALL' && o.type !== sideFilter) return false;
    return true;
  });

  return (
    <section className="panel">
      <div className="panel-header" style={{ flexWrap: 'wrap', gap: 12 }}>
        <span className="panel-title">
          <ListOrdered size={15} />
          Order Ledger ({filtered.length})
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div className="filter-bar">
            {(['ALL', 'EXECUTED', 'FAILED', 'PENDING'] as const).map((s) => (
              <button
                key={s}
                type="button"
                className={`filter-chip ${statusFilter === s ? 'active' : ''}`}
                onClick={() => setStatusFilter(s)}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="filter-bar">
            {(['ALL', 'BUY', 'SELL'] as const).map((side) => (
              <button
                key={side}
                type="button"
                className={`filter-chip ${sideFilter === side ? 'active' : ''}`}
                onClick={() => setSideFilter(side)}
              >
                {side}
              </button>
            ))}
          </div>

          <button type="button" className="btn-trade-inline" onClick={onRefresh} disabled={loading}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <RefreshCw size={13} />
              Refresh
            </span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">No orders match the current filter.</div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Symbol</th>
                <th>Side</th>
                <th className="num-col">Qty</th>
                <th className="num-col">Exec Price</th>
                <th className="num-col">Total</th>
                <th>Status</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((ord) => {
                const statusClass =
                  ord.status === 'EXECUTED'
                    ? 'status-executed'
                    : ord.status === 'FAILED'
                      ? 'status-failed'
                      : 'status-pending';

                return (
                  <tr key={ord.id}>
                    <td className="mono" style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>
                      {new Date(ord.createdAt).toLocaleString()}
                    </td>
                    <td>
                      <strong>{ord.symbol}</strong>
                    </td>
                    <td>
                      <span className={`change-pill mono ${ord.type === 'BUY' ? 'pos-bg' : 'neg-bg'}`}>
                        {ord.type}
                      </span>
                    </td>
                    <td className="num-col mono">{ord.quantity}</td>
                    <td className="num-col mono">{fmtCurrency(ord.price)}</td>
                    <td className="num-col mono">{fmtCurrency(ord.totalAmount)}</td>
                    <td>
                      <span className={`status-pill ${statusClass}`}>{ord.status}</span>
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                      {ord.failureReason ? ord.failureReason : 'Settled'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
